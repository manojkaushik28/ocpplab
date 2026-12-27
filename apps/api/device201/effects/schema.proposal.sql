-- Inactive proposal. Apply only to owned qualification DB after source/authority proposals.
BEGIN;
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
COMMIT;
