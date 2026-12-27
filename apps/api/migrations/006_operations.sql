BEGIN;
ALTER TABLE evlab.runs ADD COLUMN evidence_expired_at timestamptz;
CREATE INDEX runs_retention ON evlab.runs(workspace_id,environment_id,finished_at)
  WHERE evidence_expired_at IS NULL;
CREATE INDEX frames_search ON evlab.frames(workspace_id,environment_id,action,sequence DESC);
CREATE INDEX audit_retention ON evlab.audit(workspace_id,environment_id,captured_at,id);
CREATE TABLE evlab.worker_observations (
  id text PRIMARY KEY, observed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE evlab.protocol_observations (
  workspace_id text NOT NULL, environment_id text NOT NULL,
  run_id text NOT NULL, sequence bigint NOT NULL, schema_valid boolean NOT NULL,
  kind text NOT NULL CHECK (kind IN ('3','4')), captured_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id,environment_id),
  FOREIGN KEY (workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id)
);
INSERT INTO evlab.protocol_observations
SELECT DISTINCT ON (workspace_id,environment_id) workspace_id,environment_id,run_id,sequence,
  schema_valid,wire->>0,captured_at FROM evlab.frames WHERE direction='in' AND wire->>0 IN ('3','4')
  ORDER BY workspace_id,environment_id,sequence DESC;
CREATE TABLE evlab.retention_observations (
  workspace_id text NOT NULL, environment_id text NOT NULL,
  completed_at timestamptz NOT NULL, runs_expired integer NOT NULL,
  frames_removed integer NOT NULL, audit_removed integer NOT NULL,
  PRIMARY KEY (workspace_id,environment_id),
  FOREIGN KEY (workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
COMMIT;
