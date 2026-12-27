BEGIN;
CREATE TABLE evlab.schedules (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,name text NOT NULL,
 owner_id text NOT NULL REFERENCES evlab.users(id),station_id text NOT NULL,suite_revision_id text NOT NULL,
 credential_id text NOT NULL REFERENCES evlab.developer_credentials(id),credential_generation integer NOT NULL,
 interval_seconds integer NOT NULL CHECK(interval_seconds BETWEEN 60 AND 86400),seed integer NOT NULL,
 enabled boolean NOT NULL DEFAULT true,revision integer NOT NULL DEFAULT 1,next_at timestamptz NOT NULL,
 current_tick_at timestamptz,lease_until timestamptz,fence text,last_state text,last_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id,station_id) REFERENCES evlab.stations(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id,suite_revision_id) REFERENCES evlab.suites(workspace_id,environment_id,revision_id)
);
CREATE TABLE evlab.schedule_ticks (
 workspace_id text NOT NULL,environment_id text NOT NULL,schedule_id text NOT NULL,tick_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'Pending',run_id text,reason text,finished_at timestamptz,
 PRIMARY KEY(workspace_id,environment_id,schedule_id,tick_at),
 FOREIGN KEY(workspace_id,environment_id,schedule_id) REFERENCES evlab.schedules(workspace_id,environment_id,id)
);
COMMIT;
