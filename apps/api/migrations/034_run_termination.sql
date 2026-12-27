BEGIN;
ALTER TABLE evlab.runs ADD COLUMN execution_phase text CHECK(execution_phase IN ('Executing','Cleanup','Finished'));
ALTER TABLE evlab.runs ADD COLUMN termination_state text CHECK(termination_state IN ('Failed','TimedOut','Cancelled','InfrastructureError'));
ALTER TABLE evlab.runs ADD COLUMN termination_reason text;
ALTER TABLE evlab.runs ADD COLUMN termination_recorded_at timestamptz;
ALTER TABLE evlab.runs ADD COLUMN cleanup_started_at timestamptz;
ALTER TABLE evlab.runs ADD COLUMN cleanup_deadline timestamptz;
ALTER TABLE evlab.runs ADD COLUMN cleanup_finished_at timestamptz;
ALTER TABLE evlab.runs ADD COLUMN cleanup_reason text;
ALTER TABLE evlab.runs ADD COLUMN recovery_reason text;
ALTER TABLE evlab.runs ADD CONSTRAINT run_termination_shape CHECK (
 (termination_state IS NULL AND termination_reason IS NULL AND termination_recorded_at IS NULL) OR
 (termination_state IS NOT NULL AND termination_reason IS NOT NULL AND length(termination_reason) BETWEEN 1 AND 80 AND termination_recorded_at IS NOT NULL));
ALTER TABLE evlab.runs ADD CONSTRAINT run_cleanup_budget CHECK (
 (cleanup_started_at IS NULL AND cleanup_deadline IS NULL) OR
 (cleanup_started_at IS NOT NULL AND cleanup_deadline IS NOT NULL AND cleanup_deadline=cleanup_started_at+INTERVAL '30 seconds'));
CREATE FUNCTION evlab.preserve_run_termination() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.termination_state IS NOT NULL AND
  (NEW.termination_state,NEW.termination_reason,NEW.termination_recorded_at) IS DISTINCT FROM
  (OLD.termination_state,OLD.termination_reason,OLD.termination_recorded_at) THEN
  RAISE EXCEPTION 'Recorded termination intent is immutable';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER preserve_run_termination BEFORE UPDATE OF termination_state,termination_reason,termination_recorded_at ON evlab.runs
 FOR EACH ROW EXECUTE FUNCTION evlab.preserve_run_termination();
CREATE OR REPLACE FUNCTION evlab.active_run_fence(w text,e text,r text,f text,allow_cancel boolean DEFAULT false) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE job evlab.runs%ROWTYPE;
BEGIN
 SELECT * INTO job FROM evlab.runs WHERE workspace_id=w AND environment_id=e AND id=r FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN coalesce(job.state='Running' AND job.fence=f AND job.lease_until>clock_timestamp()
  AND (allow_cancel OR (NOT job.cancel_requested AND job.termination_state IS NULL AND job.execution_phase IS DISTINCT FROM 'Cleanup')),false);
END $$;

CREATE OR REPLACE VIEW evlab.run_assertion_integrity AS
SELECT r.workspace_id,r.environment_id,r.id,
 p.plan_count AS required_count,c.recorded_count,p.missing_count,c.nonpassing_count,c.unexpected_count,c.inconclusive_count,c.unproven_count,
 CASE
  WHEN r.evidence_expired_at IS NOT NULL OR r.finished_at<=now()-INTERVAL '7 days' THEN 'Expired'
  WHEN NOT policy.expected THEN 'Legacy'
  WHEN NOT policy.valid OR p.plan_count=0 OR p.invalid_plan_count>0 THEN 'Incomplete'
  WHEN r.snapshot#>'{suiteExecution,assertionManifest,selected}'='false'::jsonb THEN 'Skipped'
  WHEN r.state IN ('Queued','Running') THEN 'Pending'
  WHEN p.missing_count<>0 OR c.nonpassing_count<>0 OR c.unproven_count<>0 OR c.unexpected_count<>0 OR c.recorded_count<>p.plan_count THEN 'Incomplete'
  ELSE 'Complete' END AS status
