-- Inactive opt-in transient-validation proposal. Requires the existing reviewed
-- offline_trace_imports/payloads schema (migration051); not migration052.
-- No raw NDJSON/body/digest or client-provided validation verdict is stored.
BEGIN;
CREATE TABLE evlab.offline_trace_payload_imports (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,
 product_sha256 text NOT NULL CHECK(length(product_sha256)=64 AND product_sha256 ~ '^[a-f0-9]{64}$'),
 product_byte_length integer NOT NULL CHECK(product_byte_length BETWEEN 1 AND 16777216),
 projection_sha256 text NOT NULL CHECK(length(projection_sha256)=64 AND projection_sha256 ~ '^[a-f0-9]{64}$'),
 projection_byte_length integer NOT NULL CHECK(projection_byte_length BETWEEN 1 AND 16777216),
 report_sha256 text NOT NULL CHECK(length(report_sha256)=64 AND report_sha256 ~ '^[a-f0-9]{64}$'),
 report_byte_length integer NOT NULL CHECK(report_byte_length BETWEEN 1 AND 16777216),
 review_state text NOT NULL DEFAULT 'Quarantined' CHECK(review_state IN('Quarantined','Reviewed')),
 reviewed_by text,reviewed_at timestamptz,content_created boolean NOT NULL DEFAULT false,
 PRIMARY KEY(workspace_id,environment_id,id),
 UNIQUE(workspace_id,environment_id,id,product_sha256),
 FOREIGN KEY(workspace_id,environment_id,id) REFERENCES evlab.offline_trace_imports(workspace_id,environment_id,id),
 CHECK((review_state='Quarantined' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
       (review_state='Reviewed' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE TABLE evlab.offline_trace_payload_contents (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,
 projection text NOT NULL,report text NOT NULL,
 PRIMARY KEY(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id,id) REFERENCES evlab.offline_trace_payload_imports(workspace_id,environment_id,id),
 -- The existing six-operation delete/expiry path removes the parent envelope
 -- body. Its actual FK cascade removes this body without learning new fields.
 FOREIGN KEY(workspace_id,environment_id,id) REFERENCES evlab.offline_trace_import_payloads(workspace_id,environment_id,id) ON DELETE CASCADE
);
CREATE TABLE evlab.offline_trace_payload_keys (
 workspace_id text NOT NULL,environment_id text NOT NULL,principal text NOT NULL,
 operation text NOT NULL CHECK(operation='traceImports.validateCreate'),
 key text NOT NULL CHECK(length(key)=64 AND key ~ '^[a-f0-9]{64}$'),
 product_sha256 text NOT NULL CHECK(length(product_sha256)=64 AND product_sha256 ~ '^[a-f0-9]{64}$'),resource_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,principal,operation,key),
 FOREIGN KEY(workspace_id,environment_id,resource_id,product_sha256) REFERENCES evlab.offline_trace_payload_imports(workspace_id,environment_id,id,product_sha256)
);
CREATE FUNCTION evlab.offline_trace_projection_metadata_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original evlab.offline_trace_imports;
BEGIN
 SELECT * INTO original FROM evlab.offline_trace_imports WHERE(workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.id) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Projection requires original trace metadata' USING ERRCODE='23514';END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.review_state<>'Quarantined' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL OR NEW.content_created OR NOT original.content_created OR original.deleted_at IS NOT NULL OR original.expired_at IS NOT NULL OR original.expires_at<=clock_timestamp() THEN
   RAISE EXCEPTION 'Projection must begin quarantined on live original content' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
 END IF;
 IF ROW(NEW.workspace_id,NEW.environment_id,NEW.id,NEW.product_sha256,NEW.product_byte_length,NEW.projection_sha256,NEW.projection_byte_length,NEW.report_sha256,NEW.report_byte_length)
  IS DISTINCT FROM ROW(OLD.workspace_id,OLD.environment_id,OLD.id,OLD.product_sha256,OLD.product_byte_length,OLD.projection_sha256,OLD.projection_byte_length,OLD.report_sha256,OLD.report_byte_length)
  OR OLD.content_created AND NOT NEW.content_created
  OR OLD.review_state='Reviewed' AND (NEW.review_state<>'Reviewed' OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at) THEN
  RAISE EXCEPTION 'Projection original metadata is immutable' USING ERRCODE='23514';
 END IF;
 IF OLD.review_state<>'Reviewed' AND NEW.review_state='Reviewed' THEN
  IF original.state<>'Reviewed' OR original.deleted_at IS NOT NULL OR original.expired_at IS NOT NULL OR original.expires_at<=clock_timestamp() OR NOT EXISTS(SELECT 1 FROM evlab.offline_trace_payload_contents WHERE(workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.id)) THEN
   RAISE EXCEPTION 'Projection review requires both live original layers' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER offline_trace_projection_metadata_guard BEFORE INSERT OR UPDATE ON evlab.offline_trace_payload_imports FOR EACH ROW EXECUTE FUNCTION evlab.offline_trace_projection_metadata_guard();
CREATE FUNCTION evlab.offline_trace_projection_birth() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original evlab.offline_trace_imports;meta evlab.offline_trace_payload_imports;parent_body text;combined text;p jsonb;r jsonb;
BEGIN
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Projection content is immutable' USING ERRCODE='23514';END IF;
 SELECT * INTO original FROM evlab.offline_trace_imports WHERE(workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.id) FOR UPDATE;
 IF NOT FOUND OR original.deleted_at IS NOT NULL OR original.expired_at IS NOT NULL OR original.expires_at<=clock_timestamp() THEN
  RAISE EXCEPTION 'Projection content cannot be recreated' USING ERRCODE='23514';
 END IF;
 SELECT * INTO meta FROM evlab.offline_trace_payload_imports WHERE(workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.id) FOR UPDATE;
 IF NOT FOUND OR meta.content_created THEN RAISE EXCEPTION 'Projection content cannot be recreated' USING ERRCODE='23514';END IF;
 SELECT bundle INTO parent_body FROM evlab.offline_trace_import_payloads WHERE(workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.id) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Projection requires original envelope content' USING ERRCODE='23514';END IF;
 p=NEW.projection::jsonb;r=NEW.report::jsonb;
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR p->>'format' IS DISTINCT FROM 'local-offline-trace-safe-fields@1' OR p->>'protocol' IS DISTINCT FROM original.protocol OR p->>'coverage' IS DISTINCT FROM 'SelectedAllowlistedFieldsOnly' OR p->>'validation' IS DISTINCT FROM 'WireSchemaNotValidated' OR p->>'deviceEffect' IS DISTINCT FROM 'NotEvaluated' OR p->>'testAcceptance' IS DISTINCT FROM 'NotEvaluated'
 OR jsonb_typeof(r) IS DISTINCT FROM 'object' OR r->>'format' IS DISTINCT FROM 'local-offline-trace-payload-checks@1' OR r->>'coverage' IS DISTINCT FROM 'LocalSelectedPayloadSchemaOnly' OR r->>'sourceAuthenticity' IS DISTINCT FROM 'NotProven' OR r->>'deviceEffect' IS DISTINCT FROM 'NotEvaluated' OR r->>'testAcceptance' IS DISTINCT FROM 'NotEvaluated' OR r->'provenance'->>'protocol' IS DISTINCT FROM original.protocol
 OR jsonb_typeof(p->'events') IS DISTINCT FROM 'array' OR jsonb_typeof(r->'events') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Projection requires the bounded sanitized product' USING ERRCODE='23514';
 END IF;
 IF jsonb_array_length(p->'events')<>original.event_count OR jsonb_array_length(r->'events')<>original.event_count THEN
  RAISE EXCEPTION 'Projection original event count is required' USING ERRCODE='23514';
 END IF;
 combined='{"envelope":'||to_json(parent_body)::text||',"projection":'||to_json(NEW.projection)::text||',"report":'||to_json(NEW.report)::text||'}';
 IF octet_length(NEW.projection)<>meta.projection_byte_length OR encode(sha256(convert_to(NEW.projection,'UTF8')),'hex')<>meta.projection_sha256
 OR octet_length(NEW.report)<>meta.report_byte_length OR encode(sha256(convert_to(NEW.report,'UTF8')),'hex')<>meta.report_sha256
 OR octet_length(combined)<>meta.product_byte_length OR encode(sha256(convert_to(combined,'UTF8')),'hex')<>meta.product_sha256 THEN
  RAISE EXCEPTION 'Projection product fingerprint is required' USING ERRCODE='23514';
 END IF;
 UPDATE evlab.offline_trace_payload_imports SET content_created=true WHERE(workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER offline_trace_projection_birth BEFORE INSERT OR UPDATE ON evlab.offline_trace_payload_contents FOR EACH ROW EXECUTE FUNCTION evlab.offline_trace_projection_birth();
CREATE FUNCTION evlab.offline_trace_projection_key_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Projection original key is immutable' USING ERRCODE='23514';END $$;
CREATE TRIGGER offline_trace_projection_key_guard BEFORE UPDATE ON evlab.offline_trace_payload_keys FOR EACH ROW EXECUTE FUNCTION evlab.offline_trace_projection_key_guard();
COMMIT;
