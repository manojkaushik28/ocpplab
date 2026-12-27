BEGIN;
ALTER TABLE evlab.models ADD COLUMN schema_revision text NOT NULL DEFAULT 'legacy-single-connector@1';
ALTER TABLE evlab.models ADD COLUMN parent_revision_id text;
ALTER TABLE evlab.models ADD FOREIGN KEY(workspace_id,environment_id,parent_revision_id) REFERENCES evlab.models(workspace_id,environment_id,revision_id);
CREATE FUNCTION evlab.immutable_model_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Model revisions are immutable; create another revision' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_model BEFORE UPDATE ON evlab.models FOR EACH ROW EXECUTE FUNCTION evlab.immutable_model_revision();
COMMIT;
