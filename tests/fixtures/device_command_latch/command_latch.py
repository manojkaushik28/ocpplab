"""Failure-only owned read diagnostic. Reuses the original boot database guard."""
import json
import os
import subprocess
import time

STAGE = "OriginalCommandCheckpoint"
FAULTS = frozenset({
    "TIMEOUT", "MESSAGE_TIMEOUT", "RECORDING_FAILED", "WRITE_OR_RECORDING_FAILED",
    "CONNECTION_CLOSED", "WRITE_FAILED", "PREWRITE_UNAVAILABLE", "RUNTIME_DISPOSED",
    "INCOMING_HANDLER_FAILED", "RECORDING_OR_RECEIVE_FAILED", "RPC_CALL_ERROR",
    "CASE_ORIGINAL_CONTROL_UNCERTAINTY_MISSING", "COMMAND_RECEIVER_COMPLETION_UNCONFIRMED",
    "COMMAND_RECEIVER_REPLY_UNPROVEN", "COMMAND_CASE_BUDGET_EXHAUSTED",
    "SOURCE_LATCH_UNCONFIRMED", "CURRENT_AUTHORITY_UNAVAILABLE", "FRAME_SOURCE_MISMATCH",
    "SOURCE_PORT_UNAVAILABLE", "SESSION_SOURCE_FAILED", "STORAGE_UNAVAILABLE",
})
COUNTS = {
    "wireAllocations", "controlReceived", "replyPlan", "replyWritten", "controlWritten",
    "controlResponse", "csmsOutbound", "stationInbound", "stationOutbound", "csmsInbound",
}
FIELDS = COUNTS | {"firstSourceFault", "uncertainCode", "written", "wireReported"}


def parse_row(raw, boot):
    require = boot._require
    require(type(raw) is bytes and 0 < len(raw) <= 512)
    lines = raw.decode("ascii").splitlines()
    require(len(lines) == 1)
    row = json.loads(lines[0], object_pairs_hook=boot._unique)
    require(type(row) is dict and set(row) == FIELDS)
    for key in ("firstSourceFault", "uncertainCode"):
        value = row[key]
        require(value is None or type(value) is str and (value in FAULTS or value == "Other"))
    for key in COUNTS:
        require(type(row[key]) is int and 0 <= row[key] <= 1)
    for key in ("written", "wireReported"):
        require(row[key] is None if row["uncertainCode"] is None else type(row[key]) is bool)
    return {"status": "Observed", **row}


