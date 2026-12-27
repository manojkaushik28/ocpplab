BEGIN;
-- Existing definitions and snapshots remain original; legacy has no invented state.
ALTER TABLE evlab.runs ADD COLUMN reference_state jsonb CHECK(reference_state IS NULL OR jsonb_typeof(reference_state)='object');
CREATE FUNCTION evlab.immutable_suite_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Suite and reference revisions are immutable; create another revision' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_suite BEFORE UPDATE ON evlab.suites FOR EACH ROW EXECUTE FUNCTION evlab.immutable_suite_revision();
COMMIT;
