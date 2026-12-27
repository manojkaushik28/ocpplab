BEGIN;
CREATE FUNCTION evlab.immutable_test_tariff_resource() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Original test tariff resources are immutable; save a new revision or availability event' USING ERRCODE='23514';END $$;
CREATE TABLE evlab.test_tariffs (
 workspace_id text NOT NULL,environment_id text NOT NULL,revision_id text NOT NULL,family_id text NOT NULL,
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 10000),parent_revision_id text,
 definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'),created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,revision_id),UNIQUE(workspace_id,environment_id,family_id,revision),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id),
 FOREIGN KEY(workspace_id,environment_id,parent_revision_id) REFERENCES evlab.test_tariffs(workspace_id,environment_id,revision_id)
);
CREATE TRIGGER immutable_test_tariff BEFORE UPDATE OR DELETE ON evlab.test_tariffs FOR EACH ROW EXECUTE FUNCTION evlab.immutable_test_tariff_resource();
CREATE TABLE evlab.test_tariff_retirements (
 workspace_id text NOT NULL,environment_id text NOT NULL,revision_id text NOT NULL,created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,revision_id),FOREIGN KEY(workspace_id,environment_id,revision_id) REFERENCES evlab.test_tariffs(workspace_id,environment_id,revision_id)
);
CREATE TRIGGER immutable_test_tariff_retirement BEFORE UPDATE OR DELETE ON evlab.test_tariff_retirements FOR EACH ROW EXECUTE FUNCTION evlab.immutable_test_tariff_resource();
CREATE TABLE evlab.test_tariff_associations (
 workspace_id text NOT NULL,environment_id text NOT NULL,revision_id text NOT NULL,family_id text NOT NULL,
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 10000),parent_revision_id text,
 station_id text NOT NULL,station_revision integer NOT NULL CHECK(station_revision>0),tariff_revision_id text NOT NULL,
 evse_id integer NOT NULL CHECK(evse_id=1),connector_id integer NOT NULL CHECK(connector_id=1),
 valid_from timestamptz NOT NULL,valid_until timestamptz CHECK(valid_until IS NULL OR valid_until>valid_from),
 definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'),binding jsonb NOT NULL CHECK(jsonb_typeof(binding)='object'),
 created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,revision_id),UNIQUE(workspace_id,environment_id,family_id,revision),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id),
 FOREIGN KEY(workspace_id,environment_id,parent_revision_id) REFERENCES evlab.test_tariff_associations(workspace_id,environment_id,revision_id),
 FOREIGN KEY(workspace_id,environment_id,station_id) REFERENCES evlab.stations(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id,tariff_revision_id) REFERENCES evlab.test_tariffs(workspace_id,environment_id,revision_id)
);
CREATE TRIGGER immutable_test_tariff_association BEFORE UPDATE OR DELETE ON evlab.test_tariff_associations FOR EACH ROW EXECUTE FUNCTION evlab.immutable_test_tariff_resource();
CREATE TABLE evlab.test_tariff_association_retirements (
 workspace_id text NOT NULL,environment_id text NOT NULL,revision_id text NOT NULL,created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,revision_id),FOREIGN KEY(workspace_id,environment_id,revision_id) REFERENCES evlab.test_tariff_associations(workspace_id,environment_id,revision_id)
);
CREATE TRIGGER immutable_test_association_retirement BEFORE UPDATE OR DELETE ON evlab.test_tariff_association_retirements FOR EACH ROW EXECUTE FUNCTION evlab.immutable_test_tariff_resource();
CREATE TABLE evlab.test_session_cost_estimates (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,run_id text NOT NULL,start_sequence bigint NOT NULL CHECK(start_sequence>0),
 association_revision_id text NOT NULL,evidence_fingerprint text NOT NULL CHECK(evidence_fingerprint ~ '^[a-f0-9]{64}$'),
 created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,association_revision_id) REFERENCES evlab.test_tariff_associations(workspace_id,environment_id,revision_id)
);
CREATE TRIGGER immutable_test_cost_estimate BEFORE UPDATE ON evlab.test_session_cost_estimates FOR EACH ROW EXECUTE FUNCTION evlab.immutable_test_tariff_resource();
CREATE INDEX test_cost_session ON evlab.test_session_cost_estimates(workspace_id,environment_id,run_id,start_sequence,created_at DESC);
CREATE TABLE evlab.test_session_cost_payloads (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,observation jsonb NOT NULL CHECK(jsonb_typeof(observation)='object'),
 PRIMARY KEY(workspace_id,environment_id,id),FOREIGN KEY(workspace_id,environment_id,id) REFERENCES evlab.test_session_cost_estimates(workspace_id,environment_id,id) ON DELETE CASCADE
);
-- Retention deletes private payloads while keeping permitted estimate metadata.
CREATE TRIGGER immutable_test_cost_payload BEFORE UPDATE ON evlab.test_session_cost_payloads FOR EACH ROW EXECUTE FUNCTION evlab.immutable_test_tariff_resource();
COMMIT;