def _statement(boot, data, workspace, run, station, principal, command):
    for value in (workspace, run, station, principal, command):
        boot._require(type(value) is str and boot.UUID.fullmatch(value))
    directory = str(data).replace("'", "''")
    allowed = ", ".join("'" + code + "'" for code in sorted(FAULTS))
    return f"""BEGIN READ ONLY;
DO $$BEGIN IF current_setting('data_directory') <> '{directory}'
THEN RAISE EXCEPTION 'FOREIGN_DATABASE'; END IF; END$$;
WITH original AS (
 SELECT r.workspace_id, r.environment_id, r.id AS run_id, ex.execution_fence,
        a.control_alias, a.origin_epoch
 FROM evlab.device201_run_metadata m
 JOIN evlab.device201_execution_metadata ex USING(workspace_id,environment_id,run_id)
 JOIN evlab.device201_command_metadata c USING(workspace_id,environment_id,run_id)
 JOIN evlab.device201_case_bindings b USING(workspace_id,environment_id,run_id)
 JOIN evlab.device201_command_aliases a USING(workspace_id,environment_id,run_id)
 JOIN evlab.runs r ON (m.workspace_id,m.environment_id,m.run_id)
   = (r.workspace_id,r.environment_id,r.id)
 WHERE r.workspace_id = '{workspace}' AND r.environment_id = 'local' AND r.id = '{run}'
   AND r.station_id = '{station}' AND r.created_by = '{principal}'
   AND c.owner_principal = '{principal}' AND c.id = '{command}' AND a.command_id = c.id
   AND c.operation = 'deviceControls201.getVariables'
   AND b.case_key = 'ReadIndicator' AND b.ordinal = 1 AND b.resource_kind = 'Command'
   AND b.resource_id = c.id::text AND b.source_fingerprint = c.source_fingerprint
   AND m.source_fingerprint = ex.source_fingerprint AND c.source_fingerprint = ex.source_fingerprint
), wire AS (
 SELECT w.rpc_alias FROM original o
 JOIN evlab.device201_wire_metadata w USING(workspace_id,environment_id,run_id,control_alias)
 WHERE w.epoch = o.origin_epoch AND w.action = 'GetVariables' AND w.sender = 'CSMS'
), evidence AS (
 SELECT e.kind, p.payload AS body FROM original o
 JOIN evlab.device201_entry_metadata e USING(workspace_id,environment_id,run_id)
 LEFT JOIN evlab.device201_entry_payloads p USING(workspace_id,environment_id,run_id,kind,id)
 WHERE (e.kind = 'ControlUncertain' AND e.id = o.control_alias || ':uncertain')
    OR (e.kind = 'ControlReceived' AND e.id = o.control_alias || ':received')
    OR (e.kind = 'ControlWritten' AND e.id = o.control_alias || ':written')
    OR (e.kind = 'ControlResponse' AND e.id = o.control_alias || ':response')
    OR (e.kind = 'ReplyWritten' AND e.id = o.control_alias || ':reply')
    OR (e.kind = 'ReplyPlan' AND e.id IN (SELECT rpc_alias FROM wire))
    OR (e.kind = 'DeviceFrame' AND e.epoch = o.origin_epoch
        AND p.payload->>'action' = 'GetVariables' AND p.payload->>'rpcAlias' IN (SELECT rpc_alias FROM wire))
), frames AS (
 SELECT body->>'role' AS role, body->>'direction' AS direction, body->>'stage' AS stage,
        body->'type' AS frame_type FROM evidence WHERE kind = 'DeviceFrame'
)
SELECT jsonb_build_object(
 'firstSourceFault', CASE WHEN f.code IS NULL THEN NULL WHEN f.code IN ({allowed}) THEN f.code ELSE 'Other' END,
 'uncertainCode', CASE WHEN u.kind IS NULL THEN NULL WHEN u.body->>'code' IN ({allowed})
   THEN u.body->>'code' ELSE 'Other' END,
 'written', CASE WHEN jsonb_typeof(u.body->'written') = 'boolean' THEN u.body->'written' END,
 'wireReported', CASE WHEN jsonb_typeof(u.body->'wireReported') = 'boolean' THEN u.body->'wireReported' END,
 'wireAllocations', (SELECT count(*) FROM wire),
 'controlReceived', (SELECT count(*) FROM evidence WHERE kind = 'ControlReceived'),
 'controlWritten', (SELECT count(*) FROM evidence WHERE kind = 'ControlWritten'),
 'controlResponse', (SELECT count(*) FROM evidence WHERE kind = 'ControlResponse'),
 'replyPlan', (SELECT count(*) FROM evidence WHERE kind = 'ReplyPlan'),
 'replyWritten', (SELECT count(*) FROM evidence WHERE kind = 'ReplyWritten'),
 'csmsOutbound', (SELECT count(*) FROM frames WHERE role='CSMS' AND direction='Outbound' AND stage='Written' AND frame_type='2'::jsonb),
 'stationInbound', (SELECT count(*) FROM frames WHERE role='Station' AND direction='Inbound' AND stage='Received' AND frame_type='2'::jsonb),
 'stationOutbound', (SELECT count(*) FROM frames WHERE role='Station' AND direction='Outbound' AND stage='Written' AND frame_type='3'::jsonb),
 'csmsInbound', (SELECT count(*) FROM frames WHERE role='CSMS' AND direction='Inbound' AND stage='Received' AND frame_type='3'::jsonb)
)::text
FROM original o
LEFT JOIN evlab.device201_source_faults f USING(workspace_id,environment_id,run_id,execution_fence)
LEFT JOIN evidence u ON u.kind = 'ControlUncertain';
COMMIT;
"""


def read_failure(boot, stage, failure, descriptor, d, workspace, run, station, principal, admission, deadline, live):
    if stage != STAGE or type(failure) is not dict or failure.get("stage") != STAGE:
        return None
    try:
        live()
        data, port, psql = boot._database(descriptor, d)
        sql = _statement(boot, data, workspace, run["id"], station["id"], principal, admission["id"])
        env = {k: os.environ[k] for k in ("PATH", "HOME", "TMPDIR", "LANG", "LC_ALL") if k in os.environ}
        live()
        boot._require(time.monotonic() + 10 < min(deadline, d["deadlineMonotonic"]))
        result = subprocess.run(
            [str(psql), "-q", "-X", "-w", "-h", "127.0.0.1", "-p", str(port),
             "-U", "lab", "-d", "ev_charging_lab_test", "-v", "ON_ERROR_STOP=1", "-A", "-t"],
            env=env, input=sql.encode(), capture_output=True, timeout=10,
        )
        boot._require(result.returncode == 0 and not result.stderr)
        boot._require(time.monotonic() < min(deadline, d["deadlineMonotonic"]))
        return parse_row(result.stdout, boot)
    except Exception:
        return {"status": "Unavailable"}
