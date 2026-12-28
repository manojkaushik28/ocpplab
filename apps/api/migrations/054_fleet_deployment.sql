BEGIN;
CREATE TABLE evlab.fleet_deployments (
  workspace_id text NOT NULL,
  environment_id text NOT NULL,
  id text NOT NULL,
  created_by text NOT NULL,
  authority text NOT NULL,
  acr text,
  membership_revision integer NOT NULL,
  plan jsonb NOT NULL,
  fingerprint text NOT NULL,
  state text NOT NULL CHECK (state IN ('Queued','Running','Paused','Stopped','Complete','Partial')),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (workspace_id,environment_id,id),
  FOREIGN KEY (workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE INDEX fleet_deployments_pending ON evlab.fleet_deployments(updated_at,id)
  WHERE state IN ('Queued','Running');

CREATE TABLE evlab.fleet_deployment_items (
  workspace_id text NOT NULL,
  environment_id text NOT NULL,
  deployment_id text NOT NULL,
  ordinal integer NOT NULL CHECK (ordinal BETWEEN 1 AND 10),
  identity text NOT NULL,
  state text NOT NULL CHECK (state IN ('Queued','Created','Failed','Stopped')),
  station_id text,
  error_code text,
  PRIMARY KEY (workspace_id,environment_id,deployment_id,ordinal),
  UNIQUE (workspace_id,environment_id,deployment_id,identity),
  FOREIGN KEY (workspace_id,environment_id,deployment_id)
    REFERENCES evlab.fleet_deployments(workspace_id,environment_id,id),
  FOREIGN KEY (workspace_id,environment_id,station_id)
    REFERENCES evlab.stations(workspace_id,environment_id,id) DEFERRABLE INITIALLY DEFERRED,
  CHECK ((state='Created')=(station_id IS NOT NULL)),
  CHECK ((state='Failed')=(error_code IS NOT NULL))
);
CREATE UNIQUE INDEX fleet_deployment_identity_reservation
  ON evlab.fleet_deployment_items(workspace_id,environment_id,identity)
  WHERE state='Queued';

-- Serialize ordinary station creation and deployment reservations on the
-- workspace row. The worker consumes its own reservation in the same transaction.
CREATE FUNCTION evlab.check_fleet_identity_reservation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM evlab.workspaces WHERE id=NEW.workspace_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM evlab.fleet_deployment_items
             WHERE workspace_id=NEW.workspace_id AND environment_id=NEW.environment_id
               AND identity=NEW.identity AND state='Queued') THEN
    RAISE EXCEPTION 'Station identity already reserved' USING ERRCODE='23505';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER fleet_identity_reservation BEFORE INSERT OR UPDATE OF identity
  ON evlab.stations FOR EACH ROW EXECUTE FUNCTION evlab.check_fleet_identity_reservation();
COMMIT;
