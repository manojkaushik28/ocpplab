BEGIN;
INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by)
VALUES ('pilot','local','local-charge@1','Internal charging lifecycle',
  '{"name":"Internal charging lifecycle","steps":[{"kind":"connect"},{"kind":"heartbeat"},{"kind":"authorize"},{"kind":"local-start"},{"kind":"meter","value":123},{"kind":"assert-energy","value":123},{"kind":"local-stop"}]}',
  'local-seed') ON CONFLICT DO NOTHING;
COMMIT;
