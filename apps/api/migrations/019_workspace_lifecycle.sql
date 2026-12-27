BEGIN;
ALTER TABLE evlab.projects ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE evlab.projects ADD COLUMN archived_at timestamptz;
ALTER TABLE evlab.projects ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE evlab.environments ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE evlab.environments ADD COLUMN archived_at timestamptz;
ALTER TABLE evlab.environments ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE evlab.workspace_requests (
 workspace_id text NOT NULL REFERENCES evlab.workspaces(id),principal text NOT NULL,
 operation text NOT NULL,key text NOT NULL,body text NOT NULL,result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,principal,operation,key)
);
COMMIT;
