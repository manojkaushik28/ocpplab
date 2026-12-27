BEGIN;
CREATE TABLE evlab.events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,workspace_id text NOT NULL,environment_id text NOT NULL,
 kind text NOT NULL,resource_id text NOT NULL,data jsonb NOT NULL,captured_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE INDEX events_scope_sequence ON evlab.events(workspace_id,environment_id,id);
CREATE FUNCTION evlab.capture_run_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR (NEW.state,NEW.cleanup,NEW.gate,NEW.cancel_requested,NEW.evidence_expired_at)
  IS DISTINCT FROM (OLD.state,OLD.cleanup,OLD.gate,OLD.cancel_requested,OLD.evidence_expired_at) THEN
  INSERT INTO evlab.events(workspace_id,environment_id,kind,resource_id,data)
  VALUES (NEW.workspace_id,NEW.environment_id,CASE WHEN TG_OP='INSERT' THEN 'run.created' ELSE 'run.changed' END,NEW.id,
   jsonb_build_object('runId',NEW.id,'state',NEW.state,'cleanup',NEW.cleanup,
    'gate',CASE WHEN NEW.evidence_expired_at IS NOT NULL OR NEW.finished_at<=now()-INTERVAL '7 days' THEN 'Blocked' ELSE NEW.gate END,
    'cancelRequested',NEW.cancel_requested,'evidenceExpired',NEW.evidence_expired_at IS NOT NULL));
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER run_events AFTER INSERT OR UPDATE ON evlab.runs FOR EACH ROW EXECUTE FUNCTION evlab.capture_run_event();
COMMIT;
