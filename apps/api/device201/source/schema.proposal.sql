-- ORIGINAL PROPOSAL ONLY. No migration number; not applied by normal migrator.
BEGIN;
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
COMMIT;
