-- INACTIVE ORIGINAL PROPOSAL ONLY. No normal migration or automatic application.
-- Required after source/volume/results proposals for queued no-execution reads.
-- Contract: local-device201-result-namespace@1. No legacy row rewrite/backfill.
BEGIN;
CREATE FUNCTION evlab.device201_result_check_namespace_v1() RETURNS trigger LANGUAGE plpgsql AS $guard$
DECLARE admitted jsonb;
BEGIN
 SELECT r.snapshot INTO admitted FROM evlab.runs r
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) FOR SHARE OF r;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'DEVICE_RESULT_CHECK_PARENT_REQUIRED' USING ERRCODE='23503';
 END IF;
 IF admitted->>'profile'='local-ocpp201-device-controls@1' OR EXISTS(
  SELECT 1 FROM evlab.device201_run_metadata m
   WHERE(m.workspace_id,m.environment_id,m.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)) THEN
  RAISE EXCEPTION 'DEVICE_RESULT_LEGACY_CHECK_NAMESPACE' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$guard$;
CREATE TRIGGER device201_result_no_legacy_checks_v1 BEFORE INSERT OR UPDATE ON evlab.run_checks
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_result_check_namespace_v1();
REVOKE ALL ON FUNCTION evlab.device201_result_check_namespace_v1() FROM PUBLIC;
COMMIT;
