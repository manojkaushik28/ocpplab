"""Native case inventory, observed proof, no-selection and terminal ordering in owned DBs."""
from contextlib import contextmanager
from pathlib import Path
import json,os,shutil,subprocess,sys,tempfile,time,unittest,uuid
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
class AssertionClassification(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def station(self):return self.call('POST',self.base+'/stations',{'identity':'CLASS-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
 def suite(self,steps):return self.call('POST',self.base+'/suites',{'name':'Owned classification','formatRevision':'local-suite@2','steps':steps},201)['revisionId']
 def body(self,expect=123,wait=0):
  steps=[{'kind':'connect'},{'kind':'heartbeat'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'assert-energy','value':expect}]
  if wait:steps.append({'kind':'wait','value':wait})
  return steps+[{'kind':'local-stop'}]
 def admit(self,suite='local-charge@1',station=None,**extra):return self.call('POST',self.base+'/runs',{'stationId':(station or self.station())['id'],'suiteRevisionId':suite,'seed':17,**extra},202)
 def read(self,run):return self.call('GET',self.base+'/runs/'+run['id'])
 def wait(self,reader,predicate,seconds=10):
  deadline=time.monotonic()+seconds
  while time.monotonic()<deadline:
   result=reader()
   if predicate(result):return result
   time.sleep(.03)
  self.fail('Owned classification boundary not observed.')
 def finished(self,run):return self.wait(lambda:self.read(run),lambda r:r['state'] not in ('Queued','Running'))
 def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
 @contextmanager
 def paused(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:yield
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def snapshot_rows(self,run):return self.lab.sql(f"SELECT jsonb_agg(to_jsonb(c) ORDER BY ordinal) FROM evlab.run_checks c WHERE run_id='{run['id']}';")
 def restore_rows(self,run,rows):
  self.lab.sql(f"BEGIN;DELETE FROM evlab.run_checks WHERE run_id='{run['id']}';INSERT INTO evlab.run_checks(workspace_id,environment_id,run_id,ordinal,title,passed,expected,actual,frame_sequence,check_id,step_index,required,result_status,result_reason) SELECT j->>'workspace_id',j->>'environment_id',j->>'run_id',(j->>'ordinal')::integer,j->>'title',(j->>'passed')::boolean,j->'expected',j->'actual',(j->>'frame_sequence')::bigint,j->>'check_id',(j->>'step_index')::integer,(j->>'required')::boolean,j->>'result_status',j->>'result_reason' FROM jsonb_array_elements($owned${rows}$owned$::jsonb) j;COMMIT;")
 def test_01_every_recorded_required_check_has_stable_id_and_exact_authored_step_proof(self):
  run=self.admit();result=self.finished(run);self.assertEqual((result['state'],result['gate'],result['assertionCoverage']['status']),('Passed','Passed','Complete'));self.assertEqual(result['assertionCoverage']['requiredCount'],6);self.assertEqual(result['unrecordedChecks'],[])
  plans={p['id']:p for p in result['snapshot']['suiteExecution']['assertionManifest']['checks']};frames={str(f['sequence']):f for f in self.frames(run)}
  self.assertEqual(set(plans),{'step-1','step-2','step-3','step-4','step-6','step-7'})
  for c in result['checks']:
   self.assertEqual(c['resultStatus'],'Passed');self.assertTrue(c['required']);self.assertEqual(c['stepIndex'],plans[c['checkId']]['stepIndex']);self.assertEqual(frames[str(c['frameSequence'])]['authoredStep'],plans[c['checkId']]['evidenceStep'])
 def test_02_observed_mismatch_is_failed_and_retains_original_actual_value(self):
  run=self.admit(self.suite(self.body(expect=150)));result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Failed','Blocked'));check=next(c for c in result['checks'] if c['checkId']=='step-6');self.assertEqual((check['expected'],check['actual'],check['resultStatus'],check['resultReason']),(150,123,'Failed','ASSERTION_MISMATCH'));self.assertEqual(result['assertionCoverage']['nonPassing'],1);self.assertEqual(result['unrecordedChecks'],[])
 def test_03_explicit_empty_selection_is_durable_skipped_without_socket_or_active_reservation(self):
  station=self.station();run=self.admit(station=station,caseSelection='none');result=self.read(run);self.assertEqual((result['state'],result['cleanup'],result['gate'],result['reason']),('Skipped','Complete','Blocked','NO_CASES_SELECTED'));self.assertIsNone(result['startedAt']);self.assertEqual(result['captureIntegrity'],'NotApplicable');self.assertEqual(self.frames(run),[]);self.assertEqual(result['checks'],[]);self.assertEqual(len(result['unrecordedChecks']),6);self.assertTrue(all(p['resultStatus']=='Skipped' and p['frameSequence'] is None for p in result['unrecordedChecks']))
  self.assertEqual(self.lab.sql(f"SELECT state||'|'||(execution_started_at IS NULL)::text||'|'||(online_reserved_at IS NULL)::text FROM evlab.run_reservations WHERE run_id='{run['id']}';"),'Released|true|true');self.assertEqual(self.call('GET',self.base+'/stations/'+station['id'])['connectionState'],'NeverConnected')
  report=self.call('GET',self.base+'/runs/'+run['id']+'/report');self.assertFalse(report['evidenceComplete']);xml=ET.fromstring(self.call('GET',self.base+'/runs/'+run['id']+'/report?format=junit')).find('testsuite');self.assertEqual((xml.attrib['skipped'],xml.attrib['failures'],xml.attrib['errors']),('6','0','1'))
 def test_04_empty_selection_replay_scope_and_conflicting_inputs_are_enforced(self):
  station=self.station();key=uuid.uuid4().hex;body={'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1,'caseSelection':'none'}
  one=self.call('POST',self.base+'/runs',body,202,key=key);two=self.call('POST',self.base+'/runs',body,202,key=key);self.assertEqual(one,two)
  self.call('POST',self.base+'/runs',{**body,'inputs':{}},400);self.call('POST',self.base+'/runs',body,403,identity='viewer');self.call('POST','/v1/workspaces/foreign/environments/local/runs',body,404)
 def test_05_missing_required_row_blocks_current_gate_without_rewriting_historical_outcome(self):
  run=self.admit();self.finished(run);rows=self.snapshot_rows(run)
  try:
   self.lab.sql(f"DELETE FROM evlab.run_checks WHERE run_id='{run['id']}' AND check_id='step-6';")
   result=self.read(run);self.assertEqual((result['state'],result['recordedGate'],result['gate']),('Passed','Passed','Blocked'));self.assertEqual(result['assertionCoverage']['missingRequired'],1);self.assertEqual(result['unrecordedChecks'][0]['checkId'],'step-6');self.assertEqual(result['unrecordedChecks'][0]['resultStatus'],'NotRun');self.assertEqual(len(result['checks']),5)
  finally:self.restore_rows(run,rows)
 def test_06_same_count_wrong_check_identity_and_duplicate_metadata_cannot_satisfy_inventory(self):
  run=self.admit();self.finished(run);rows=self.snapshot_rows(run)
  try:
   self.lab.sql(f"UPDATE evlab.run_checks SET check_id='step-10',step_index=10 WHERE run_id='{run['id']}' AND check_id='step-2';")
   result=self.read(run);self.assertEqual(len(result['checks']),6);self.assertEqual(result['gate'],'Blocked');self.assertEqual((result['assertionCoverage']['missingRequired'],result['assertionCoverage']['unexpected']),(1,1))
   with self.assertRaises(RuntimeError):self.lab.sql(f"INSERT INTO evlab.run_checks SELECT workspace_id,environment_id,run_id,99,title,passed,expected,actual,frame_sequence,check_id,step_index,required,result_status,result_reason FROM evlab.run_checks WHERE run_id='{run['id']}' AND check_id='step-1';")
  finally:self.restore_rows(run,rows)
 def test_07_same_run_wrong_step_and_foreign_frame_never_establish_required_proof(self):
  one=self.admit();two=self.admit();self.finished(one);self.finished(two);rows=self.snapshot_rows(one);frames=self.frames(one);foreign=self.frames(two)[1]['sequence']
  try:
   for sequence in [frames[1]['sequence'],foreign]:
    self.lab.sql(f"UPDATE evlab.run_checks SET frame_sequence={int(sequence)} WHERE run_id='{one['id']}' AND check_id='step-6';")
    result=self.read(one);self.assertEqual(result['state'],'Passed');self.assertEqual(result['gate'],'Blocked');self.assertGreater(result['assertionCoverage']['unproven'],0);self.assertTrue(next(c for c in result['checks'] if c['checkId']=='step-6')['passed'])
  finally:self.restore_rows(one,rows)
 def test_08_cancellation_preserves_recorded_results_and_projects_unexecuted_stop(self):
  run=self.admit(self.suite(self.body(wait=1800)));self.wait(lambda:self.frames(run),lambda f:any(x['action']=='MeterValues' and x['direction']=='in' for x in f));self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{});result=self.finished(run);self.assertEqual((result['state'],result['cleanup'],result['gate']),('Cancelled','Complete','Blocked'));self.assertTrue(result['unrecordedChecks']);self.assertTrue(all(c['resultStatus']=='Passed' for c in result['checks']));self.assertTrue(all(c['resultStatus']=='NotRun' for c in result['unrecordedChecks']));cleanup=[f for f in self.frames(run) if f['action']=='StopTransaction'];self.assertTrue(cleanup);self.assertTrue(all(f['authoredStep'] is None for f in cleanup))
 def test_09_database_wall_deadline_blocks_next_work_and_retains_independent_cleanup(self):
  run=self.admit(self.suite(self.body(wait=1800)));self.wait(lambda:self.frames(run),lambda f:any(x['action']=='MeterValues' and x['direction']=='in' for x in f));self.lab.sql(f"UPDATE evlab.runs SET started_at=clock_timestamp()-INTERVAL '301 seconds' WHERE id='{run['id']}';");result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['cleanup'],result['gate']),('TimedOut','RUN_TIMEOUT','Complete','Blocked'));self.assertTrue(result['unrecordedChecks']);self.assertTrue(all(c['resultStatus']=='NotRun' for c in result['unrecordedChecks']))
 def test_10_deadline_after_last_comparison_cannot_be_committed_as_passed(self):
  station=self.station();name='owned_deadline_'+uuid.uuid4().hex[:10]
  self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.title='Transaction stopped' AND NEW.run_id IN (SELECT id FROM evlab.runs WHERE station_id='{station['id']}') THEN UPDATE evlab.runs SET started_at=clock_timestamp()-INTERVAL '301 seconds' WHERE id=NEW.run_id;END IF;RETURN NEW;END $$;CREATE TRIGGER {name} AFTER INSERT ON evlab.run_checks FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
  try:
   run=self.admit(station=station);result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['gate']),('TimedOut','RUN_TIMEOUT','Blocked'));self.assertEqual(len(result['checks']),6);self.assertTrue(all(c['passed'] for c in result['checks']));self.assertEqual(result['assertionCoverage']['status'],'Complete')
  finally:self.lab.sql(f'DROP TRIGGER {name} ON evlab.run_checks;DROP FUNCTION evlab.{name}();')
 def probe_env(self,run,fence):return dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE='pilot',LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=run['id'],LAB_JOB_FENCE=fence)
 def test_11_actual_empty_optional_response_is_inconclusive_and_missing_work_is_not_invented(self):
  steps=[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'local-stop'},{'kind':'assert','assertion':{'type':'payload','step':4,'field':'idTagInfo.status','equals':None}}]
  with self.paused():
   run=self.admit(self.suite(steps));fence=str(uuid.uuid4());self.lab.sql(f"UPDATE evlab.runs SET state='Running',started_at=clock_timestamp(),fence='{fence}',lease_until=clock_timestamp()+INTERVAL '60 seconds' WHERE id='{run['id']}';")
   process=subprocess.run([str(ROOT/'.local/native/classification-qualification')],cwd=ROOT,env=self.probe_env(run,fence),capture_output=True,text=True,timeout=20);self.assertEqual(process.returncode,0,process.stderr);probe=json.loads(process.stdout);self.assertTrue(probe['originalEmptyStopResponse']);result=self.read(run);self.assertEqual((result['state'],result['gate']),('InfrastructureError','Blocked'));self.assertEqual(len(result['checks']),1);check=result['checks'][0];self.assertEqual((check['resultStatus'],check['passed'],check['actual']),('Inconclusive',False,{'unavailable':True}));self.assertEqual(len(result['unrecordedChecks']),4);self.assertEqual(result['assertionCoverage']['inconclusive'],1)
   xml=ET.fromstring(self.call('GET',self.base+'/runs/'+run['id']+'/report?format=junit')).find('testsuite');self.assertEqual((xml.attrib['failures'],xml.attrib['errors'],xml.attrib['skipped']),('0','2','4'))
 def test_12_terminal_cancel_and_late_rechecks_do_not_rewrite_original_pass(self):
  run=self.admit();before=self.finished(run);rows=self.snapshot_rows(run);self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{});after=self.read(run);self.assertEqual((after['state'],after['gate'],after['cancelRequested']),('Passed','Passed',False));self.assertEqual(self.snapshot_rows(run),rows);self.assertEqual(after['finishedAt'],before['finishedAt'])
  fence=self.lab.sql(f"SELECT fence FROM evlab.runs WHERE id='{run['id']}';");frames=self.frames(run);process=subprocess.run([str(ROOT/'.local/native/classification-qualification')],cwd=ROOT,env={**self.probe_env(run,fence),'LAB_CLASSIFICATION_CASE':'late'},capture_output=True,text=True,timeout=12);self.assertEqual(process.returncode,0,process.stderr);self.assertEqual(json.loads(process.stdout)['acceptedWrites'],0);self.assertEqual(self.snapshot_rows(run),rows);self.assertEqual(self.frames(run),frames);self.assertEqual(self.read(run)['finishedAt'],before['finishedAt'])
 def test_13_current_json_native_cli_and_events_expose_consistent_gate_and_scope(self):
  run=self.admit(caseSelection='none');expected=self.read(run)
  with tempfile.TemporaryDirectory(prefix='evlab-classification-cli-') as directory:
   path=Path(directory)/'input.json';path.write_text(json.dumps({'id':run['id']}));process=subprocess.run([str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','viewer','--operation','runs.get','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=12);self.assertEqual(process.returncode,0,process.stderr);observed=json.loads(process.stdout);self.assertGreaterEqual(observed.pop('evaluatedAt'),expected.pop('evaluatedAt'));self.assertEqual(observed,expected)
  events=self.call('GET',self.base+'/runs/'+run['id']+'/events?after=0')['items'];self.assertTrue(events);self.assertTrue(all(e['data']['state']=='Skipped' and e['data']['gate']=='Blocked' for e in events));self.call('GET','/v1/workspaces/foreign/environments/local/runs/'+run['id'],status=404)
 def test_14_expiry_blocks_gate_without_reclassifying_historical_comparisons(self):
  run=self.admit();self.finished(run);self.lab.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '8 days' WHERE id='{run['id']}';");result=self.read(run);self.assertEqual((result['state'],result['gate'],result['assertionCoverage']['status']),('Passed','Blocked','Expired'));self.assertTrue(all(c['resultStatus']=='Passed' and c['actual'] is None and c['frameSequence'] is None for c in result['checks']));self.assertIsNone(result['assertionCoverage']['unproven'])
 def test_15_deadline_at_completion_after_last_action_is_still_timed_out(self):
  station=self.station();name='owned_final_deadline_'+uuid.uuid4().hex[:8]
  self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.title='Heartbeat provides a valid clock' AND NEW.run_id IN (SELECT id FROM evlab.runs WHERE station_id='{station['id']}') THEN UPDATE evlab.runs SET started_at=clock_timestamp()-INTERVAL '301 seconds' WHERE id=NEW.run_id;END IF;RETURN NEW;END $$;CREATE TRIGGER {name} AFTER INSERT ON evlab.run_checks FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
  try:
   run=self.admit(self.suite([{'kind':'connect'},{'kind':'heartbeat'}]),station=station);result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['gate']),('TimedOut','RUN_TIMEOUT','Blocked'));self.assertEqual(len(result['checks']),2);self.assertTrue(all(c['passed'] for c in result['checks']));self.assertEqual(result['captureIntegrity'],'Complete')
  finally:self.lab.sql(f'DROP TRIGGER {name} ON evlab.run_checks;DROP FUNCTION evlab.{name}();')
 def test_16_additive_upgrade_preserves_old_rows_and_labels_boolean_provenance_legacy(self):
  lab=WorkspaceLab();self.addCleanup(lab.close);lab.runner_enabled=False;candidate=lab.db.ROOT/'apps/api/migrations/033_assertion_classification.sql'
  for path in candidate.parent.glob('*.sql'):
   if path.name>='033_':path.unlink()
  lab.db.DATA.parent.mkdir(parents=True,exist_ok=True);subprocess.run([lab.db.tool('initdb'),'-D',str(lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],check=True,capture_output=True,timeout=60);lab.start_db();lab.db.migrate('ev_charging_lab_test');station=str(uuid.uuid4());run=str(uuid.uuid4());snapshot=json.dumps({'baseline':'ocpp16-ed2-errata-2025-04','engineRevision':'local-native-runner@9','seed':17,'suite':{'name':'Owned legacy classification'}})
  lab.sql(f"INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('pilot','local','{station}','OWNED-CLASSIFICATION-LEGACY','generic-ac@1','internal-reference@1');INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,finished_at) VALUES('pilot','local','{run}','{station}','local-charge@1','engineer','{snapshot}'::jsonb,'Failed','Complete','Blocked',clock_timestamp());INSERT INTO evlab.run_checks(workspace_id,environment_id,run_id,ordinal,title,passed,expected,actual) VALUES('pilot','local','{run}',1,'Owned historical assertion',false,'null'::jsonb,'null'::jsonb);")
  original=lab.sql(f"SELECT snapshot FROM evlab.runs WHERE id='{run}';");before=lab.sql(f"SELECT jsonb_build_array(ordinal,title,passed,expected,actual,frame_sequence) FROM evlab.run_checks WHERE run_id='{run}';")
  shutil.copy2(ROOT/'apps/api/migrations/033_assertion_classification.sql',candidate);lab.db.migrate('ev_charging_lab_test');self.assertEqual(lab.sql(f"SELECT snapshot FROM evlab.runs WHERE id='{run}';"),original);self.assertEqual(lab.sql(f"SELECT jsonb_build_array(ordinal,title,passed,expected,actual,frame_sequence) FROM evlab.run_checks WHERE run_id='{run}';"),before)
  for path in (ROOT/'apps/api/migrations').glob('*.sql'):
   if path.name>'033_assertion_classification.sql':shutil.copy2(path,candidate.parent/path.name)
  lab.db.migrate('ev_charging_lab_test');lab.start_api();status,_,value=lab.request('GET',self.base+'/runs/'+run);self.assertEqual(status,200,value);self.assertEqual(value['state'],'Failed');self.assertEqual(value['checks'][0]['resultStatus'],'Legacy');self.assertIsNone(value['checks'][0]['checkId']);self.assertIsNone(value['checks'][0]['required']);self.assertEqual(value['assertionCoverage']['status'],'Legacy');self.assertIsNone(value['assertionCoverage']['requiredCount']);self.assertEqual(value['unrecordedChecks'],[])

if __name__=='__main__':unittest.main(verbosity=2)
