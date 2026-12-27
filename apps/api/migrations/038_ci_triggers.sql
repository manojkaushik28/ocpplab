BEGIN;
CREATE TABLE evlab.ci_triggers (
 workspace_id text NOT NULL,environment_id text NOT NULL,principal text NOT NULL REFERENCES evlab.users(id),
 provider text NOT NULL,pipeline_id text NOT NULL,execution_id text NOT NULL,
 input_sha256 text NOT NULL CHECK(input_sha256 ~ '^[a-f0-9]{64}$'),run_id text NOT NULL,
 admission jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,principal,provider,pipeline_id,execution_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE
);
CREATE INDEX ci_trigger_run ON evlab.ci_triggers(workspace_id,environment_id,run_id);
COMMIT;
