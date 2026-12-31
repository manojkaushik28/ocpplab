-- Device private evidence stores; installed atomically by the normal migrator.
-- One dependency-complete body; scripts/local_db.py owns BEGIN/receipt/COMMIT.
-- SOURCE apps/api/device201/source/schema.proposal.sql SHA256 a4d5dcf0933bc387173f37a08791a8997eba1a9e079c294966e8ecdbe3ec02a6
-- ORIGINAL PROPOSAL ONLY. No migration number; not applied by normal migrator.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
CREATE FUNCTION evlab.device201_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' AND NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(OLD.workspace_id,OLD.environment_id,OLD.run_id)) THEN RETURN OLD;END IF;
 RAISE EXCEPTION 'Original device source metadata is immutable' USING ERRCODE='23514';END$$;
CREATE FUNCTION evlab.device201_payload_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Original device payload cannot be replaced' USING ERRCODE='23514';END$$;
CREATE FUNCTION evlab.device201_context() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
  AND r.snapshot->>'protocol'='OCPP 2.0.1' AND r.snapshot->>'profile'='local-ocpp201-device-controls@1'
  AND r.snapshot->>'baseline'='ocpp201-ed4-errata-2026-11-app15'
  AND r.snapshot#>>'{device,receiptSha256}'='f5741287efb9a833710740b9c6f28fea863b4599c964d97d6137f7605d78a978') THEN
  RAISE EXCEPTION 'Exact separately admitted device context required' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
-- Extension source is independent of the old base model/target. Payload is
-- ORIGINAL nonsecret test settings; no normative schemas/documents are stored.
CREATE TABLE evlab.device201_extension_payloads(workspace_id text NOT NULL,environment_id text NOT NULL,revision_id text NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,revision_id),FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id) ON DELETE CASCADE);
CREATE TRIGGER device201_extension_immutable BEFORE UPDATE ON evlab.device201_extension_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
CREATE TABLE evlab.device201_run_metadata(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),receipt_sha256 text NOT NULL CHECK(receipt_sha256='f5741287efb9a833710740b9c6f28fea863b4599c964d97d6137f7605d78a978'),
 station_revision integer NOT NULL CHECK(station_revision>0),model_revision_id text NOT NULL,target_revision_id text NOT NULL,extension_revision_id text NOT NULL,source_suite_revision_id text NOT NULL,
 source_suite_fingerprint text NOT NULL CHECK(source_suite_fingerprint~'^[a-f0-9]{64}$'),seed integer NOT NULL CHECK(seed BETWEEN 0 AND 2147483647),
 identity_seed_fingerprint text NOT NULL CHECK(identity_seed_fingerprint~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,model_revision_id) REFERENCES evlab.models(workspace_id,environment_id,revision_id),
 FOREIGN KEY(workspace_id,environment_id,target_revision_id) REFERENCES evlab.targets(workspace_id,environment_id,revision_id),
 FOREIGN KEY(workspace_id,environment_id,source_suite_revision_id) REFERENCES evlab.suites(workspace_id,environment_id,revision_id),
 FOREIGN KEY(workspace_id,environment_id,extension_revision_id) REFERENCES evlab.device201_extension_payloads(workspace_id,environment_id,revision_id));
CREATE FUNCTION evlab.device201_admission_binding() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.runs r JOIN evlab.stations s ON(s.workspace_id,s.environment_id,s.id)=(r.workspace_id,r.environment_id,r.station_id)
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND r.state='Queued'
   AND r.suite_revision_id=NEW.source_suite_revision_id AND r.snapshot#>>'{device,sourceSuiteRevisionId}'=NEW.source_suite_revision_id
   AND r.snapshot#>>'{device,sourceSuiteFingerprint}'=NEW.source_suite_fingerprint
   AND r.snapshot#>>'{device,sourceFingerprint}'=NEW.source_fingerprint
   AND r.snapshot#>>'{device,modelRevisionId}'=NEW.model_revision_id
   AND r.snapshot#>>'{device,targetRevisionId}'=NEW.target_revision_id
   AND r.snapshot#>>'{device,extensionRevisionId}'=NEW.extension_revision_id
   AND r.snapshot#>>'{device,stationRevision}'=NEW.station_revision::text
   AND r.snapshot->>'seed'=NEW.seed::text AND r.snapshot#>>'{device,seed}'=NEW.seed::text
   AND r.snapshot#>>'{device,identitySeedFingerprint}'=NEW.identity_seed_fingerprint
   AND s.revision=NEW.station_revision AND s.archived_at IS NULL
   AND s.model_revision_id=NEW.model_revision_id AND s.target_revision_id=NEW.target_revision_id) THEN
  RAISE EXCEPTION 'Exact queued source revision bindings required' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_run_context BEFORE INSERT ON evlab.device201_run_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_context();
CREATE TRIGGER device201_admission_binding BEFORE INSERT ON evlab.device201_run_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_admission_binding();
CREATE TRIGGER device201_run_immutable BEFORE UPDATE OR DELETE ON evlab.device201_run_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_run_payloads(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE);
CREATE TRIGGER device201_run_payload_immutable BEFORE UPDATE ON evlab.device201_run_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
CREATE TABLE evlab.device201_run_secrets(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 identity_seed text NOT NULL CHECK(identity_seed~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE);
CREATE FUNCTION evlab.device201_secret_admission_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND r.state='Queued') OR EXISTS(SELECT 1 FROM evlab.device201_execution_metadata ex WHERE(ex.workspace_id,ex.environment_id,ex.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)) THEN
 RAISE EXCEPTION 'Original device identity seed is queued admission only' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_secret_context BEFORE INSERT ON evlab.device201_run_secrets FOR EACH ROW EXECUTE FUNCTION evlab.device201_secret_admission_only();
CREATE TRIGGER device201_secret_immutable BEFORE UPDATE ON evlab.device201_run_secrets FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
-- First execution is separate from queued admission. One row per run; never
-- replace it when the common queue supplies a later owner/fence.
CREATE TABLE evlab.device201_execution_metadata(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 execution_fence text NOT NULL,started_at timestamptz NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),UNIQUE(workspace_id,environment_id,run_id,execution_fence),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE);
CREATE FUNCTION evlab.device201_first_execution() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,false) OR NOT EXISTS(
  SELECT 1 FROM evlab.runs r JOIN evlab.device201_run_metadata d ON(d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id)
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND r.execution_phase='Executing'
   AND r.started_at IS NOT NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp() AND r.started_at=NEW.started_at AND r.fence=NEW.execution_fence
   AND d.source_fingerprint=NEW.source_fingerprint AND r.snapshot#>>'{device,sourceFingerprint}'=NEW.source_fingerprint) THEN
  RAISE EXCEPTION 'Live original common fence and actual shared start required' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_first_execution BEFORE INSERT ON evlab.device201_execution_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_first_execution();
CREATE TRIGGER device201_execution_immutable BEFORE UPDATE OR DELETE ON evlab.device201_execution_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
-- Mutable operational cursor; Ready here is NOT observed registration/status.
CREATE TABLE evlab.device201_runtime_state(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 execution_fence text NOT NULL,phase text NOT NULL CHECK(phase IN('Connecting','Ready','Cleaning','Terminal')),
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 2147483646),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence) ON DELETE CASCADE);
CREATE FUNCTION evlab.device201_runtime_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,NEW.phase IN('Cleaning','Terminal')) THEN
  RAISE EXCEPTION 'Current original execution fence required for runtime cursor' USING ERRCODE='23514';END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.phase<>'Connecting' OR NEW.revision<>1 THEN RAISE EXCEPTION 'Runtime cursor starts Connecting revision1' USING ERRCODE='23514';END IF;
 ELSE
  IF (NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,NEW.recorded_at) IS DISTINCT FROM
     (OLD.workspace_id,OLD.environment_id,OLD.run_id,OLD.execution_fence,OLD.recorded_at) OR NEW.revision<>OLD.revision+1
     OR NOT ((OLD.phase='Connecting' AND NEW.phase IN('Ready','Cleaning')) OR (OLD.phase='Ready' AND NEW.phase IN('Connecting','Cleaning')) OR (OLD.phase='Cleaning' AND NEW.phase='Terminal')) THEN
   RAISE EXCEPTION 'Original cursor identity/revision and allowed transition required' USING ERRCODE='23514';END IF;
 END IF;
 IF NEW.phase IN('Connecting','Ready') AND NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND r.execution_phase='Executing') THEN RAISE EXCEPTION 'Active execution phase required' USING ERRCODE='23514';END IF;
 IF NEW.phase IN('Cleaning','Terminal') AND NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
  AND r.execution_phase='Cleanup' AND r.cleanup_deadline>clock_timestamp()) THEN RAISE EXCEPTION 'Persisted bounded common cleanup required' USING ERRCODE='23514';END IF;
 NEW.updated_at:=clock_timestamp();RETURN NEW;END$$;
CREATE TRIGGER device201_runtime_guard BEFORE INSERT OR UPDATE ON evlab.device201_runtime_state FOR EACH ROW EXECUTE FUNCTION evlab.device201_runtime_guard();
CREATE TRIGGER device201_runtime_delete BEFORE DELETE ON evlab.device201_runtime_state FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_command_metadata(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,
 operation text NOT NULL CHECK(operation IN('deviceControls201.reset','deviceControls201.availability','deviceControls201.getVariables','deviceControls201.setVariables')),
 owner_principal text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),command_fingerprint text NOT NULL CHECK(command_fingerprint~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE);
CREATE TRIGGER device201_command_immutable BEFORE UPDATE OR DELETE ON evlab.device201_command_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_command_payloads(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,
 command jsonb NOT NULL CHECK(jsonb_typeof(command)='object'),authority_reference text NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,id),FOREIGN KEY(workspace_id,environment_id,run_id,id) REFERENCES evlab.device201_command_metadata ON DELETE CASCADE);
