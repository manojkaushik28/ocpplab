BEGIN;
-- Query continuations retain only authorized frame identities, never wire bodies.
CREATE TABLE evlab.trace_queries (
 id text PRIMARY KEY CHECK(id ~ '^[a-f0-9-]{36}$'),
 workspace_id text NOT NULL,
 environment_id text NOT NULL,
 principal text NOT NULL CHECK(length(principal) BETWEEN 1 AND 128),
 authority text NOT NULL CHECK(length(authority)<=512),
 membership_revision integer NOT NULL,
 role text NOT NULL CHECK(role IN ('Viewer','Operator','Administrator')),
 query_fingerprint text NOT NULL CHECK(query_fingerprint ~ '^[a-f0-9]{64}$'),
 page_size integer NOT NULL CHECK(page_size BETWEEN 1 AND 200),
 sequence_ids jsonb NOT NULL CHECK(jsonb_typeof(sequence_ids)='array' AND jsonb_array_length(sequence_ids)<=4096),
 truncated boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 expires_at timestamptz NOT NULL DEFAULT statement_timestamp()+INTERVAL '1 hour',
 CHECK(expires_at=created_at+INTERVAL '1 hour'),
 FOREIGN KEY(workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX trace_query_expiry ON evlab.trace_queries(expires_at);
CREATE INDEX trace_query_binding ON evlab.trace_queries(workspace_id,environment_id,principal,query_fingerprint);
CREATE TABLE evlab.trace_cursors (
 id text PRIMARY KEY CHECK(id ~ '^[a-f0-9-]{36}$'),
 query_id text NOT NULL REFERENCES evlab.trace_queries(id) ON DELETE CASCADE,
 page_offset integer NOT NULL CHECK(page_offset BETWEEN 0 AND 4096),
 UNIQUE(query_id,page_offset)
);
CREATE INDEX trace_frame_scope_sequence ON evlab.frames(workspace_id,environment_id,sequence DESC);
COMMIT;
