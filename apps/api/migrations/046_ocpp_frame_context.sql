BEGIN;
ALTER TABLE evlab.frames ADD COLUMN capture_role text CHECK(capture_role IN ('Station','CSMS'));
ALTER TABLE evlab.frames ADD COLUMN capture_stage text CHECK(capture_stage IN ('Written','Received'));
ALTER TABLE evlab.frames DROP CONSTRAINT frames_schema_fault_code_check;
ALTER TABLE evlab.frames ADD CONSTRAINT frames_schema_fault_code_check CHECK(schema_fault_code IN
 ('NotImplemented','NotSupported','ProtocolError','FormationViolation','FormatViolation','PropertyConstraintViolation','OccurenceConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation'));
ALTER TABLE evlab.frames DROP CONSTRAINT frame_provenance_shape;
ALTER TABLE evlab.frames ADD CONSTRAINT frame_provenance_shape CHECK (
 (capture_ordinal IS NULL AND validation_reference IS NULL AND schema_fault_code IS NULL AND capture_role IS NULL AND capture_stage IS NULL)
 OR coalesce(capture_ordinal IS NOT NULL AND capture_role IS NULL AND capture_stage IS NULL
  AND jsonb_typeof(validation_reference)='object'
  AND validation_reference ?& ARRAY['revision','baseline','kind','schemaId','schemaPath','schemaSha256']
  AND validation_reference-ARRAY['revision','baseline','kind','schemaId','schemaPath','schemaSha256']='{}'::jsonb
  AND validation_reference->>'revision'='local-ocpp16-validation@2'
  AND validation_reference->>'baseline'='ocpp16-ed2-errata-2025-04'
  AND (CASE WHEN validation_reference->>'kind'='payload-schema' THEN
    length(validation_reference->>'schemaId') BETWEEN 1 AND 200
    AND validation_reference->>'schemaPath' ~ '^schemas/json/[A-Za-z]+[.]json$'
    AND validation_reference->>'schemaSha256' ~ '^[a-f0-9]{64}$'
   WHEN validation_reference->>'kind' IN ('rpc-error-envelope','unsupported-action') THEN
    validation_reference->'schemaId'='null'::jsonb AND validation_reference->'schemaPath'='null'::jsonb AND validation_reference->'schemaSha256'='null'::jsonb
   ELSE false END)
  AND (schema_fault_code IS NULL OR schema_fault_code IN ('NotImplemented','ProtocolError','FormationViolation','PropertyConstraintViolation','OccurenceConstraintViolation','TypeConstraintViolation'))
  AND schema_valid=(schema_fault_code IS NULL),false)
 OR coalesce(capture_ordinal IS NOT NULL AND capture_role='Station'
  AND redaction_revision='local-ocpp201-redaction@1'
  AND ((direction='out' AND capture_stage='Written') OR (direction='in' AND capture_stage='Received'))
  AND epoch ~ '^ocpp201:[1-9][0-9]{0,8}$'
  AND jsonb_typeof(validation_reference)='object'
  AND validation_reference ?& ARRAY['revision','baseline','kind','schemaId','schemaPath','schemaSha256','buildId','manifestSha256']
  AND validation_reference-ARRAY['revision','baseline','kind','schemaId','schemaPath','schemaSha256','buildId','manifestSha256']='{}'::jsonb
  AND validation_reference->>'revision'='local-ocpp201-validation@1'
  AND validation_reference->>'baseline'='ocpp201-ed4-errata-2026-11-app15'
  AND validation_reference->>'buildId' ~ '^[a-f0-9]{64}$'
  AND validation_reference->>'manifestSha256' ~ '^[a-f0-9]{64}$'
  AND (CASE WHEN validation_reference->>'kind'='payload-schema' THEN
    length(validation_reference->>'schemaId') BETWEEN 1 AND 200
    AND validation_reference->>'schemaPath' ~ '^schemas/[A-Za-z][A-Za-z0-9]*(Request|Response)[.]json$'
    AND validation_reference->>'schemaSha256' ~ '^[a-f0-9]{64}$'
   WHEN validation_reference->>'kind' IN ('rpc-error-envelope','unsupported-action') THEN
    validation_reference->'schemaId'='null'::jsonb AND validation_reference->'schemaPath'='null'::jsonb AND validation_reference->'schemaSha256'='null'::jsonb
   ELSE false END)
  AND (schema_fault_code IS NULL OR schema_fault_code IN ('NotImplemented','NotSupported','ProtocolError','FormatViolation','PropertyConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation'))
  AND schema_valid=(schema_fault_code IS NULL),false)
);