CREATE TRIGGER device201_command_payload_immutable BEFORE UPDATE ON evlab.device201_command_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
CREATE TABLE evlab.device201_command_aliases(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 command_id uuid NOT NULL,control_alias text NOT NULL CHECK(control_alias~'^control-([1-9]|[12][0-9]|3[0-2])$'),origin_epoch integer NOT NULL CHECK(origin_epoch BETWEEN 1 AND 999999),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,control_alias),UNIQUE(workspace_id,environment_id,run_id,command_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,command_id) REFERENCES evlab.device201_command_metadata ON DELETE CASCADE);
CREATE TRIGGER device201_alias_immutable BEFORE UPDATE OR DELETE ON evlab.device201_command_aliases FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_source_faults(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,execution_fence text NOT NULL,
 code text NOT NULL CHECK(code~'^[A-Z_]{1,64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_execution_metadata ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence));
CREATE TRIGGER device201_fault_immutable BEFORE UPDATE OR DELETE ON evlab.device201_source_faults FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_entry_metadata(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 sequence bigint GENERATED ALWAYS AS IDENTITY,kind text NOT NULL CHECK(kind~'^[A-Za-z]{1,40}$'),id text NOT NULL CHECK(id~'^[A-Za-z0-9_.:-]{1,128}$'),
 epoch integer CHECK(epoch BETWEEN 1 AND 999999),fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),
 semantics text NOT NULL CHECK(semantics IN('Intent','Observation','PrivateBinding')),byte_length integer NOT NULL CHECK(byte_length BETWEEN 1 AND 65536),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,kind,id),FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE);
CREATE TRIGGER device201_entry_context BEFORE INSERT ON evlab.device201_entry_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_context();
CREATE TRIGGER device201_entry_immutable BEFORE UPDATE OR DELETE ON evlab.device201_entry_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_entry_payloads(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,kind text NOT NULL,id text NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),PRIMARY KEY(workspace_id,environment_id,run_id,kind,id),
 FOREIGN KEY(workspace_id,environment_id,run_id,kind,id) REFERENCES evlab.device201_entry_metadata ON DELETE CASCADE);
CREATE TRIGGER device201_entry_payload_immutable BEFORE UPDATE ON evlab.device201_entry_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
-- Nine-action allocated wire identity, independent of four-action controls.
CREATE TABLE evlab.device201_wire_metadata(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 wire_hash text NOT NULL CHECK(wire_hash~'^[a-f0-9]{64}$'),rpc_alias text NOT NULL CHECK(rpc_alias~'^rpc-[1-9][0-9]{0,4}$'),
 action text NOT NULL CHECK(action IN('BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent','Reset','ChangeAvailability','GetVariables','SetVariables')),
 epoch integer NOT NULL CHECK(epoch BETWEEN 1 AND 999999),sender text NOT NULL CHECK(sender IN('Station','CSMS')),
 request_fingerprint text NOT NULL CHECK(request_fingerprint~'^[a-f0-9]{64}$'),control_alias text,
 CHECK((action IN('Reset','ChangeAvailability','GetVariables','SetVariables') AND sender='CSMS' AND control_alias IS NOT NULL) OR(action IN('BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent') AND sender='Station' AND control_alias IS NULL)),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,wire_hash),UNIQUE(workspace_id,environment_id,run_id,rpc_alias),
 FOREIGN KEY(workspace_id,environment_id,run_id,control_alias) REFERENCES evlab.device201_command_aliases(workspace_id,environment_id,run_id,control_alias),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE);
CREATE TRIGGER device201_wire_immutable BEFORE UPDATE OR DELETE ON evlab.device201_wire_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_wire_private(workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,wire_hash text NOT NULL,
 raw_rpc_id text NOT NULL CHECK(length(raw_rpc_id) BETWEEN 1 AND 36 AND raw_rpc_id!~'[[:cntrl:]]'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,wire_hash),FOREIGN KEY(workspace_id,environment_id,run_id,wire_hash) REFERENCES evlab.device201_wire_metadata ON DELETE CASCADE);
CREATE TRIGGER device201_wire_private_immutable BEFORE UPDATE ON evlab.device201_wire_private FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
-- Original proposal COMMIT removed; normal migrator owns the transaction.

-- SOURCE apps/api/device201/authority/schema.proposal.sql SHA256 ea8335c33956b6cc50cc420094f1e8ffa7639fca913b30696d534133ec585f4b
-- ORIGINAL AUTHORITY PROPOSAL ONLY. No migration number or normal application.
-- Depends on separately reviewed device source proposal; does not alter it.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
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
-- Original proposal COMMIT removed; normal migrator owns the transaction.

-- SOURCE apps/api/device201/effects/schema.proposal.sql SHA256 70f005a5cc72476d5f0e3f9bc144e84c3e300bb7e57ed7cb1c32b72b8ff14014
-- Inactive proposal. Apply only to owned qualification DB after source/authority proposals.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
CREATE TABLE evlab.device201_effect_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,effect_id uuid NOT NULL,
 control_alias text NOT NULL CHECK(control_alias~'^control-[1-9][0-9]{0,2}$'),origin_epoch integer NOT NULL CHECK(origin_epoch BETWEEN 1 AND 999999),
 execution_fence text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 record_kind text NOT NULL CHECK(record_kind IN('Reservation','LocalModel','LocalAvailability','ModelApplied','RuntimeApplied','AvailabilityApplied','RebootObserved','Disposition')),
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 0 AND 16),
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),state_fingerprint text CHECK(state_fingerprint~'^[a-f0-9]{64}$'),
 disposition text CHECK(disposition IN('Scheduled','Applied','Rejected','Unchanged','Unconfirmed')),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((record_kind='Reservation' AND id=effect_id AND ordinal=0) OR(record_kind<>'Reservation' AND id<>effect_id AND ordinal>0)),
 CHECK((record_kind IN('LocalModel','LocalAvailability','ModelApplied','RuntimeApplied','AvailabilityApplied','RebootObserved'))=(state_fingerprint IS NOT NULL)),
 CHECK((record_kind='Disposition')=(disposition IS NOT NULL)),
 PRIMARY KEY(workspace_id,environment_id,run_id,id),UNIQUE(workspace_id,environment_id,run_id,effect_id,ordinal),
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id,control_alias) REFERENCES evlab.device201_command_aliases(workspace_id,environment_id,run_id,control_alias)
);
CREATE UNIQUE INDEX device201_one_original_effect ON evlab.device201_effect_metadata(workspace_id,environment_id,run_id,control_alias) WHERE record_kind='Reservation';
CREATE FUNCTION evlab.device201_effect_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original evlab.device201_effect_metadata%ROWTYPE;prior_disposition text;next_ordinal integer;
BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,false) OR NOT EXISTS(
  SELECT 1 FROM evlab.runs r JOIN evlab.device201_execution_metadata ex ON(ex.workspace_id,ex.environment_id,ex.run_id,ex.execution_fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  JOIN evlab.device201_command_aliases a ON(a.workspace_id,a.environment_id,a.run_id)=(r.workspace_id,r.environment_id,r.id)
  JOIN evlab.device201_command_metadata c ON(c.workspace_id,c.environment_id,c.run_id,c.id)=(a.workspace_id,a.environment_id,a.run_id,a.command_id)
  JOIN evlab.device201_authority_metadata au ON(au.workspace_id,au.environment_id,au.run_id,au.kind,au.resource_id)=(c.workspace_id,c.environment_id,c.run_id,'Command',c.id::text)
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND r.execution_phase='Executing' AND r.started_at+INTERVAL '5 minutes'>clock_timestamp() AND r.evidence_expired_at IS NULL
   AND ex.source_fingerprint=NEW.source_fingerprint AND c.source_fingerprint=NEW.source_fingerprint AND au.source_fingerprint=NEW.source_fingerprint
   AND a.control_alias=NEW.control_alias AND a.origin_epoch=NEW.origin_epoch
   AND c.operation IN('deviceControls201.reset','deviceControls201.availability','deviceControls201.setVariables')
 ) THEN RAISE EXCEPTION 'Current original effect context required' USING ERRCODE='23514';END IF;
 IF NEW.record_kind<>'Reservation' THEN
  SELECT * INTO original FROM evlab.device201_effect_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.effect_id) AND m.record_kind='Reservation';
  IF NOT FOUND OR(original.control_alias,original.origin_epoch,original.execution_fence,original.source_fingerprint) IS DISTINCT FROM(NEW.control_alias,NEW.origin_epoch,NEW.execution_fence,NEW.source_fingerprint) THEN
   RAISE EXCEPTION 'Original immutable effect reservation required' USING ERRCODE='23514';END IF;
  SELECT coalesce(max(m.ordinal),0)+1 INTO next_ordinal FROM evlab.device201_effect_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.effect_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.effect_id);
  IF NEW.ordinal<>next_ordinal THEN RAISE EXCEPTION 'Append-only effect observation ordinal required' USING ERRCODE='23514';END IF;
  SELECT m.disposition INTO prior_disposition FROM evlab.device201_effect_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.effect_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.effect_id) AND m.record_kind='Disposition' ORDER BY ordinal DESC LIMIT 1;
  IF prior_disposition IS NOT NULL AND(prior_disposition<>'Scheduled' OR NEW.record_kind='Disposition' AND NEW.disposition NOT IN('Applied','Unconfirmed')) THEN
   RAISE EXCEPTION 'Terminal effect cannot receive a late upgrade or new observation' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END$$;
CREATE TRIGGER device201_effect_context BEFORE INSERT ON evlab.device201_effect_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_effect_context();
CREATE TRIGGER device201_effect_immutable BEFORE UPDATE OR DELETE ON evlab.device201_effect_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_effect_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,id),
 FOREIGN KEY(workspace_id,environment_id,run_id,id) REFERENCES evlab.device201_effect_metadata ON DELETE CASCADE
);
CREATE FUNCTION evlab.device201_effect_payload_birth() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.device201_effect_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.id)
  AND m.xmin=pg_current_xact_id()::xid AND m.recorded_at>=transaction_timestamp()) THEN
  RAISE EXCEPTION 'Original effect payload cannot be reconstructed after admission' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_effect_payload_birth BEFORE INSERT ON evlab.device201_effect_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_effect_payload_birth();
CREATE TRIGGER device201_effect_payload_immutable BEFORE UPDATE ON evlab.device201_effect_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();

