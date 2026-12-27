BEGIN;
ALTER TABLE evlab.sites ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision>0);
ALTER TABLE evlab.sites ADD COLUMN archived_at timestamptz;
ALTER TABLE evlab.sites ADD COLUMN country_code text CHECK(country_code IS NULL OR country_code~'^[A-Z]{2}$');
ALTER TABLE evlab.sites ADD COLUMN operator_label text CHECK(operator_label IS NULL OR length(operator_label) BETWEEN 1 AND 120);
CREATE TABLE evlab.site_favorites (
 workspace_id text NOT NULL,environment_id text NOT NULL,site_id text NOT NULL,
 user_id text NOT NULL REFERENCES evlab.users(id) ON DELETE CASCADE,
 favorite boolean NOT NULL,revision integer NOT NULL CHECK(revision>0),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,environment_id,site_id,user_id),
 FOREIGN KEY(workspace_id,environment_id,site_id) REFERENCES evlab.sites(workspace_id,environment_id,id)
);
CREATE INDEX site_favorite_owner ON evlab.site_favorites(workspace_id,environment_id,user_id,site_id) WHERE favorite=true;
COMMIT;
