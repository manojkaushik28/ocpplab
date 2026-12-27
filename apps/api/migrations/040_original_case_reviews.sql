BEGIN;
CREATE TABLE evlab.case_review_events (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 check_id text NOT NULL CHECK(check_id='capture-continuity'),revision integer NOT NULL CHECK(revision BETWEEN 1 AND 128),
 id text NOT NULL UNIQUE,decision text NOT NULL CHECK(decision IN ('Confirmed','Inconclusive','Withdrawn')),
 reviewer_id text NOT NULL REFERENCES evlab.users(id),reviewer_membership_revision integer NOT NULL,
 reason text CHECK(length(reason) BETWEEN 4 AND 1000),evidence_sequences jsonb,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,check_id,revision),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id),
 CHECK(evidence_sequences IS NULL OR jsonb_typeof(evidence_sequences)='array' AND jsonb_array_length(evidence_sequences)<=32)
);
CREATE FUNCTION evlab.immutable_case_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.reason IS NULL AND NEW.evidence_sequences IS NULL AND
  to_jsonb(NEW)-'reason'-'evidence_sequences'=to_jsonb(OLD)-'reason'-'evidence_sequences' AND EXISTS(
   SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(OLD.workspace_id,OLD.environment_id,OLD.run_id)
    AND(r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days')) THEN RETURN NEW;END IF;
 RAISE EXCEPTION 'Case review events are immutable; append a review or withdrawal';
END $$;
CREATE TRIGGER immutable_case_review BEFORE UPDATE ON evlab.case_review_events FOR EACH ROW EXECUTE FUNCTION evlab.immutable_case_review();
CREATE FUNCTION evlab.case_review_gate(w text,e text,r text,snapshot jsonb) RETURNS boolean LANGUAGE plpgsql STABLE AS $$
DECLARE selection jsonb;checks jsonb;item jsonb;confirmed boolean;
BEGIN
 selection=snapshot#>'{suiteExecution,catalogSelection}';
 IF selection IS NULL OR selection='null'::jsonb THEN RETURN snapshot->'catalogSelection' IS NULL OR snapshot->'catalogSelection'='null'::jsonb;END IF;
 IF selection->>'policyRevision' IS DISTINCT FROM 'local-catalog-evidence@1' OR selection->>'catalogRevision' IS DISTINCT FROM 'evlab-original-regressions@1'
  OR selection->>'caseId' IS NULL OR selection->>'caseId' NOT IN ('registration-heartbeat','internal-charge','authorization-rejection')
  OR snapshot#>>'{suiteExecution,revision}' IS DISTINCT FROM 'local-suite-execution@3' OR snapshot->'catalogSelection' IS DISTINCT FROM selection THEN RETURN false;END IF;
 checks=selection->'manualChecks';IF jsonb_typeof(checks) IS DISTINCT FROM 'array' THEN RETURN false;END IF;
 IF jsonb_array_length(checks)<>(CASE WHEN selection->>'caseId'='internal-charge' THEN 1 ELSE 0 END) THEN RETURN false;END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(checks) LOOP
  IF item->>'id'<>'capture-continuity' OR item->'required' IS DISTINCT FROM 'true'::jsonb OR item->'independent' IS DISTINCT FROM 'true'::jsonb THEN RETURN false;END IF;
  SELECT v.decision='Confirmed' AND v.reviewer_id<>(SELECT created_by FROM evlab.runs WHERE workspace_id=w AND environment_id=e AND id=r)
   AND v.reason IS NOT NULL AND jsonb_array_length(v.evidence_sequences)>=6 INTO confirmed
   FROM evlab.case_review_events v WHERE v.workspace_id=w AND v.environment_id=e AND v.run_id=r AND v.check_id=item->>'id' ORDER BY v.revision DESC LIMIT 1;
  IF confirmed IS DISTINCT FROM true THEN RETURN false;END IF;
 END LOOP;
 RETURN true;
END $$;
COMMIT;
