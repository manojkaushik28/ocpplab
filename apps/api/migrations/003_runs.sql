BEGIN;
ALTER TABLE evlab.stations DROP CONSTRAINT stations_connection_state_check;
ALTER TABLE evlab.stations ADD CONSTRAINT stations_connection_state_check
  CHECK (connection_state IN ('NeverConnected','Connected','Disconnected','Unknown'));
ALTER TABLE evlab.stations ADD COLUMN observed_at timestamptz;
CREATE TABLE evlab.suites (
  workspace_id text NOT NULL, environment_id text NOT NULL, revision_id text NOT NULL,
  name text NOT NULL, definition jsonb NOT NULL, created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id,environment_id,revision_id),
  FOREIGN KEY (workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE TABLE evlab.runs (
  workspace_id text NOT NULL, environment_id text NOT NULL, id text NOT NULL,
  station_id text NOT NULL, suite_revision_id text NOT NULL, created_by text NOT NULL,
  state text NOT NULL DEFAULT 'Queued' CHECK (state IN
    ('Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped')),
  cleanup text NOT NULL DEFAULT 'Pending' CHECK (cleanup IN ('Pending','Complete','Uncertain')),
  gate text NOT NULL DEFAULT 'Pending' CHECK (gate IN ('Pending','Passed','Blocked')),
  snapshot jsonb NOT NULL, cancel_requested boolean NOT NULL DEFAULT false,
  fence text, lease_until timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz, finished_at timestamptz, reason text,
  PRIMARY KEY (workspace_id,environment_id,id),
  FOREIGN KEY (workspace_id,environment_id,station_id) REFERENCES evlab.stations(workspace_id,environment_id,id),
  FOREIGN KEY (workspace_id,environment_id,suite_revision_id) REFERENCES evlab.suites(workspace_id,environment_id,revision_id)
);
CREATE UNIQUE INDEX runs_station_owner ON evlab.runs(workspace_id,environment_id,station_id)
  WHERE state IN ('Queued','Running');
CREATE INDEX runs_queue ON evlab.runs(state,created_at);
CREATE TABLE evlab.frames (
  sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id text NOT NULL, environment_id text NOT NULL, run_id text NOT NULL,
  epoch text NOT NULL, direction text NOT NULL CHECK (direction IN ('in','out')),
  action text NOT NULL, wire jsonb NOT NULL, schema_valid boolean NOT NULL,
  captured_at timestamptz NOT NULL, stored_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id)
);
CREATE INDEX frames_run ON evlab.frames(workspace_id,environment_id,run_id,sequence);
CREATE TABLE evlab.run_checks (
  workspace_id text NOT NULL, environment_id text NOT NULL, run_id text NOT NULL,
  ordinal integer NOT NULL, title text NOT NULL, passed boolean NOT NULL,
  expected jsonb NOT NULL, actual jsonb NOT NULL, frame_sequence bigint REFERENCES evlab.frames(sequence),
  PRIMARY KEY (workspace_id,environment_id,run_id,ordinal),
  FOREIGN KEY (workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id)
);
COMMIT;
