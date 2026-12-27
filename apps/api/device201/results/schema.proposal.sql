-- INACTIVE original assessed-device proposal. Never loaded by the normal migrator.
-- Requires source, original authority, effects, producer, connection, Step and volume proposals.
-- Actor/current IAM/typed body/source hashes remain mandatory in SAME-client factories.
BEGIN;
CREATE TABLE evlab.device201_comparison_plan_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,revision_id text NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),title text NOT NULL CHECK(length(title) BETWEEN 1 AND 100),description text NOT NULL CHECK(length(description)<=500),
 case_count integer NOT NULL CHECK(case_count BETWEEN 1 AND 64),comparison_count integer NOT NULL CHECK(comparison_count BETWEEN 1 AND 128),
 created_by text NOT NULL,request_fingerprint text NOT NULL CHECK(request_fingerprint=fingerprint),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,revision_id),FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id));
CREATE TABLE evlab.device201_comparison_plan_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,revision_id text NOT NULL,payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=65536),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,revision_id),FOREIGN KEY(workspace_id,environment_id,revision_id) REFERENCES evlab.device201_comparison_plan_metadata);
CREATE TABLE evlab.device201_run_plan_bindings(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,plan_revision_id text NOT NULL,plan_fingerprint text NOT NULL CHECK(plan_fingerprint~'^[a-f0-9]{64}$'),
 source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),assessed_request_fingerprint text NOT NULL CHECK(assessed_request_fingerprint~'^[a-f0-9]{64}$'),policy text NOT NULL CHECK(policy='local-device201-assessment@1'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata,
 FOREIGN KEY(workspace_id,environment_id,plan_revision_id) REFERENCES evlab.device201_comparison_plan_metadata);
CREATE TABLE evlab.device201_case_bindings(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,case_key text NOT NULL,ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 64),
 previous_case_key text,previous_checkpoint_fingerprint text CHECK(previous_checkpoint_fingerprint~'^[a-f0-9]{64}$'),
 resource_kind text NOT NULL CHECK(resource_kind IN('Command','ManualStep')),resource_id text NOT NULL,resource_fingerprint text NOT NULL CHECK(resource_fingerprint~'^[a-f0-9]{64}$'),
 request_fingerprint text NOT NULL CHECK(request_fingerprint~'^[a-f0-9]{64}$'),authority_fingerprint text NOT NULL CHECK(authority_fingerprint~'^[a-f0-9]{64}$'),
 source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),plan_fingerprint text NOT NULL CHECK(plan_fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,case_key),UNIQUE(workspace_id,environment_id,run_id,ordinal),UNIQUE(workspace_id,environment_id,run_id,resource_kind,resource_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_plan_bindings,
 FOREIGN KEY(workspace_id,environment_id,run_id,resource_kind,resource_id) REFERENCES evlab.device201_authority_metadata(workspace_id,environment_id,run_id,kind,resource_id));
CREATE TABLE evlab.device201_case_checkpoint_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,case_key text NOT NULL,resource_id text NOT NULL,resource_fingerprint text NOT NULL CHECK(resource_fingerprint~'^[a-f0-9]{64}$'),
 execution_fence text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),
 source_count integer NOT NULL CHECK(source_count BETWEEN 1 AND 8192),source_fingerprint_set text NOT NULL CHECK(source_fingerprint_set~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,case_key),FOREIGN KEY(workspace_id,environment_id,run_id,case_key) REFERENCES evlab.device201_case_bindings,
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence));
CREATE TABLE evlab.device201_case_checkpoint_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,case_key text NOT NULL,payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=65536),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,case_key),FOREIGN KEY(workspace_id,environment_id,run_id,case_key) REFERENCES evlab.device201_case_checkpoint_metadata);
CREATE TABLE evlab.device201_case_checkpoint_sources(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,case_key text NOT NULL,ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 8192),
 role text NOT NULL CHECK(role IN('OriginalDependency','ActiveProtocol','ActiveEvent','ActiveAttempt','ActiveEffect','Connection')),source_kind text NOT NULL,source_id text NOT NULL,fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,case_key,ordinal),UNIQUE(workspace_id,environment_id,run_id,case_key,role,source_kind,source_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,case_key) REFERENCES evlab.device201_case_checkpoint_metadata);
