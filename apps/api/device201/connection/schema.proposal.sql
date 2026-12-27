-- INACTIVE ORIGINAL PROPOSAL: outside the migrator, never applied by this work.
-- Requires reviewed source/authority/effects/provenance proposals. SQL structure
-- does not prove an actual owned actor or current IAM; mandatory same-TX ports do.
BEGIN;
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
COMMIT;
