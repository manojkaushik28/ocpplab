-- ORIGINAL AUTHORITY PROPOSAL ONLY. No migration number or normal application.
-- Depends on separately reviewed device source proposal; does not alter it.
BEGIN;
CREATE FUNCTION evlab.device201_authority_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' AND NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(OLD.workspace_id,OLD.environment_id,OLD.run_id)) THEN RETURN OLD;END IF;
 RAISE EXCEPTION 'Original device authority metadata is immutable' USING ERRCODE='23514';END$$;
CREATE FUNCTION evlab.device201_authority_payload_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 RAISE EXCEPTION 'Original device authority or request payload cannot be replaced' USING ERRCODE='23514';END$$;

CREATE TABLE evlab.device201_authority_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN('Session','Command','ManualStep')),resource_id text NOT NULL,
 principal text NOT NULL,membership_revision integer NOT NULL CHECK(membership_revision>0),
 authority_kind text NOT NULL CHECK(authority_kind IN('HumanSession','DeveloperCredential')),
 reference_fingerprint text NOT NULL CHECK(reference_fingerprint~'^[a-f0-9]{64}$'),
 account_security_revision integer,
 CHECK((authority_kind='HumanSession' AND account_security_revision IS NOT NULL AND account_security_revision>0) OR(authority_kind='DeveloperCredential' AND account_security_revision IS NULL)),
 operation text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 request_fingerprint text NOT NULL CHECK(request_fingerprint~'^[a-f0-9]{64}$'),
 authority_fingerprint text NOT NULL CHECK(authority_fingerprint~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind='Session' AND operation IN('deviceRuns201.create','deviceTests201.create') AND resource_id=run_id)
  OR(kind='Command' AND operation IN('deviceControls201.reset','deviceControls201.availability','deviceControls201.getVariables','deviceControls201.setVariables'))
  OR(kind='ManualStep' AND operation='deviceRuns201.step')),
 PRIMARY KEY(workspace_id,environment_id,run_id,kind,resource_id),
 UNIQUE(workspace_id,environment_id,run_id,kind,resource_id,authority_fingerprint,request_fingerprint,source_fingerprint),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE,
 -- Retain the revisioned membership row. Normal removal is a soft disable;
 -- deleting/recreating at revision1 cannot resurrect original admitted work.
 FOREIGN KEY(workspace_id,principal) REFERENCES evlab.members(workspace_id,identity) ON DELETE RESTRICT
);
CREATE FUNCTION evlab.device201_authority_context() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 PERFORM 1 FROM evlab.runs r
 JOIN evlab.device201_run_metadata d ON(d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id)
 JOIN evlab.members m ON m.workspace_id=r.workspace_id AND m.identity=NEW.principal
 WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
  AND r.snapshot->>'profile'='local-ocpp201-device-controls@1'
  AND r.snapshot->>'protocol'='OCPP 2.0.1'
  AND r.snapshot->>'baseline'='ocpp201-ed4-errata-2026-11-app15'
  AND d.source_fingerprint=NEW.source_fingerprint AND r.snapshot#>>'{device,sourceFingerprint}'=NEW.source_fingerprint
  AND m.active AND m.role IN('Administrator','Operator') AND m.revision=NEW.membership_revision
  AND((NEW.kind='Session' AND r.created_by=NEW.principal AND r.state='Queued'
   AND r.snapshot->>'membershipRevision'=NEW.membership_revision::text
   AND d.xmin=pg_current_xact_id()::xid AND d.recorded_at>=transaction_timestamp()
   AND NOT EXISTS(SELECT 1 FROM evlab.device201_execution_metadata ex WHERE(ex.workspace_id,ex.environment_id,ex.run_id)=(r.workspace_id,r.environment_id,r.id)))
  OR(NEW.kind IN('Command','ManualStep') AND r.state='Running' AND r.execution_phase='Executing'
   AND NOT r.cancel_requested AND r.lease_until>clock_timestamp() AND r.started_at+INTERVAL '5 minutes'>clock_timestamp()
   AND EXISTS(SELECT 1 FROM evlab.device201_execution_metadata ex WHERE(ex.workspace_id,ex.environment_id,ex.run_id,ex.execution_fence)=(r.workspace_id,r.environment_id,r.id,r.fence))
   AND EXISTS(SELECT 1 FROM evlab.run_reservations q WHERE(q.workspace_id,q.environment_id,q.run_id,q.fence)=(r.workspace_id,r.environment_id,r.id,r.fence) AND q.state='Executing' AND(q.online_reserved_at IS NULL OR q.online_released_at IS NULL)))) FOR SHARE OF m;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original current scoped authority context required' USING ERRCODE='23514';END IF;
 IF NEW.kind='Command' AND NOT EXISTS(SELECT 1 FROM evlab.device201_command_metadata c
  WHERE(c.workspace_id,c.environment_id,c.run_id,c.id::text)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.resource_id)
   AND c.owner_principal=NEW.principal AND c.operation=NEW.operation AND c.source_fingerprint=NEW.source_fingerprint
   AND c.xmin=pg_current_xact_id()::xid AND c.recorded_at>=transaction_timestamp()
   AND NOT EXISTS(SELECT 1 FROM evlab.device201_command_aliases a WHERE(a.workspace_id,a.environment_id,a.run_id,a.command_id)=(c.workspace_id,c.environment_id,c.run_id,c.id))) THEN
  RAISE EXCEPTION 'Original admitted command owner and operation required' USING ERRCODE='23514';END IF;
 RETURN NEW;END$$;
