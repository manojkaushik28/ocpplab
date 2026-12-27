BEGIN;
CREATE TABLE evlab.assistant_jobs (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,created_by text NOT NULL,
 state text NOT NULL DEFAULT 'Queued' CHECK(state IN ('Queued','Running','Succeeded','Failed','Cancelled')),
 intent text NOT NULL CHECK(intent IN ('run-explanation','fleet-summary','recent-failures','sessions')),
 question text NOT NULL,run_id text,authority text NOT NULL DEFAULT '',acr text,
 evidence jsonb NOT NULL DEFAULT '[]',presentation jsonb NOT NULL DEFAULT '{}',answer jsonb,reason text,
 lease_owner text,lease_until timestamptz,created_at timestamptz NOT NULL DEFAULT now(),started_at timestamptz,finished_at timestamptz,
 expires_at timestamptz NOT NULL DEFAULT now()+INTERVAL '7 days',
 PRIMARY KEY(workspace_id,environment_id,id),FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE INDEX assistant_pending ON evlab.assistant_jobs(created_at) WHERE state IN ('Queued','Running');
COMMIT;