CREATE TABLE evlab.device201_terminal_inventory_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,execution_fence text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),source_count integer NOT NULL CHECK(source_count BETWEEN 1 AND 720896),ledger_spent_at_cut bigint NOT NULL CHECK(ledger_spent_at_cut BETWEEN 0 AND 16777216),ledger_at_cut jsonb NOT NULL CHECK(jsonb_typeof(ledger_at_cut)='object' AND octet_length(ledger_at_cut::text)<=4096),header_at_cut jsonb NOT NULL CHECK(jsonb_typeof(header_at_cut)='object' AND octet_length(header_at_cut::text)<=8192),header_fingerprint text NOT NULL CHECK(header_fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence));
CREATE TABLE evlab.device201_terminal_inventory_sources(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 720896),family text NOT NULL,source_key text NOT NULL,fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,ordinal),UNIQUE(workspace_id,environment_id,run_id,family,source_key),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_terminal_inventory_metadata);
CREATE TABLE evlab.device201_result_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,execution_fence text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),inventory_fingerprint text,plan_fingerprint text,
 gate text NOT NULL CHECK(gate IN('Passed','Failed','Blocked','NotEvaluated')),comparison_count integer NOT NULL CHECK(comparison_count BETWEEN 0 AND 128),comparison_fingerprint text NOT NULL CHECK(comparison_fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_terminal_inventory_metadata,
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence));
CREATE TABLE evlab.device201_result_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=65536),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_result_metadata);
CREATE TABLE evlab.device201_comparison_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 128),case_key text NOT NULL,comparison_key text NOT NULL,fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),status text NOT NULL CHECK(status IN('Matched','Mismatched','Unconfirmed','NotReached')),
 source_count integer NOT NULL CHECK(source_count BETWEEN 0 AND 4096),source_set_fingerprint text NOT NULL CHECK(source_set_fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,ordinal),UNIQUE(workspace_id,environment_id,run_id,case_key,comparison_key),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_result_metadata);
CREATE TABLE evlab.device201_comparison_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,ordinal integer NOT NULL,payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=65536),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,ordinal),FOREIGN KEY(workspace_id,environment_id,run_id,ordinal) REFERENCES evlab.device201_comparison_metadata);
CREATE TABLE evlab.device201_comparison_sources(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,comparison_ordinal integer NOT NULL,ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 4096),source_kind text NOT NULL,source_id text NOT NULL,fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,comparison_ordinal,ordinal),FOREIGN KEY(workspace_id,environment_id,run_id,comparison_ordinal) REFERENCES evlab.device201_comparison_metadata(workspace_id,environment_id,run_id,ordinal));
CREATE FUNCTION evlab.device201_assessed_admission_birth() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.runs r JOIN evlab.device201_run_metadata m ON(m.workspace_id,m.environment_id,m.run_id)=(r.workspace_id,r.environment_id,r.id)
 JOIN evlab.device201_comparison_plan_metadata p ON(p.workspace_id,p.environment_id,p.revision_id)=(NEW.workspace_id,NEW.environment_id,NEW.plan_revision_id)
 WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND r.state='Queued' AND m.xmin=pg_current_xact_id()::xid
 AND m.source_fingerprint=NEW.source_fingerprint AND p.fingerprint=NEW.plan_fingerprint
 AND r.snapshot#>>'{deviceAssessment,planRevisionId}'=NEW.plan_revision_id AND r.snapshot#>>'{deviceAssessment,planFingerprint}'=NEW.plan_fingerprint
 AND r.snapshot#>>'{deviceAssessment,requestFingerprint}'=NEW.assessed_request_fingerprint
 AND NOT EXISTS(SELECT 1 FROM evlab.device201_execution_metadata e WHERE(e.workspace_id,e.environment_id,e.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)))
 THEN RAISE EXCEPTION 'ASSESSED_QUEUE_BIRTH_REQUIRED' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_assessed_admission_birth BEFORE INSERT ON evlab.device201_run_plan_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_admission_birth();
