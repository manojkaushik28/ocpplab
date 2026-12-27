BEGIN;
ALTER TABLE evlab.assistant_jobs ADD COLUMN evidence_purged_at timestamptz;
CREATE TABLE evlab.retention_tombstones (
 workspace_id text NOT NULL,environment_id text NOT NULL,run_id text NOT NULL,
 expired_at timestamptz NOT NULL,purged_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 policy_revision text NOT NULL DEFAULT 'local-r0@1',
 PRIMARY KEY(workspace_id,environment_id,run_id),
 FOREIGN KEY(workspace_id,environment_id,run_id) REFERENCES evlab.runs(workspace_id,environment_id,id) ON DELETE CASCADE
);
-- A generated answer is retained only while both its own deadline and every
-- referenced run remain live. Metadata is not a grant to expired evidence.
CREATE FUNCTION evlab.assistant_evidence_live(w text,e text,j text) RETURNS boolean LANGUAGE sql VOLATILE AS $$
 SELECT coalesce((SELECT a.expires_at>clock_timestamp() AND a.evidence_purged_at IS NULL AND NOT EXISTS (
  SELECT 1 FROM (
   SELECT a.run_id AS id WHERE a.run_id IS NOT NULL
   UNION SELECT split_part(split_part(f->>'path','/',2),'#',1) FROM jsonb_array_elements(a.evidence) f WHERE f->>'path' LIKE 'runs/%'
  ) sources WHERE NOT EXISTS (
   SELECT 1 FROM evlab.runs r WHERE r.workspace_id=w AND r.environment_id=e AND r.id=sources.id
    AND r.evidence_expired_at IS NULL AND (r.finished_at IS NULL OR r.finished_at>clock_timestamp()-INTERVAL '7 days')
  )
 ) FROM evlab.assistant_jobs a WHERE a.workspace_id=w AND a.environment_id=e AND a.id=j),false)
$$;
CREATE INDEX assistant_expiry ON evlab.assistant_jobs(workspace_id,environment_id,expires_at) WHERE evidence_purged_at IS NULL;
COMMIT;
