-- DEV-088 proposal; apply only through the separately reviewed integration.
-- Not migration050. No normal schema/data is changed by adding this file.
BEGIN;
CREATE TABLE evlab.offline_trace_imports (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,
 created_by text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+INTERVAL '7 days',
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 state text NOT NULL DEFAULT 'Quarantined' CHECK(state IN('Quarantined','Reviewed')),
 protocol text NOT NULL CHECK(protocol IN('OCPP1.6J','OCPP2.0.1')),
 bundle_sha256 text NOT NULL CHECK(bundle_sha256 ~ '^[a-f0-9]{64}$'),
 byte_length integer NOT NULL CHECK(byte_length BETWEEN 1 AND 16777216),
 event_count integer NOT NULL CHECK(event_count BETWEEN 1 AND 8192),
 connections integer NOT NULL CHECK(connections BETWEEN 1 AND 8192),
 rpc_aliases integer NOT NULL CHECK(rpc_aliases BETWEEN 1 AND 8192),
 timestamp_regressions integer NOT NULL CHECK(timestamp_regressions BETWEEN 0 AND 8191),
 reviewed_by text,reviewed_at timestamptz,deleted_at timestamptz,expired_at timestamptz,
 content_created boolean NOT NULL DEFAULT false,
 PRIMARY KEY(workspace_id,environment_id,id),
 UNIQUE(workspace_id,environment_id,id,bundle_sha256,byte_length),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id),
 CHECK((state='Quarantined' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
       (state='Reviewed' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(expires_at=created_at+INTERVAL '7 days')
);
CREATE TABLE evlab.offline_trace_import_payloads (
 workspace_id text NOT NULL,environment_id text NOT NULL,id text NOT NULL,
 bundle_sha256 text NOT NULL,byte_length integer NOT NULL,bundle text NOT NULL,
 PRIMARY KEY(workspace_id,environment_id,id),
 FOREIGN KEY(workspace_id,environment_id,id,bundle_sha256,byte_length)
  REFERENCES evlab.offline_trace_imports(workspace_id,environment_id,id,bundle_sha256,byte_length),
 CHECK(octet_length(bundle)=byte_length AND byte_length BETWEEN 1 AND 16777216),
 CHECK(encode(sha256(convert_to(bundle,'UTF8')),'hex')=bundle_sha256),
 CHECK(jsonb_typeof(bundle::jsonb)='object' AND bundle::jsonb->>'format'='local-offline-trace-envelope@1'
   AND bundle::jsonb->>'payloadPolicy'='AllBodiesOmitted' AND bundle::jsonb->>'validation'='WireSchemaNotValidated')
);
CREATE TABLE evlab.offline_trace_import_keys (
 workspace_id text NOT NULL,environment_id text NOT NULL,principal text NOT NULL,
 operation text NOT NULL CHECK(operation='traceImports.create'),key text NOT NULL CHECK(length(key) BETWEEN 1 AND 128),
 bundle_sha256 text NOT NULL CHECK(bundle_sha256 ~ '^[a-f0-9]{64}$'),resource_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,principal,operation,key),
 FOREIGN KEY(workspace_id,environment_id,resource_id) REFERENCES evlab.offline_trace_imports(workspace_id,environment_id,id)
);
CREATE INDEX offline_trace_import_order ON evlab.offline_trace_imports(workspace_id,environment_id,created_at DESC,id DESC);
CREATE INDEX offline_trace_import_expiry ON evlab.offline_trace_imports(expires_at) WHERE expired_at IS NULL AND deleted_at IS NULL;
CREATE FUNCTION evlab.offline_trace_metadata_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  -- The service omits both fields and uses this actual DB-clock default.
  -- Older SQL restore/test births may shorten retention; never accept future birth.
  IF NOT isfinite(NEW.created_at) OR NEW.created_at>clock_timestamp() THEN RAISE EXCEPTION 'Invalid trace birth' USING ERRCODE='23514';END IF;
  NEW.expires_at=NEW.created_at+INTERVAL '7 days';
  IF NEW.state<>'Quarantined' OR NEW.revision<>1 OR NEW.content_created OR NEW.deleted_at IS NOT NULL OR NEW.expired_at IS NOT NULL THEN
   RAISE EXCEPTION 'Trace import must begin quarantined' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
 END IF;
 IF ROW(NEW.workspace_id,NEW.environment_id,NEW.id,NEW.created_by,NEW.created_at,NEW.expires_at,NEW.protocol,NEW.bundle_sha256,NEW.byte_length,NEW.event_count,NEW.connections,NEW.rpc_aliases,NEW.timestamp_regressions)
  IS DISTINCT FROM ROW(OLD.workspace_id,OLD.environment_id,OLD.id,OLD.created_by,OLD.created_at,OLD.expires_at,OLD.protocol,OLD.bundle_sha256,OLD.byte_length,OLD.event_count,OLD.connections,OLD.rpc_aliases,OLD.timestamp_regressions)
  OR NEW.revision<OLD.revision OR OLD.content_created AND NOT NEW.content_created
  OR OLD.state='Reviewed' AND (NEW.state<>'Reviewed' OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at)
  OR OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
  OR OLD.expired_at IS NOT NULL AND NEW.expired_at IS DISTINCT FROM OLD.expired_at THEN
  RAISE EXCEPTION 'Trace import original metadata is immutable' USING ERRCODE='23514';
 END IF;
 IF NEW.expired_at IS NOT NULL AND NEW.expires_at>clock_timestamp() THEN
  RAISE EXCEPTION 'Trace evidence has not expired' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER offline_trace_metadata_guard BEFORE INSERT OR UPDATE ON evlab.offline_trace_imports FOR EACH ROW EXECUTE FUNCTION evlab.offline_trace_metadata_guard();
CREATE FUNCTION evlab.offline_trace_payload_birth() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original evlab.offline_trace_imports;
BEGIN
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Trace payload is immutable' USING ERRCODE='23514';END IF;
 SELECT * INTO original FROM evlab.offline_trace_imports WHERE(workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.id) FOR UPDATE;
 IF NOT FOUND OR original.content_created OR original.deleted_at IS NOT NULL OR original.expired_at IS NOT NULL OR original.expires_at<=clock_timestamp() THEN
  RAISE EXCEPTION 'Trace payload cannot be recreated' USING ERRCODE='23514';
 END IF;
 UPDATE evlab.offline_trace_imports SET content_created=true WHERE(workspace_id,environment_id,id)=(NEW.workspace_id,NEW.environment_id,NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER offline_trace_payload_birth BEFORE INSERT OR UPDATE ON evlab.offline_trace_import_payloads FOR EACH ROW EXECUTE FUNCTION evlab.offline_trace_payload_birth();
COMMIT;
