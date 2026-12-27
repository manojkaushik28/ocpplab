BEGIN;
-- Original201 comparisons use authored IDs and typed evidence. No legacy
-- run_checks constraint or integrity view is relaxed.
CREATE TABLE evlab.ocpp201_check_metadata (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 check_id text NOT NULL CHECK(check_id ~ '^[A-Za-z][A-Za-z0-9_-]{0,31}$'),
 step_index integer NOT NULL CHECK(step_index BETWEEN 0 AND 31),
 subject text NOT NULL CHECK(subject IN ('registration','authorized','transaction-active','event-count','acknowledged-count','queued-count','energy-wh','interrupted')),
 result_status text NOT NULL CHECK(result_status IN ('Passed','Failed','Inconclusive')),
 result_reason text CHECK(result_reason ~ '^[A-Z][A-Z0-9_]{0,95}$'),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 source_count integer NOT NULL CHECK(source_count BETWEEN 0 AND 8192),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,check_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,step_index) REFERENCES evlab.ocpp201_step_metadata(workspace_id,environment_id,run_id,step_index) ON DELETE CASCADE,
 CHECK((result_status='Passed' AND result_reason IS NULL) OR(result_status<>'Passed' AND result_reason IS NOT NULL))
);
CREATE TRIGGER ocpp201_check_context BEFORE INSERT ON evlab.ocpp201_check_metadata FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_run_context();
CREATE TRIGGER ocpp201_check_immutable BEFORE UPDATE OR DELETE ON evlab.ocpp201_check_metadata FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_metadata();
CREATE TABLE evlab.ocpp201_check_payloads (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,check_id text NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 PRIMARY KEY(workspace_id,environment_id,run_id,check_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,check_id) REFERENCES evlab.ocpp201_check_metadata(workspace_id,environment_id,run_id,check_id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_check_payload_immutable BEFORE UPDATE ON evlab.ocpp201_check_payloads FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_payload();
CREATE TABLE evlab.ocpp201_check_sources (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,check_id text NOT NULL,
 source_kind text NOT NULL CHECK(source_kind IN ('Checkpoint','Fixture','Frame','EventCore','EventAttempt')),
 source_id text NOT NULL CHECK(length(source_id) BETWEEN 1 AND 128),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(workspace_id,environment_id,run_id,check_id,source_kind,source_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,check_id) REFERENCES evlab.ocpp201_check_metadata(workspace_id,environment_id,run_id,check_id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_check_source_immutable BEFORE UPDATE OR DELETE ON evlab.ocpp201_check_sources FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_metadata();
CREATE FUNCTION evlab.ocpp201_check_source_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE valid boolean := false;
BEGIN
 CASE NEW.source_kind
 WHEN 'Fixture' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND NEW.source_id='admitted-suite' AND r.snapshot#>>'{suite,fingerprint}'=NEW.fingerprint) INTO valid;
 WHEN 'Checkpoint' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.ocpp201_step_metadata s JOIN evlab.ocpp201_check_metadata c USING(workspace_id,environment_id,run_id,step_index)
   WHERE(c.workspace_id,c.environment_id,c.run_id,c.check_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.check_id)
   AND NEW.source_id='step-'||s.step_index::text AND s.fingerprint=NEW.fingerprint) INTO valid;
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
 ELSE valid := false;
 END CASE;
 IF NOT coalesce(valid,false) THEN RAISE EXCEPTION 'Original201 comparison requires a scoped admitted evidence source' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ocpp201_check_source_context BEFORE INSERT ON evlab.ocpp201_check_sources FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_check_source_context();
COMMIT;
