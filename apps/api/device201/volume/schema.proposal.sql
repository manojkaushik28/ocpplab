-- INACTIVE ORIGINAL PROPOSAL. No migration number; no normal application.
-- Install AFTER source/authority/effects/provenance/connection/Step proposals,
-- before ANY device run admission. Existing rows are deliberately NOT backfilled.
-- Logical UTF8 row-envelope accounting, not physical heap/index/WAL size.
BEGIN;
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
COMMIT;