CREATE FUNCTION evlab.device201_case_original_birth() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.device201_authority_metadata a JOIN evlab.device201_resource_request_payloads p ON(p.workspace_id,p.environment_id,p.run_id,p.kind,p.resource_id)=(a.workspace_id,a.environment_id,a.run_id,a.kind,a.resource_id)
 JOIN evlab.device201_run_plan_bindings b ON(b.workspace_id,b.environment_id,b.run_id)=(a.workspace_id,a.environment_id,a.run_id)
 JOIN evlab.device201_comparison_plan_payloads plan ON(plan.workspace_id,plan.environment_id,plan.revision_id)=(b.workspace_id,b.environment_id,b.plan_revision_id)
 WHERE(a.workspace_id,a.environment_id,a.run_id,a.kind,a.resource_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.resource_kind,NEW.resource_id)
 AND a.xmin=pg_current_xact_id()::xid AND p.xmin=pg_current_xact_id()::xid AND a.authority_fingerprint=NEW.authority_fingerprint AND a.request_fingerprint=NEW.request_fingerprint
 AND a.source_fingerprint=NEW.source_fingerprint AND b.source_fingerprint=NEW.source_fingerprint AND b.plan_fingerprint=NEW.plan_fingerprint
 AND plan.payload#>>ARRAY['cases',(NEW.ordinal-1)::text,'key']=NEW.case_key
 AND plan.payload#>>ARRAY['cases',(NEW.ordinal-1)::text,'action','kind']=NEW.resource_kind
 AND plan.payload#>ARRAY['cases',(NEW.ordinal-1)::text,'action','request']=p.payload)
 OR(NEW.resource_kind='Command' AND EXISTS(SELECT 1 FROM evlab.device201_command_aliases q WHERE(q.workspace_id,q.environment_id,q.run_id,q.command_id::text)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.resource_id)))
 OR(NEW.resource_kind='ManualStep' AND EXISTS(SELECT 1 FROM evlab.device201_step_claims q WHERE(q.workspace_id,q.environment_id,q.run_id,q.step_id::text)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.resource_id)))
 OR(NEW.ordinal=1 AND(NEW.previous_case_key IS NOT NULL OR NEW.previous_checkpoint_fingerprint IS NOT NULL))
 OR(NEW.ordinal>1 AND NOT EXISTS(SELECT 1 FROM evlab.device201_case_bindings prior JOIN evlab.device201_case_checkpoint_metadata cp USING(workspace_id,environment_id,run_id,case_key)
 LEFT JOIN evlab.device201_case_checkpoint_payloads body USING(workspace_id,environment_id,run_id,case_key)
 WHERE(prior.workspace_id,prior.environment_id,prior.run_id,prior.case_key)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.previous_case_key)
 AND prior.ordinal=NEW.ordinal-1 AND prior.plan_fingerprint=NEW.plan_fingerprint AND prior.source_fingerprint=NEW.source_fingerprint
 AND cp.fingerprint=NEW.previous_checkpoint_fingerprint AND body.payload IS NOT NULL))
 OR EXISTS(SELECT 1 FROM evlab.device201_case_bindings other WHERE(other.workspace_id,other.environment_id,other.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND other.ordinal>=NEW.ordinal)
 THEN RAISE EXCEPTION 'ORIGINAL_CASE_BEFORE_CLAIM_REQUIRED' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_case_original_birth BEFORE INSERT ON evlab.device201_case_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_case_original_birth();
CREATE FUNCTION evlab.device201_assessment_volume() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,evlab AS $$
DECLARE row_body jsonb;debit bigint;new_spent bigint;BEGIN
 IF TG_OP<>'INSERT' OR TG_TABLE_NAME NOT IN('device201_run_plan_bindings','device201_case_bindings','device201_case_checkpoint_metadata','device201_case_checkpoint_payloads','device201_case_checkpoint_sources','device201_terminal_inventory_metadata','device201_terminal_inventory_sources','device201_result_metadata','device201_result_payloads','device201_comparison_metadata','device201_comparison_payloads','device201_comparison_sources') THEN RAISE EXCEPTION 'ASSESSED_VOLUME_RELATION_REQUIRED' USING ERRCODE='23514';END IF;
 row_body:=to_jsonb(NEW);debit:=octet_length(convert_to(row_body::text,'UTF8'))+octet_length(convert_to('evlab.'||TG_TABLE_NAME,'UTF8'))+128;
 IF TG_TABLE_NAME='device201_run_plan_bindings' THEN
  SELECT debit+octet_length(convert_to(to_jsonb(m)::text,'UTF8'))+octet_length(convert_to(to_jsonb(p)::text,'UTF8'))+256 INTO debit
  FROM evlab.device201_comparison_plan_metadata m JOIN evlab.device201_comparison_plan_payloads p USING(workspace_id,environment_id,revision_id)
  WHERE(m.workspace_id,m.environment_id,m.revision_id)=(NEW.workspace_id,NEW.environment_id,NEW.plan_revision_id) AND m.fingerprint=NEW.plan_fingerprint FOR SHARE OF m,p;
  IF debit IS NULL THEN RAISE EXCEPTION 'ORIGINAL_PLAN_VOLUME_UNAVAILABLE' USING ERRCODE='23514';END IF;
 END IF;
 UPDATE evlab.device201_evidence_volume v SET spent_bytes=v.spent_bytes+debit,charged_rows=v.charged_rows+1
 FROM evlab.device201_run_metadata m WHERE(v.workspace_id,v.environment_id,v.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
 AND(m.workspace_id,m.environment_id,m.run_id)=(v.workspace_id,v.environment_id,v.run_id) AND v.source_fingerprint=m.source_fingerprint AND v.budget_limit=16777216 AND v.spent_bytes+debit<=v.budget_limit RETURNING v.spent_bytes INTO new_spent;
 IF new_spent IS NULL THEN RAISE EXCEPTION 'ORIGINAL_ASSESSED_VOLUME_UNAVAILABLE_OR_EXHAUSTED' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_run_plan_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_case_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_case_checkpoint_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_case_checkpoint_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_case_checkpoint_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_terminal_inventory_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_terminal_inventory_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_result_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_result_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_comparison_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_comparison_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_volume AFTER INSERT ON evlab.device201_comparison_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessment_volume();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_run_plan_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_case_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_case_checkpoint_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_case_checkpoint_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_terminal_inventory_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_terminal_inventory_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_result_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_comparison_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_immutable BEFORE UPDATE OR DELETE ON evlab.device201_comparison_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TRIGGER device201_assessed_payload_immutable BEFORE UPDATE ON evlab.device201_case_checkpoint_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_immutable();
CREATE TRIGGER device201_assessed_payload_immutable BEFORE UPDATE ON evlab.device201_result_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_immutable();
CREATE TRIGGER device201_assessed_payload_immutable BEFORE UPDATE ON evlab.device201_comparison_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_immutable();
CREATE TRIGGER device201_assessed_payload_immutable BEFORE UPDATE ON evlab.device201_comparison_plan_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_immutable();
CREATE FUNCTION evlab.device201_plan_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' AND NOT EXISTS(SELECT 1 FROM evlab.environments e WHERE(e.workspace_id,e.id)=(OLD.workspace_id,OLD.environment_id)) THEN RETURN OLD;END IF;
 RAISE EXCEPTION 'ORIGINAL_COMPARISON_PLAN_IMMUTABLE' USING ERRCODE='23514';END$$;
CREATE TRIGGER device201_plan_immutable BEFORE UPDATE OR DELETE ON evlab.device201_comparison_plan_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_plan_immutable();
CREATE FUNCTION evlab.device201_assessed_body_birth() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ok boolean;BEGIN
 IF TG_TABLE_NAME='device201_comparison_plan_payloads' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.device201_comparison_plan_metadata m WHERE(m.workspace_id,m.environment_id,m.revision_id)=(NEW.workspace_id,NEW.environment_id,NEW.revision_id)
   AND m.xmin=pg_current_xact_id()::xid AND NEW.payload->>'format'='local-device201-comparison-plan@1' AND NEW.payload->>'profile'='local-ocpp201-device-controls@1'
   AND NEW.payload->>'title'=m.title AND NEW.payload->>'description'=m.description AND jsonb_array_length(NEW.payload->'cases')=m.case_count
   AND(SELECT coalesce(sum(jsonb_array_length(c.value->'comparisons')),0) FROM jsonb_array_elements(NEW.payload->'cases') c)=m.comparison_count) INTO ok;
 ELSIF TG_TABLE_NAME='device201_case_checkpoint_payloads' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.device201_case_checkpoint_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.case_key)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.case_key)
   AND m.xmin=pg_current_xact_id()::xid AND NEW.payload->>'format'='local-device201-case-checkpoint@2' AND NEW.payload->>'sourceFingerprint'=m.source_fingerprint AND NEW.payload->>'executionFence'=m.execution_fence
   AND NEW.payload->>'caseKey'=m.case_key AND NEW.payload#>>'{resource,id}'=m.resource_id AND NEW.payload#>>'{resource,fingerprint}'=m.resource_fingerprint
   AND(NEW.payload->>'sourceCount')::integer=m.source_count AND NEW.payload->>'sourceFingerprintSet'=m.source_fingerprint_set) INTO ok;
 ELSIF TG_TABLE_NAME='device201_result_payloads' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.device201_result_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND m.xmin=pg_current_xact_id()::xid AND NEW.payload->>'format'='local-device201-result-seal@1' AND NEW.payload#>>'{summary,sourceFingerprint}'=m.source_fingerprint
   AND NEW.payload#>>'{summary,gate}'=m.gate AND(NEW.payload->>'comparisonCount')::integer=m.comparison_count AND NEW.payload->>'comparisonFingerprint'=m.comparison_fingerprint) INTO ok;
 ELSIF TG_TABLE_NAME='device201_comparison_payloads' THEN
  SELECT EXISTS(SELECT 1 FROM evlab.device201_comparison_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.ordinal)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.ordinal)
   AND m.xmin=pg_current_xact_id()::xid AND NEW.payload->>'caseKey'=m.case_key AND NEW.payload->>'comparisonKey'=m.comparison_key AND NEW.payload->>'status'=m.status) INTO ok;
 ELSE ok:=false;END IF;
 IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSESSED_ORIGINAL_BODY_BIRTH_REQUIRED' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_assessed_body_birth BEFORE INSERT ON evlab.device201_comparison_plan_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_body_birth();
