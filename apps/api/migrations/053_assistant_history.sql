BEGIN;
CREATE TABLE evlab.assistant_conversations (
 workspace_id text NOT NULL, environment_id text NOT NULL, owner_id text NOT NULL, id text NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0), policy_revision text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL, deleted_at timestamptz,
 PRIMARY KEY(workspace_id,environment_id,owner_id,id),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE TABLE evlab.assistant_call_budgets (
 workspace_id text NOT NULL, environment_id text NOT NULL, owner_id text NOT NULL, policy_revision text NOT NULL,
 period_start timestamptz NOT NULL, period_end timestamptz NOT NULL, call_limit bigint NOT NULL CHECK(call_limit>0),
 reserved bigint NOT NULL DEFAULT 0 CHECK(reserved>=0), spent bigint NOT NULL DEFAULT 0 CHECK(spent>=0),
 PRIMARY KEY(workspace_id,environment_id,owner_id,policy_revision),
 UNIQUE(workspace_id,environment_id,owner_id,period_start),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id),
 CHECK(period_end>period_start), CHECK(reserved+spent<=call_limit)
);
ALTER TABLE evlab.assistant_jobs ADD COLUMN budget_policy_revision text;
ALTER TABLE evlab.assistant_jobs ADD FOREIGN KEY(workspace_id,environment_id,created_by,budget_policy_revision) REFERENCES evlab.assistant_call_budgets(workspace_id,environment_id,owner_id,policy_revision);
CREATE TABLE evlab.assistant_conversation_turns (
 workspace_id text NOT NULL, environment_id text NOT NULL, owner_id text NOT NULL, conversation_id text NOT NULL,
 id text NOT NULL, ordinal integer NOT NULL CHECK(ordinal>0),
 state text NOT NULL DEFAULT 'Draft' CHECK(state IN ('Draft','Queued','Running','Complete','Failed','Cancelled','Incomplete')),
 question text NOT NULL, intent text NOT NULL CHECK(intent IN ('run-explanation','fleet-summary','recent-failures','sessions')), run_id text,
 job_id text, policy_revision text, budget_state text NOT NULL DEFAULT 'None' CHECK(budget_state IN ('None','Reserved','Spent','Released','Uncertain')),
 reason text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,owner_id,conversation_id,id),
 UNIQUE(workspace_id,environment_id,owner_id,conversation_id,ordinal),
 UNIQUE(workspace_id,environment_id,job_id),
 FOREIGN KEY(workspace_id,environment_id,owner_id,conversation_id) REFERENCES evlab.assistant_conversations(workspace_id,environment_id,owner_id,id),
 FOREIGN KEY(workspace_id,environment_id,job_id) REFERENCES evlab.assistant_jobs(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id,owner_id,policy_revision) REFERENCES evlab.assistant_call_budgets(workspace_id,environment_id,owner_id,policy_revision)
);
CREATE TABLE evlab.assistant_history_requests (
 workspace_id text NOT NULL, environment_id text NOT NULL, owner_id text NOT NULL, operation text NOT NULL, key text NOT NULL,
 fingerprint text NOT NULL, resource_id text NOT NULL, turn_id text,
 PRIMARY KEY(workspace_id,environment_id,owner_id,operation,key),
 FOREIGN KEY(workspace_id,environment_id,owner_id,resource_id) REFERENCES evlab.assistant_conversations(workspace_id,environment_id,owner_id,id)
);
CREATE INDEX assistant_conversation_recent ON evlab.assistant_conversations(workspace_id,environment_id,owner_id,updated_at DESC,id) WHERE deleted_at IS NULL;
COMMIT;