CREATE TABLE evlab.device201_drain_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,
 execution_fence text NOT NULL,wire_epoch integer NOT NULL CHECK(wire_epoch BETWEEN 1 AND 999999),
 reason text NOT NULL CHECK(reason IN('Terminal','Reboot','Disconnect')),
 runtime_revision integer NOT NULL CHECK(runtime_revision BETWEEN 1 AND 2147483646),
 source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),frontier integer NOT NULL CHECK(frontier BETWEEN 0 AND 4096),
 frontier_fingerprint text NOT NULL CHECK(frontier_fingerprint~'^[a-f0-9]{64}$'),deadline timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp()),
 PRIMARY KEY(workspace_id,environment_id,run_id,id),UNIQUE(workspace_id,environment_id,run_id,wire_epoch),
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence) ON DELETE CASCADE
);
CREATE FUNCTION evlab.device201_drain_context() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,NEW.reason='Terminal') OR NOT EXISTS(
  SELECT 1 FROM evlab.runs r JOIN evlab.device201_execution_metadata ex ON(ex.workspace_id,ex.environment_id,ex.run_id,ex.execution_fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  JOIN evlab.device201_runtime_state s ON(s.workspace_id,s.environment_id,s.run_id,s.execution_fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id,q.fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND ex.source_fingerprint=NEW.source_fingerprint AND s.revision=NEW.runtime_revision AND r.evidence_expired_at IS NULL
   AND NEW.recorded_at=date_trunc('milliseconds',NEW.recorded_at) AND NEW.recorded_at>=date_trunc('milliseconds',transaction_timestamp()) AND NEW.recorded_at<=date_trunc('milliseconds',clock_timestamp()) AND NEW.recorded_at>=r.started_at
   AND q.online_reserved_at IS NOT NULL AND q.online_released_at IS NULL AND q.quality='Observed'
   AND((NEW.reason='Terminal' AND r.execution_phase='Cleanup' AND q.state='Executing'
    AND r.cleanup_started_at IS NOT NULL AND r.cleanup_deadline=r.cleanup_started_at+INTERVAL '30 seconds'
    -- Source bodies use canonical milliseconds. Floor the original common
    -- deadline conservatively; never round it up or replace its first value.
    AND NEW.deadline=date_trunc('milliseconds',r.cleanup_deadline))
   OR(NEW.reason IN('Reboot','Disconnect') AND r.execution_phase='Executing' AND q.state='Executing'
    -- The original run end can also carry microseconds. The private source
    -- serializes its earlier millisecond floor, including near-run-end caps.
    AND NEW.deadline=date_trunc('milliseconds',LEAST(r.started_at+INTERVAL '5 minutes',NEW.recorded_at+INTERVAL '30 seconds'))))
   AND NEW.deadline>clock_timestamp()
 ) THEN RAISE EXCEPTION 'Original owned drain deadline/fence/reservation required' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_drain_context BEFORE INSERT ON evlab.device201_drain_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_drain_context();
CREATE TRIGGER device201_drain_immutable BEFORE UPDATE OR DELETE ON evlab.device201_drain_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TABLE evlab.device201_drain_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,id),
 FOREIGN KEY(workspace_id,environment_id,run_id,id) REFERENCES evlab.device201_drain_metadata ON DELETE CASCADE
);
CREATE FUNCTION evlab.device201_drain_payload_birth() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.device201_drain_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.id)
  AND m.xmin=pg_current_xact_id()::xid AND m.recorded_at>=date_trunc('milliseconds',transaction_timestamp())) THEN
  RAISE EXCEPTION 'Original drain payload cannot be reconstructed' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_drain_payload_birth BEFORE INSERT ON evlab.device201_drain_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_drain_payload_birth();
CREATE TRIGGER device201_drain_payload_immutable BEFORE UPDATE ON evlab.device201_drain_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
CREATE TABLE evlab.device201_drain_finishes(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,drain_id uuid NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),
 socket_closed boolean NOT NULL,captures_drained boolean NOT NULL,reason text CHECK(reason~'^[A-Z_]{1,64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((socket_closed AND captures_drained AND reason IS NULL) OR reason IS NOT NULL),
 PRIMARY KEY(workspace_id,environment_id,run_id,drain_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,drain_id) REFERENCES evlab.device201_drain_metadata ON DELETE CASCADE
);
-- Actual socket/capture observations come from the mandatory owned transport adapter.
-- These constraints never substitute booleans for actual transport/source qualification.
-- Existing original caps survive cancel for observations only; this grants no
-- new allocation, application, replay or execution authority and never extends time.
CREATE FUNCTION evlab.device201_drain_finish_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original evlab.device201_drain_metadata%ROWTYPE;
BEGIN
 SELECT * INTO original FROM evlab.device201_drain_metadata d
  WHERE(d.workspace_id,d.environment_id,d.run_id,d.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.drain_id)
   AND evlab.active_run_fence(d.workspace_id,d.environment_id,d.run_id,d.execution_fence,true)
   AND d.deadline>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'Current original bounded drain required' USING ERRCODE='23514';END IF;
 -- Complete needs original unexpired source/private seed/reservation. A reasoned
 -- Uncertain observation can record source loss, but cannot fabricate Complete.
 IF NEW.socket_closed AND NEW.captures_drained AND NEW.reason IS NULL AND NOT EXISTS(
  SELECT 1 FROM evlab.runs r
  JOIN evlab.device201_execution_metadata ex ON(ex.workspace_id,ex.environment_id,ex.run_id,ex.execution_fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  JOIN evlab.device201_run_metadata m ON(m.workspace_id,m.environment_id,m.run_id)=(r.workspace_id,r.environment_id,r.id)
  JOIN evlab.device201_run_payloads p ON(p.workspace_id,p.environment_id,p.run_id)=(m.workspace_id,m.environment_id,m.run_id)
  JOIN evlab.device201_run_secrets k ON(k.workspace_id,k.environment_id,k.run_id)=(m.workspace_id,m.environment_id,m.run_id)
  JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id,q.fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  JOIN evlab.device201_drain_payloads dp ON(dp.workspace_id,dp.environment_id,dp.run_id,dp.id)=(r.workspace_id,r.environment_id,r.id,original.id)
  WHERE(r.workspace_id,r.environment_id,r.id)=(original.workspace_id,original.environment_id,original.run_id)
   AND r.fence=original.execution_fence AND r.evidence_expired_at IS NULL
   AND r.snapshot->>'protocol'='OCPP 2.0.1' AND r.snapshot->>'profile'='local-ocpp201-device-controls@1'
   AND r.execution_phase IN('Executing','Cleanup')
   AND ex.source_fingerprint=original.source_fingerprint AND m.source_fingerprint=original.source_fingerprint AND p.fingerprint=original.source_fingerprint
   AND p.recorded_at<=ex.recorded_at AND k.recorded_at<=ex.recorded_at
   AND p.payload->>'format'='local-device201-source@1'
   AND p.payload->'context'=jsonb_build_object('workspaceId',r.workspace_id,'environmentId',r.environment_id,'runId',r.id,'stationId',r.station_id)
   AND p.payload->>'identitySeedFingerprint'=m.identity_seed_fingerprint
   AND encode(sha256(convert_to(k.identity_seed,'UTF8')),'hex')=m.identity_seed_fingerprint
   AND q.online_reserved_at IS NOT NULL AND q.online_released_at IS NULL AND q.quality='Observed' AND q.state='Executing'
 ) THEN RAISE EXCEPTION 'Complete requires original unexpired drain source and reservation' USING ERRCODE='23514';END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER device201_drain_finish_context BEFORE INSERT ON evlab.device201_drain_finishes FOR EACH ROW EXECUTE FUNCTION evlab.device201_drain_finish_context();
CREATE TRIGGER device201_drain_finish_immutable BEFORE UPDATE OR DELETE ON evlab.device201_drain_finishes FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
-- Original proposal COMMIT removed; normal migrator owns the transaction.

-- SOURCE apps/api/device201/provenance.schema.proposal.sql SHA256 c4dd2edf2db5d66eb72d097c1e6c51da9a15fe7c3a9f987afef6093667e6389b
-- INACTIVE ORIGINAL PROPOSAL. No migration number, no normal-migrator import.
-- Requires the separately reviewed source + original-authority proposals first.
-- This SQL is structural defense only. Actual owned birth/cause, canonical hashes
-- and fresh original IAM must be resolved in the SAME transaction by mandatory
-- factory/guard ports. No table value alone proves live actor/permission.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
CREATE TABLE evlab.device201_producer_bindings(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 subject_kind text NOT NULL CHECK(subject_kind IN('TransactionCore','WireIdentity')),
 subject_id text NOT NULL,subject_fingerprint text NOT NULL CHECK(subject_fingerprint~'^[a-f0-9]{64}$'),
 -- Core CREATION epoch is immutable here even when old entry_metadata.epoch=null.
 -- RPC epoch is its actual allocated wire epoch. No max(frame) inference.
 subject_epoch integer NOT NULL CHECK(subject_epoch BETWEEN 1 AND 999999),
 source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),execution_fence text NOT NULL,
 birth_fingerprint text NOT NULL CHECK(birth_fingerprint~'^[a-f0-9]{64}$'),
 session_kind text GENERATED ALWAYS AS('Session'::text) STORED,
 session_resource_id text GENERATED ALWAYS AS(run_id) STORED,
 session_authority_fingerprint text NOT NULL CHECK(session_authority_fingerprint~'^[a-f0-9]{64}$'),
 binding_fingerprint text NOT NULL CHECK(binding_fingerprint~'^[a-f0-9]{64}$'),
 origin_count smallint NOT NULL CHECK(origin_count BETWEEN 0 AND 3),
 producer_fingerprint text,coordinator_fingerprint text,
 automatic_reason text CHECK(automatic_reason IN('PowerUpBoot','InitialStatus','Heartbeat')),
 event_core_kind text GENERATED ALWAYS AS('TransactionCore'::text) STORED,
 event_core_id text,event_core_fingerprint text,event_creation_epoch integer,
 attempt_ordinal smallint,offline boolean,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,subject_kind,subject_id),
 UNIQUE(workspace_id,environment_id,run_id,subject_kind,subject_id,subject_fingerprint,subject_epoch),
 FOREIGN KEY(workspace_id,environment_id,run_id,subject_kind,subject_id)
  REFERENCES evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence)
  REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence),
 FOREIGN KEY(workspace_id,environment_id,run_id,session_kind,session_resource_id)
  REFERENCES evlab.device201_authority_metadata(workspace_id,environment_id,run_id,kind,resource_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,event_core_kind,event_core_id,event_core_fingerprint,event_creation_epoch)
  REFERENCES evlab.device201_producer_bindings(workspace_id,environment_id,run_id,subject_kind,subject_id,subject_fingerprint,subject_epoch),
 CHECK((origin_count=0 AND automatic_reason IS NOT NULL AND producer_fingerprint IS NULL AND coordinator_fingerprint IS NULL AND subject_kind='WireIdentity')
    OR(origin_count BETWEEN 1 AND 3 AND automatic_reason IS NULL AND producer_fingerprint IS NOT NULL AND producer_fingerprint~'^[a-f0-9]{64}$')),
 CHECK(coordinator_fingerprint IS NULL OR coordinator_fingerprint~'^[a-f0-9]{64}$'),
 CHECK(subject_kind<>'TransactionCore' OR(coordinator_fingerprint IS NULL AND automatic_reason IS NULL)),
 CHECK((event_core_id IS NULL AND event_core_fingerprint IS NULL AND event_creation_epoch IS NULL AND attempt_ordinal IS NULL AND offline IS NULL)
    OR(subject_kind='WireIdentity' AND event_core_id IS NOT NULL AND event_core_fingerprint~'^[a-f0-9]{64}$'
      AND event_creation_epoch BETWEEN 1 AND 999999 AND attempt_ordinal BETWEEN 1 AND 3 AND offline IS NOT NULL))
);
CREATE TABLE evlab.device201_producer_origins(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 subject_kind text NOT NULL,subject_id text NOT NULL,ordinal smallint NOT NULL CHECK(ordinal BETWEEN 1 AND 3),
 origin_kind text NOT NULL CHECK(origin_kind IN('Command','ManualStep')),resource_id text NOT NULL,
 resource_fingerprint text NOT NULL CHECK(resource_fingerprint~'^[a-f0-9]{64}$'),
 authority_fingerprint text NOT NULL CHECK(authority_fingerprint~'^[a-f0-9]{64}$'),
 request_fingerprint text NOT NULL CHECK(request_fingerprint~'^[a-f0-9]{64}$'),
 claim_fingerprint text NOT NULL CHECK(claim_fingerprint~'^[a-f0-9]{64}$'),
 origin_fingerprint text NOT NULL CHECK(origin_fingerprint~'^[a-f0-9]{64}$'),
 origin_epoch integer NOT NULL CHECK(origin_epoch BETWEEN 1 AND 999999),
 step_id uuid,control_alias text,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,subject_kind,subject_id,ordinal),
 UNIQUE(workspace_id,environment_id,run_id,subject_kind,subject_id,origin_kind,resource_id),
 UNIQUE(workspace_id,environment_id,run_id,subject_kind,subject_id,origin_fingerprint),
 FOREIGN KEY(workspace_id,environment_id,run_id,subject_kind,subject_id)
  REFERENCES evlab.device201_producer_bindings ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id,origin_kind,resource_id)
  REFERENCES evlab.device201_authority_metadata(workspace_id,environment_id,run_id,kind,resource_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,step_id)
  REFERENCES evlab.device201_step_claims(workspace_id,environment_id,run_id,step_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,control_alias)
  REFERENCES evlab.device201_command_aliases(workspace_id,environment_id,run_id,control_alias),
 CHECK((origin_kind='ManualStep' AND step_id IS NOT NULL AND resource_id=step_id::text AND control_alias IS NULL)
    OR(origin_kind='Command' AND step_id IS NULL AND control_alias IS NOT NULL))
);
CREATE FUNCTION evlab.device201_producer_birth() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE e evlab.device201_entry_metadata%ROWTYPE;w evlab.device201_wire_metadata%ROWTYPE;
BEGIN
 SELECT * INTO e FROM evlab.device201_entry_metadata m
 WHERE(m.workspace_id,m.environment_id,m.run_id,m.kind,m.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.subject_kind,NEW.subject_id)
  AND m.xmin=pg_current_xact_id()::xid;
 IF NOT FOUND OR e.fingerprint<>NEW.subject_fingerprint
 OR NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,false)
 OR NOT EXISTS(SELECT 1 FROM evlab.device201_execution_metadata x
  JOIN evlab.device201_run_metadata d USING(workspace_id,environment_id,run_id)
  JOIN evlab.device201_run_payloads p USING(workspace_id,environment_id,run_id)
  JOIN evlab.device201_run_secrets k USING(workspace_id,environment_id,run_id)
  JOIN evlab.device201_authority_metadata a ON(a.workspace_id,a.environment_id,a.run_id,a.kind,a.resource_id)=(x.workspace_id,x.environment_id,x.run_id,'Session',x.run_id)
  JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(x.workspace_id,x.environment_id,x.run_id)
  JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id,q.fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  WHERE(x.workspace_id,x.environment_id,x.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND x.execution_fence=NEW.execution_fence AND x.source_fingerprint=NEW.source_fingerprint AND d.source_fingerprint=x.source_fingerprint
   AND a.source_fingerprint=x.source_fingerprint AND a.authority_fingerprint=NEW.session_authority_fingerprint
   AND r.execution_phase='Executing' AND r.evidence_expired_at IS NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp()
   AND q.state='Executing' AND q.online_reserved_at IS NOT NULL AND q.online_released_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM evlab.device201_source_faults f WHERE(f.workspace_id,f.environment_id,f.run_id)=(x.workspace_id,x.environment_id,x.run_id))) THEN
  RAISE EXCEPTION 'Original same-transaction producer subject and active source required' USING ERRCODE='23514';END IF;
 IF NEW.subject_kind='WireIdentity' THEN
  SELECT * INTO w FROM evlab.device201_wire_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.rpc_alias)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.subject_id)
   AND m.xmin=pg_current_xact_id()::xid;
  IF NOT FOUND OR w.epoch<>NEW.subject_epoch OR e.epoch IS DISTINCT FROM w.epoch
   OR(w.action='TransactionEvent')<>(NEW.event_core_id IS NOT NULL)
   OR NEW.automatic_reason='PowerUpBoot' AND w.action<>'BootNotification'
   OR NEW.automatic_reason='InitialStatus' AND w.action<>'StatusNotification'
   OR NEW.automatic_reason='Heartbeat' AND w.action<>'Heartbeat' THEN
   RAISE EXCEPTION 'Exact newly allocated RPC source required' USING ERRCODE='23514';END IF;
 ELSE
  IF e.epoch IS NOT NULL AND e.epoch<>NEW.subject_epoch THEN RAISE EXCEPTION 'Core birth epoch cannot change' USING ERRCODE='23514';END IF;
 END IF;
 -- The actual factory verifies birth_fingerprint, cause and owned epoch against
 -- its original actor reference, then rechecks after the outer fence wait. SQL
 -- deliberately does not fabricate an owner from null entry epoch or latestframe.
 RETURN NEW;
