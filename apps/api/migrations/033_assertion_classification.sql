BEGIN;
-- Additive metadata: legacy values remain NULL and original rows are untouched.
ALTER TABLE evlab.frames ADD COLUMN authored_step integer CHECK(authored_step BETWEEN 1 AND 32);
ALTER TABLE evlab.run_checks ADD COLUMN check_id text;
ALTER TABLE evlab.run_checks ADD COLUMN step_index integer;
ALTER TABLE evlab.run_checks ADD COLUMN required boolean;
ALTER TABLE evlab.run_checks ADD COLUMN result_status text;
ALTER TABLE evlab.run_checks ADD COLUMN result_reason text;
ALTER TABLE evlab.run_checks ADD CONSTRAINT assertion_metadata_shape CHECK (
 (check_id IS NULL AND step_index IS NULL AND required IS NULL AND result_status IS NULL AND result_reason IS NULL) OR
 coalesce(check_id='step-'||step_index::text AND step_index BETWEEN 1 AND 32 AND required=true
   AND result_status IN ('Passed','Failed','Inconclusive') AND passed=(result_status='Passed')
   AND ((result_status='Passed' AND result_reason IS NULL)
    OR (result_status='Failed' AND result_reason='ASSERTION_MISMATCH')
    OR (result_status='Inconclusive' AND result_reason='ASSERTION_EVIDENCE_UNAVAILABLE')),false)
);
CREATE UNIQUE INDEX assertion_check_identity ON evlab.run_checks(workspace_id,environment_id,run_id,check_id) WHERE check_id IS NOT NULL;
CREATE FUNCTION evlab.assertion_plan(snapshot jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN jsonb_typeof(snapshot#>'{suiteExecution,assertionManifest,checks}')='array' THEN
  CASE WHEN jsonb_array_length(snapshot#>'{suiteExecution,assertionManifest,checks}') BETWEEN 1 AND 32
   THEN snapshot#>'{suiteExecution,assertionManifest,checks}' ELSE '[]'::jsonb END ELSE '[]'::jsonb END;
$$;
CREATE VIEW evlab.run_assertion_integrity AS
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
 (r.snapshot->>'engineRevision'='local-native-runner@10' OR r.snapshot#>'{suiteExecution,assertionManifest}' IS NOT NULL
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
-- Preserve the exact previous capture policy as the wire-only layer.
ALTER VIEW evlab.run_evidence_integrity RENAME TO run_capture_integrity;
CREATE VIEW evlab.run_evidence_integrity AS
SELECT wire.workspace_id,wire.environment_id,wire.id,wire.frame_count,wire.check_count,
 CASE WHEN wire.status IN ('Pending','Expired') THEN wire.status
  WHEN checks.status='Legacy' THEN wire.status
  WHEN checks.status='Skipped' AND r.state='Skipped' AND wire.frame_count=0 AND wire.check_count=0 THEN 'NotApplicable'
  WHEN checks.status='Complete' THEN wire.status ELSE 'Incomplete' END AS status
FROM evlab.run_capture_integrity wire JOIN evlab.run_assertion_integrity checks USING(workspace_id,environment_id,id)
 JOIN evlab.runs r USING(workspace_id,environment_id,id);
COMMIT;
