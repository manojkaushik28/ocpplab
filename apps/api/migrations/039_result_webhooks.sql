BEGIN;
CREATE TABLE evlab.webhook_subscriptions (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,
 owner_id text NOT NULL REFERENCES evlab.users(id),credential_id text NOT NULL REFERENCES evlab.developer_credentials(id),credential_generation integer NOT NULL,
 destination_alias text NOT NULL,destination_revision text NOT NULL,revision integer NOT NULL DEFAULT 1,
 enabled boolean NOT NULL DEFAULT true,activated_at timestamptz NOT NULL DEFAULT clock_timestamp(),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),last_problem text,
 PRIMARY KEY(workspace_id,environment_id,id),UNIQUE(workspace_id,environment_id,destination_alias),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE TABLE evlab.webhook_events (
 id text PRIMARY KEY,workspace_id text NOT NULL,environment_id text NOT NULL,subscription_id text NOT NULL,subscription_revision integer NOT NULL,run_id text NOT NULL,
 destination_revision text NOT NULL,payload jsonb,body text,payload_purged_at timestamptz,
 CHECK((payload IS NULL AND body IS NULL) OR (payload IS NOT NULL AND body IS NOT NULL AND octet_length(body)<=4096 AND body::jsonb=payload)),
 state text NOT NULL DEFAULT 'Pending' CHECK(state IN ('Pending','Sending','Acknowledged','Rejected','Exhausted','Blocked')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),fence text,lease_until timestamptz,next_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),finished_at timestamptz,last_code text,
 UNIQUE(workspace_id,environment_id,subscription_id,subscription_revision,run_id),
 FOREIGN KEY(workspace_id,environment_id,subscription_id) REFERENCES evlab.webhook_subscriptions(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id)
);
CREATE INDEX webhook_due ON evlab.webhook_events(next_at) WHERE state IN ('Pending','Sending');
CREATE TABLE evlab.webhook_attempts (
 event_id text NOT NULL REFERENCES evlab.webhook_events(id) ON DELETE CASCADE,ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 5),fence text NOT NULL,
 state text NOT NULL CHECK(state IN ('Sending','Acknowledged','Rejected','Retryable','Uncertain','Blocked')),http_status integer,code text,
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),finished_at timestamptz,
 PRIMARY KEY(event_id,ordinal)
);
COMMIT;
