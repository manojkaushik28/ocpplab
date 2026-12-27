BEGIN;
-- Legacy provenance remains NULL; no schema identity or transport order is
-- inferred from database row order or a later schema bundle.
ALTER TABLE evlab.frames ADD COLUMN capture_ordinal bigint CHECK(capture_ordinal BETWEEN 1 AND 9007199254740991);
ALTER TABLE evlab.frames ADD COLUMN validation_reference jsonb;
ALTER TABLE evlab.frames ADD COLUMN schema_fault_code text CHECK(schema_fault_code IN ('NotImplemented','ProtocolError','FormationViolation','PropertyConstraintViolation','OccurenceConstraintViolation','TypeConstraintViolation'));
ALTER TABLE evlab.frames ADD CONSTRAINT frame_provenance_shape CHECK (
 (capture_ordinal IS NULL AND validation_reference IS NULL AND schema_fault_code IS NULL) OR
 coalesce(capture_ordinal IS NOT NULL AND jsonb_typeof(validation_reference)='object'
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
  AND (schema_valid=(schema_fault_code IS NULL)),false)
);
CREATE UNIQUE INDEX frame_connection_capture_ordinal ON evlab.frames(workspace_id,environment_id,run_id,epoch,capture_ordinal) WHERE capture_ordinal IS NOT NULL;
CREATE OR REPLACE VIEW evlab.run_evidence_integrity AS
SELECT r.workspace_id,r.environment_id,r.id,
  f.frame_count,c.check_count,
  CASE
    WHEN r.evidence_expired_at IS NOT NULL OR r.finished_at<=now()-INTERVAL '7 days' THEN 'Expired'
    WHEN r.state IN ('Queued','Running') THEN 'Pending'
    WHEN EXISTS(SELECT 1 FROM evlab.capture_diagnostics d WHERE (d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id) AND d.severity='Blocking') THEN 'Incomplete'
    WHEN r.snapshot->>'transportRevision'='local-ocpp16-transport@3' AND (
      EXISTS(SELECT 1 FROM evlab.frames p WHERE (p.workspace_id,p.environment_id,p.run_id)=(r.workspace_id,r.environment_id,r.id)
        AND (p.capture_ordinal IS NULL OR p.validation_reference IS NULL))
      OR EXISTS(SELECT 1 FROM evlab.frames p WHERE (p.workspace_id,p.environment_id,p.run_id)=(r.workspace_id,r.environment_id,r.id)
        GROUP BY p.epoch HAVING min(p.capture_ordinal)<>1 OR max(p.capture_ordinal)<>count(*))
    ) THEN 'Incomplete'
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