CREATE FUNCTION evlab.ocpp_frame_run_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE admitted jsonb;identity jsonb;schema_name text;
BEGIN
 IF TG_OP='UPDATE' AND OLD.validation_reference->>'baseline'='ocpp201-ed4-errata-2026-11-app15' AND NEW IS DISTINCT FROM OLD THEN
  RAISE EXCEPTION 'Original OCPP 2.0.1 captures are immutable' USING ERRCODE='23514';
 END IF;
 SELECT snapshot INTO admitted FROM evlab.runs WHERE (workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id);
 IF admitted->>'baseline'='ocpp201-ed4-errata-2026-11-app15' THEN
  IF coalesce(NEW.validation_reference->>'baseline'='ocpp201-ed4-errata-2026-11-app15'
    AND admitted->>'protocol'='OCPP 2.0.1'
    AND admitted->>'profile'='local-ocpp201-internal@1'
    AND admitted->>'transportRevision'='local-ocpp201-transport@1'
    AND NEW.validation_reference->>'buildId'=admitted#>>'{validator,buildId}'
    AND NEW.validation_reference->>'manifestSha256'=admitted#>>'{validator,manifestSha256}',false) IS NOT TRUE THEN
   RAISE EXCEPTION 'OCPP 2.0.1 frame differs from its admitted validation context' USING ERRCODE='23514';
  END IF;
  IF NEW.wire->>0 IN ('2','3') AND NEW.validation_reference->>'kind'='payload-schema' THEN
   IF NEW.action NOT IN ('BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent') THEN
    RAISE EXCEPTION 'Unselected OCPP 2.0.1 action cannot claim selected payload provenance' USING ERRCODE='23514';
   END IF;
   schema_name:=NEW.action||CASE WHEN NEW.wire->>0='2' THEN 'Request.json' ELSE 'Response.json' END;
   identity:=(admitted#>'{validator,schemas}')->schema_name;
   IF coalesce(identity->>'schemaId'=NEW.validation_reference->>'schemaId'
     AND identity->>'schemaPath'=NEW.validation_reference->>'schemaPath'
     AND identity->>'schemaSha256'=NEW.validation_reference->>'schemaSha256',false) IS NOT TRUE THEN
    RAISE EXCEPTION 'OCPP 2.0.1 frame schema differs from its admitted action' USING ERRCODE='23514';
   END IF;
  ELSIF NEW.wire->>0='4' AND NEW.validation_reference->>'kind'='rpc-error-envelope' THEN NULL;
  ELSIF NEW.action='Unsupported' AND NEW.validation_reference->>'kind'='unsupported-action' AND NOT NEW.schema_valid THEN NULL;
  ELSE RAISE EXCEPTION 'OCPP 2.0.1 frame kind is inconsistent' USING ERRCODE='23514';
  END IF;
 ELSIF NEW.validation_reference->>'baseline'='ocpp201-ed4-errata-2026-11-app15' THEN
  RAISE EXCEPTION 'OCPP 2.0.1 provenance cannot be attached to another protocol run' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER frame_admitted_protocol_context BEFORE INSERT OR UPDATE ON evlab.frames FOR EACH ROW EXECUTE FUNCTION evlab.ocpp_frame_run_context();
COMMIT;
