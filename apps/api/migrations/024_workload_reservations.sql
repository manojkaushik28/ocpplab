BEGIN;
CREATE TABLE evlab.run_reservations (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,station_id text NOT NULL,
 state text NOT NULL CHECK(state IN ('Queued','Executing','Released')),fence text,
 reserved_at timestamptz NOT NULL DEFAULT now(),execution_started_at timestamptz,execution_released_at timestamptz,
 online_reserved_at timestamptz,online_connected_at timestamptz,online_released_at timestamptz,reconcile_after timestamptz,
 quality text NOT NULL DEFAULT 'Observed' CHECK(quality IN ('Observed','Uncertain','Legacy')),
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,station_id) REFERENCES evlab.stations(workspace_id,environment_id,id)
);
CREATE INDEX reservation_online ON evlab.run_reservations(workspace_id) WHERE online_reserved_at IS NOT NULL AND online_released_at IS NULL;
CREATE TABLE evlab.capacity_peaks (
 workspace_id text PRIMARY KEY REFERENCES evlab.workspaces(id),executing integer NOT NULL DEFAULT 0,online integer NOT NULL DEFAULT 0
);
-- Historical execution dates are retained as Legacy; missing transport facts
-- are never inferred. Local upgrade requires no active application work.
INSERT INTO evlab.run_reservations(workspace_id,environment_id,run_id,station_id,state,fence,reserved_at,execution_started_at,execution_released_at,quality)
 SELECT workspace_id,environment_id,id,station_id,CASE WHEN state='Queued' THEN 'Queued' WHEN state='Running' THEN 'Executing' ELSE 'Released' END,
 fence,created_at,started_at,finished_at,'Legacy' FROM evlab.runs;

CREATE FUNCTION evlab.track_run_reservation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE occupied integer;
BEGIN
 IF NEW.state='Running' AND (TG_OP='INSERT' OR OLD.state IS DISTINCT FROM 'Running') THEN
  PERFORM 1 FROM evlab.workspaces WHERE id=NEW.workspace_id FOR UPDATE;
  SELECT count(*) INTO occupied FROM evlab.run_reservations WHERE workspace_id=NEW.workspace_id AND state='Executing';
  IF occupied>=2 THEN RAISE EXCEPTION 'Executing capacity exhausted' USING ERRCODE='23514'; END IF;
  INSERT INTO evlab.capacity_peaks(workspace_id,executing) VALUES(NEW.workspace_id,occupied+1)
    ON CONFLICT(workspace_id) DO UPDATE SET executing=greatest(evlab.capacity_peaks.executing,EXCLUDED.executing);
 END IF;
 IF TG_OP='INSERT' THEN
  INSERT INTO evlab.run_reservations(workspace_id,environment_id,run_id,station_id,state,fence,reserved_at,execution_started_at,execution_released_at)
    VALUES(NEW.workspace_id,NEW.environment_id,NEW.id,NEW.station_id,
      CASE WHEN NEW.state='Queued' THEN 'Queued' WHEN NEW.state='Running' THEN 'Executing' ELSE 'Released' END,
      NEW.fence,NEW.created_at,NEW.started_at,NEW.finished_at);
 ELSIF NEW.state='Running' AND OLD.state IS DISTINCT FROM 'Running' THEN
  UPDATE evlab.run_reservations SET state='Executing',fence=NEW.fence,execution_started_at=clock_timestamp()
    WHERE workspace_id=NEW.workspace_id AND environment_id=NEW.environment_id AND run_id=NEW.id;
 ELSIF NEW.state NOT IN ('Queued','Running') AND OLD.state IN ('Queued','Running') THEN
  UPDATE evlab.run_reservations SET state='Released',execution_released_at=coalesce(execution_released_at,clock_timestamp()),
    online_released_at=CASE WHEN NEW.cleanup='Complete' AND online_reserved_at IS NOT NULL THEN coalesce(online_released_at,clock_timestamp()) ELSE online_released_at END,
    reconcile_after=CASE WHEN NEW.cleanup='Uncertain' AND online_reserved_at IS NOT NULL AND online_released_at IS NULL THEN clock_timestamp()+INTERVAL '30 seconds' ELSE reconcile_after END,
    quality=CASE WHEN NEW.cleanup='Uncertain' THEN 'Uncertain' ELSE quality END
    WHERE workspace_id=NEW.workspace_id AND environment_id=NEW.environment_id AND run_id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER run_reservation AFTER INSERT OR UPDATE OF state ON evlab.runs
 FOR EACH ROW EXECUTE FUNCTION evlab.track_run_reservation();
COMMIT;
