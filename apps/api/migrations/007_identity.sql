BEGIN;
CREATE TABLE evlab.users (
  id text PRIMARY KEY, issuer text NOT NULL, subject text NOT NULL, email text NOT NULL,
  display_name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(), UNIQUE(issuer,subject)
);
CREATE TABLE evlab.organizations (
  id text PRIMARY KEY, name text NOT NULL CHECK(length(name) BETWEEN 2 AND 120),
  entity_type text NOT NULL CHECK(entity_type IN ('company','individual','education','other')),
  country text NOT NULL CHECK(country ~ '^[A-Z]{2}$'),
  created_by text NOT NULL REFERENCES evlab.users(id), created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE evlab.workspaces ADD COLUMN organization_id text REFERENCES evlab.organizations(id);
CREATE TABLE evlab.organization_members (
  organization_id text NOT NULL REFERENCES evlab.organizations(id), user_id text NOT NULL REFERENCES evlab.users(id),
  role text NOT NULL CHECK(role IN ('Owner','Member')), active boolean NOT NULL DEFAULT true,
  PRIMARY KEY(organization_id,user_id)
);
CREATE TABLE evlab.onboarding_requests (
  user_id text NOT NULL REFERENCES evlab.users(id), key text NOT NULL, body text NOT NULL,
  result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,key)
);
COMMIT;
