-- Inactive original proposal. Source+authority proposals required; normal migrator excluded.
-- Current IAM, private actor branch identity and canonical hash checks remain mandatory in service.
BEGIN;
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
COMMIT;
