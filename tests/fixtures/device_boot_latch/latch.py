"""Failure-only, read-only evidence for a newly owned device test run."""
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import time

STAGE = "OriginalOwnerReady"
CODES = frozenset({
    "SOURCE_PORT_UNAVAILABLE", "SESSION_SOURCE_FAILED", "ORIGINAL_SOURCE_MISSING",
    "FRAME_SOURCE_MISSING", "FRAME_REFERENCE_INVALID", "FRAME_REFERENCE_MISMATCH",
    "FRAME_SOURCE_MISMATCH", "ADMISSION_SOURCE_CHANGED", "IMMUTABLE_SOURCE_CONFLICT",
    "CURRENT_AUTHORITY_UNAVAILABLE", "EXECUTION_COMMIT_UNCONFIRMED",
    "COMMIT_UNCONFIRMED", "STORAGE_UNAVAILABLE", "SOURCE_UNAVAILABLE",
    "MESSAGE_TIMEOUT", "TIMEOUT",
})
FIELDS = {"executionStarted", "firstSourceFault", "wireAllocations", "frameMetadata"}
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")


def _require(value):
    if not value:
        raise ValueError("OWNED_BOOT_LATCH_REQUIRED")


def _unique(pairs):
    fields = dict(pairs)
    _require(len(fields) == len(pairs))
    return fields


def parse_row(raw):
    """Accept exactly one bounded row. Never return unknown text or raw values."""
    _require(type(raw) is bytes and 0 < len(raw) <= 512)
    lines = raw.decode("ascii").splitlines()
    _require(len(lines) == 1)
    row = json.loads(lines[0], object_pairs_hook=_unique)
    _require(type(row) is dict and set(row) == FIELDS)
    started = row["executionStarted"]
    code = row["firstSourceFault"]
    _require(type(started) is bool)
    _require(code is None or type(code) is str and (code in CODES or code == "Other"))
    for key in ("wireAllocations", "frameMetadata"):
        _require(type(row[key]) is int and 0 <= row[key] <= 4096)
    if not started:
        _require(code is None and row["wireAllocations"] == row["frameMetadata"] == 0)
    return {"status": "Observed", **row}


def _owned_file(path, limit, private=False):
    s = path.lstat()
    _require(path.resolve() == path and stat.S_ISREG(s.st_mode) and s.st_uid == os.getuid())
    _require(s.st_nlink == 1 and 0 < s.st_size <= limit)
    if private:
        _require(stat.S_IMODE(s.st_mode) == 0o600)
    return path.read_bytes()


def _database(descriptor, d):
    fixture = Path(__file__).resolve().parent
    folder = descriptor.parent
    _require(fixture.parent.name == ".local")
    _require(re.fullmatch(r"native-integrated-read-[a-z0-9-]{1,48}", fixture.name))
    _require(folder.parent == fixture and re.fullmatch(r"round-[a-f0-9]{12}", folder.name))
    _require(folder.resolve() == folder and folder.stat().st_uid == os.getuid())
    _require(stat.S_IMODE(folder.stat().st_mode) == 0o700)
    _require(descriptor.name == "idle-fixture.json")
    _require(json.loads(_owned_file(descriptor, 16384, private=True), object_pairs_hook=_unique) == d)
    _require(d["format"] == "evlab-owned-native-integrated-read-iam@1")
    data = folder / "postgres"
    _require(d["dataDirectory"] == str(data) and data.resolve() == data and data.is_dir())
    _require(data.stat().st_uid == os.getuid() and _owned_file(data / "PG_VERSION", 8).strip() == b"18")
    port = d["databasePort"]
    _require(type(port) is int and (49152 <= port <= 60999 or 64000 <= port <= 65535))
    _require(port not in {55439, 8787, 8792, 18881, 8025, 61527})
    pid = _owned_file(data / "postmaster.pid", 4096).decode().splitlines()
    _require(len(pid) >= 4 and pid[1] == str(data) and pid[3] == str(port))
    resources = json.loads(_owned_file(fixture / "qualified-resources.json", 65536),
                           object_pairs_hook=_unique)
    tool = resources["pgTools"]["psql"]
    psql = Path(d["psqlPath"])
    _require(psql.is_absolute() and tool["path"] == str(psql) and psql.resolve() == psql and psql.is_file())
    _require(hashlib.sha256(psql.read_bytes()).hexdigest() == tool["sha256"])
    return data, port, psql


def _statement(data, workspace, run, station, principal):
    for value in (workspace, run, station, principal):
        _require(type(value) is str and UUID.fullmatch(value))
    directory = str(data).replace("'", "''")
    allowed = ", ".join("'" + code + "'" for code in sorted(CODES))
    return f"""BEGIN READ ONLY;
DO $$BEGIN IF current_setting('data_directory') <> '{directory}'
THEN RAISE EXCEPTION 'FOREIGN_DATABASE'; END IF; END$$;
SELECT jsonb_build_object(
 'executionStarted', ex.execution_fence IS NOT NULL,
 'firstSourceFault', CASE WHEN f.code IS NULL THEN NULL
   WHEN f.code IN ({allowed}) THEN f.code ELSE 'Other' END,
 'wireAllocations', (SELECT count(*) FROM evlab.device201_wire_metadata w
   WHERE (w.workspace_id,w.environment_id,w.run_id) = (r.workspace_id,r.environment_id,r.id)),
 'frameMetadata', (SELECT count(*) FROM evlab.device201_entry_metadata e
   WHERE (e.workspace_id,e.environment_id,e.run_id) = (r.workspace_id,r.environment_id,r.id)
   AND e.kind = 'DeviceFrame')
)::text
FROM evlab.runs r
JOIN evlab.device201_run_metadata m ON (m.workspace_id,m.environment_id,m.run_id)
  = (r.workspace_id,r.environment_id,r.id)
LEFT JOIN evlab.device201_execution_metadata ex ON (ex.workspace_id,ex.environment_id,ex.run_id)
  = (r.workspace_id,r.environment_id,r.id)
LEFT JOIN evlab.device201_source_faults f ON (f.workspace_id,f.environment_id,f.run_id,f.execution_fence)
  = (ex.workspace_id,ex.environment_id,ex.run_id,ex.execution_fence)
WHERE r.workspace_id = '{workspace}' AND r.environment_id = 'local' AND r.id = '{run}'
  AND r.station_id = '{station}' AND r.created_by = '{principal}';
COMMIT;
"""


def read_failure(stage, failure, descriptor, d, workspace, run, station, principal, deadline, live):
    """One optional observation. Preserve the original failure and cleanup path."""
    if stage != STAGE or type(failure) is not dict or failure.get("stage") != STAGE:
        return None
    try:
        live()
        data, port, psql = _database(descriptor, d)
        sql = _statement(data, workspace, run["id"], station["id"], principal)
        env = {k: os.environ[k] for k in ("PATH", "HOME", "TMPDIR", "LANG", "LC_ALL") if k in os.environ}
        live()
        _require(time.monotonic() + 10 < min(deadline, d["deadlineMonotonic"]))
        result = subprocess.run(
            [str(psql), "-q", "-X", "-w", "-h", "127.0.0.1", "-p", str(port),
             "-U", "lab", "-d", "ev_charging_lab_test", "-v", "ON_ERROR_STOP=1", "-A", "-t"],
            env=env, input=sql.encode(), capture_output=True, timeout=10,
        )
        _require(result.returncode == 0 and not result.stderr)
        _require(time.monotonic() < min(deadline, d["deadlineMonotonic"]))
        return parse_row(result.stdout)
    except Exception:
        return {"status": "Unavailable"}
