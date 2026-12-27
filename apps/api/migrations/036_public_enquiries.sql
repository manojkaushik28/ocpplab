BEGIN;
-- Minimal bounded deduplication/dispatch metadata: contact content is not stored.
CREATE TABLE evlab.public_enquiries (
 id text PRIMARY KEY CHECK(id ~ '^[a-f0-9-]{36}$'),
 key_hash text UNIQUE NOT NULL CHECK(key_hash ~ '^[a-f0-9]{64}$'),
 salt text NOT NULL CHECK(salt ~ '^[a-f0-9-]{36}$'),
 input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'),
 configuration_hash text NOT NULL CHECK(configuration_hash ~ '^[a-f0-9]{64}$'),
 state text NOT NULL CHECK(state IN ('Sending','Unconfirmed','Accepted')),
 lease text NOT NULL CHECK(lease ~ '^[a-f0-9-]{36}$'),
 attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 3),
 receipt_id text CHECK(receipt_id ~ '^[a-f0-9-]{36}$'),
 created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT statement_timestamp(),
 lease_until timestamptz NOT NULL,
 CHECK((state='Accepted')=(receipt_id IS NOT NULL))
);
CREATE INDEX public_enquiry_created ON evlab.public_enquiries(created_at);
CREATE INDEX public_enquiry_updated ON evlab.public_enquiries(updated_at);
COMMIT;
