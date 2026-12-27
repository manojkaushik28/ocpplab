BEGIN;
-- Complete expected inventory survives payload expiry. No legacy views change.
CREATE TABLE evlab.ocpp201_terminal_metadata (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 policy text NOT NULL CHECK(policy='local-ocpp201-result-gate@1'),
 source_fingerprint text NOT NULL CHECK(source_fingerprint ~ '^[a-f0-9]{64}$'),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 source_count integer NOT NULL CHECK(source_count BETWEEN 0 AND 8192),
 recorded_state text NOT NULL CHECK(recorded_state IN ('Passed','Failed','TimedOut','Cancelled','InfrastructureError')),
 recorded_gate text NOT NULL CHECK(recorded_gate IN ('Passed','Blocked')),
 recorded_cleanup text NOT NULL CHECK(recorded_cleanup IN ('Complete','Uncertain')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_terminal_context BEFORE INSERT ON evlab.ocpp201_terminal_metadata FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_run_context();
CREATE TRIGGER ocpp201_terminal_immutable BEFORE UPDATE OR DELETE ON evlab.ocpp201_terminal_metadata FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_metadata();
CREATE FUNCTION evlab.ocpp201_terminal_owner_context() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.runs r JOIN evlab.ocpp201_execution_metadata x ON(x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id)
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND r.state='Running' AND r.execution_phase='Cleanup' AND r.lease_until>clock_timestamp()
   AND x.source_fingerprint=NEW.source_fingerprint) THEN
  RAISE EXCEPTION 'Original201 terminal inventory requires the live cleanup owner and admitted execution source' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ocpp201_terminal_owner BEFORE INSERT ON evlab.ocpp201_terminal_metadata FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_terminal_owner_context();
CREATE TABLE evlab.ocpp201_terminal_payloads (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.ocpp201_terminal_metadata(workspace_id,environment_id,run_id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_terminal_payload_immutable BEFORE UPDATE ON evlab.ocpp201_terminal_payloads FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_payload();
CREATE TABLE evlab.ocpp201_terminal_sources (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 source_kind text NOT NULL CHECK(source_kind IN ('Frame','EventCore','EventAttempt','Checkpoint','Check','Diagnostic')),
 source_id text NOT NULL CHECK(length(source_id) BETWEEN 1 AND 128),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(workspace_id,environment_id,run_id,source_kind,source_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.ocpp201_terminal_metadata(workspace_id,environment_id,run_id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_terminal_source_immutable BEFORE UPDATE OR DELETE ON evlab.ocpp201_terminal_sources FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_metadata();
CREATE FUNCTION evlab.ocpp201_terminal_source_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE valid boolean := false;
BEGIN
 CASE NEW.source_kind
 WHEN 'Frame' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.frames f WHERE(f.workspace_id,f.environment_id,f.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND f.sequence::text=NEW.source_id AND f.validation_reference->>'baseline'='ocpp201-ed4-errata-2026-11-app15'
   AND f.capture_role='Station' AND f.redaction_revision='local-ocpp201-redaction@1') INTO valid;
 WHEN 'EventCore' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.ocpp201_event_metadata e WHERE(e.workspace_id,e.environment_id,e.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND e.core_id=NEW.source_id AND e.fingerprint=NEW.fingerprint) INTO valid;
 WHEN 'EventAttempt' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.ocpp201_attempt_metadata a WHERE(a.workspace_id,a.environment_id,a.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND a.record_id=NEW.source_id AND a.fingerprint=NEW.fingerprint) INTO valid;
 WHEN 'Checkpoint' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.ocpp201_step_metadata s WHERE(s.workspace_id,s.environment_id,s.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND NEW.source_id='step-'||s.step_index::text AND s.fingerprint=NEW.fingerprint) INTO valid;
 WHEN 'Check' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.ocpp201_check_metadata c WHERE(c.workspace_id,c.environment_id,c.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND c.check_id=NEW.source_id AND c.fingerprint=NEW.fingerprint) INTO valid;
 WHEN 'Diagnostic' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.capture_diagnostics d WHERE(d.workspace_id,d.environment_id,d.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND NEW.source_id=d.epoch||':'||d.code) INTO valid;
 ELSE valid := false;
 END CASE;
 IF NOT coalesce(valid,false) THEN RAISE EXCEPTION 'Original201 terminal inventory requires an original scoped source' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ocpp201_terminal_source_context BEFORE INSERT ON evlab.ocpp201_terminal_sources FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_terminal_source_context();
COMMIT;