END$$;
CREATE TRIGGER device201_producer_birth BEFORE INSERT ON evlab.device201_producer_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_producer_birth();
CREATE FUNCTION evlab.device201_producer_origin() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p evlab.device201_producer_bindings%ROWTYPE;
BEGIN
 SELECT * INTO p FROM evlab.device201_producer_bindings b
 WHERE(b.workspace_id,b.environment_id,b.run_id,b.subject_kind,b.subject_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.subject_kind,NEW.subject_id)
  AND b.xmin=pg_current_xact_id()::xid;
 IF NOT FOUND OR NEW.origin_epoch>p.subject_epoch OR NOT EXISTS(
  SELECT 1 FROM evlab.device201_authority_metadata a
  WHERE(a.workspace_id,a.environment_id,a.run_id,a.kind,a.resource_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.origin_kind,NEW.resource_id)
   AND a.source_fingerprint=p.source_fingerprint AND a.authority_fingerprint=NEW.authority_fingerprint AND a.request_fingerprint=NEW.request_fingerprint) THEN
  RAISE EXCEPTION 'Original producer authority source required' USING ERRCODE='23514';END IF;
 IF NEW.origin_kind='ManualStep' THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_step_claims c
   JOIN evlab.device201_step_metadata s ON(s.workspace_id,s.environment_id,s.run_id,s.id)=(c.workspace_id,c.environment_id,c.run_id,c.step_id)
   WHERE(c.workspace_id,c.environment_id,c.run_id,c.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id)
    AND c.execution_fence=p.execution_fence AND c.origin_epoch=NEW.origin_epoch
    AND c.resource_fingerprint=NEW.resource_fingerprint AND c.authority_fingerprint=NEW.authority_fingerprint
    AND s.source_fingerprint=p.source_fingerprint AND s.resource_fingerprint=c.resource_fingerprint
    AND s.authority_fingerprint=c.authority_fingerprint AND s.request_fingerprint=NEW.request_fingerprint) THEN
   RAISE EXCEPTION 'Exact original step claim required' USING ERRCODE='23514';END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_command_aliases c
   JOIN evlab.device201_command_metadata m ON(m.workspace_id,m.environment_id,m.run_id,m.id)=(c.workspace_id,c.environment_id,c.run_id,c.command_id)
   WHERE(c.workspace_id,c.environment_id,c.run_id,c.control_alias)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.control_alias)
    AND c.command_id::text=NEW.resource_id AND c.origin_epoch=NEW.origin_epoch AND m.source_fingerprint=p.source_fingerprint) THEN
   RAISE EXCEPTION 'Exact original command claim required' USING ERRCODE='23514';END IF;
 END IF;
 -- Canonical command resource / claim / origin fingerprints are independently
 -- recomputed by mandatory same-TX resolver, never trusted caller fields.
 RETURN NEW;
