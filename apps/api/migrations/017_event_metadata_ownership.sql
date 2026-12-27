BEGIN;
-- Replay heads/cursors are derived metadata owned by their environment. They
-- must not strand an explicitly removed empty test environment after its data
-- has been removed by the authorized lifecycle operation.
ALTER TABLE evlab.event_heads DROP CONSTRAINT event_heads_workspace_id_environment_id_fkey;
ALTER TABLE evlab.event_heads ADD FOREIGN KEY(workspace_id,environment_id)
 REFERENCES evlab.environments(workspace_id,id) ON DELETE CASCADE;
ALTER TABLE evlab.event_cursors DROP CONSTRAINT event_cursors_workspace_id_environment_id_fkey;
ALTER TABLE evlab.event_cursors ADD FOREIGN KEY(workspace_id,environment_id)
 REFERENCES evlab.environments(workspace_id,id) ON DELETE CASCADE;
COMMIT;
