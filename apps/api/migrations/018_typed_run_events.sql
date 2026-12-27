BEGIN;
CREATE FUNCTION evlab.append_run_event(w text,e text,r text,k text,p jsonb) RETURNS void LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
 INSERT INTO evlab.event_heads(workspace_id,environment_id,run_id) VALUES(w,e,r) ON CONFLICT DO NOTHING;
 UPDATE evlab.event_heads SET last_sequence=last_sequence+1,last_event_at=now()
  WHERE workspace_id=w AND environment_id=e AND run_id=r RETURNING last_sequence INTO n;
 INSERT INTO evlab.events(workspace_id,environment_id,resource_id,kind,run_sequence,data) VALUES(w,e,r,k,n,p);
END;
$$;

CREATE OR REPLACE FUNCTION evlab.capture_run_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p jsonb;
BEGIN
 p=jsonb_build_object('runId',NEW.id,'state',NEW.state,'cleanup',NEW.cleanup,
  'gate',CASE WHEN NEW.evidence_expired_at IS NOT NULL OR NEW.finished_at<=now()-INTERVAL '7 days' THEN 'Blocked' ELSE NEW.gate END,
  'cancelRequested',NEW.cancel_requested,'evidenceExpired',NEW.evidence_expired_at IS NOT NULL);
 IF TG_OP='INSERT' THEN
  PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,'run.queued',p);
 ELSE
  IF NEW.cancel_requested AND NOT OLD.cancel_requested THEN
   PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,'run.cancelling',p);
  END IF;
  IF NEW.state IS DISTINCT FROM OLD.state THEN
   PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,
    CASE WHEN NEW.state='Running' THEN 'run.started' ELSE 'run.finished' END,p);
  END IF;
  IF NEW.cleanup IS DISTINCT FROM OLD.cleanup AND NEW.cleanup<>'Pending' THEN
   PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,'cleanup.finished',p);
  END IF;
  IF NEW.evidence_expired_at IS DISTINCT FROM OLD.evidence_expired_at THEN
   PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,'evidence.gap',p);
  ELSIF NEW.gate IS DISTINCT FROM OLD.gate AND NEW.state IS NOT DISTINCT FROM OLD.state THEN
   PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,'run.changed',p);
  END IF;
 END IF;
 RETURN NEW;
END;
$$;
CREATE FUNCTION evlab.capture_frame_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 -- Only metadata crosses into the event feed; no wire payload or identifier.
 PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.run_id,'frame.captured',
  jsonb_build_object('runId',NEW.run_id,'state',(SELECT state FROM evlab.runs WHERE workspace_id=NEW.workspace_id AND environment_id=NEW.environment_id AND id=NEW.run_id),'frameSequence',NEW.sequence::text,'epoch',NEW.epoch,
    'action',NEW.action,'direction',NEW.direction,'schemaValid',NEW.schema_valid));
 RETURN NEW;
END;
$$;
CREATE TRIGGER frame_events AFTER INSERT ON evlab.frames FOR EACH ROW EXECUTE FUNCTION evlab.capture_frame_event();
CREATE FUNCTION evlab.capture_check_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.run_id,'case.finished',
  jsonb_build_object('runId',NEW.run_id,'state',(SELECT state FROM evlab.runs WHERE workspace_id=NEW.workspace_id AND environment_id=NEW.environment_id AND id=NEW.run_id),'ordinal',NEW.ordinal,'passed',NEW.passed,'frameSequence',NEW.frame_sequence::text));
 RETURN NEW;
END;
$$;
CREATE TRIGGER check_events AFTER INSERT ON evlab.run_checks FOR EACH ROW EXECUTE FUNCTION evlab.capture_check_event();
COMMIT;
