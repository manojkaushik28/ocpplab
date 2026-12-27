BEGIN;
CREATE TABLE evlab.developer_authorizations (
 id text PRIMARY KEY, client_id text NOT NULL CHECK(client_id='evlab-native-cli'),
 workspace_id text NOT NULL, environment_id text NOT NULL, name text NOT NULL,
 scopes jsonb NOT NULL, operations jsonb NOT NULL, credential_expires_at timestamptz NOT NULL,
 redirect_uri text NOT NULL, state_nonce text NOT NULL, challenge text NOT NULL,
 status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Approved','Denied','Consumed')),
 principal text REFERENCES evlab.users(id), authority text, code_hash text,
 credential_id text REFERENCES evlab.developer_credentials(id),
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
CREATE INDEX developer_authorizations_expiry ON evlab.developer_authorizations(expires_at);
CREATE TABLE evlab.developer_connections (
 credential_id text PRIMARY KEY REFERENCES evlab.developer_credentials(id) ON DELETE CASCADE,
 client_id text NOT NULL CHECK(client_id='evlab-native-cli'),
 created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
