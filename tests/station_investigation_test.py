"""Native source-separated station investigation against owned PostgreSQL fixtures."""
import json,sys,time,unittest,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class StationInvestigation(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer'):
  actual,headers,value=self.lab.request(method,path,body,identity=identity,key=uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def station(self):return self.call('POST',self.base+'/stations',{'identity':'INV-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
 def inspect(self,station,identity='engineer'):return self.call('GET',self.base+'/stations/'+station['id']+'/investigation',identity=identity)
 def admitted(self,station,suite='local-charge@1'):return self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite,'seed':51},202)
 def finished(self,run):
  deadline=time.monotonic()+8
  while time.monotonic()<deadline:
   value=self.call('GET',self.base+'/runs/'+run['id'])
   if value['state'] not in ['Queued','Running']:return value
   time.sleep(.03)
  self.fail('Owned investigation run did not finish.')
 def test_01_empty_declared_configuration_and_unknown_network_have_no_read_side_effect(self):
  station=self.station();before=self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.models),(SELECT count(*) FROM evlab.stations),(SELECT count(*) FROM evlab.runs),(SELECT count(*) FROM evlab.frames),(SELECT count(*) FROM evlab.audit));");row=self.inspect(station);self.assertEqual(row['revision'],'local-station-investigation@1');self.assertEqual(row['configuration']['state'],'Available');self.assertIn('Legacy runtime projection',row['configuration']['normalization']);self.assertEqual(row['configuration']['evses'][0]['connectors'][0]['connectorId'],1);self.assertEqual(row['network']['state'],'NeverConnected');self.assertIsNone(row['network']['uptimeSeconds']);self.assertEqual(row['history']['matchedCount'],0);self.assertEqual(row['commands']['actionIds'],[]);self.assertIsNotNone(row['commands']['runAdmissionHref']);self.assertEqual(self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.models),(SELECT count(*) FROM evlab.stations),(SELECT count(*) FROM evlab.runs),(SELECT count(*) FROM evlab.frames),(SELECT count(*) FROM evlab.audit));"),before)
 def test_02_actual_live_boot_and_completed_run_remain_distinct_from_uptime_and_physical_state(self):
  station=self.station();suite=self.call('POST',self.base+'/suites',{'name':'Owned investigation connection','steps':[{'kind':'connect'},{'kind':'wait','value':1500},{'kind':'heartbeat'}]},201);run=self.admitted(station,suite['revisionId']);deadline=time.monotonic()+5
  while time.monotonic()<deadline:
   row=self.inspect(station)
   if row['network']['state']=='Ready':break
   time.sleep(.03)
  self.assertEqual(row['network']['state'],'Ready');self.assertEqual(row['network']['registrationStatus'],'Accepted');self.assertEqual(row['network']['runId'],run['id']);self.assertIsNone(row['network']['uptimeSeconds']);result=self.finished(run);row=self.inspect(station);self.assertNotEqual(row['network']['state'],'Ready');self.assertEqual(row['network']['registrationStatus'],'Accepted');self.assertEqual(row['history']['items'][0]['gate'],result['gate']);self.assertIn(run['id'],row['history']['items'][0]['logsHref'])
 def test_03_expired_evidence_keeps_metadata_count_blocks_gate_and_removes_log_link(self):
  station=self.station();run=self.admitted(station);self.assertEqual(self.finished(run)['gate'],'Passed');self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE id='"+run['id']+"';");row=self.inspect(station);self.assertEqual(row['history']['matchedCount'],1);item=row['history']['items'][0];self.assertEqual((item['recordedGate'],item['gate'],item['evidenceState']),('Passed','Blocked','Expired'));self.assertIsNone(item['logsHref']);self.assertIn(run['id'],item['runHref'])
 def test_04_exact_history_count_and_newest_ten_bound_use_actual_station_runs(self):
  station=self.station();suite=self.call('POST',self.base+'/suites',{'name':'Original bounded history','steps':[{'kind':'connect'},{'kind':'heartbeat'}]},201);ids=[]
  for _ in range(12):
   run=self.admitted(station,suite['revisionId']);self.finished(run);ids.append(run['id'])
  row=self.inspect(station);self.assertEqual((row['history']['matchedCount'],row['history']['returnedCount'],row['history']['truncated']),(12,10,True));self.assertEqual([r['id'] for r in row['history']['items']],list(reversed(ids))[:10])
 def test_05_viewer_can_read_but_has_no_admission_control_and_foreign_unknown_invalid_queries_fail(self):
  station=self.station();row=self.inspect(station,'viewer');self.assertIsNone(row['commands']['runAdmissionHref']);self.call('GET','/v1/workspaces/foreign/environments/local/stations/'+station['id']+'/investigation',status=404);self.call('GET',self.base+'/stations/unknown/investigation',status=404);self.call('GET',self.base+'/stations/'+station['id']+'/investigation?token=unexpected',status=400)
 def test_06_unapproved_saved_model_cannot_fall_back_to_generic_or_another_protocol(self):
  station=self.station()
  # A station from another protocol is outside this operation's namespace.
  # An unsupported model schema on an in-scope station must still be inspectable.
  self.lab.sql("""INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,revision,kind,schema_revision)
   SELECT workspace_id,environment_id,'fixture-incompatible@1','Owned incompatible fixture','OCPP 2.0.1',configuration,'fixture-incompatible',1,kind,schema_revision
   FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1'
   UNION ALL
   SELECT workspace_id,environment_id,'fixture-unapproved@1','Owned unapproved fixture','OCPP 1.6J',configuration,'fixture-unapproved',1,kind,'fixture-unsupported@1'
   FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';""")
  self.lab.sql("UPDATE evlab.stations SET model_revision_id='fixture-incompatible@1' WHERE id='"+station['id']+"';")
  missing=self.call('GET',self.base+'/stations/'+station['id']+'/investigation',status=404)
  self.assertEqual(missing['error']['code'],'NOT_FOUND')
  self.lab.sql("UPDATE evlab.stations SET model_revision_id='fixture-unapproved@1' WHERE id='"+station['id']+"';")
  row=self.inspect(station)
  self.assertEqual(row['configuration']['state'],'Unavailable')
  self.assertEqual(row['configuration']['modelRevisionId'],'fixture-unapproved@1')
  self.assertIsNone(row['configuration']['protocol'])
  self.assertIsNone(row['configuration']['evses'])
  self.assertIsNone(row['commands']['runAdmissionHref'])
 def test_07_archived_configuration_remains_inspectable_without_run_admission_link(self):
  station=self.station();self.call('PATCH',self.base+'/stations/'+station['id'],{'revision':station['revision'],'archived':True});row=self.inspect(station);self.assertIsNotNone(row['station']['archivedAt']);self.assertIsNone(row['commands']['runAdmissionHref'])
 def test_08_source_failure_is_sanitized_recoverable_and_projection_omits_target_secrets(self):
  station=self.station();self.lab.sql('ALTER TABLE evlab.models RENAME TO owned_investigation_models_unavailable;')
  try:
   value=self.call('GET',self.base+'/stations/'+station['id']+'/investigation',status=503);self.assertNotIn('owned_investigation',json.dumps(value))
  finally:self.lab.sql('ALTER TABLE evlab.owned_investigation_models_unavailable RENAME TO models;')
  row=self.inspect(station);encoded=json.dumps(row);self.assertNotIn('targetRevisionId',encoded);self.assertNotIn('webSocketUrl',encoded);self.assertNotIn('authorizationKey',encoded);self.assertEqual(len(row['unavailable']),5)

if __name__=='__main__':unittest.main(verbosity=2)
