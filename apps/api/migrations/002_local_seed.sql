-- Idempotent synthetic development data, never hosted/customer identities.
BEGIN;
INSERT INTO evlab.workspaces VALUES ('pilot','Local engineering workspace'),('foreign','Isolation fixture')
  ON CONFLICT DO NOTHING;
INSERT INTO evlab.projects VALUES ('pilot','engineering','Engineering'),('foreign','private','Private fixture')
  ON CONFLICT DO NOTHING;
INSERT INTO evlab.environments VALUES ('pilot','local','engineering','Local synthetic lab'),
  ('foreign','private','private','Private fixture') ON CONFLICT DO NOTHING;
INSERT INTO evlab.members (workspace_id,identity,role) VALUES
  ('pilot','admin','Administrator'),('pilot','engineer','Operator'),('pilot','viewer','Viewer'),
  ('foreign','isolation-fixture','Viewer') ON CONFLICT DO NOTHING;
INSERT INTO evlab.models VALUES
  ('pilot','local','generic-ac@1','Generic AC','OCPP 1.6J',
   '{"connectorCount":1,"maxPowerKw":22,"protocolQualification":"Pending"}'),
  ('foreign','private','private-model@1','Private model','OCPP 1.6J','{"connectorCount":1}')
  ON CONFLICT DO NOTHING;
INSERT INTO evlab.targets VALUES ('pilot','local','internal-reference@1','Internal reference CSMS','internal'),
  ('foreign','private','private-target@1','Private target','internal') ON CONFLICT DO NOTHING;
COMMIT;