CREATE TRIGGER device201_authority_context BEFORE INSERT ON evlab.device201_authority_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_context();
CREATE TRIGGER device201_authority_immutable BEFORE UPDATE OR DELETE ON evlab.device201_authority_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();

CREATE TABLE evlab.device201_authority_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,kind text NOT NULL,resource_id text NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,kind,resource_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,kind,resource_id) REFERENCES evlab.device201_authority_metadata ON DELETE CASCADE
);
CREATE FUNCTION evlab.device201_authority_payload_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE metadata evlab.device201_authority_metadata%ROWTYPE;original_reference text;original_acr text;
BEGIN
 SELECT * INTO metadata FROM evlab.device201_authority_metadata m
 WHERE(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.kind,NEW.resource_id);
 IF NOT FOUND OR NEW.payload->>'format' IS DISTINCT FROM 'local-device201-original-authority@1'
 OR NEW.payload->>'principal' IS DISTINCT FROM metadata.principal
 OR NEW.payload->>'membershipRevision' IS DISTINCT FROM metadata.membership_revision::text
 OR NEW.payload->>'sourceFingerprint' IS DISTINCT FROM metadata.source_fingerprint
 OR NEW.payload->>'requestFingerprint' IS DISTINCT FROM metadata.request_fingerprint
 OR NEW.payload->>'referenceFingerprint' IS DISTINCT FROM metadata.reference_fingerprint
 OR NEW.payload->>'operation' IS DISTINCT FROM metadata.operation THEN
  RAISE EXCEPTION 'Original private authority metadata anchors required' USING ERRCODE='23514';END IF;
 IF NOT EXISTS(SELECT 1 FROM evlab.device201_authority_metadata m
  WHERE(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.kind,NEW.resource_id)
   AND m.xmin=pg_current_xact_id()::xid AND m.recorded_at>=transaction_timestamp()) THEN
  RAISE EXCEPTION 'Private authority payload is original admission only' USING ERRCODE='23514';END IF;
 IF NEW.kind='Session' THEN
  SELECT r.snapshot->>'authority',r.snapshot->>'admittedAcr' INTO original_reference,original_acr FROM evlab.runs r
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id);
  IF NEW.payload->>'authorityRef' IS DISTINCT FROM original_reference OR NEW.payload->>'acr' IS DISTINCT FROM original_acr THEN
   RAISE EXCEPTION 'Original admitted run authority required' USING ERRCODE='23514';END IF;
 ELSIF NEW.kind='Command' THEN
  SELECT p.authority_reference INTO original_reference FROM evlab.device201_command_payloads p
  WHERE(p.workspace_id,p.environment_id,p.run_id,p.id::text)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.resource_id);
  IF original_reference IS NULL OR NEW.payload->>'authorityRef' IS DISTINCT FROM original_reference THEN
   RAISE EXCEPTION 'Original admitted command authority required' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_authority_payload_context BEFORE INSERT ON evlab.device201_authority_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_context();