FROM evlab.runs r
CROSS JOIN LATERAL (SELECT
 (r.snapshot->>'engineRevision' IN ('local-native-runner@10','local-native-runner@11') OR r.snapshot#>'{suiteExecution,assertionManifest}' IS NOT NULL
  OR EXISTS(SELECT 1 FROM evlab.run_checks x WHERE (x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id) AND x.result_status IS NOT NULL)) IS TRUE AS expected,
 (r.snapshot#>>'{suiteExecution,assertionManifest,revision}'='local-assertion-policy@1'
  AND jsonb_typeof(r.snapshot#>'{suiteExecution,assertionManifest,selected}')='boolean') IS TRUE AS valid
) policy
CROSS JOIN LATERAL (SELECT count(*)::integer AS plan_count,
 count(*) FILTER(WHERE
  (plan->>'id' IS NULL OR plan->>'id' !~ '^step-([1-9]|[12][0-9]|3[0-2])$'
   OR plan->>'id'<>'step-'||(plan->>'stepIndex') OR plan->>'title' IS NULL OR NOT (plan ? 'expected')
   OR plan->'required' IS DISTINCT FROM 'true'::jsonb OR plan->>'evidenceStep' IS NULL OR plan->>'evidenceStep' !~ '^([1-9]|[12][0-9]|3[0-2])$'
   OR (SELECT count(*) FROM jsonb_array_elements(evlab.assertion_plan(r.snapshot)) q WHERE q->>'id'=plan->>'id')<>1))::integer AS invalid_plan_count,
 count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM evlab.run_checks x
  WHERE (x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id)
   AND x.check_id=plan->>'id' AND x.step_index::text=plan->>'stepIndex' AND x.required=true))::integer AS missing_count
 FROM jsonb_array_elements(evlab.assertion_plan(r.snapshot)) plan
) p
CROSS JOIN LATERAL (SELECT count(*)::integer AS recorded_count,
 count(*) FILTER(WHERE x.result_status IS DISTINCT FROM 'Passed' OR NOT x.passed)::integer AS nonpassing_count,
 count(*) FILTER(WHERE NOT EXISTS(
  SELECT 1 FROM evlab.frames f,jsonb_array_elements(evlab.assertion_plan(r.snapshot)) plan
  WHERE (f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id) AND f.sequence=x.frame_sequence AND f.schema_valid
   AND x.check_id=plan->>'id' AND f.authored_step::text=plan->>'evidenceStep'))::integer AS unproven_count,
 count(*) FILTER(WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(evlab.assertion_plan(r.snapshot)) plan
   WHERE x.check_id=plan->>'id' AND x.step_index::text=plan->>'stepIndex' AND x.required=true
    AND x.title=plan->>'title' AND x.expected=plan->'expected' AND x.result_status IS NOT NULL))::integer AS unexpected_count,
 count(*) FILTER(WHERE x.result_status='Inconclusive')::integer AS inconclusive_count
 FROM evlab.run_checks x WHERE (x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id)
) c;

CREATE OR REPLACE FUNCTION evlab.capture_run_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p jsonb;
BEGIN
 p=jsonb_build_object('runId',NEW.id,'state',NEW.state,'cleanup',NEW.cleanup,
  'gate',CASE WHEN NEW.evidence_expired_at IS NOT NULL OR NEW.finished_at<=now()-INTERVAL '7 days' THEN 'Blocked' ELSE NEW.gate END,
  'terminationState',NEW.termination_state,'terminationReason',NEW.termination_reason,'terminationRecordedAt',NEW.termination_recorded_at,
  'executionPhase',NEW.execution_phase,'cleanupStartedAt',NEW.cleanup_started_at,'cleanupDeadline',NEW.cleanup_deadline,'cleanupFinishedAt',NEW.cleanup_finished_at,'cleanupReason',NEW.cleanup_reason,'recoveryReason',NEW.recovery_reason,
  'cancelRequested',NEW.cancel_requested,'evidenceExpired',NEW.evidence_expired_at IS NOT NULL);
 IF TG_OP='INSERT' THEN
  PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,'run.queued',p);
 ELSE
  IF NEW.cancel_requested AND NOT OLD.cancel_requested THEN
   PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,'run.cancelling',p);
  END IF;
  IF NEW.execution_phase='Cleanup' AND OLD.execution_phase IS DISTINCT FROM 'Cleanup' THEN
   PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.id,'run.changed',p);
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
COMMIT;