END$$;
CREATE TRIGGER device201_producer_origin BEFORE INSERT ON evlab.device201_producer_origins FOR EACH ROW EXECUTE FUNCTION evlab.device201_producer_origin();
CREATE FUNCTION evlab.device201_producer_complete(w text,e text,r text,k text,i text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE b evlab.device201_producer_bindings%ROWTYPE;n integer;mx integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.runs x WHERE(x.workspace_id,x.environment_id,x.id)=(w,e,r)) THEN RETURN;END IF;
 SELECT * INTO b FROM evlab.device201_producer_bindings x WHERE(x.workspace_id,x.environment_id,x.run_id,x.subject_kind,x.subject_id)=(w,e,r,k,i);
 IF NOT FOUND THEN RAISE EXCEPTION 'Subject cannot commit without original producer binding' USING ERRCODE='23514';END IF;
 SELECT count(*),max(ordinal) INTO n,mx FROM evlab.device201_producer_origins x
 WHERE(x.workspace_id,x.environment_id,x.run_id,x.subject_kind,x.subject_id)=(w,e,r,k,i);
 IF n<>b.origin_count OR(n>0 AND mx<>n)
 OR b.producer_fingerprint IS NOT NULL AND NOT EXISTS(SELECT 1 FROM evlab.device201_producer_origins x WHERE(x.workspace_id,x.environment_id,x.run_id,x.subject_kind,x.subject_id)=(w,e,r,k,i) AND x.origin_fingerprint=b.producer_fingerprint)
 OR b.coordinator_fingerprint IS NOT NULL AND NOT EXISTS(SELECT 1 FROM evlab.device201_producer_origins x WHERE(x.workspace_id,x.environment_id,x.run_id,x.subject_kind,x.subject_id)=(w,e,r,k,i) AND x.origin_fingerprint=b.coordinator_fingerprint)
 OR EXISTS(SELECT 1 FROM evlab.device201_producer_origins x WHERE(x.workspace_id,x.environment_id,x.run_id,x.subject_kind,x.subject_id)=(w,e,r,k,i) AND x.origin_fingerprint IS DISTINCT FROM b.producer_fingerprint AND x.origin_fingerprint IS DISTINCT FROM b.coordinator_fingerprint) THEN
  RAISE EXCEPTION 'Incomplete or unused producer origin vector' USING ERRCODE='23514';END IF;
 IF b.event_core_id IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_producer_bindings c
   WHERE(c.workspace_id,c.environment_id,c.run_id,c.subject_kind,c.subject_id,c.subject_fingerprint,c.subject_epoch)=(w,e,r,'TransactionCore',b.event_core_id,b.event_core_fingerprint,b.event_creation_epoch)
    AND c.source_fingerprint=b.source_fingerprint AND c.execution_fence=b.execution_fence
    AND c.session_authority_fingerprint=b.session_authority_fingerprint AND c.producer_fingerprint=b.producer_fingerprint) THEN
   RAISE EXCEPTION 'Replay retains exact original event producer' USING ERRCODE='23514';END IF;
  IF b.coordinator_fingerprint IS NOT NULL AND NOT EXISTS(
   SELECT 1 FROM evlab.device201_producer_origins o
   JOIN evlab.device201_authority_metadata a ON(a.workspace_id,a.environment_id,a.run_id,a.kind,a.resource_id)=(o.workspace_id,o.environment_id,o.run_id,o.origin_kind,o.resource_id)
   LEFT JOIN evlab.device201_step_metadata s ON(s.workspace_id,s.environment_id,s.run_id,s.id)=(o.workspace_id,o.environment_id,o.run_id,o.step_id)
   WHERE(o.workspace_id,o.environment_id,o.run_id,o.subject_kind,o.subject_id)=(w,e,r,k,i)
    AND o.origin_fingerprint=b.coordinator_fingerprint AND(o.origin_kind='Command' AND a.operation='deviceControls201.reset' OR o.origin_kind='ManualStep' AND s.step_kind='Reconnect')) THEN
   RAISE EXCEPTION 'Original Reset or Reconnect coordinator required' USING ERRCODE='23514';END IF;
  IF b.offline AND(b.coordinator_fingerprint IS NULL OR b.subject_epoch<=b.event_creation_epoch)
   OR NOT b.offline AND(b.coordinator_fingerprint IS NOT NULL OR b.subject_epoch<>b.event_creation_epoch OR b.attempt_ordinal<>1) THEN
   RAISE EXCEPTION 'Explicit replay coordinator and immutable core creation epoch required' USING ERRCODE='23514';END IF;
 END IF;
END$$;
CREATE FUNCTION evlab.device201_producer_complete_entry() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.kind IN('TransactionCore','WireIdentity') THEN PERFORM evlab.device201_producer_complete(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.kind,NEW.id);END IF;RETURN NEW;END$$;
CREATE FUNCTION evlab.device201_producer_complete_binding() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 PERFORM evlab.device201_producer_complete(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.subject_kind,NEW.subject_id);RETURN NEW;END$$;
-- Trigger on SUBJECT insertion too: a writer omitting provenance cannot commit.
CREATE CONSTRAINT TRIGGER device201_producer_entry_complete AFTER INSERT ON evlab.device201_entry_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_producer_complete_entry();
CREATE CONSTRAINT TRIGGER device201_producer_binding_complete AFTER INSERT ON evlab.device201_producer_bindings DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_producer_complete_binding();
CREATE CONSTRAINT TRIGGER device201_producer_origin_complete AFTER INSERT ON evlab.device201_producer_origins DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_producer_complete_binding();
CREATE TRIGGER device201_producer_bindings_immutable BEFORE UPDATE OR DELETE ON evlab.device201_producer_bindings FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TRIGGER device201_producer_origins_immutable BEFORE UPDATE OR DELETE ON evlab.device201_producer_origins FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
-- Normal retention must retain these metadata references. Existing private
-- source/request/authority loss makes resolution unavailable; NEVER reinsert.
-- Original proposal COMMIT removed; normal migrator owns the transaction.

-- SOURCE apps/api/device201/connection/schema.proposal.sql SHA256 55fd8c9a1fddffc3eef9fa3f7d78301699da9eef93adadbacd7489fbd3615bc1
-- INACTIVE ORIGINAL PROPOSAL: outside the migrator, never applied by this work.
-- Requires reviewed source/authority/effects/provenance proposals. SQL structure
-- does not prove an actual owned actor or current IAM; mandatory same-TX ports do.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
CREATE TABLE evlab.device201_handshake_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,
 pair_id uuid NOT NULL,wire_epoch integer NOT NULL CHECK(wire_epoch BETWEEN 1 AND 999999),
 runtime_revision integer NOT NULL CHECK(runtime_revision>=1),execution_fence text NOT NULL,
 source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL,
 PRIMARY KEY(workspace_id,environment_id,run_id,id),
 UNIQUE(workspace_id,environment_id,run_id,pair_id),
 UNIQUE(workspace_id,environment_id,run_id,wire_epoch),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.run_reservations(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence),
 CHECK(recorded_at=date_trunc('milliseconds',recorded_at))
);
CREATE TABLE evlab.device201_handshake_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,payload jsonb NOT NULL,
 PRIMARY KEY(workspace_id,environment_id,run_id,id),
 FOREIGN KEY(workspace_id,environment_id,run_id,id) REFERENCES evlab.device201_handshake_metadata ON DELETE CASCADE,
 CHECK(jsonb_typeof(payload)='object')
);
CREATE TABLE evlab.device201_connection_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN('Detached','Attached','Unplug')),
 wire_epoch integer NOT NULL CHECK(wire_epoch BETWEEN 1 AND 999999),previous_epoch integer,
 execution_fence text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 step_id uuid NOT NULL,resource_fingerprint text NOT NULL CHECK(resource_fingerprint~'^[a-f0-9]{64}$'),
 authority_fingerprint text NOT NULL CHECK(authority_fingerprint~'^[a-f0-9]{64}$'),
 claim_fingerprint text NOT NULL CHECK(claim_fingerprint~'^[a-f0-9]{64}$'),pair_id uuid NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),recorded_at timestamptz NOT NULL,
 online_reservation_fingerprint text NOT NULL CHECK(online_reservation_fingerprint~'^[a-f0-9]{64}$'),
 closed_drain_id uuid,closed_binding_id uuid,handshake_id uuid,
 frame_kind text GENERATED ALWAYS AS('DeviceFrame'::text) STORED,
 boot_frame_id text,status_request_frame_id text,status_response_frame_id text,
 PRIMARY KEY(workspace_id,environment_id,run_id,id),
 UNIQUE(workspace_id,environment_id,run_id,kind,step_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.run_reservations(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence),
 FOREIGN KEY(workspace_id,environment_id,run_id,step_id) REFERENCES evlab.device201_step_claims,
 FOREIGN KEY(workspace_id,environment_id,run_id,closed_drain_id) REFERENCES evlab.device201_drain_finishes(workspace_id,environment_id,run_id,drain_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,closed_binding_id) REFERENCES evlab.device201_connection_metadata,
 FOREIGN KEY(workspace_id,environment_id,run_id,handshake_id) REFERENCES evlab.device201_handshake_metadata,
 FOREIGN KEY(workspace_id,environment_id,run_id,frame_kind,boot_frame_id) REFERENCES evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id),
 FOREIGN KEY(workspace_id,environment_id,run_id,frame_kind,status_request_frame_id) REFERENCES evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id),
 FOREIGN KEY(workspace_id,environment_id,run_id,frame_kind,status_response_frame_id) REFERENCES evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id),
 CHECK(recorded_at=date_trunc('milliseconds',recorded_at)),
 CHECK((kind='Attached' AND previous_epoch>=1 AND wire_epoch=previous_epoch+1 AND closed_drain_id IS NOT NULL AND closed_binding_id IS NOT NULL AND handshake_id IS NOT NULL AND boot_frame_id IS NOT NULL AND status_request_frame_id IS NOT NULL AND status_response_frame_id IS NOT NULL)
  OR(kind='Detached' AND previous_epoch IS NULL AND closed_drain_id IS NOT NULL AND closed_binding_id IS NULL AND handshake_id IS NULL AND boot_frame_id IS NULL AND status_request_frame_id IS NULL AND status_response_frame_id IS NULL)
  OR(kind='Unplug' AND previous_epoch IS NULL AND closed_drain_id IS NULL AND closed_binding_id IS NULL AND handshake_id IS NULL AND boot_frame_id IS NULL AND status_request_frame_id IS NULL AND status_response_frame_id IS NULL))
);
CREATE UNIQUE INDEX device201_connection_epoch_once ON evlab.device201_connection_metadata(workspace_id,environment_id,run_id,kind,wire_epoch) WHERE kind IN('Detached','Attached');
CREATE TABLE evlab.device201_connection_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,id uuid NOT NULL,payload jsonb NOT NULL,
 PRIMARY KEY(workspace_id,environment_id,run_id,id),
 FOREIGN KEY(workspace_id,environment_id,run_id,id) REFERENCES evlab.device201_connection_metadata ON DELETE CASCADE,
 CHECK(jsonb_typeof(payload)='object')
);
CREATE FUNCTION evlab.device201_connection_birth() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,false)
 OR NOT EXISTS(SELECT 1 FROM evlab.device201_execution_metadata x
  JOIN evlab.device201_run_payloads p USING(workspace_id,environment_id,run_id)
  JOIN evlab.device201_run_secrets k USING(workspace_id,environment_id,run_id)
  JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(x.workspace_id,x.environment_id,x.run_id)
  JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id,q.fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  WHERE(x.workspace_id,x.environment_id,x.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND x.execution_fence=NEW.execution_fence AND x.source_fingerprint=NEW.source_fingerprint
   AND r.execution_phase='Executing' AND r.evidence_expired_at IS NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp()
   AND q.state='Executing' AND q.quality='Observed' AND q.online_reserved_at IS NOT NULL AND q.online_released_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM evlab.device201_source_faults f WHERE(f.workspace_id,f.environment_id,f.run_id)=(x.workspace_id,x.environment_id,x.run_id))) THEN
  RAISE EXCEPTION 'Original executing connection source required' USING ERRCODE='23514';END IF;
 IF TG_TABLE_NAME='device201_connection_metadata' THEN
 IF NOT EXISTS(
  SELECT 1 FROM evlab.device201_step_claims c JOIN evlab.device201_step_metadata s
   ON(s.workspace_id,s.environment_id,s.run_id,s.id)=(c.workspace_id,c.environment_id,c.run_id,c.step_id)
  WHERE(c.workspace_id,c.environment_id,c.run_id,c.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id)
   AND c.execution_fence=NEW.execution_fence AND c.resource_fingerprint=NEW.resource_fingerprint AND c.authority_fingerprint=NEW.authority_fingerprint
   AND s.source_fingerprint=NEW.source_fingerprint AND s.resource_fingerprint=c.resource_fingerprint AND s.authority_fingerprint=c.authority_fingerprint
   AND s.step_kind=CASE NEW.kind WHEN 'Detached' THEN 'Disconnect' WHEN 'Attached' THEN 'Reconnect' ELSE 'Unplug' END
   AND c.origin_epoch=CASE NEW.kind WHEN 'Attached' THEN NEW.previous_epoch ELSE NEW.wire_epoch END) THEN
  RAISE EXCEPTION 'Exact original claimed connection step required' USING ERRCODE='23514';END IF;
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER device201_handshake_birth BEFORE INSERT ON evlab.device201_handshake_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_connection_birth();
CREATE TRIGGER device201_connection_birth BEFORE INSERT ON evlab.device201_connection_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_connection_birth();
CREATE FUNCTION evlab.device201_connection_payload_birth() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
 IF TG_TABLE_NAME='device201_handshake_payloads' THEN
  SELECT count(*) INTO n FROM evlab.device201_handshake_metadata m
   WHERE(m.workspace_id,m.environment_id,m.run_id,m.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.id)
    AND m.xmin=pg_current_xact_id()::xid AND NEW.payload->>'format'='local-device201-handshake@1'
    AND NEW.payload->>'sourceFingerprint'=m.source_fingerprint AND NEW.payload->>'executionFence'=m.execution_fence
    AND NEW.payload->>'pairId'=m.pair_id::text AND(NEW.payload->>'wireEpoch')::integer=m.wire_epoch
    AND(NEW.payload->>'runtimeRevision')::integer=m.runtime_revision AND NEW.payload->>'protocol'='ocpp2.0.1'
    AND NEW.payload->>'recordedAt'=to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 ELSE
  SELECT count(*) INTO n FROM evlab.device201_connection_metadata m
   WHERE(m.workspace_id,m.environment_id,m.run_id,m.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.id)
    AND m.xmin=pg_current_xact_id()::xid AND NEW.payload->>'format'='local-device201-connection-payload@1'
    AND NEW.payload->'proof'->>'sourceFingerprint'=m.source_fingerprint AND NEW.payload->'proof'->>'executionFence'=m.execution_fence
    AND NEW.payload->'proof'->>'kind'=m.kind AND(NEW.payload->'proof'->>'wireEpoch')::integer=m.wire_epoch
    AND NEW.payload->'proof'->'originalStep'->>'id'=m.step_id::text
    AND NEW.payload->'proof'->'originalStep'->>'fingerprint'=m.resource_fingerprint
    AND NEW.payload->>'authorityFingerprint'=m.authority_fingerprint AND NEW.payload->>'claimFingerprint'=m.claim_fingerprint
    AND NEW.payload->>'pairId'=m.pair_id::text
    AND NEW.payload->>'recordedAt'=to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 END IF;
 IF n<>1 THEN RAISE EXCEPTION 'Original same-transaction connection payload required' USING ERRCODE='23514';END IF;RETURN NEW;
