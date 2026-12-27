BEGIN;
-- Additive 201 execution ownership and source checkpoints. Existing 1.6
-- comparisons, views and rows retain their original semantics.
CREATE TABLE evlab.ocpp201_execution_metadata (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 source_fingerprint text NOT NULL CHECK(source_fingerprint ~ '^[a-f0-9]{64}$'),
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_execution_context BEFORE INSERT ON evlab.ocpp201_execution_metadata FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_run_context();
CREATE TRIGGER ocpp201_execution_immutable BEFORE UPDATE OR DELETE ON evlab.ocpp201_execution_metadata FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_metadata();
CREATE TABLE evlab.ocpp201_step_metadata (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 step_index integer NOT NULL CHECK(step_index BETWEEN 0 AND 31),
 step_id text NOT NULL CHECK(step_id ~ '^[A-Za-z][A-Za-z0-9_-]{0,31}$'),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 frame_count integer NOT NULL CHECK(frame_count BETWEEN 0 AND 4096),
 core_count integer NOT NULL CHECK(core_count BETWEEN 0 AND 256),
 attempt_count integer NOT NULL CHECK(attempt_count BETWEEN 0 AND 2304),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_index),
 UNIQUE(workspace_id,environment_id,run_id,step_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.ocpp201_execution_metadata(workspace_id,environment_id,run_id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_step_context BEFORE INSERT ON evlab.ocpp201_step_metadata FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_run_context();
CREATE TRIGGER ocpp201_step_immutable BEFORE UPDATE OR DELETE ON evlab.ocpp201_step_metadata FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_metadata();
CREATE TABLE evlab.ocpp201_step_payloads (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,step_index integer NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_index),
 FOREIGN KEY(workspace_id,environment_id,run_id,step_index) REFERENCES evlab.ocpp201_step_metadata(workspace_id,environment_id,run_id,step_index) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_step_payload_immutable BEFORE UPDATE ON evlab.ocpp201_step_payloads FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_payload();
COMMIT;
