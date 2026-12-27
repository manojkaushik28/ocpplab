BEGIN;
ALTER TABLE evlab.events ADD COLUMN run_sequence bigint;
WITH numbered AS (
 SELECT id,row_number() OVER(PARTITION BY workspace_id,environment_id,resource_id ORDER BY id) AS n
 FROM evlab.events
)
UPDATE evlab.events e SET run_sequence=n.n FROM numbered n WHERE n.id=e.id;
ALTER TABLE evlab.events ALTER COLUMN run_sequence SET NOT NULL;
CREATE UNIQUE INDEX events_run_sequence ON evlab.events(workspace_id,environment_id,resource_id,run_sequence);
CREATE TABLE evlab.event_heads (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 last_sequence bigint NOT NULL DEFAULT 0,pruned_through bigint NOT NULL DEFAULT 0,
 last_event_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
INSERT INTO evlab.event_heads(workspace_id,environment_id,run_id,last_sequence,last_event_at)
 SELECT workspace_id,environment_id,resource_id,max(run_sequence),max(captured_at)
 FROM evlab.events GROUP BY workspace_id,environment_id,resource_id;

CREATE OR REPLACE FUNCTION evlab.capture_run_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE next_sequence bigint;
BEGIN
 IF TG_OP='INSERT' OR (NEW.state,NEW.cleanup,NEW.gate,NEW.cancel_requested,NEW.evidence_expired_at)
  IS DISTINCT FROM (OLD.state,OLD.cleanup,OLD.gate,OLD.cancel_requested,OLD.evidence_expired_at) THEN
  INSERT INTO evlab.event_heads(workspace_id,environment_id,run_id) VALUES(NEW.workspace_id,NEW.environment_id,NEW.id)
   ON CONFLICT DO NOTHING;
  -- Updates of one run already hold its row lock. A per-run head preserves
  -- commit order without imposing a false cross-run global ordering promise.
  UPDATE evlab.event_heads SET last_sequence=last_sequence+1,last_event_at=now()
   WHERE workspace_id=NEW.workspace_id AND environment_id=NEW.environment_id AND run_id=NEW.id
   RETURNING last_sequence INTO next_sequence;
  INSERT INTO evlab.events(workspace_id,environment_id,kind,resource_id,run_sequence,data)
  VALUES(NEW.workspace_id,NEW.environment_id,CASE WHEN TG_OP='INSERT' THEN 'run.created' ELSE 'run.changed' END,NEW.id,next_sequence,
   jsonb_build_object('runId',NEW.id,'state',NEW.state,'cleanup',NEW.cleanup,
    'gate',CASE WHEN NEW.evidence_expired_at IS NOT NULL OR NEW.finished_at<=now()-INTERVAL '7 days' THEN 'Blocked' ELSE NEW.gate END,
    'cancelRequested',NEW.cancel_requested,'evidenceExpired',NEW.evidence_expired_at IS NOT NULL));
 END IF;
 RETURN NEW;
END;
$$;
CREATE FUNCTION evlab.record_event_prune() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE evlab.event_heads SET pruned_through=greatest(pruned_through,OLD.run_sequence)
  WHERE workspace_id=OLD.workspace_id AND environment_id=OLD.environment_id AND run_id=OLD.resource_id;
 RETURN OLD;
END;
$$;
CREATE TRIGGER event_prune AFTER DELETE ON evlab.events FOR EACH ROW EXECUTE FUNCTION evlab.record_event_prune();
CREATE TABLE evlab.event_cursors (
 id text PRIMARY KEY,workspace_id text NOT NULL,environment_id text NOT NULL,principal text NOT NULL,
 authority text NOT NULL,run_id text NOT NULL,positions jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL DEFAULT now()+INTERVAL '1 hour',
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id)
);
CREATE INDEX event_cursor_owner ON evlab.event_cursors(workspace_id,environment_id,principal,created_at);
COMMIT;
