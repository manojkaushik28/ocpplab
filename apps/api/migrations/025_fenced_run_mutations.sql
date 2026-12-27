BEGIN;
CREATE FUNCTION evlab.active_run_fence(w text,e text,r text,f text,allow_cancel boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE job evlab.runs%ROWTYPE;
BEGIN
 -- Consistent lock order: run -> reservation/station/evidence -> event head.
 -- clock_timestamp() is evaluated AFTER the lock, never at statement start.
 SELECT * INTO job FROM evlab.runs WHERE workspace_id=w AND environment_id=e AND id=r FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN coalesce(job.state='Running' AND job.fence=f AND job.lease_until>clock_timestamp() AND (allow_cancel OR NOT job.cancel_requested),false);
END $$;
COMMIT;
