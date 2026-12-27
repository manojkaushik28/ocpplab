BEGIN;
ALTER TABLE evlab.frames ADD COLUMN redaction_revision text NOT NULL DEFAULT 'legacy-key-mask@1';
CREATE TABLE evlab.capture_diagnostics (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,epoch text NOT NULL DEFAULT '',code text NOT NULL,
 schema_verdict text NOT NULL DEFAULT 'Unavailable' CHECK(schema_verdict IN ('Valid','Invalid','Unavailable','Mixed')),
 severity text NOT NULL CHECK(severity IN ('Blocking','Info')),occurrences integer NOT NULL CHECK(occurrences>0),
 first_at timestamptz NOT NULL DEFAULT now(),last_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,environment_id,run_id,epoch,code),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE
);
CREATE FUNCTION evlab.capture_diagnostic_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM evlab.append_run_event(NEW.workspace_id,NEW.environment_id,NEW.run_id,
  CASE WHEN NEW.severity='Blocking' THEN 'evidence.gap' ELSE 'capture.diagnostic' END,
  jsonb_build_object('runId',NEW.run_id,'code',NEW.code,'severity',NEW.severity,'occurrences',NEW.occurrences,
    'epoch',nullif(NEW.epoch,''),'payloadStored',false,'schemaVerdict',NEW.schema_verdict));
 RETURN NEW;
END $$;
CREATE TRIGGER diagnostic_events AFTER INSERT OR UPDATE ON evlab.capture_diagnostics
 FOR EACH ROW EXECUTE FUNCTION evlab.capture_diagnostic_event();