END$$;
CREATE TRIGGER device201_handshake_payload_birth BEFORE INSERT ON evlab.device201_handshake_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_connection_payload_birth();
CREATE TRIGGER device201_connection_payload_birth BEFORE INSERT ON evlab.device201_connection_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_connection_payload_birth();
CREATE FUNCTION evlab.device201_connection_complete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)) THEN RETURN NEW;END IF;
 IF TG_TABLE_NAME='device201_handshake_metadata' THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_handshake_payloads p
   WHERE(p.workspace_id,p.environment_id,p.run_id,p.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.id))
  OR NOT EXISTS(SELECT 1 FROM evlab.device201_connection_metadata c
   WHERE(c.workspace_id,c.environment_id,c.run_id,c.handshake_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.id)
    AND c.kind='Attached' AND c.pair_id=NEW.pair_id AND c.wire_epoch=NEW.wire_epoch AND c.source_fingerprint=NEW.source_fingerprint AND c.execution_fence=NEW.execution_fence) THEN
   RAISE EXCEPTION 'Handshake must belong to complete original Attached proof' USING ERRCODE='23514';END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_connection_payloads p
   WHERE(p.workspace_id,p.environment_id,p.run_id,p.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.id)) THEN
   RAISE EXCEPTION 'Connection proof requires original payload' USING ERRCODE='23514';END IF;
  IF NEW.kind<>'Unplug' AND NOT EXISTS(
   SELECT 1 FROM evlab.device201_drain_metadata d JOIN evlab.device201_drain_finishes f
    ON(f.workspace_id,f.environment_id,f.run_id,f.drain_id)=(d.workspace_id,d.environment_id,d.run_id,d.id)
   JOIN evlab.device201_drain_payloads p ON(p.workspace_id,p.environment_id,p.run_id,p.id)=(d.workspace_id,d.environment_id,d.run_id,d.id)
   WHERE(d.workspace_id,d.environment_id,d.run_id,d.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.closed_drain_id)
    AND d.reason='Disconnect' AND d.execution_fence=NEW.execution_fence AND d.source_fingerprint=NEW.source_fingerprint
    AND d.wire_epoch=CASE NEW.kind WHEN 'Attached' THEN NEW.previous_epoch ELSE NEW.wire_epoch END
    AND f.socket_closed AND f.captures_drained AND f.reason IS NULL AND f.recorded_at>=d.recorded_at AND f.recorded_at<=d.deadline) THEN
   RAISE EXCEPTION 'Original historical Complete close required' USING ERRCODE='23514';END IF;
  IF NEW.kind='Attached' AND NOT EXISTS(
   SELECT 1 FROM evlab.device201_connection_metadata c JOIN evlab.device201_handshake_metadata h
    ON(h.workspace_id,h.environment_id,h.run_id,h.id)=(c.workspace_id,c.environment_id,c.run_id,NEW.handshake_id)
   JOIN evlab.device201_entry_metadata b ON(b.workspace_id,b.environment_id,b.run_id,b.kind,b.id)=(c.workspace_id,c.environment_id,c.run_id,'DeviceFrame',NEW.boot_frame_id)
   JOIN evlab.device201_entry_metadata q ON(q.workspace_id,q.environment_id,q.run_id,q.kind,q.id)=(c.workspace_id,c.environment_id,c.run_id,'DeviceFrame',NEW.status_request_frame_id)
   JOIN evlab.device201_entry_metadata a ON(a.workspace_id,a.environment_id,a.run_id,a.kind,a.id)=(c.workspace_id,c.environment_id,c.run_id,'DeviceFrame',NEW.status_response_frame_id)
   WHERE(c.workspace_id,c.environment_id,c.run_id,c.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.closed_binding_id)
    AND c.kind='Detached' AND c.wire_epoch=NEW.previous_epoch AND c.closed_drain_id=NEW.closed_drain_id
    AND c.execution_fence=NEW.execution_fence AND c.source_fingerprint=NEW.source_fingerprint
    AND h.pair_id=NEW.pair_id AND h.wire_epoch=NEW.wire_epoch AND h.execution_fence=NEW.execution_fence AND h.source_fingerprint=NEW.source_fingerprint
    AND q.epoch=NEW.wire_epoch AND a.epoch=NEW.wire_epoch AND b.sequence<q.sequence AND q.sequence<a.sequence) THEN
   RAISE EXCEPTION 'Exact previous close/current handshake/ordered Status pair required' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END$$;
CREATE CONSTRAINT TRIGGER device201_handshake_complete AFTER INSERT ON evlab.device201_handshake_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_connection_complete();
CREATE CONSTRAINT TRIGGER device201_connection_complete AFTER INSERT ON evlab.device201_connection_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_connection_complete();
CREATE TRIGGER device201_handshake_immutable BEFORE UPDATE OR DELETE ON evlab.device201_handshake_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TRIGGER device201_connection_immutable BEFORE UPDATE OR DELETE ON evlab.device201_connection_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
CREATE TRIGGER device201_handshake_payload_immutable BEFORE UPDATE ON evlab.device201_handshake_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
CREATE TRIGGER device201_connection_payload_immutable BEFORE UPDATE ON evlab.device201_connection_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_payload_immutable();
-- Metadata remains; normal run-private retention may delete only these payloads.
-- Missing originals never regenerate; SQL deliberately cannot rebind an actor.
-- Original proposal COMMIT removed; normal migrator owns the transaction.

