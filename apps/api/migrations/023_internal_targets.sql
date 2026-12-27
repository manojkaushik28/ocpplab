BEGIN;
ALTER TABLE evlab.targets ADD COLUMN definition jsonb NOT NULL DEFAULT
 '{"runtime":"owned-loopback","protocol":"ocpp1.6","implementation":"local-reference@1","policy":"internal-r0@1"}'::jsonb;
CREATE FUNCTION evlab.immutable_target_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(OLD.workspace_id,OLD.environment_id,OLD.revision_id,OLD.name,OLD.kind,OLD.definition)
    IS DISTINCT FROM ROW(NEW.workspace_id,NEW.environment_id,NEW.revision_id,NEW.name,NEW.kind,NEW.definition) THEN
  RAISE EXCEPTION 'Target revisions are immutable' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_target BEFORE UPDATE ON evlab.targets
 FOR EACH ROW EXECUTE FUNCTION evlab.immutable_target_revision();
COMMIT;
