BEGIN;
-- A credential ID is globally unique, but a schedule must also bind the same
-- workspace/environment at the storage boundary, independently of API checks.
ALTER TABLE evlab.developer_credentials ADD CONSTRAINT developer_credentials_scoped_id
 UNIQUE(workspace_id,environment_id,id);
ALTER TABLE evlab.schedules ADD CONSTRAINT schedule_credential_scope
 FOREIGN KEY(workspace_id,environment_id,credential_id)
 REFERENCES evlab.developer_credentials(workspace_id,environment_id,id);
COMMIT;