-- SOURCE apps/api/device201/steps/schema.proposal.sql SHA256 4199b3c11568ca390814e01605ee3b332e109b052985ca60d1a3e60ca4f8898d
-- Inactive original proposal. Source+authority proposals required; normal migrator excluded.
-- Current IAM, private actor branch identity and canonical hash checks remain mandatory in service.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
CREATE TABLE evlab.device201_step_checkpoint_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,step_id uuid NOT NULL,
 execution_fence text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 resource_fingerprint text NOT NULL CHECK(resource_fingerprint~'^[a-f0-9]{64}$'),
 step_kind text NOT NULL CHECK(step_kind IN('Plug','Authorize','BeginCharging','Meter','Stop','Unplug','Disconnect','Reconnect')),
 wire_epoch integer NOT NULL CHECK(wire_epoch BETWEEN 1 AND 999999),fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,step_id) REFERENCES evlab.device201_step_claims ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence)
);
CREATE FUNCTION evlab.device201_step_checkpoint_context() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,false) OR NOT EXISTS(
  SELECT 1 FROM evlab.runs r JOIN evlab.device201_execution_metadata ex ON(ex.workspace_id,ex.environment_id,ex.run_id,ex.execution_fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  JOIN evlab.device201_step_claims c ON(c.workspace_id,c.environment_id,c.run_id)=(r.workspace_id,r.environment_id,r.id)
  JOIN evlab.device201_step_metadata s ON(s.workspace_id,s.environment_id,s.run_id,s.id)=(c.workspace_id,c.environment_id,c.run_id,c.step_id)
  JOIN evlab.device201_run_payloads p ON(p.workspace_id,p.environment_id,p.run_id)=(r.workspace_id,r.environment_id,r.id)
  WHERE(r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id) AND c.step_id=NEW.step_id
   AND c.execution_fence=NEW.execution_fence AND c.origin_epoch=NEW.wire_epoch AND c.resource_fingerprint=NEW.resource_fingerprint
   AND s.resource_fingerprint=NEW.resource_fingerprint AND s.source_fingerprint=NEW.source_fingerprint AND s.step_kind=NEW.step_kind
   AND ex.source_fingerprint=NEW.source_fingerprint AND p.fingerprint=NEW.source_fingerprint
   AND r.execution_phase='Executing' AND r.evidence_expired_at IS NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp()
 ) THEN RAISE EXCEPTION 'Original active Step claim and source required' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_step_checkpoint_context BEFORE INSERT ON evlab.device201_step_checkpoint_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_step_checkpoint_context();
CREATE TRIGGER device201_step_checkpoint_immutable BEFORE UPDATE OR DELETE ON evlab.device201_step_checkpoint_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TABLE evlab.device201_step_checkpoint_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,step_id uuid NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=65536),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_id),FOREIGN KEY(workspace_id,environment_id,run_id,step_id) REFERENCES evlab.device201_step_checkpoint_metadata ON DELETE CASCADE
);
CREATE FUNCTION evlab.device201_step_checkpoint_payload_birth() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.device201_step_checkpoint_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id)
  AND m.xmin=pg_current_xact_id()::xid AND m.recorded_at>=transaction_timestamp()
  AND NEW.payload->>'format'='local-device201-step-checkpoint@1' AND NEW.payload->>'sourceFingerprint'=m.source_fingerprint
  AND NEW.payload->>'executionFence'=m.execution_fence AND NEW.payload#>>'{original,id}'=m.step_id::text AND NEW.payload#>>'{original,fingerprint}'=m.resource_fingerprint
  AND NEW.payload->>'stepKind'=m.step_kind AND(NEW.payload#>>'{before,wireEpoch}')::integer=m.wire_epoch)
 THEN RAISE EXCEPTION 'Original Step checkpoint body must be born with metadata' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_step_checkpoint_payload_birth BEFORE INSERT ON evlab.device201_step_checkpoint_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_step_checkpoint_payload_birth();
CREATE TRIGGER device201_step_checkpoint_payload_immutable BEFORE UPDATE ON evlab.device201_step_checkpoint_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_immutable();

CREATE TABLE evlab.device201_step_outcome_metadata(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,step_id uuid NOT NULL,
 execution_fence text NOT NULL,source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 checkpoint_fingerprint text NOT NULL CHECK(checkpoint_fingerprint~'^[a-f0-9]{64}$'),fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),
 local_outcome text NOT NULL CHECK(local_outcome IN('Applied','Unchanged','Rejected','Unconfirmed')),
 effect text NOT NULL CHECK(effect IN('NotApplicable','Applied','Unchanged','Rejected','Unconfirmed')),
 delivery text NOT NULL CHECK(delivery IN('NotApplicable','Acknowledged','Pending')),completion text NOT NULL CHECK(completion IN('Completed','Unconfirmed')),
 inventory_count integer NOT NULL CHECK(inventory_count BETWEEN 1 AND 4096),inventory_fingerprint text NOT NULL CHECK(inventory_fingerprint~'^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_id),
 CHECK((local_outcome='Unconfirmed')=(completion='Unconfirmed')),
 FOREIGN KEY(workspace_id,environment_id,run_id,step_id) REFERENCES evlab.device201_step_checkpoint_metadata ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,environment_id,run_id,execution_fence) REFERENCES evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence)
);
CREATE FUNCTION evlab.device201_step_outcome_context() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT evlab.active_run_fence(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.execution_fence,false) OR NOT EXISTS(
  SELECT 1 FROM evlab.device201_step_checkpoint_metadata c JOIN evlab.device201_step_checkpoint_payloads p USING(workspace_id,environment_id,run_id,step_id)
  JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(c.workspace_id,c.environment_id,c.run_id)
  WHERE(c.workspace_id,c.environment_id,c.run_id,c.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id)
   AND c.execution_fence=NEW.execution_fence AND c.source_fingerprint=NEW.source_fingerprint AND c.fingerprint=NEW.checkpoint_fingerprint
   AND r.execution_phase='Executing' AND r.evidence_expired_at IS NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp()
 ) THEN RAISE EXCEPTION 'Original Step checkpoint/source required; missing body cannot regenerate' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_step_outcome_context BEFORE INSERT ON evlab.device201_step_outcome_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_step_outcome_context();
CREATE TRIGGER device201_step_outcome_immutable BEFORE UPDATE OR DELETE ON evlab.device201_step_outcome_metadata FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE TABLE evlab.device201_step_outcome_payloads(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,step_id uuid NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=65536),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_id),FOREIGN KEY(workspace_id,environment_id,run_id,step_id) REFERENCES evlab.device201_step_outcome_metadata ON DELETE CASCADE
);
CREATE FUNCTION evlab.device201_step_outcome_payload_birth() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.device201_step_outcome_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id)
  AND m.xmin=pg_current_xact_id()::xid AND m.recorded_at>=transaction_timestamp() AND NEW.payload->>'format'='local-device201-step-outcome@1'
  AND NEW.payload->>'sourceFingerprint'=m.source_fingerprint AND NEW.payload->>'executionFence'=m.execution_fence AND NEW.payload#>>'{original,id}'=m.step_id::text
  AND NEW.payload->>'checkpointFingerprint'=m.checkpoint_fingerprint AND NEW.payload->>'local'=m.local_outcome AND NEW.payload->>'delivery'=m.delivery
  AND NEW.payload->>'effect'=m.effect AND NEW.payload->>'completion'=m.completion AND(NEW.payload#>>'{inventory,count}')::integer=m.inventory_count AND NEW.payload#>>'{inventory,fingerprint}'=m.inventory_fingerprint)
 THEN RAISE EXCEPTION 'Original Step outcome body must be born with metadata' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_step_outcome_payload_birth BEFORE INSERT ON evlab.device201_step_outcome_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_step_outcome_payload_birth();
CREATE TRIGGER device201_step_outcome_payload_immutable BEFORE UPDATE ON evlab.device201_step_outcome_payloads FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_payload_immutable();
CREATE TABLE evlab.device201_step_outcome_sources(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,step_id uuid NOT NULL,ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 4096),
 source_kind text NOT NULL CHECK(source_kind~'^[A-Za-z0-9_.:@-]{1,128}$'),source_id text NOT NULL CHECK(source_id~'^[A-Za-z0-9_.:@-]{1,128}$'),fingerprint text NOT NULL CHECK(fingerprint~'^[a-f0-9]{64}$'),
 PRIMARY KEY(workspace_id,environment_id,run_id,step_id,ordinal),UNIQUE(workspace_id,environment_id,run_id,step_id,source_kind,source_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,step_id) REFERENCES evlab.device201_step_outcome_metadata ON DELETE CASCADE
);
CREATE FUNCTION evlab.device201_step_outcome_source_birth() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.device201_step_outcome_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id,m.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id)
  AND m.xmin=pg_current_xact_id()::xid AND NEW.ordinal<=m.inventory_count) THEN RAISE EXCEPTION 'Step evidence inventory cannot be appended later' USING ERRCODE='23514';END IF;RETURN NEW;END$$;
CREATE TRIGGER device201_step_outcome_source_birth BEFORE INSERT ON evlab.device201_step_outcome_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_step_outcome_source_birth();
CREATE TRIGGER device201_step_outcome_source_immutable BEFORE UPDATE OR DELETE ON evlab.device201_step_outcome_sources FOR EACH ROW EXECUTE FUNCTION evlab.device201_authority_immutable();
CREATE FUNCTION evlab.device201_step_record_complete() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE count_found integer;first_found integer;last_found integer;
BEGIN
 IF TG_TABLE_NAME='device201_step_checkpoint_metadata' THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_step_checkpoint_payloads p WHERE(p.workspace_id,p.environment_id,p.run_id,p.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id)) THEN RAISE EXCEPTION 'Original checkpoint body missing' USING ERRCODE='23514';END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_step_outcome_payloads p WHERE(p.workspace_id,p.environment_id,p.run_id,p.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id)) THEN RAISE EXCEPTION 'Original outcome body missing' USING ERRCODE='23514';END IF;
  SELECT count(*),min(ordinal),max(ordinal) INTO count_found,first_found,last_found FROM evlab.device201_step_outcome_sources s WHERE(s.workspace_id,s.environment_id,s.run_id,s.step_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.step_id);
  IF count_found<>NEW.inventory_count OR first_found<>1 OR last_found<>NEW.inventory_count THEN RAISE EXCEPTION 'Complete original Step inventory required' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END$$;
CREATE CONSTRAINT TRIGGER device201_step_checkpoint_complete AFTER INSERT ON evlab.device201_step_checkpoint_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_step_record_complete();
CREATE CONSTRAINT TRIGGER device201_step_outcome_complete AFTER INSERT ON evlab.device201_step_outcome_metadata DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION evlab.device201_step_record_complete();
-- Original proposal COMMIT removed; normal migrator owns the transaction.

-- SOURCE apps/api/device201/volume/schema.proposal.sql SHA256 e64742a62f303b6e00be922fe88387dc7de4bb4fddaa65316fef0bbccbf97679
-- INACTIVE ORIGINAL PROPOSAL. No migration number; no normal application.
-- Install AFTER source/authority/effects/provenance/connection/Step proposals,
-- before ANY device run admission. Existing rows are deliberately NOT backfilled.
-- Logical UTF8 row-envelope accounting, not physical heap/index/WAL size.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM evlab.device201_run_metadata) THEN
  RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_REQUIRES_EMPTY_PROFILE' USING ERRCODE='23514';
 END IF;
