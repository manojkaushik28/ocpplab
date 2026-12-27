-- INACTIVE ORIGINAL PROPOSAL. No migration number, no normal-migrator import.
-- Requires the separately reviewed source + original-authority proposals first.
-- This SQL is structural defense only. Actual owned birth/cause, canonical hashes
-- and fresh original IAM must be resolved in the SAME transaction by mandatory
-- factory/guard ports. No table value alone proves live actor/permission.
BEGIN;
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
COMMIT;
