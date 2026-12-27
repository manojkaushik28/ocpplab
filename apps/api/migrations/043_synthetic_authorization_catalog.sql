BEGIN;
CREATE TABLE evlab.authorization_catalogs (
 workspace_id text NOT NULL,environment_id text NOT NULL,revision_id text NOT NULL,family_id text NOT NULL,
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 10000),parent_revision_id text,
 definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'),created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,environment_id,revision_id),UNIQUE(workspace_id,environment_id,family_id,revision),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id),
 FOREIGN KEY(workspace_id,environment_id,parent_revision_id) REFERENCES evlab.authorization_catalogs(workspace_id,environment_id,revision_id)
);
CREATE FUNCTION evlab.immutable_authorization_catalog() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Authorization revisions are immutable; save another revision' USING ERRCODE='23514';END $$;
CREATE TRIGGER immutable_authorization_catalog BEFORE UPDATE OR DELETE ON evlab.authorization_catalogs FOR EACH ROW EXECUTE FUNCTION evlab.immutable_authorization_catalog();
CREATE TABLE evlab.authorization_run_bindings (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,catalog_revision_id text NOT NULL,seal jsonb NOT NULL,
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,catalog_revision_id) REFERENCES evlab.authorization_catalogs(workspace_id,environment_id,revision_id)
);
CREATE TRIGGER immutable_authorization_binding BEFORE UPDATE ON evlab.authorization_run_bindings FOR EACH ROW EXECUTE FUNCTION evlab.immutable_authorization_catalog();
CREATE TABLE evlab.authorization_fixture_operations (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,step_index integer NOT NULL CHECK(step_index BETWEEN 1 AND 32),
 kind text NOT NULL CHECK(kind='test-cache-reset'),revision integer NOT NULL CHECK(revision BETWEEN 1 AND 32),
 before_count integer NOT NULL CHECK(before_count BETWEEN 0 AND 64),after_count integer NOT NULL CHECK(after_count=0),
 logical_at timestamptz NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint ~ '^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_index),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE
);
CREATE FUNCTION evlab.immutable_authorization_observation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Recorded authorization fixture observations are immutable' USING ERRCODE='23514';END $$;
CREATE TRIGGER immutable_authorization_observation BEFORE UPDATE ON evlab.authorization_fixture_operations FOR EACH ROW EXECUTE FUNCTION evlab.immutable_authorization_observation();
-- Keep all existing wire/assertion/case qualification. Add only fixture-control
-- completeness for new explicitly selected authorization runs.
ALTER VIEW evlab.run_evidence_integrity RENAME TO run_pre_authorization_integrity;
CREATE VIEW evlab.run_evidence_integrity AS
SELECT wire.workspace_id,wire.environment_id,wire.id,wire.frame_count,wire.check_count,
 CASE WHEN wire.status IN ('Pending','Expired') THEN wire.status
 WHEN r.snapshot->'testIdentityFixture' IS NULL AND b.run_id IS NULL AND counts.planned=0 AND counts.actual=0 THEN wire.status
 WHEN r.snapshot->'testIdentityFixture'=b.seal AND b.catalog_revision_id=r.snapshot#>>'{testIdentityFixture,catalogRevisionId}' AND a.definition=r.snapshot#>'{testIdentityFixture,definition}' AND counts.planned=counts.actual AND counts.matched=counts.actual THEN wire.status
 ELSE 'Incomplete' END AS status
FROM evlab.run_pre_authorization_integrity wire JOIN evlab.runs r USING(workspace_id,environment_id,id)
LEFT JOIN evlab.authorization_run_bindings b ON(b.workspace_id,b.environment_id,b.run_id)=(r.workspace_id,r.environment_id,r.id)
LEFT JOIN evlab.authorization_catalogs a ON(a.workspace_id,a.environment_id,a.revision_id)=(b.workspace_id,b.environment_id,b.catalog_revision_id)
CROSS JOIN LATERAL (SELECT
 (SELECT count(*) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.snapshot#>'{suiteExecution,definition,steps}')='array' THEN r.snapshot#>'{suiteExecution,definition,steps}' ELSE '[]'::jsonb END) step WHERE step->>'kind'='test-cache-reset' AND r.snapshot#>'{suiteExecution,assertionManifest,selected}' IS DISTINCT FROM 'false'::jsonb) AS planned,
 (SELECT count(*) FROM evlab.authorization_fixture_operations o WHERE(o.workspace_id,o.environment_id,o.run_id)=(r.workspace_id,r.environment_id,r.id)) AS actual,
 (SELECT count(*) FROM evlab.authorization_fixture_operations o WHERE(o.workspace_id,o.environment_id,o.run_id)=(r.workspace_id,r.environment_id,r.id)
 AND r.snapshot#>>ARRAY['suiteExecution','definition','steps',(o.step_index-1)::text,'kind']='test-cache-reset'
 AND o.source_fingerprint=r.snapshot#>>'{testIdentityFixture,fingerprint}') AS matched) counts;
COMMIT;
