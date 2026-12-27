BEGIN;
ALTER TABLE evlab.members ADD COLUMN revision integer NOT NULL DEFAULT 1;
CREATE TABLE evlab.invitations (
  id text PRIMARY KEY, workspace_id text NOT NULL REFERENCES evlab.workspaces(id),
  email text NOT NULL, role text NOT NULL CHECK(role IN ('Administrator','Operator','Viewer')),
  token_hash text NOT NULL UNIQUE, created_by text NOT NULL REFERENCES evlab.users(id),
  expires_at timestamptz NOT NULL DEFAULT now()+INTERVAL '7 days',
  accepted_by text REFERENCES evlab.users(id), accepted_at timestamptz, revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX invitation_pending_email ON evlab.invitations(workspace_id,lower(email))
  WHERE accepted_at IS NULL AND revoked_at IS NULL;
COMMIT;
