BEGIN;
ALTER TABLE evlab.models ADD COLUMN model_id text;
ALTER TABLE evlab.models ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE evlab.models ADD COLUMN kind text NOT NULL DEFAULT 'AC' CHECK(kind IN ('AC','DC','Custom'));
ALTER TABLE evlab.models ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
UPDATE evlab.models SET model_id=split_part(revision_id,'@',1);
ALTER TABLE evlab.models ALTER COLUMN model_id SET NOT NULL;
CREATE UNIQUE INDEX model_revision_number ON evlab.models(workspace_id,environment_id,model_id,revision);
CREATE TABLE evlab.sites (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,name text NOT NULL,
 latitude double precision,longitude double precision,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id),
 CHECK(latitude BETWEEN -90 AND 90),CHECK(longitude BETWEEN -180 AND 180),
 CHECK((latitude IS NULL)=(longitude IS NULL))
);
ALTER TABLE evlab.stations ADD COLUMN site_id text;
ALTER TABLE evlab.stations ADD COLUMN tags jsonb NOT NULL DEFAULT '[]';
ALTER TABLE evlab.stations ADD COLUMN archived_at timestamptz;
ALTER TABLE evlab.stations ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE evlab.stations ADD FOREIGN KEY(workspace_id,environment_id,site_id) REFERENCES evlab.sites(workspace_id,environment_id,id);
ALTER TABLE evlab.suites ADD COLUMN series_id text;
ALTER TABLE evlab.suites ADD COLUMN revision integer NOT NULL DEFAULT 1;
ALTER TABLE evlab.suites ADD COLUMN parent_revision_id text;
UPDATE evlab.suites SET series_id=split_part(revision_id,'@',1);
ALTER TABLE evlab.suites ALTER COLUMN series_id SET NOT NULL;
ALTER TABLE evlab.suites ALTER COLUMN series_id SET DEFAULT '';
CREATE UNIQUE INDEX suite_revision_number ON evlab.suites(workspace_id,environment_id,series_id,revision) WHERE series_id<>'';
COMMIT;
