BEGIN;
CREATE SCHEMA IF NOT EXISTS evlab;
CREATE TABLE IF NOT EXISTS evlab.workspaces (
  id text PRIMARY KEY, name text NOT NULL
);
CREATE TABLE IF NOT EXISTS evlab.projects (
  workspace_id text NOT NULL REFERENCES evlab.workspaces(id), id text NOT NULL, name text NOT NULL,
  PRIMARY KEY (workspace_id,id)
);
CREATE TABLE IF NOT EXISTS evlab.environments (
  workspace_id text NOT NULL, id text NOT NULL, project_id text NOT NULL, name text NOT NULL,
  PRIMARY KEY (workspace_id,id),
  FOREIGN KEY (workspace_id,project_id) REFERENCES evlab.projects(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS evlab.members (
  workspace_id text NOT NULL REFERENCES evlab.workspaces(id), identity text NOT NULL,
  role text NOT NULL CHECK (role IN ('Administrator','Operator','Viewer')), active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (workspace_id,identity)
);
CREATE TABLE IF NOT EXISTS evlab.models (
  workspace_id text NOT NULL, environment_id text NOT NULL, revision_id text NOT NULL,
  name text NOT NULL, protocol text NOT NULL, configuration jsonb NOT NULL,
  PRIMARY KEY (workspace_id,environment_id,revision_id),
  FOREIGN KEY (workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS evlab.targets (
  workspace_id text NOT NULL, environment_id text NOT NULL, revision_id text NOT NULL,
  name text NOT NULL, kind text NOT NULL CHECK (kind = 'internal'),
  PRIMARY KEY (workspace_id,environment_id,revision_id),
  FOREIGN KEY (workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS evlab.stations (
  workspace_id text NOT NULL, environment_id text NOT NULL, id text NOT NULL,
  identity text NOT NULL, model_revision_id text NOT NULL, target_revision_id text NOT NULL,
  source text NOT NULL DEFAULT 'Simulated' CHECK (source = 'Simulated'),
  connection_state text NOT NULL DEFAULT 'NeverConnected' CHECK (connection_state = 'NeverConnected'),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id,environment_id,id), UNIQUE (workspace_id,environment_id,identity),
  FOREIGN KEY (workspace_id,environment_id,model_revision_id)
    REFERENCES evlab.models(workspace_id,environment_id,revision_id),
  FOREIGN KEY (workspace_id,environment_id,target_revision_id)
    REFERENCES evlab.targets(workspace_id,environment_id,revision_id)
);
CREATE TABLE IF NOT EXISTS evlab.idempotency (
  workspace_id text NOT NULL, environment_id text NOT NULL, principal text NOT NULL,
  operation text NOT NULL, key text NOT NULL, body text NOT NULL, result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id,environment_id,principal,operation,key),
  FOREIGN KEY (workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS evlab.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, workspace_id text NOT NULL,
  environment_id text NOT NULL, principal text NOT NULL, action text NOT NULL, resource_id text NOT NULL,
  request_id text NOT NULL, captured_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
COMMIT;