CREATE TRIGGER device201_assessed_body_birth BEFORE INSERT ON evlab.device201_case_checkpoint_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_body_birth();
CREATE TRIGGER device201_assessed_body_birth BEFORE INSERT ON evlab.device201_result_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_body_birth();
CREATE TRIGGER device201_assessed_body_birth BEFORE INSERT ON evlab.device201_comparison_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_body_birth();
CREATE FUNCTION evlab.device201_case_boundary_context() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,false) OR NOT EXISTS(
 SELECT 1 FROM evlab.device201_case_bindings b JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(b.workspace_id,b.environment_id,b.run_id)
 WHERE(b.workspace_id,b.environment_id,b.run_id,b.case_key)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.case_key)
 AND b.resource_id=NEW.resource_id AND b.resource_fingerprint=NEW.resource_fingerprint AND b.source_fingerprint=NEW.source_fingerprint
 AND r.state='Running' AND r.execution_phase='Executing' AND r.fence=NEW.execution_fence AND r.evidence_expired_at IS NULL)
 THEN RAISE EXCEPTION 'ORIGINAL_ACTIVE_CASE_BOUNDARY_REQUIRED' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_case_boundary_context BEFORE INSERT ON evlab.device201_case_checkpoint_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_case_boundary_context();
CREATE FUNCTION evlab.device201_assessed_member_birth() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ok boolean;BEGIN
 IF TG_TABLE_NAME='device201_case_checkpoint_sources' THEN SELECT EXISTS(SELECT 1 FROM evlab.device201_case_checkpoint_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.case_key)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.case_key) AND m.xmin=pg_current_xact_id()::xid) INTO ok;
 ELSIF TG_TABLE_NAME='device201_terminal_inventory_sources' THEN SELECT EXISTS(SELECT 1 FROM evlab.device201_terminal_inventory_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND m.xmin=pg_current_xact_id()::xid) INTO ok;
 ELSIF TG_TABLE_NAME='device201_comparison_sources' THEN SELECT EXISTS(SELECT 1 FROM evlab.device201_comparison_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.ordinal)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.comparison_ordinal) AND m.xmin=pg_current_xact_id()::xid) INTO ok;
 ELSE ok:=false;END IF;IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'ASSESSED_ORIGINAL_MEMBER_BIRTH_REQUIRED' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_assessed_member_birth BEFORE INSERT ON evlab.device201_case_checkpoint_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_member_birth();
