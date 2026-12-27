BEGIN;
ALTER TABLE evlab.runs ADD COLUMN expected_frame_count integer CHECK(expected_frame_count>=0);
ALTER TABLE evlab.runs ADD COLUMN expected_check_count integer CHECK(expected_check_count>=0);

-- Retain historical verdicts. Older runs have no sealed capture inventory and
-- therefore cannot silently acquire a new verified completeness claim.
CREATE VIEW evlab.run_evidence_integrity AS
SELECT r.workspace_id,r.environment_id,r.id,
  f.frame_count,c.check_count,
  CASE
    WHEN r.evidence_expired_at IS NOT NULL OR r.finished_at<=now()-INTERVAL '7 days' THEN 'Expired'
    WHEN r.state IN ('Queued','Running') THEN 'Pending'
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