CREATE TRIGGER device201_authority_payload_immutable BEFORE UPDATE ON evlab.device201_authority_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_immutable();

-- Exact original normalized full inputs, including authored title/description.
-- Missing payload is unavailable; a bare command or latest input is no fallback.
CREATE TABLE evlab.device201_resource_request_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,kind text NOT NULL,resource_id text NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,kind,resource_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,kind,resource_id) REFERENCES evlab.device201_authority_metadata ON DELETE CASCADE
);
CREATE FUNCTION evlab.device201_request_admission_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.device201_authority_metadata m
  WHERE(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.kind,NEW.resource_id)
   AND m.xmin=pg_current_xact_id()::xid AND m.recorded_at>=transaction_timestamp()) THEN
  RAISE EXCEPTION 'Original request payload is admission only' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_request_admission_only BEFORE INSERT ON evlab.device201_resource_request_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_request_admission_only();
CREATE TRIGGER device201_resource_request_immutable BEFORE UPDATE ON evlab.device201_resource_request_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_immutable();

CREATE TABLE evlab.device201_step_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,
 authority_kind text GENERATED ALWAYS AS('ManualStep'::text) STORED,
 resource_id text GENERATED ALWAYS AS(id::text) STORED,
 admission_ordinal integer NOT NULL CHECK(admission_ordinal BETWEEN 1 AND 32),
 step_kind text NOT NULL CHECK(step_kind IN('Plug','Unplug','Authorize','BeginCharging','Meter','Stop','Disconnect','Reconnect')),
 source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 request_fingerprint text NOT NULL CHECK(request_fingerprint~'^[a-f0-9]{64}$'),
 authority_fingerprint text NOT NULL CHECK(authority_fingerprint~'^[a-f0-9]{64}$'),
 resource_fingerprint text NOT NULL CHECK(resource_fingerprint~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,id),
 UNIQUE(workspace_id,environment_id,run_id,admission_ordinal),
 FOREIGN KEY(workspace_id,environment_id,run_id,authority_kind,resource_id,authority_fingerprint,request_fingerprint,source_fingerprint)
 REFERENCES evlab.device201_authority_metadata(workspace_id,environment_id,run_id,kind,resource_id,authority_fingerprint,request_fingerprint,source_fingerprint) ON DELETE CASCADE
);
CREATE TRIGGER device201_step_immutable BEFORE UPDATE OR DELETE ON evlab.device201_step_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();

CREATE TABLE evlab.device201_step_claims(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,step_id uuid NOT NULL,
 execution_fence text NOT NULL,origin_epoch integer NOT NULL CHECK(origin_epoch BETWEEN 1 AND 999999),
 resource_fingerprint text NOT NULL CHECK(resource_fingerprint~'^[a-f0-9]{64}$'),
 authority_fingerprint text NOT NULL CHECK(authority_fingerprint~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,step_id) REFERENCES evlab.device201_step_metadata ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence)
);
CREATE FUNCTION evlab.device201_step_claim_context() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,false)
 OR NOT EXISTS(SELECT 1 FROM evlab.runs r
  JOIN evlab.device201_execution_metadata ex ON(ex.workspace_id,ex.environment_id,ex.run_id,ex.execution_fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id,q.fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  JOIN evlab.device201_step_metadata s ON(s.workspace_id,s.environment_id,s.run_id)=(r.workspace_id,r.environment_id,r.id)
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND r.fence=NEW.execution_fence AND r.execution_phase='Executing' AND r.started_at+INTERVAL '5 minutes'>clock_timestamp()
   AND q.state='Executing' AND(q.online_reserved_at IS NULL OR q.online_released_at IS NULL)
   AND s.id=NEW.step_id AND s.resource_fingerprint=NEW.resource_fingerprint AND s.authority_fingerprint=NEW.authority_fingerprint) THEN
  RAISE EXCEPTION 'Live original step execution and shared reservation required' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_step_claim_context BEFORE INSERT ON evlab.device201_step_claims FOR EACH ROW EXECUTE FUNCTION evlab.device201_step_claim_context();
CREATE TRIGGER device201_step_claim_immutable BEFORE UPDATE OR DELETE ON evlab.device201_step_claims FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
COMMIT;
