"""DEV-023 actual native results, scoped exports and deterministic owned read races."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import copy,json,os,signal,subprocess,sys,threading,time,unittest,uuid
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
from job_recovery_test import Holder

class ResultConsistency(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def station(self):return self.call('POST',self.base+'/stations',{'identity':'RESULT-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
 def suite(self,steps,rules=None,name='Owned result matrix'):
  return self.call('POST',self.base+'/suites',{'name':name,'steps':steps,'reference':{'rules':rules or []}},201)['revisionId']
 def steps(self,expected=42,wait=0):
  steps=[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':42},{'kind':'assert-energy','value':expected}]
  if wait:steps.append({'kind':'wait','value':wait})
  return steps+[{'kind':'local-stop'}]
 def admit(self,suite='local-charge@1',**extra):return self.call('POST',self.base+'/runs',{'stationId':self.station()['id'],'suiteRevisionId':suite,'seed':17,**extra},202)
 def read(self,run):return self.call('GET',self.base+'/runs/'+run['id'])
 def wait(self,reader,predicate,seconds=12):
  deadline=time.monotonic()+seconds
  while time.monotonic()<deadline:
   result=reader()
   if predicate(result):return result
   time.sleep(.03)
  self.fail('Owned machine-result boundary was not observed.')
 def finished(self,run):return self.wait(lambda:self.read(run),lambda r:r['state'] not in ('Queued','Running'))
 def cli(self,run,command='watch',identity='viewer',port=None,workspace='pilot',timeout=12):
  env=dict(os.environ);env.pop('EVLAB_TOKEN',None)
  args=[str(ROOT/'.local/native/lab'),'runs',command,'--port',str(port or self.lab.port),'--workspace',workspace,'--environment','local','--as',identity,'--id',run['id']]
  if command=='watch':args+=['--timeout','1']
  return subprocess.run(args,cwd=ROOT,env=env,capture_output=True,text=True,timeout=timeout)
 @contextmanager
 def paused(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:yield
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def matrix(self,run,state,gate,exit_code):
  current=self.read(run);report=self.call('GET',self.base+'/runs/'+run['id']+'/report');xml=self.call('GET',self.base+'/runs/'+run['id']+'/report?format=junit');junit=ET.fromstring(xml).find('testsuite')
  self.assertEqual((current['state'],current['verification']['gate'],report['gate'],report['run']['state']),(state,gate,gate,state))
  self.assertEqual(current['verification']['policyRevision'],'local-result-verification@1');self.assertTrue(current['verification']['terminal']);self.assertEqual(report['verification']['policyRevision'],current['verification']['policyRevision']);self.assertTrue(report['evaluatedAt'].endswith('Z'))
  command=self.cli(run);self.assertEqual(command.returncode,exit_code,command.stdout+command.stderr);observed=json.loads(command.stdout);self.assertEqual((observed['state'],observed['verification']['gate']),(state,gate))
  if gate=='Passed':self.assertEqual((junit.attrib['failures'],junit.attrib['errors'],junit.attrib['skipped']),('0','0','0'))
  else:self.assertGreaterEqual(int(junit.attrib['errors']),1)
  return current,report,junit
 def test_01_actual_pass_agrees_across_api_json_junit_and_native_exit_zero(self):
  run=self.admit();self.finished(run);result,report,junit=self.matrix(run,'Passed','Passed',0);self.assertEqual(result['verification']['blockers'],[]);self.assertTrue(report['evidenceComplete']);self.assertEqual(len(report['frames']),20);self.assertEqual(len(junit.findall('testcase')),7)
 def test_02_actual_comparison_mismatch_has_failure_and_blocked_gate(self):
  run=self.admit(self.suite(self.steps(expected=43)));self.finished(run);result,_,xml=self.matrix(run,'Failed','Blocked',1);self.assertIn('EXECUTION_NOT_PASSED',result['verification']['blockers']);self.assertEqual(xml.attrib['failures'],'1')
 def test_03_explicit_skipped_selection_never_becomes_green_zero_cases(self):
  run=self.admit(caseSelection='none');_,report,xml=self.matrix(run,'Skipped','Blocked',1);self.assertEqual(report['frames'],[]);self.assertEqual((xml.attrib['failures'],xml.attrib['skipped']),('0','6'))
 def test_04_queued_cancellation_is_a_valid_blocked_result(self):
  with self.paused():
   run=self.admit();self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{});result,_,_=self.matrix(run,'Cancelled','Blocked',1);self.assertEqual(result['reason'],'RUN_CANCELLED')
 def test_05_active_cancellation_retains_committed_comparisons_and_not_run_work(self):
  run=self.admit(self.suite(self.steps(wait=2000)));self.wait(lambda:self.read(run),lambda r:len(r['checks'])>=4);self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{});self.finished(run);result,_,xml=self.matrix(run,'Cancelled','Blocked',1);self.assertTrue(result['unrecordedChecks']);self.assertTrue(all(c['passed'] for c in result['checks']));self.assertGreater(int(xml.attrib['skipped']),0)
 def test_06_actual_reference_failure_is_not_a_business_comparison_success(self):
  run=self.admit(self.suite([{'kind':'connect'}],[{'action':'BootNotification','onCall':1,'errorCode':'InternalError'}]));self.finished(run);self.matrix(run,'InfrastructureError','Blocked',1)
 def test_07_owned_queue_deadline_aging_has_timed_out_machine_result(self):
  with self.paused():
   run=self.admit();self.lab.sql(f"UPDATE evlab.runs SET created_at=clock_timestamp()-INTERVAL '121 seconds' WHERE id='{run['id']}';")
  self.finished(run);result,_,_=self.matrix(run,'TimedOut','Blocked',1);self.assertEqual(result['reason'],'QUEUE_WAIT_EXPIRED')
 def test_08_actual_empty_optional_response_is_inconclusive_not_failed_comparison(self):
  steps=[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'local-stop'},{'kind':'assert','assertion':{'type':'payload','step':4,'field':'idTagInfo.status','equals':None}}]
  with self.paused():
   run=self.admit(self.call('POST',self.base+'/suites',{'name':'Owned inconclusive result','formatRevision':'local-suite@2','steps':steps},201)['revisionId']);fence=str(uuid.uuid4());self.lab.sql(f"UPDATE evlab.runs SET state='Running',started_at=clock_timestamp(),fence='{fence}',lease_until=clock_timestamp()+INTERVAL '60 seconds' WHERE id='{run['id']}';")
   env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE='pilot',LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=run['id'],LAB_JOB_FENCE=fence)
   process=subprocess.run([str(ROOT/'.local/native/classification-qualification')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=20);self.assertEqual(process.returncode,0,process.stderr);result,_,xml=self.matrix(run,'InfrastructureError','Blocked',1);self.assertEqual(result['checks'][0]['resultStatus'],'Inconclusive');self.assertEqual((xml.attrib['failures'],xml.attrib['errors'],xml.attrib['skipped']),('0','2','4'))
 def test_09_actual_cleanup_error_is_independent_and_blocks_verification(self):
  rules=[{'action':'StopTransaction','onCall':1,'errorCode':'InternalError'},{'action':'StopTransaction','onCall':2,'errorCode':'InternalError'}];run=self.admit(self.suite(self.steps(),rules));self.finished(run);result,_,_=self.matrix(run,'InfrastructureError','Blocked',1);self.assertEqual(result['cleanup'],'Uncertain');self.assertIn('CLEANUP_NOT_COMPLETE',result['verification']['blockers'])
 def test_10_missing_required_result_blocks_original_pass_consistently(self):
  run=self.admit();self.finished(run);self.lab.sql(f"DELETE FROM evlab.run_checks WHERE run_id='{run['id']}' AND ordinal=2;");result,_,xml=self.matrix(run,'Passed','Blocked',1);self.assertEqual(result['recordedGate'],'Passed');self.assertIn('REQUIRED_COMPARISONS_UNQUALIFIED',result['verification']['blockers']);self.assertEqual(xml.attrib['skipped'],'1')
 def test_11_expired_current_result_is_blocked_and_payload_report_is_gone(self):
  run=self.admit();self.finished(run);self.lab.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '8 days' WHERE id='{run['id']}';");result=self.read(run);self.assertEqual((result['state'],result['verification']['gate']),('Passed','Blocked'));self.assertTrue(all(c['actual'] is None and c['frameSequence'] is None for c in result['checks']));self.assertEqual(self.cli(run).returncode,1);self.call('GET',self.base+'/runs/'+run['id']+'/report',status=410);self.assertEqual(self.cli(run,'report','engineer').returncode,2)
 def test_12_watch_deadline_is_exit_two_and_does_not_cancel_the_job(self):
  with self.paused():
   run=self.admit();result=self.read(run);self.assertFalse(result['verification']['terminal']);report=self.call('GET',self.base+'/runs/'+run['id']+'/report');self.assertEqual(report['gate'],'Blocked');command=self.cli(run);self.assertEqual(command.returncode,2);self.assertIn('WATCH_TIMEOUT',command.stdout+command.stderr);self.assertEqual((self.read(run)['state'],self.read(run)['cancelRequested']),('Queued',False));self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{})
 def test_13_export_entitlement_and_foreign_scope_never_return_a_passing_artifact(self):
  run=self.admit();self.finished(run);self.call('GET',self.base+'/runs/'+run['id']+'/report',status=403,identity='viewer');self.assertEqual(self.cli(run,'report').returncode,2);self.call('GET','/v1/workspaces/foreign/environments/local/runs/'+run['id'],status=404);self.assertEqual(self.cli(run,workspace='foreign').returncode,2)
 def test_14_actual_owned_api_outage_is_exit_two_not_a_result(self):
  run=self.admit();self.finished(run);self.lab.stop_api()
  try:self.assertEqual(self.cli(run).returncode,2)
  finally:self.lab.start_api()
 @contextmanager
 def pause_integrity(self,run):
  self.lab.guard();name='owned_result_'+uuid.uuid4().hex[:8];lock=uuid.uuid4().int%(2**62);holder=Holder(self.lab,f'SELECT pg_advisory_xact_lock({lock})')
  created=False
  try:
   self.lab.sql(f"""BEGIN;ALTER VIEW evlab.run_evidence_integrity RENAME TO {name};
   CREATE FUNCTION evlab.{name}_pause(rid text) RETURNS boolean LANGUAGE plpgsql VOLATILE AS $$ BEGIN IF rid='{run['id']}' THEN PERFORM pg_advisory_xact_lock({lock});END IF;RETURN true;END $$;
   CREATE VIEW evlab.run_evidence_integrity AS SELECT i.workspace_id,i.environment_id,i.id,i.frame_count,i.check_count,
    CASE WHEN evlab.{name}_pause(i.id) THEN i.status ELSE 'Unverified' END AS status FROM evlab.{name} i;COMMIT;""")
   created=True;yield holder
  finally:
   holder.release()
   if created:self.lab.sql(f'DROP VIEW evlab.run_evidence_integrity;ALTER VIEW evlab.{name} RENAME TO run_evidence_integrity;DROP FUNCTION evlab.{name}_pause(text);')
 def blocked(self):return self.wait(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event='advisory';"),lambda n:int(n)>0)
 def test_15_detail_cannot_mix_older_gate_with_newly_missing_required_check(self):
  run=self.admit();self.finished(run)
  with self.pause_integrity(run) as holder:
   with ThreadPoolExecutor(max_workers=1) as pool:
    request=pool.submit(self.read,run);self.blocked();self.lab.sql(f"DELETE FROM evlab.run_checks WHERE run_id='{run['id']}' AND ordinal=2;");holder.release();observed=request.result(timeout=10)
   self.assertEqual((observed['gate'],observed['assertionCoverage']['status'],len(observed['checks']),observed['verification']['gate']),('Passed','Complete',6,'Passed'))
  latest=self.read(run);self.assertEqual((latest['gate'],len(latest['checks']),latest['verification']['gate']),('Blocked',5,'Blocked'))
 def test_16_report_retains_one_snapshot_across_frame_pruning(self):
  run=self.admit();self.finished(run)
  with self.pause_integrity(run) as holder:
   with ThreadPoolExecutor(max_workers=1) as pool:
    request=pool.submit(self.call,'GET',self.base+'/runs/'+run['id']+'/report');self.blocked();self.lab.sql(f"DELETE FROM evlab.frames WHERE run_id='{run['id']}' AND sequence=(SELECT min(sequence) FROM evlab.frames WHERE run_id='{run['id']}');");holder.release();report=request.result(timeout=10)
   self.assertEqual((report['gate'],report['run']['captureIntegrity'],len(report['frames'])),('Passed','Complete',20));self.assertTrue(report['evidenceComplete'])
  self.assertEqual(self.read(run)['verification']['gate'],'Blocked')
 def test_17_report_audit_failure_rolls_back_and_returns_safe_retrieval_error(self):
  run=self.admit();self.finished(run);name='owned_report_audit_'+uuid.uuid4().hex[:8]
  before=self.lab.sql(f"SELECT count(*) FROM evlab.audit WHERE resource_id='{run['id']}' AND action='report.exported';")
  self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.resource_id='{run['id']}' AND NEW.action='report.exported' THEN RAISE EXCEPTION 'Owned export audit unavailable';END IF;RETURN NEW;END $$;CREATE TRIGGER {name} BEFORE INSERT ON evlab.audit FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
  try:
   self.call('GET',self.base+'/runs/'+run['id']+'/report',status=503);self.assertEqual(self.cli(run,'report','engineer').returncode,2);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.audit WHERE resource_id='{run['id']}' AND action='report.exported';"),before)
  finally:self.lab.sql(f'DROP TRIGGER {name} ON evlab.audit;DROP FUNCTION evlab.{name}();')
  self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/report')['gate'],'Passed')
 def test_18_native_cli_rejects_malformed_or_unqualified_success_responses(self):
  run=self.admit();original=self.finished(run);payload={}
  class Peer(BaseHTTPRequestHandler):
   def log_message(self,*args):pass
   def answer(self,value):
    body=json.dumps(value).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
   def do_POST(self):self.answer({'identity':'owned-fixture-viewer'})
   def do_GET(self):self.answer(payload['value'])
  server=ThreadingHTTPServer(('127.0.0.1',0),Peer);thread=threading.Thread(target=lambda:server.serve_forever(poll_interval=.01),daemon=True);thread.start()
  try:
   for mode in ['missing-checks','unknown-state','missing-coverage','missing-required','missing-proof','inconclusive-true']:
    with self.subTest(mode=mode):
     value=copy.deepcopy(original)
     if mode=='missing-checks':value.pop('checks')
     if mode=='unknown-state':value['state']='Unknown'
     if mode=='missing-coverage':value.pop('assertionCoverage')
     if mode=='missing-required':value['checks'].pop()
     if mode=='missing-proof':value['checks'][0]['frameSequence']=None
     if mode=='inconclusive-true':value['checks'][0]['resultStatus']='Inconclusive'
     payload['value']=value;command=self.cli(run,port=server.server_address[1]);self.assertEqual(command.returncode,2 if mode in ['missing-checks','unknown-state','missing-coverage'] else 1,command.stdout+command.stderr)
  finally:server.shutdown();server.server_close();thread.join(timeout=2)
 def test_19_junit_escapes_original_owned_text_and_removes_invalid_xml_controls(self):
  name='Owned <run> & "quoted" \x01';run=self.admit(self.suite([{'kind':'connect'}],name=name));self.finished(run);xml=self.call('GET',self.base+'/runs/'+run['id']+'/report?format=junit');parsed=ET.fromstring(xml).find('testsuite');self.assertNotIn('\x01',xml);self.assertEqual(parsed.attrib['name'],name.replace('\x01',''));self.assertTrue(parsed.find("properties/property[@name='verificationPolicy']") is not None);self.assertIn('[step-1]',parsed.find('testcase').attrib['name'])
 def test_20_compatible_catalog_and_generated_result_contracts_are_explicit(self):
  env=dict(os.environ);env.pop('EVLAB_TOKEN',None);process=subprocess.run([str(ROOT/'.local/native/lab'),'--schema'],cwd=ROOT,env=env,capture_output=True,text=True,timeout=10);self.assertEqual(process.returncode,0,process.stderr);catalog=json.loads(process.stdout);self.assertEqual(catalog['revision'],'local-v1.26');self.assertIn('local-v1.10',catalog['supportedClientRevisions']);self.assertEqual(len(catalog['operations']),73);forms=next(op for op in catalog['operations'] if op['id']=='protocol.actions');self.assertEqual((forms['method'],forms['path'],forms['capability']),('GET','protocol/actions','read'))
  operation=next(op for op in catalog['operations'] if op['id']=='runs.report');self.assertEqual(operation['response']['properties']['verification']['properties']['policyRevision']['const'],'local-result-verification@1')

if __name__=='__main__':unittest.main(verbosity=2)
