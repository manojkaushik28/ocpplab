BEGIN;
-- Original version-qualified internal storage. No existing row is relabelled.
CREATE FUNCTION evlab.immutable_ocpp201_payload() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Original OCPP 2.0.1 payloads are immutable' USING ERRCODE='23514';END $$;
CREATE FUNCTION evlab.immutable_ocpp201_metadata() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' AND NOT EXISTS(SELECT 1 FROM evlab.runs WHERE workspace_id=OLD.workspace_id AND environment_id=OLD.environment_id AND id=OLD.run_id) THEN RETURN OLD; END IF;
 RAISE EXCEPTION 'Original OCPP 2.0.1 journal metadata is append-only' USING ERRCODE='23514';
END $$;
CREATE FUNCTION evlab.ocpp201_run_context() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM evlab.runs r
  JOIN evlab.models m ON (m.workspace_id,m.environment_id,m.revision_id)=(r.workspace_id,r.environment_id,r.snapshot#>>'{model,revisionId}')
  JOIN evlab.targets t ON (t.workspace_id,t.environment_id,t.revision_id)=(r.workspace_id,r.environment_id,r.snapshot#>>'{target,revisionId}')
  JOIN evlab.suites s ON (s.workspace_id,s.environment_id,s.revision_id)=(r.workspace_id,r.environment_id,r.suite_revision_id)
  WHERE (r.workspace_id,r.environment_id,r.id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
  AND r.snapshot->>'baseline'='ocpp201-ed4-errata-2026-11-app15'
  AND r.snapshot->>'protocol'='OCPP 2.0.1'
  AND r.snapshot->>'profile'='local-ocpp201-internal@1'
  AND m.protocol='OCPP 2.0.1' AND m.schema_revision='local-ocpp201-model@1'
  AND t.kind='internal' AND t.definition->>'protocol'='ocpp2.0.1'
  AND t.definition->>'baselineId'='ocpp201-ed4-errata-2026-11-app15'
  AND s.definition->>'format'='local-ocpp201-suite@1'
  AND s.definition->>'baselineId'='ocpp201-ed4-errata-2026-11-app15') THEN
  RAISE EXCEPTION 'OCPP 2.0.1 journal requires the exact admitted context' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;

CREATE TABLE evlab.ocpp201_run_secrets (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 identity_seed text NOT NULL CHECK(identity_seed ~ '^[a-f0-9]{64}$'),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_secret_context BEFORE INSERT ON evlab.ocpp201_run_secrets FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_run_context();
CREATE TRIGGER ocpp201_secret_immutable BEFORE UPDATE ON evlab.ocpp201_run_secrets FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_payload();

CREATE TABLE evlab.ocpp201_event_metadata (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 core_id text NOT NULL CHECK(core_id ~ '^event-[1-9][0-9]{0,5}$'),transaction_alias text NOT NULL CHECK(transaction_alias ~ '^tx-[1-9][0-9]{0,5}$'),
 seq_no integer NOT NULL CHECK(seq_no BETWEEN 0 AND 255),event_type text NOT NULL CHECK(event_type IN ('Started','Updated','Ended')),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,core_id),UNIQUE(workspace_id,environment_id,run_id,transaction_alias,seq_no),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_event_context BEFORE INSERT ON evlab.ocpp201_event_metadata FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_run_context();
CREATE TRIGGER ocpp201_event_immutable BEFORE UPDATE OR DELETE ON evlab.ocpp201_event_metadata FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_metadata();
CREATE TABLE evlab.ocpp201_event_payloads (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,core_id text NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 PRIMARY KEY(workspace_id,environment_id,run_id,core_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,core_id) REFERENCES evlab.ocpp201_event_metadata(workspace_id,environment_id,run_id,core_id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_event_payload_immutable BEFORE UPDATE ON evlab.ocpp201_event_payloads FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_payload();

CREATE TABLE evlab.ocpp201_attempt_metadata (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,core_id text NOT NULL,
 record_id text NOT NULL CHECK(length(record_id) BETWEEN 1 AND 100),attempt_alias text NOT NULL CHECK(attempt_alias ~ '^attempt-[1-9][0-9]{0,5}$'),
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 1 AND 3),
 outcome text NOT NULL CHECK(outcome IN ('Prepared','Written','Acknowledged','RpcRejected','TimedOut','Unconfirmed')),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,run_id,record_id),
 UNIQUE(workspace_id,environment_id,run_id,core_id,ordinal,outcome),
 UNIQUE(workspace_id,environment_id,run_id,attempt_alias,outcome),
 FOREIGN KEY(workspace_id,environment_id,run_id,core_id) REFERENCES evlab.ocpp201_event_metadata(workspace_id,environment_id,run_id,core_id) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_attempt_immutable BEFORE UPDATE OR DELETE ON evlab.ocpp201_attempt_metadata FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_metadata();
CREATE TABLE evlab.ocpp201_attempt_payloads (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,record_id text NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),source_frame_sequence bigint,
 PRIMARY KEY(workspace_id,environment_id,run_id,record_id),
 FOREIGN KEY(workspace_id,environment_id,run_id,record_id) REFERENCES evlab.ocpp201_attempt_metadata(workspace_id,environment_id,run_id,record_id) ON DELETE CASCADE,
 FOREIGN KEY(source_frame_sequence) REFERENCES evlab.frames(sequence) ON DELETE CASCADE
);
CREATE TRIGGER ocpp201_attempt_payload_immutable BEFORE UPDATE ON evlab.ocpp201_attempt_payloads FOR EACH ROW EXECUTE FUNCTION evlab.immutable_ocpp201_payload();

-- Source references are scoped and validated again by the fenced application
-- writer. Deletion remains available to the actual retention worker.
CREATE FUNCTION evlab.ocpp201_attempt_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.source_frame_sequence IS NOT NULL AND NOT EXISTS(SELECT 1 FROM evlab.frames f
  WHERE f.sequence=NEW.source_frame_sequence AND (f.workspace_id,f.environment_id,f.run_id)=(NEW.workspace_id,NEW.environment_id,NEW.run_id)
   AND f.action='TransactionEvent' AND f.validation_reference->>'baseline'='ocpp201-ed4-errata-2026-11-app15') THEN
  RAISE EXCEPTION 'OCPP 2.0.1 attempt source must be an original scoped event frame' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ocpp201_attempt_source_guard BEFORE INSERT ON evlab.ocpp201_attempt_payloads FOR EACH ROW EXECUTE FUNCTION evlab.ocpp201_attempt_source();

CREATE FUNCTION evlab.ensure_internal_201_target(w text,e text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE expected_definition jsonb := '{"runtime":"owned-loopback","protocol":"ocpp2.0.1","implementation":"local-reference201@1","policy":"internal-201@1","baselineId":"ocpp201-ed4-errata-2026-11-app15","profile":"local-ocpp201-internal@1"}'::jsonb;
BEGIN
 IF EXISTS(SELECT 1 FROM evlab.targets t WHERE workspace_id=w AND environment_id=e AND revision_id='ocpp201-internal@1' AND (kind<>'internal' OR t.definition<>expected_definition)) THEN
  RAISE EXCEPTION 'Existing target identity conflicts with the selected independent baseline' USING ERRCODE='23514';
 END IF;
 INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind,definition)
 VALUES(w,e,'ocpp201-internal@1','Internal OCPP 2.0.1 reference','internal',expected_definition) ON CONFLICT DO NOTHING;
END $$;
SELECT evlab.ensure_internal_201_target(workspace_id,id) FROM evlab.environments;
COMMIT;
