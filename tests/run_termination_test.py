"""DEV-022 actual native cancellation and recovery in disposable owned clusters."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
import json,os,signal,shutil,subprocess,sys,tempfile,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
from job_recovery_test import Holder

class RunTermination(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def station(self):return self.call('POST',self.base+'/stations',{'identity':'TERMINATE-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
 def suite(self,steps,rules=None):return self.call('POST',self.base+'/suites',{'name':'Owned termination','steps':steps,'reference':{'rules':rules or []}},201)['revisionId']
 def steps(self,wait=0):
  steps=[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':42}]
  if wait:steps.append({'kind':'wait','value':wait})
  return steps+[{'kind':'local-stop'}]
 def admit(self,suite='local-charge@1',station=None,key=None):return self.call('POST',self.base+'/runs',{'stationId':(station or self.station())['id'],'suiteRevisionId':suite,'seed':17},202,key=key)
 def read(self,run):return self.call('GET',self.base+'/runs/'+run['id'])
 def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
 def wait(self,reader,predicate,seconds=10):
  deadline=time.monotonic()+seconds
  while time.monotonic()<deadline:
   result=reader()
   if predicate(result):return result
   time.sleep(.03)
  self.fail('Owned termination boundary was not observed.')
 def finished(self,run,seconds=10):return self.wait(lambda:self.read(run),lambda r:r['state'] not in ('Queued','Running'),seconds)
 def cancel(self,run,**options):return self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{},**options)
 def restart(self,enabled=True):
  self.lab.stop_api();self.lab.runner_enabled=enabled;self.lab.start_api()
 @contextmanager
 def paused(self):
  self.restart(False)
  try:yield
  finally:self.restart(True)
 def checks(self,run):return self.lab.sql(f"SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY ordinal),'[]') FROM evlab.run_checks c WHERE run_id='{run['id']}';")
 def test_01_queued_cancel_has_one_durable_cause_no_execution_and_no_duplicate_audit(self):
  with self.paused():
   run=self.admit();first=self.cancel(run);again=self.cancel(run)
   self.assertEqual((first['state'],first['reason'],first['terminationState'],first['cleanup'],first['gate']),('Cancelled','RUN_CANCELLED','Cancelled','Complete','Blocked'))
   self.assertEqual((first['terminationRecordedAt'],first['finishedAt']),(again['terminationRecordedAt'],again['finishedAt']))
   self.assertIsNone(first['startedAt']);self.assertEqual(self.frames(run),[])
   self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.audit WHERE action='run.cancel.requested' AND resource_id='{run['id']}';"),'1')
   self.assertEqual(self.lab.sql(f"SELECT state||'|'||(execution_started_at IS NULL)::text||'|'||(online_reserved_at IS NULL)::text FROM evlab.run_reservations WHERE run_id='{run['id']}';"),'Released|true|true')
 def test_02_cancel_pending_protocol_steps_stops_normal_dispatch_without_blind_replay(self):
  steps=[{'kind':'connect'},{'kind':'plug'},{'kind':'heartbeat'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':42},{'kind':'assert-energy','value':42},{'kind':'local-stop'},{'kind':'unplug'}]
  matrix=[('BootNotification',1,1),('StatusNotification',2,2),('Heartbeat',1,3),('Authorize',1,4),('StartTransaction',1,5),('MeterValues',1,6),('StopTransaction',1,8),('StatusNotification',5,9)]
  for action,on_call,step in matrix:
   with self.subTest(action=action,onCall=on_call):
    run=self.admit(self.suite(steps,[{'action':action,'onCall':on_call,'delayMs':3000}]))
    self.wait(lambda:self.frames(run),lambda fs:any(f['action']==action and f['direction']=='out' and f['authoredStep']==step for f in fs))
    start=time.monotonic();self.cancel(run);result=self.finished(run)
    self.assertLess(time.monotonic()-start,2.5,'Cancellation must interrupt a pending response, not await its delay.')
    self.assertEqual((result['state'],result['terminationState'],result['reason'],result['gate']),('Cancelled','Cancelled','RUN_CANCELLED','Blocked'))
    frames=self.frames(run);self.assertFalse(any(f['authoredStep'] is not None and f['authoredStep']>step for f in frames))
    if action=='StopTransaction':
     self.assertEqual(sum(f['action']=='StopTransaction' and f['direction']=='out' for f in frames),1)
     self.assertEqual((result['cleanup'],result['cleanupReason']),('Uncertain','STOP_EFFECT_UNCERTAIN'))
    if action=='StartTransaction':self.assertEqual(result['cleanup'],'Uncertain')
 def test_03_cancel_at_assertion_commit_preserves_comparison_and_projects_remaining_work(self):
  station=self.station();suite=self.suite(self.steps(wait=1500));name='owned_termination_'+uuid.uuid4().hex[:8];lock=uuid.uuid4().int%(2**62)
  holder=Holder(self.lab,f'SELECT pg_advisory_xact_lock({lock})')
  self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.title='Transaction accepted' AND NEW.run_id IN (SELECT id FROM evlab.runs WHERE station_id='{station['id']}') THEN PERFORM pg_advisory_xact_lock({lock}); END IF;RETURN NEW;END $$;CREATE TRIGGER {name} BEFORE INSERT ON evlab.run_checks FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
  try:
   run=self.admit(suite,station)
   self.wait(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event='advisory';"),lambda x:int(x)>0)
   with ThreadPoolExecutor(max_workers=1) as pool:
    cancel=pool.submit(self.cancel,run)
    self.wait(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND wait_event<>'advisory';"),lambda x:int(x)>0)
    holder.release();cancel.result(timeout=10)
   result=self.finished(run);self.assertEqual(result['state'],'Cancelled');self.assertTrue(any(c['title']=='Transaction accepted' and c['passed'] for c in result['checks']));self.assertTrue(result['unrecordedChecks']);self.assertEqual(result['cleanup'],'Complete')
  finally:
   holder.release();self.lab.sql(f'DROP TRIGGER {name} ON evlab.run_checks;DROP FUNCTION evlab.{name}();')
 def failure_cleanup(self,timeout=False,delay=1800):
  rules=[{'action':'StopTransaction','onCall':1,'delayMs':delay}]
  if not timeout:rules=[{'action':'StopTransaction','onCall':1,'errorCode':'InternalError'},{'action':'StopTransaction','onCall':2,'delayMs':delay}]
  run=self.admit(self.suite(self.steps(wait=1000 if timeout else 0),rules))
  if timeout:
   self.wait(lambda:self.frames(run),lambda fs:any(f['action']=='MeterValues' and f['direction']=='in' for f in fs));self.lab.sql(f"UPDATE evlab.runs SET started_at=clock_timestamp()-INTERVAL '301 seconds' WHERE id='{run['id']}';")
  current=self.wait(lambda:self.read(run),lambda r:r['executionPhase']=='Cleanup')
  self.wait(lambda:self.frames(run),lambda fs:any(f['action']=='StopTransaction' and f['direction']=='out' and f['authoredStep'] is None for f in fs))
  return run,current
 def test_04_late_cleanup_cancel_preserves_first_dependency_error_and_acknowledged_cleanup(self):
  run,intent=self.failure_cleanup();self.assertTrue(intent['unrecordedChecks']);self.assertTrue(all(c['resultStatus']=='NotRun' and c['reason']=='InternalError' for c in intent['unrecordedChecks']));self.assertEqual((intent['terminationState'],intent['terminationReason']),('InfrastructureError','InternalError'));self.cancel(run);result=self.finished(run)
  self.assertEqual((result['state'],result['reason'],result['cleanup'],result['gate']),('InfrastructureError','InternalError','Complete','Blocked'));self.assertTrue(result['cancelRequested']);self.assertEqual(result['terminationRecordedAt'],intent['terminationRecordedAt'])
 def test_05_late_cleanup_cancel_preserves_first_execution_timeout(self):
  run,intent=self.failure_cleanup(timeout=True);self.cancel(run);result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['cleanup']),('TimedOut','RUN_TIMEOUT','Complete'));self.assertEqual(result['terminationRecordedAt'],intent['terminationRecordedAt'])
 def test_06_cancel_wins_before_cleanup_failure_and_never_becomes_success(self):
  run=self.admit(self.suite(self.steps(wait=1500),[{'action':'StopTransaction','onCall':1,'errorCode':'InternalError'}]));self.wait(lambda:self.frames(run),lambda fs:any(f['action']=='MeterValues' and f['direction']=='in' for f in fs));self.cancel(run);result=self.finished(run)
  self.assertEqual((result['state'],result['reason'],result['cleanup'],result['gate']),('Cancelled','RUN_CANCELLED','Uncertain','Blocked'));self.assertEqual(result['cleanupReason'],'InternalError');self.assertEqual(sum(f['action']=='StopTransaction' and f['direction']=='out' for f in self.frames(run)),1)
 def test_07_actual_worker_kill_during_cleanup_preserves_intent_and_recovers_without_replay(self):
  run,intent=self.failure_cleanup(delay=20000);before=self.checks(run);frames=self.frames(run);self.lab.process.kill();self.lab.process.wait(timeout=5);self.lab.stop_api();self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{run['id']}';");self.lab.start_api();result=self.finished(run)
  self.assertEqual((result['state'],result['reason'],result['cleanup'],result['recoveryReason']),('InfrastructureError','InternalError','Uncertain','WORKER_LEASE_EXPIRED'));self.assertEqual(result['terminationRecordedAt'],intent['terminationRecordedAt']);self.assertEqual(self.checks(run),before);self.assertEqual(self.frames(run),frames);self.assertEqual(self.lab.sql(f"SELECT state FROM evlab.run_reservations WHERE run_id='{run['id']}';"),'Released')
 def test_08_actual_worker_kill_after_cancellation_preserves_cancel_intent(self):
  run=self.admit(self.suite(self.steps(wait=20000),[{'action':'StopTransaction','onCall':1,'delayMs':20000}]));self.wait(lambda:self.frames(run),lambda fs:any(f['action']=='MeterValues' and f['direction']=='in' for f in fs));self.cancel(run);intent=self.wait(lambda:self.read(run),lambda r:r['executionPhase']=='Cleanup');self.lab.process.kill();self.lab.process.wait(timeout=5);self.lab.stop_api();self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{run['id']}';");self.lab.start_api();result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['cleanup'],result['recoveryReason']),('Cancelled','RUN_CANCELLED','Uncertain','WORKER_LEASE_EXPIRED'));self.assertEqual(result['terminationRecordedAt'],intent['terminationRecordedAt'])
 def test_09_full_real_cleanup_budget_expires_without_acknowledgment_or_stop_replay(self):
  run=self.admit(self.suite(self.steps(wait=1500),[{'action':'StopTransaction','onCall':1,'delayMs':30000}]));self.wait(lambda:self.frames(run),lambda fs:any(f['action']=='MeterValues' and f['direction']=='in' for f in fs));self.cancel(run);start=time.monotonic();intent=self.wait(lambda:self.read(run),lambda r:r['executionPhase']=='Cleanup');result=self.finished(run,seconds=36)
  self.assertGreater(time.monotonic()-start,28);self.assertLess(time.monotonic()-start,35);self.assertEqual((result['state'],result['cleanup'],result['gate']),('Cancelled','Uncertain','Blocked'));self.assertEqual(result['cleanupReason'],'CLEANUP_TIMEOUT');self.assertEqual(sum(f['action']=='StopTransaction' and f['direction']=='out' for f in self.frames(run)),1);self.assertFalse(any(f['action']=='StopTransaction' and f['direction']=='in' for f in self.frames(run)));self.assertEqual(self.lab.sql(f"SELECT state FROM evlab.run_reservations WHERE run_id='{run['id']}';"),'Released')
 def test_10_later_cleanup_action_has_only_the_remaining_budget(self):
  rules=[{'action':'StopTransaction','onCall':1,'delayMs':29000},{'action':'StatusNotification','onCall':4,'delayMs':2000}]
  run=self.admit(self.suite(self.steps(wait=1500),rules));self.wait(lambda:self.frames(run),lambda fs:any(f['action']=='MeterValues' and f['direction']=='in' for f in fs));self.cancel(run);start=time.monotonic();result=self.finished(run,seconds=36)
  self.assertGreater(time.monotonic()-start,28);self.assertLess(time.monotonic()-start,35);self.assertEqual((result['state'],result['cleanup'],result['cleanupReason']),('Cancelled','Uncertain','CLEANUP_TIMEOUT'));frames=self.frames(run);self.assertTrue(any(f['action']=='StopTransaction' and f['direction']=='in' for f in frames));self.assertFalse(any(f['direction']=='in' and f['action']=='StatusNotification' and f['authoredStep'] is None for f in frames))
 def test_11_scope_viewer_other_owner_and_terminal_retry_are_safe(self):
  with self.paused():
   run=self.admit();self.cancel(run,identity='viewer',status=403);self.call('POST','/v1/workspaces/foreign/environments/local/runs/'+run['id']+'/cancel',{},404);self.assertEqual(self.read(run)['state'],'Queued')
   result=self.cancel(run);self.assertEqual(self.cancel(run)['terminationRecordedAt'],result['terminationRecordedAt'])
   station=self.station();other=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':17},202,identity='admin');self.cancel(other,status=403);self.cancel(other,identity='admin')
 def test_12_report_native_cli_and_events_keep_original_cause_and_separate_recovery(self):
  run,intent=self.failure_cleanup(delay=20000);self.cancel(run);self.lab.process.kill();self.lab.process.wait(timeout=5);self.lab.stop_api();self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{run['id']}';");self.lab.start_api();result=self.finished(run);report=self.call('GET',self.base+'/runs/'+run['id']+'/report');self.assertEqual(report['run']['terminationState'],result['terminationState']);self.assertEqual(report['run']['recoveryReason'],'WORKER_LEASE_EXPIRED');self.assertEqual(report['gate'],'Blocked')
  events=self.call('GET',self.base+'/runs/'+run['id']+'/events?after=0')['items'];terminal=[e for e in events if e['type']=='run.finished'][-1];self.assertEqual((terminal['payload']['terminationState'],terminal['payload']['recoveryReason']),('InfrastructureError','WORKER_LEASE_EXPIRED'))
  with tempfile.TemporaryDirectory(prefix='evlab-termination-cli-') as directory:
   path=Path(directory)/'input.json';path.write_text(json.dumps({'id':run['id']}));process=subprocess.run([str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','viewer','--operation','runs.get','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(process.returncode,0,process.stderr);self.assertEqual(json.loads(process.stdout)['terminationRecordedAt'],intent['terminationRecordedAt'])

 def test_13_additive_upgrade_preserves_historical_verdict_and_unavailable_metadata(self):
  lab=WorkspaceLab();self.addCleanup(lab.close);lab.runner_enabled=False;candidate=lab.db.ROOT/'apps/api/migrations/034_run_termination.sql'
  for path in candidate.parent.glob('*.sql'):
   if path.name>='034_':path.unlink()
  lab.db.DATA.parent.mkdir(parents=True,exist_ok=True);subprocess.run([lab.db.tool('initdb'),'-D',str(lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],check=True,capture_output=True,timeout=60);lab.start_db();lab.db.migrate('ev_charging_lab_test');station=str(uuid.uuid4());run=str(uuid.uuid4());snapshot=json.dumps({'baseline':'ocpp16-ed2-errata-2025-04','engineRevision':'local-native-runner@9','seed':17,'suite':{'name':'Owned legacy termination'}})
  lab.sql(f"INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('pilot','local','{station}','OWNED-TERMINATION-LEGACY','generic-ac@1','internal-reference@1');INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,reason,finished_at) VALUES('pilot','local','{run}','{station}','local-charge@1','engineer','{snapshot}'::jsonb,'Cancelled','Uncertain','Blocked','RUN_CANCELLED',clock_timestamp());")
  before=lab.sql(f"SELECT to_jsonb(r) FROM evlab.runs r WHERE id='{run}';");shutil.copy2(ROOT/'apps/api/migrations/034_run_termination.sql',candidate);lab.db.migrate('ev_charging_lab_test');after=json.loads(lab.sql(f"SELECT to_jsonb(r) FROM evlab.runs r WHERE id='{run}';"));old=json.loads(before);self.assertTrue(all(after[k]==v for k,v in old.items()));self.assertTrue(all(after[k] is None for k in after if k not in old))
  for path in (ROOT/'apps/api/migrations').glob('*.sql'):
   if path.name>'034_run_termination.sql':shutil.copy2(path,candidate.parent/path.name)
  lab.db.migrate('ev_charging_lab_test');lab.start_api();status,_,value=lab.request('GET',self.base+'/runs/'+run);self.assertEqual(status,200,value);self.assertEqual((value['state'],value['cleanup'],value['reason']),('Cancelled','Uncertain','RUN_CANCELLED'));self.assertIsNone(value['terminationState']);self.assertIsNone(value['cleanupDeadline'])
 def test_14_first_recorded_intent_cannot_be_rewritten_and_finished_run_is_immutable(self):
  run=self.admit(self.suite(self.steps(wait=1500)));self.wait(lambda:self.frames(run),lambda fs:any(f['action']=='MeterValues' and f['direction']=='in' for f in fs));self.cancel(run);result=self.finished(run);before=self.checks(run)
  with self.assertRaises(RuntimeError):self.lab.sql(f"UPDATE evlab.runs SET termination_state='InfrastructureError',termination_reason='UNOWNED_REWRITE' WHERE id='{run['id']}';")
  self.assertEqual(self.cancel(run)['finishedAt'],result['finishedAt']);self.assertEqual(self.checks(run),before);self.assertEqual(self.read(run)['terminationState'],'Cancelled')

 def test_15_unsealed_queued_termination_policy_sends_no_protocol_frames(self):
  with self.paused():
   run=self.admit();self.lab.sql(f"UPDATE evlab.runs SET snapshot=snapshot-'terminationPolicy' WHERE id='{run['id']}';")
  result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['gate']),('InfrastructureError','TERMINATION_POLICY_MISSING','Blocked'));self.assertEqual(self.frames(run),[]);self.assertEqual(result['terminationState'],'InfrastructureError')

 def test_16_live_cleanup_fence_rejects_normal_comparison_and_expired_capture(self):
  run,intent=self.failure_cleanup(delay=3000);before=self.frames(run);checks=self.checks(run);self.lab.process.send_signal(signal.SIGSTOP)
  try:
   fence=self.lab.sql(f"SELECT fence FROM evlab.runs WHERE id='{run['id']}';");self.lab.sql(f"UPDATE evlab.runs SET cleanup_started_at=cleanup_started_at-INTERVAL '60 seconds',cleanup_deadline=cleanup_deadline-INTERVAL '60 seconds' WHERE id='{run['id']}';")
   env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE='pilot',LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=run['id'],LAB_JOB_FENCE=fence,LAB_CLASSIFICATION_CASE='cleanup-late')
   process=subprocess.run([str(ROOT/'.local/native/classification-qualification')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=10);self.assertEqual(process.returncode,0,process.stderr);result=json.loads(process.stdout);self.assertEqual((result['lateComparison'],result['lateCapture'],result['acceptedWrites']),('LEASE_LOST','CLEANUP_TIMEOUT',0));self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.frames WHERE run_id='{run['id']}';"),str(len(before)));self.assertEqual(self.checks(run),checks)
  finally:self.lab.process.send_signal(signal.SIGCONT)
  self.assertEqual(self.finished(run)['state'],'InfrastructureError')

if __name__=='__main__':unittest.main(verbosity=2)