END$$;
CREATE TABLE evlab.device201_evidence_volume(
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 source_fingerprint text NOT NULL CHECK(source_fingerprint~'^[a-f0-9]{64}$'),
 budget_limit bigint NOT NULL DEFAULT 16777216 CHECK(budget_limit=16777216),
 spent_bytes bigint NOT NULL DEFAULT 0 CHECK(spent_bytes BETWEEN 0 AND 16777216),
 charged_rows bigint NOT NULL DEFAULT 0 CHECK(charged_rows BETWEEN 0 AND 16777216),
 recorded_at timestamptz NOT NULL,
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.device201_run_metadata ON DELETE CASCADE
);
-- Internal mutations are caused only by the fixed accounting triggers. Ordinary
-- callers cannot reset/delete/recreate the ledger while its parent exists.
-- Database owner DDL/trigger disabling is trusted administration, not IAM proof.
CREATE FUNCTION evlab.device201_volume_guard() RETURNS trigger LANGUAGE plpgsql
SECURITY DEFINER SET search_path=pg_catalog,evlab AS $$ BEGIN
 IF TG_OP='TRUNCATE' THEN
  RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_IMMUTABLE' USING ERRCODE='23514';
 ELSIF TG_OP='DELETE' THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_run_metadata m
   WHERE(m.workspace_id,m.environment_id,m.run_id)=(OLD.workspace_id,OLD.environment_id,OLD.run_id)) THEN RETURN OLD;END IF;
  RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_IMMUTABLE' USING ERRCODE='23514';
 END IF;
 IF pg_trigger_depth()<2 THEN
  RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_INTERNAL_WRITE_REQUIRED' USING ERRCODE='23514';
 END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.spent_bytes<>0 OR NEW.charged_rows<>0 OR NEW.budget_limit<>16777216 OR NOT EXISTS(
   SELECT 1 FROM evlab.device201_run_metadata m
   WHERE(m.workspace_id,m.environment_id,m.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
    AND m.source_fingerprint=NEW.source_fingerprint AND m.recorded_at=NEW.recorded_at
    AND m.xmin=pg_current_xact_id()::xid) THEN
   RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_ORIGINAL_BIRTH_REQUIRED' USING ERRCODE='23514';END IF;
 ELSE
  IF(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.source_fingerprint,NEW.budget_limit,NEW.recorded_at)
    IS DISTINCT FROM(OLD.workspace_id,OLD.environment_id,OLD.run_id,OLD.source_fingerprint,OLD.budget_limit,OLD.recorded_at)
   OR NEW.spent_bytes<=OLD.spent_bytes OR NEW.charged_rows<>OLD.charged_rows+1 THEN
   RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_IMMUTABLE' USING ERRCODE='23514';END IF;
 END IF;RETURN NEW;
END$$;
CREATE TRIGGER device201_volume_guard BEFORE INSERT OR UPDATE OR DELETE ON evlab.device201_evidence_volume
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_volume_guard();
CREATE TRIGGER device201_volume_no_truncate BEFORE TRUNCATE ON evlab.device201_evidence_volume
 FOR EACH STATEMENT EXECUTE FUNCTION evlab.device201_volume_guard();

CREATE FUNCTION evlab.device201_account_volume() RETURNS trigger LANGUAGE plpgsql
SECURITY DEFINER SET search_path=pg_catalog,evlab AS $$
DECLARE row_body jsonb;extension_body jsonb;ledger_body jsonb;debit bigint;declared bigint;result bigint;
BEGIN
 -- Closed relation identities; no dynamic SQL or caller-selected identifier.
 IF TG_RELID NOT IN(
  'evlab.device201_run_metadata'::regclass,
  'evlab.device201_run_payloads'::regclass,
  'evlab.device201_run_secrets'::regclass,
  'evlab.device201_execution_metadata'::regclass,
  'evlab.device201_runtime_state'::regclass,
  'evlab.device201_command_metadata'::regclass,
  'evlab.device201_command_payloads'::regclass,
  'evlab.device201_command_aliases'::regclass,
  'evlab.device201_source_faults'::regclass,
  'evlab.device201_entry_metadata'::regclass,
  'evlab.device201_entry_payloads'::regclass,
  'evlab.device201_wire_metadata'::regclass,
  'evlab.device201_wire_private'::regclass,
  'evlab.device201_authority_metadata'::regclass,
  'evlab.device201_authority_payloads'::regclass,
  'evlab.device201_resource_request_payloads'::regclass,
  'evlab.device201_step_metadata'::regclass,
  'evlab.device201_step_claims'::regclass,
  'evlab.device201_effect_metadata'::regclass,
  'evlab.device201_effect_payloads'::regclass,
  'evlab.device201_drain_metadata'::regclass,
  'evlab.device201_drain_payloads'::regclass,
  'evlab.device201_drain_finishes'::regclass,
  'evlab.device201_producer_bindings'::regclass,
  'evlab.device201_producer_origins'::regclass,
  'evlab.device201_handshake_metadata'::regclass,
  'evlab.device201_handshake_payloads'::regclass,
  'evlab.device201_connection_metadata'::regclass,
  'evlab.device201_connection_payloads'::regclass,
  'evlab.device201_step_checkpoint_metadata'::regclass,
  'evlab.device201_step_checkpoint_payloads'::regclass,
  'evlab.device201_step_outcome_metadata'::regclass,
  'evlab.device201_step_outcome_payloads'::regclass,
  'evlab.device201_step_outcome_sources'::regclass
 ) OR(TG_OP<>'INSERT' AND NOT(TG_TABLE_NAME='device201_runtime_state' AND TG_OP='UPDATE')) THEN
  RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_TABLE_REQUIRED' USING ERRCODE='23514';END IF;
 row_body:=to_jsonb(NEW);
 declared:=CASE WHEN TG_TABLE_NAME='device201_entry_metadata' THEN(row_body->>'byte_length')::bigint ELSE 0 END;
 debit:=greatest(octet_length(convert_to(row_body::text,'UTF8'))::bigint,declared)
  +octet_length(convert_to('evlab.'||TG_TABLE_NAME,'UTF8'))+128;
 IF TG_TABLE_NAME='device201_run_metadata' THEN
  -- Only the original successful parent INSERT can create a fresh budget.
  INSERT INTO evlab.device201_evidence_volume(workspace_id,environment_id,run_id,source_fingerprint,recorded_at)
   VALUES(NEW.workspace_id,NEW.environment_id,NEW.run_id,NEW.source_fingerprint,NEW.recorded_at);
  SELECT to_jsonb(e) INTO extension_body FROM evlab.device201_extension_payloads e
   WHERE(e.workspace_id,e.environment_id,e.revision_id)=(NEW.workspace_id,NEW.environment_id,NEW.extension_revision_id) FOR SHARE OF e;
  IF extension_body IS NULL THEN RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_EXTENSION_REQUIRED' USING ERRCODE='23514';END IF;
  SELECT to_jsonb(v) INTO ledger_body FROM evlab.device201_evidence_volume v
   WHERE(v.workspace_id,v.environment_id,v.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id);
  -- Count selected shared original bytes once per run, and ledger birth once.
  debit:=debit+octet_length(convert_to(extension_body::text,'UTF8'))
   +octet_length(convert_to('evlab.device201_extension_payloads','UTF8'))+128
   +octet_length(convert_to(ledger_body::text,'UTF8'))
   +octet_length(convert_to('evlab.device201_evidence_volume','UTF8'))+128;
 END IF;
 IF debit<1 OR debit>16777216 THEN
  RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_LIMIT' USING ERRCODE='23514';END IF;
 -- One transactional row lock serializes every device evidence writer. On a
 -- concurrent committed change READ COMMITTED rechecks the remaining predicate;
 -- stronger-isolation serialization failures must be handled by the caller.
 UPDATE evlab.device201_evidence_volume v SET spent_bytes=v.spent_bytes+debit,charged_rows=v.charged_rows+1
  WHERE(v.workspace_id,v.environment_id,v.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND v.spent_bytes<=v.budget_limit-debit RETURNING spent_bytes INTO result;
 IF NOT FOUND THEN
  IF NOT EXISTS(SELECT 1 FROM evlab.device201_evidence_volume v
   WHERE(v.workspace_id,v.environment_id,v.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)) THEN
   RAISE EXCEPTION 'DEVICE_EVIDENCE_LEDGER_REQUIRED' USING ERRCODE='23514';END IF;
  RAISE EXCEPTION 'DEVICE_EVIDENCE_VOLUME_LIMIT' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_run_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_run_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_run_secrets
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_execution_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT OR UPDATE ON evlab.device201_runtime_state
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_command_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_command_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_command_aliases
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_source_faults
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_entry_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_entry_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_wire_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_wire_private
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_authority_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_authority_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_resource_request_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_step_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_step_claims
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_effect_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_effect_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_drain_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_drain_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_drain_finishes
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_producer_bindings
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_producer_origins
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_handshake_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_handshake_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_connection_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_connection_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_step_checkpoint_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_step_checkpoint_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_step_outcome_metadata
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_step_outcome_payloads
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
CREATE TRIGGER device201_volume_account AFTER INSERT ON evlab.device201_step_outcome_sources
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_account_volume();
-- No DELETE accounting trigger exists: expiry/purge never refunds spent bytes.
-- Default PUBLIC table/function privileges are explicitly closed. Actual
-- deployment roles and owner-level administration remain centrally configured.
REVOKE ALL ON evlab.device201_evidence_volume FROM PUBLIC;
REVOKE ALL ON FUNCTION evlab.device201_volume_guard() FROM PUBLIC;
REVOKE ALL ON FUNCTION evlab.device201_account_volume() FROM PUBLIC;
-- Original proposal COMMIT removed; normal migrator owns the transaction.

-- SOURCE apps/api/device201/results/schema.proposal.sql SHA256 c001da914ac390a087aa6748166d1ef1e1853fa38b469bdbd964f3aa4e66b6b9
-- INACTIVE original assessed-device proposal. Never loaded by the normal migrator.
-- Requires source, original authority, effects, producer, connection, Step and volume proposals.
-- Actor/current IAM/typed body/source hashes remain mandatory in SAME-client factories.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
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
-- Original proposal COMMIT removed; normal migrator owns the transaction.

-- SOURCE apps/api/device201/results/namespace.proposal.sql SHA256 2ab68d69091202e2a607823482b134677eb9a2c940e90eabea4e11299cd3993e
-- INACTIVE ORIGINAL PROPOSAL ONLY. No normal migration or automatic application.
-- Required after source/volume/results proposals for queued no-execution reads.
-- Contract: local-device201-result-namespace@1. No legacy row rewrite/backfill.
-- Original proposal BEGIN removed; normal migrator owns the transaction.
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
-- Original proposal COMMIT removed; normal migrator owns the transaction.

CREATE TABLE evlab.device201_journal_schema_installation(
 revision text PRIMARY KEY CHECK(revision='local-device201-journal-schema@1'),
 proposal_set_sha256 text NOT NULL CHECK(proposal_set_sha256='bd245ecf55d876b638434bdcaff0d5cd2d81646fbb599a0e381a33df5ce65bf0')
);
INSERT INTO evlab.device201_journal_schema_installation VALUES('local-device201-journal-schema@1','bd245ecf55d876b638434bdcaff0d5cd2d81646fbb599a0e381a33df5ce65bf0');
CREATE TRIGGER device201_journal_installation_immutable BEFORE UPDATE OR DELETE ON evlab.device201_journal_schema_installation
 FOR EACH ROW EXECUTE FUNCTION evlab.device201_immutable();
REVOKE ALL ON evlab.device201_journal_schema_installation FROM PUBLIC;
