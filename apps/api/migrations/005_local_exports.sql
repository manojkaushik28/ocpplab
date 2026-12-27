BEGIN;
CREATE TABLE evlab.export_grants (
  workspace_id text NOT NULL, environment_id text NOT NULL, identity text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (workspace_id,environment_id,identity),
  FOREIGN KEY (workspace_id,environment_id) REFERENCES evlab.environments(workspace_id,id),
  FOREIGN KEY (workspace_id,identity) REFERENCES evlab.members(workspace_id,identity)
);
-- Explicit original local-fixture grants; Viewer is not granted export access.
-- This migration does not define hosted customer entitlements.
INSERT INTO evlab.export_grants(workspace_id,environment_id,identity)
VALUES ('pilot','local','admin'),('pilot','local','engineer');
COMMIT;