CREATE TRIGGER device201_assessed_member_birth BEFORE INSERT ON evlab.device201_terminal_inventory_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_member_birth();
CREATE TRIGGER device201_assessed_member_birth BEFORE INSERT ON evlab.device201_comparison_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_member_birth();
CREATE FUNCTION evlab.device201_result_cut_context() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,true) OR NOT EXISTS(
 SELECT 1 FROM evlab.runs r JOIN evlab.device201_runtime_state d ON(d.workspace_id,d.environment_id,d.run_id,d.execution_fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
 JOIN evlab.device201_run_metadata m ON(m.workspace_id,m.environment_id,m.run_id)=(r.workspace_id,r.environment_id,r.id)
 JOIN evlab.device201_evidence_volume v ON(v.workspace_id,v.environment_id,v.run_id)=(r.workspace_id,r.environment_id,r.id)
 WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND r.state='Running' AND r.execution_phase='Cleanup' AND d.phase='Terminal'
 AND r.fence=NEW.execution_fence AND d.execution_fence=NEW.execution_fence AND m.source_fingerprint=NEW.source_fingerprint AND v.source_fingerprint=NEW.source_fingerprint
 AND v.spent_bytes=NEW.ledger_spent_at_cut AND r.evidence_expired_at IS NULL
 AND NEW.header_at_cut->>'format'='local-device201-terminal-header@2'
 AND NEW.header_at_cut#>>'{header,sourceFingerprint}'=NEW.source_fingerprint AND NEW.header_at_cut#>>'{header,executionFence}'=NEW.execution_fence
 AND NEW.header_at_cut#>'{header,context}'=jsonb_build_object('workspaceId',r.workspace_id,'environmentId',r.environment_id,'runId',r.id,'stationId',r.station_id)
 AND NEW.header_at_cut#>>'{header,phase}'='Cleanup' AND NEW.header_at_cut#>>'{header,runtimePhase}'='Terminal' AND NEW.header_at_cut#>'{header,sourceExpiredAt}'='null'::jsonb
 AND NEW.header_at_cut#>>'{header,startedAt}'=to_char(r.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
 AND NEW.header_at_cut#>>'{header,cleanupStartedAt}'=to_char(r.cleanup_started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
 AND NEW.header_at_cut#>>'{header,cleanupDeadline}'=to_char(r.cleanup_deadline AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
 AND(NEW.header_at_cut#>>'{header,observedAt}')::timestamptz>=r.cleanup_started_at AND(NEW.header_at_cut#>>'{header,observedAt}')::timestamptz<r.cleanup_deadline
 AND(NEW.header_at_cut#>>'{header,observedAt}')::timestamptz<=clock_timestamp()
 AND(NEW.header_at_cut#>>'{header,originalCause,state}') IS NOT DISTINCT FROM r.termination_state
 AND(NEW.header_at_cut#>>'{header,originalCause,reason}') IS NOT DISTINCT FROM r.termination_reason
 AND NEW.header_at_cut#>'{header,originalCause,cancelRequested}'=to_jsonb(r.cancel_requested)
 AND NEW.header_at_cut#>>'{header,termination}'=CASE WHEN r.termination_state IS NOT NULL THEN r.termination_state WHEN r.cancel_requested THEN 'Cancelled' ELSE 'Completed' END
 AND NEW.header_at_cut#>>'{header,sourceFault}' IS NOT DISTINCT FROM(SELECT f.code FROM evlab.device201_source_faults f WHERE(f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id))
 AND(NEW.header_at_cut#>>'{header,ledger,spent}')::bigint=v.spent_bytes AND(NEW.header_at_cut#>>'{header,ledger,limit}')::bigint=v.budget_limit
 AND NEW.header_at_cut#>'{header,plan}' IS NOT DISTINCT FROM coalesce((SELECT jsonb_build_object('id',b.plan_revision_id,'fingerprint',b.plan_fingerprint) FROM evlab.device201_run_plan_bindings b WHERE(b.workspace_id,b.environment_id,b.run_id)=(r.workspace_id,r.environment_id,r.id)),'null'::jsonb))
 THEN RAISE EXCEPTION 'ORIGINAL_TERMINAL_SOURCE_CUT_REQUIRED' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_result_cut_context BEFORE INSERT ON evlab.device201_terminal_inventory_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_result_cut_context();
CREATE FUNCTION evlab.device201_after_result_cut() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF EXISTS(SELECT 1 FROM evlab.device201_terminal_inventory_metadata x WHERE(x.workspace_id,x.environment_id,x.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id))
 THEN RAISE EXCEPTION 'ORIGINAL_DEVICE_SOURCE_CUT_SEALED' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_authority_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_authority_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_case_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_case_checkpoint_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_case_checkpoint_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_case_checkpoint_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_command_aliases FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_command_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_command_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_connection_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_connection_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_drain_finishes FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_drain_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_drain_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_effect_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_effect_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_entry_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_entry_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_execution_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_handshake_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_handshake_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_producer_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_producer_origins FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_resource_request_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_run_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_run_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_run_plan_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_run_secrets FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_runtime_state FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_source_faults FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_step_checkpoint_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_step_checkpoint_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_step_claims FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_step_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_step_outcome_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_step_outcome_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_step_outcome_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_wire_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE TRIGGER device201_after_result_cut BEFORE INSERT OR UPDATE ON evlab.device201_wire_private FOR EACH ROW EXECUTE FUNCTION evlab.device201_after_result_cut();
CREATE FUNCTION evlab.device201_assessed_complete() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actual integer;first_ordinal integer;last_ordinal integer;BEGIN
 IF TG_TABLE_NAME='device201_comparison_plan_metadata' THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_comparison_plan_payloads p WHERE(p.workspace_id,p.environment_id,p.revision_id)=(NEW.workspace_id,NEW.environment_id,NEW.revision_id)) THEN RAISE EXCEPTION 'ORIGINAL_PLAN_BODY_MISSING' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='device201_case_checkpoint_metadata' THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_case_checkpoint_payloads p WHERE(p.workspace_id,p.environment_id,p.run_id,p.case_key)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.case_key)) THEN RAISE EXCEPTION 'ORIGINAL_CASE_BODY_MISSING' USING ERRCODE='23514';END IF;
  SELECT count(*),min(ordinal),max(ordinal) INTO actual,first_ordinal,last_ordinal FROM evlab.device201_case_checkpoint_sources p WHERE(p.workspace_id,p.environment_id,p.run_id,p.case_key)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.case_key);
  IF actual<>NEW.source_count OR first_ordinal<>1 OR last_ordinal<>NEW.source_count THEN RAISE EXCEPTION 'ORIGINAL_CASE_MEMBERS_MISSING' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='device201_terminal_inventory_metadata' THEN
  SELECT count(*),min(ordinal),max(ordinal) INTO actual,first_ordinal,last_ordinal FROM evlab.device201_terminal_inventory_sources p WHERE(p.workspace_id,p.environment_id,p.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id);
  IF actual<>NEW.source_count OR first_ordinal<>1 OR last_ordinal<>NEW.source_count THEN RAISE EXCEPTION 'ORIGINAL_INVENTORY_MEMBERS_MISSING' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='device201_comparison_metadata' THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_comparison_payloads p WHERE(p.workspace_id,p.environment_id,p.run_id,p.ordinal)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.ordinal)) THEN RAISE EXCEPTION 'ORIGINAL_COMPARISON_BODY_MISSING' USING ERRCODE='23514';END IF;
  SELECT count(*),min(ordinal),max(ordinal) INTO actual,first_ordinal,last_ordinal FROM evlab.device201_comparison_sources p WHERE(p.workspace_id,p.environment_id,p.run_id,p.comparison_ordinal)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.ordinal);
  IF actual<>NEW.source_count OR(NEW.source_count>0 AND(first_ordinal<>1 OR last_ordinal<>NEW.source_count)) THEN RAISE EXCEPTION 'ORIGINAL_COMPARISON_MEMBERS_MISSING' USING ERRCODE='23514';END IF;
 ELSIF TG_TABLE_NAME='device201_result_metadata' THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_result_payloads p WHERE(p.workspace_id,p.environment_id,p.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)) THEN RAISE EXCEPTION 'ORIGINAL_RESULT_BODY_MISSING' USING ERRCODE='23514';END IF;
  SELECT count(*),min(ordinal),max(ordinal) INTO actual,first_ordinal,last_ordinal FROM evlab.device201_comparison_metadata p WHERE(p.workspace_id,p.environment_id,p.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id);
  IF actual<>NEW.comparison_count OR(NEW.comparison_count>0 AND(first_ordinal<>1 OR last_ordinal<>NEW.comparison_count)) OR(NEW.gate='Passed' AND(NEW.comparison_count=0 OR NEW.plan_fingerprint IS NULL OR EXISTS(SELECT 1 FROM evlab.device201_comparison_metadata c WHERE(c.workspace_id,c.environment_id,c.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND c.status<>'Matched'))) THEN RAISE EXCEPTION 'ORIGINAL_RESULT_COMPARISONS_MISSING' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;END$$;
CREATE CONSTRAINT TRIGGER device201_assessed_complete AFTER INSERT ON evlab.device201_comparison_plan_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_complete();
CREATE CONSTRAINT TRIGGER device201_assessed_complete AFTER INSERT ON evlab.device201_case_checkpoint_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_complete();
CREATE CONSTRAINT TRIGGER device201_assessed_complete AFTER INSERT ON evlab.device201_terminal_inventory_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_complete();
CREATE CONSTRAINT TRIGGER device201_assessed_complete AFTER INSERT ON evlab.device201_comparison_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_complete();
CREATE CONSTRAINT TRIGGER device201_assessed_complete AFTER INSERT ON evlab.device201_result_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_assessed_complete();
REVOKE ALL ON FUNCTION evlab.device201_assessment_volume() FROM PUBLIC;
-- Not applied or SQL-qualified. Root review + owned structural/native/real-IAM windows required.
COMMIT;
