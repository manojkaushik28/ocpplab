BEGIN;
CREATE TABLE evlab.developer_credentials (
 id text PRIMARY KEY, workspace_id text NOT NULL, environment_id text NOT NULL,
 owner_id text NOT NULL REFERENCES evlab.users(id), name text NOT NULL,
 token_hash text NOT NULL UNIQUE, token_hint text NOT NULL,
 scopes jsonb NOT NULL, role_ceiling text NOT NULL CHECK(role_ceiling IN ('Viewer','Operator')),
 generation integer NOT NULL DEFAULT 1, expires_at timestamptz NOT NULL,
 revoked_at timestamptz, last_used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE INDEX developer_credentials_owner ON evlab.developer_credentials(owner_id,workspace_id,environment_id);
COMMIT;