-- Older captures keep their original verdict/timestamps; only evidence display
-- content is scrubbed. Opaque invalid/error bodies are never reconstructed.
CREATE FUNCTION evlab.redact_legacy_json(value jsonb,depth integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $legacy$
DECLARE result jsonb; item record; text_value text; clean_key text;
BEGIN
 IF depth>32 THEN RETURN to_jsonb('[REDACTED DEPTH]'::text); END IF;
 CASE jsonb_typeof(value)
 WHEN 'object' THEN
  result='{}'::jsonb;
  FOR item IN SELECT pairs.key,pairs.content FROM jsonb_each(value) AS pairs(key,content) LOOP
   clean_key=evlab.redact_legacy_json(to_jsonb(item.key),depth+1)#>>'{}';
   result=result||jsonb_build_object(clean_key,CASE WHEN lower(replace(replace(replace(item.key,'_',''),'-',''),' ','')) NOT IN ('idtaginfo','idtokeninfo') AND replace(replace(replace(item.key,'_',''),'-',''),' ','') ~* 'idtag|authorization|credentials|username|password|secret|token|iccid|imsi|serial|privatekey|apikey|accesskey|cookie|sessionid|emaid|licenseplate|email|certificate|vin'
    THEN to_jsonb('[REDACTED]'::text) ELSE evlab.redact_legacy_json(item.content,depth+1) END);
  END LOOP;RETURN result;
 WHEN 'array' THEN
  SELECT coalesce(jsonb_agg(evlab.redact_legacy_json(a.content,depth+1) ORDER BY a.ordinal),'[]'::jsonb) INTO result FROM jsonb_array_elements(value) WITH ORDINALITY AS a(content,ordinal);RETURN result;
 WHEN 'string' THEN
  text_value=value#>>'{}';
  IF text_value ~* '-----BEGIN [A-Z0-9 ]{1,64}-----' THEN RETURN to_jsonb('[REDACTED MATERIAL]'::text); END IF;
  text_value=regexp_replace(text_value,'(Bearer|Basic)[[:space:]]+[^[:space:]]+','[REDACTED AUTHORIZATION]','gi');
  text_value=regexp_replace(text_value,'evlab_[a-f0-9]{64}|sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+','[REDACTED CREDENTIAL]','g');
  text_value=regexp_replace(text_value,'((password|secret|token|api[_ -]?key|client[_ -]?secret)[[:space:]]*[:=][[:space:]]*)("[^"]*"|''[^'']*''|[^[:space:],;]+)','\1[REDACTED]','gi');
  text_value=regexp_replace(text_value,'([a-z][a-z0-9+.-]*://)[^[:space:]/@]+:[^[:space:]/@]+@','\1[REDACTED]@','gi');
  text_value=regexp_replace(text_value,'[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}','[REDACTED EMAIL]','gi');
  RETURN to_jsonb(text_value);
 ELSE RETURN value;
 END CASE;
END $legacy$;
CREATE FUNCTION evlab.scrub_legacy_frame() RETURNS trigger LANGUAGE plpgsql AS $legacy$
BEGIN
 IF NEW.redaction_revision<>'legacy-key-mask@1' THEN RETURN NEW; END IF;
 IF jsonb_typeof(NEW.wire)<>'array' THEN NEW.wire='[]'::jsonb;
 ELSE
  IF NOT NEW.schema_valid THEN NEW.wire=jsonb_set(NEW.wire,CASE WHEN NEW.wire->>0='2' THEN '{3}'::text[] ELSE '{2}'::text[] END,'{"redacted":true,"reason":"Invalid legacy payload omitted"}'::jsonb);END IF;
  IF NEW.wire->>0='4' THEN NEW.wire=jsonb_set(jsonb_set(NEW.wire,'{3}',to_jsonb('[REDACTED ERROR DESCRIPTION]'::text)),'{4}','{"redacted":true}'::jsonb);END IF;
  IF NEW.action NOT IN ('BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction') AND NEW.wire->>0='2' THEN NEW.wire=jsonb_set(NEW.wire,'{2}',to_jsonb('[REDACTED ACTION]'::text));END IF;
  NEW.wire=evlab.redact_legacy_json(NEW.wire);
 END IF;
 IF NEW.action NOT IN ('BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction') THEN NEW.action='Unsupported';END IF;
 NEW.redaction_revision='legacy-scrub@2';RETURN NEW;
END $legacy$;
CREATE TRIGGER legacy_frame_redaction BEFORE INSERT OR UPDATE OF wire ON evlab.frames FOR EACH ROW EXECUTE FUNCTION evlab.scrub_legacy_frame();
UPDATE evlab.frames SET wire=wire WHERE redaction_revision='legacy-key-mask@1';
UPDATE evlab.events SET data=jsonb_set(data,'{action}',to_jsonb('Unsupported'::text)) WHERE kind='frame.captured' AND data ? 'action'
 AND data->>'action' NOT IN ('BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction');
INSERT INTO evlab.capture_diagnostics(workspace_id,environment_id,run_id,code,severity,occurrences)
 SELECT workspace_id,environment_id,run_id,'LEGACY_REDACTION_APPLIED','Info',count(*)::int FROM evlab.frames WHERE redaction_revision='legacy-scrub@2' GROUP BY workspace_id,environment_id,run_id;
CREATE OR REPLACE VIEW evlab.run_evidence_integrity AS
SELECT r.workspace_id,r.environment_id,r.id,
  f.frame_count,c.check_count,
  CASE
    WHEN r.evidence_expired_at IS NOT NULL OR r.finished_at<=now()-INTERVAL '7 days' THEN 'Expired'
    WHEN r.state IN ('Queued','Running') THEN 'Pending'
    WHEN EXISTS(SELECT 1 FROM evlab.capture_diagnostics d WHERE (d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id) AND d.severity='Blocking') THEN 'Incomplete'
    WHEN r.expected_frame_count IS NULL OR r.expected_check_count IS NULL THEN 'Unverified'
    WHEN r.expected_frame_count=0 OR r.expected_check_count=0
      OR r.expected_frame_count<>f.frame_count OR r.expected_check_count<>c.check_count
      OR f.invalid_count>0 OR c.missing_reference_count>0 OR EXISTS (
        SELECT 1 FROM evlab.frames x
        WHERE (x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id)
          AND (SELECT count(*) FROM evlab.frames peer
            WHERE (peer.workspace_id,peer.environment_id,peer.run_id)=(r.workspace_id,r.environment_id,r.id)
              AND peer.epoch=x.epoch AND peer.action=x.action AND peer.wire->>1=x.wire->>1
              AND peer.direction<>x.direction
              AND ((x.wire->>0='2' AND peer.wire->>0 IN ('3','4'))
                OR (x.wire->>0 IN ('3','4') AND peer.wire->>0='2')))<>1
      ) THEN 'Incomplete'
    ELSE 'Complete'
  END AS status
FROM evlab.runs r
CROSS JOIN LATERAL (
  SELECT count(*)::integer AS frame_count,
    count(*) FILTER (WHERE NOT schema_valid)::integer AS invalid_count
  FROM evlab.frames f
  WHERE (f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id)
) f
CROSS JOIN LATERAL (
  SELECT count(*)::integer AS check_count,
    count(*) FILTER (WHERE NOT EXISTS (
      SELECT 1 FROM evlab.frames f WHERE f.sequence=c.frame_sequence
        AND (f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id)
    ))::integer AS missing_reference_count
  FROM evlab.run_checks c
  WHERE (c.workspace_id,c.environment_id,c.run_id)=(r.workspace_id,r.environment_id,r.id)
) c;
COMMIT;
