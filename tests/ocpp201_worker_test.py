"""Actual isolated native worker/Pg/loopback qualification; no API/account/hosted claim."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib,json,os,select,shutil,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
import workspace_lab
import ocpp201_resource_store_test as resources
OUTPUT=ROOT/'.local/dev045-worker';NATIVE=OUTPUT/'native-worker'
OPS=['models201.create','suites201.create','stations201.create','runs201.create','stations201.get','runs201.get','runs201.frames']
SOURCES=['apps/api/ocpp201-worker-qualification.ts','apps/api/worker201.ts','apps/api/run_dispatch.ts','apps/api/station_observation201.ts','apps/api/ocpp201_execution.ts','apps/api/ocpp201_admission.ts','apps/api/ocpp201_result_store.ts','apps/api/ocpp201_result_gate.ts','apps/api/ocpp201_stations.ts','apps/api/ocpp201_runs.ts','apps/api/ocpp201_journal.ts','apps/api/runner201.ts','apps/api/ocpp201_resources.ts','apps/api/store.ts','apps/api/run_store.ts','apps/api/ocpp201_transport.ts','packages/contracts/ocpp201_runtime.ts','packages/contracts/ocpp201_resources.ts','packages/contracts/ocpp201_schemas.ts']
def text(value):return "'"+str(value).replace("'","''")+"'"
def step(kind,value=None):
 r={'id':kind.replace('-','_'),'title':kind,'description':'Original owned worker step.','kind':kind}
 if kind in ['authorize','stop']:r['alias']='LocalDriver'
 if value is not None:r['value']=value
 return r
def plan(subject,expected,index,key='Observed'):
 return {'id':key,'title':key,'description':'Required original actual worker comparison.','afterStep':index,'subject':subject,'expected':expected,'required':True}
def workflow():return [step('connect'),step('boot'),step('plug'),step('authorize'),step('begin-charging'),step('meter',1250),step('stop')]
class Worker201Native(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  if not NATIVE.is_file():raise RuntimeError('Build dedicated native worker qualification only after shared freeze.')
  OUTPUT.mkdir(parents=True,exist_ok=True);cls.results=[];cls.lab=workspace_lab.WorkspaceLab();cls.addClassCleanup(cls.cleanup_owned);cls.lab.guard()
  for p in (cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql'):
   if int(p.name[:3])>49:p.unlink()
  cls.migrations={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted((cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql'))};assert len(cls.migrations)==49
  cls.lab.db.DATA.parent.mkdir(parents=True,exist_ok=True);done=subprocess.run([cls.lab.db.tool('initdb'),'-D',str(cls.lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
  if done.returncode:raise RuntimeError('Owned worker Pg init failed.')
  cls.lab.start_db();cls.lab.db.migrate(workspace_lab.DATABASE)
  cls.lab.sql('CREATE TABLE evlab.worker201_fixture_gates(workspace_id text NOT NULL,identity text NOT NULL,operation text NOT NULL,allowed boolean NOT NULL DEFAULT true,PRIMARY KEY(workspace_id,identity,operation));')
  cls.env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=cls.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace_lab.DATABASE,LAB_QUALIFICATION_DATA_DIR=str(cls.lab.db.DATA))
  cls.pins={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in SOURCES};cls.binary=hashlib.sha256(NATIVE.read_bytes()).hexdigest();manifest=ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json';cls.manifest=hashlib.sha256(manifest.read_bytes()).hexdigest()
 @classmethod
 def cleanup_owned(cls):
  lab=cls.lab;lab.close();lab.guard();data=lab.db.DATA
  if data.exists():
   status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode
   if status==0 or data.is_symlink() or not data.resolve().is_relative_to(lab.output.resolve()) or (data/'postmaster.pid').exists():raise RuntimeError('Refusing foreign/running worker PGDATA removal.')
   receipt={'fixture':str(lab.output.relative_to(ROOT)),'port':int(lab.db.PORT),'normalPortExcluded':int(lab.db.PORT)!=55439,'stopped':True,'ownedPgdataRemoved':True,'appliedMigrations':list(cls.migrations),'migrations':cls.migrations};shutil.rmtree(data);(OUTPUT/'postgres-fixture-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
  if hasattr(cls,'pins'):(OUTPUT/'report.json').write_text(json.dumps({'nativeSha256':cls.binary,'sourceHashes':cls.pins,'manifestSha256':cls.manifest,'cases':cls.results,'scope':'actual native worker, fixture operation gate, disposable PostgreSQL and owned loopback only','apiRealAccountClientQualification':'Not run','hostedExternalPhysical':'Not run'},indent=2)+'\n')
 def setUp(self):
  self.workspace='worker-'+uuid.uuid4().hex[:16];w=text(self.workspace)
  self.lab.sql(f"INSERT INTO evlab.workspaces VALUES({w},'Original owned worker fixture');INSERT INTO evlab.projects(workspace_id,id,name) VALUES({w},'engineering','Engineering');INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES({w},'local','engineering','Local');INSERT INTO evlab.members(workspace_id,identity,role) VALUES({w},'engineer','Operator'),({w},'inspector','Viewer');SELECT evlab.ensure_internal_201_target({w},'local');")
  rows=','.join('('+w+','+text(principal)+','+text(op)+',true)' for principal in ['engineer','inspector'] for op in OPS);self.lab.sql('INSERT INTO evlab.worker201_fixture_gates VALUES'+rows)
 def tearDown(self):self.lab.sql('DROP TRIGGER IF EXISTS worker201_owned_cleanup_failure ON evlab.runs;DROP FUNCTION IF EXISTS evlab.worker201_owned_cleanup_failure();')
 def file(self,steps=None,assertions=None,fixture=None,**changes):
  steps=steps or workflow();s=resources.suite(name='Owned actual worker suite',steps=steps,assertions=assertions or [plan('transaction-active',False,len(steps)-1,'Closed'),plan('energy-wh',1250,len(steps)-1,'Energy')]);
  if fixture:s['fixture'].update(fixture)
  value={'workspaceId':self.workspace,'model':resources.model(name='Owned actual worker model'),'suite':s,**changes};p=OUTPUT/('input-'+uuid.uuid4().hex+'.json');p.write_text(json.dumps(value,separators=(',',':'))+'\n');return p
 def record(self,body,stderr='',checkpoint=None):
  for name,digest in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),digest,name+' changed during worker qualification')
  self.assertTrue(body['ok'],body);self.assertTrue(body['nativePostgres']);self.assertTrue(body['actualWorker']);self.assertFalse(body['apiActivated']);self.assertEqual(body['selector'],'OCPP201');self.assertTrue(body['scopeClosed'])
  self.assertNotIn('identity_seed',json.dumps(body));self.assertNotIn('credential:',json.dumps(body))
  (OUTPUT/('safe-body-'+self.id().split('.')[-1]+'.json')).write_text(json.dumps(body,indent=2)+'\n')
  detail=json.loads(json.dumps(body['detail']['result']));direct=json.loads(json.dumps(body['result']));detail['current']['evaluatedAt']=None;direct['current']['evaluatedAt']=None;self.assertEqual(detail,direct)
  private_absent=self.lab.sql(f"SELECT coalesce(bool_and(position(identity_seed in {text(json.dumps(body,separators=(',',':')))})=0),true) FROM evlab.ocpp201_run_secrets WHERE workspace_id={text(self.workspace)};");self.assertEqual(private_absent,'t')
  self.results.append({'test':self.id().split('.')[-1],'ok':body['ok'],'run':body['run'],'counts':body['counts'],'result':body['result'],'frameSummary':body['frameSummary'],'connection':body['station']['connection'],'stderr':stderr,'checkpoint':checkpoint});return body
 def invoke(self,*,allowFallbackDiagnostic=False,**options):
  p=self.file(**options);done=subprocess.run([str(NATIVE),str(p)],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=45)
  allowed='Local OCPP 2.0.1 finalization unavailable; ownership recovery will block its gate.\n'
  self.assertIn(done.stderr,['',allowed] if allowFallbackDiagnostic else ['']);self.assertEqual(done.returncode,0,done.stdout);lines=done.stdout.splitlines();self.assertEqual(len(lines),1,done.stdout);return self.record(json.loads(lines[0]),done.stderr)
 def blocked(self,body):self.assertEqual(body['result']['current']['gate'],'Blocked');self.assertNotEqual(body['run']['gate'],'Passed');return body
 def test_01_closed_executor_selector_never_falls_through_unknown_201(self):
  base={'protocol':'OCPP 2.0.1','baseline':resources.BASELINE,'profile':resources.PROFILE,'engineRevision':'local-native-runner201@1','transportRevision':'local-ocpp201-transport@1'}
  values=[{}, {'model':{'protocol':'OCPP 1.6J'}}, {'engineRevision':'local-native-runner@11'},base,None,[],{'protocol':'OCPP 2.0.1'},{'protocol':'OCPP 2.1'}, {'engineRevision':'local-native-runner211@1'},{'model':{'protocol':'OCPP 2.0.1'}},{**base,'baseline':'foreign-baseline'},{'profile':['bad']}]
  path=OUTPUT/('selector-'+uuid.uuid4().hex+'.json');path.write_text(json.dumps({'selectorCases':values}));done=subprocess.run([str(NATIVE),str(path)],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=10);self.assertEqual(done.stderr,'');self.assertEqual(done.returncode,0);body=json.loads(done.stdout);self.assertEqual(body['selectors'],['OCPP16']*3+['OCPP201']+['Unavailable']*8);self.results.append({'test':self.id().split('.')[-1],'selectors':body['selectors']})
 def test_02_complete_actual_worker_proves_current_gate_and_releases_owned_socket(self):
  b=self.invoke(steps=workflow()[:2]+[step('advance',60000)]+workflow()[2:]);self.assertEqual({v['action'] for v in b['actions']},{'BootNotification','Heartbeat','StatusNotification','Authorize','TransactionEvent'});self.assertEqual((b['run']['state'],b['run']['gate'],b['run']['cleanup']),('Passed','Passed','Complete'));self.assertEqual(b['result']['current']['gate'],'Passed');self.assertEqual(b['counts']['seals'],1);self.assertTrue(b['reservation']['released']);self.assertEqual(b['reservation']['state'],'Released');self.assertEqual(b['station']['connection']['state'],'Disconnected');self.assertEqual(b['frameSummary']['availability'],'Available');self.assertEqual(b['counts']['frames'],b['run']['expectedFrameCount']);self.assertEqual([v['type'] for v in b['eventTypes']],['Started','Updated','Updated','Ended'])
 def negative_boot(self,status):
  steps=[step('connect'),step('boot')];b=self.invoke(steps=steps,assertions=[plan('registration',status,1)],fixture={'bootResponses':[{'status':status,'intervalSeconds':60}]});self.assertEqual(b['run']['gate'],'Passed');self.assertEqual(b['result']['current']['gate'],'Passed');self.assertEqual(b['counts']['cores'],0);self.assertEqual(b['counts']['frames'],2)
 def test_03_negative_boot_rejected_zero_events_is_passing_evidence(self):self.negative_boot('Rejected')
 def test_04_negative_boot_pending_zero_events_is_passing_evidence(self):self.negative_boot('Pending')
 def test_05_negative_authorization_zero_events_is_not_infrastructure_failure(self):
  steps=workflow()[:4];identities=resources.fixture()['identities'];identities[0]['decision']='Blocked';b=self.invoke(steps=steps,assertions=[plan('authorized',False,3),plan('event-count',0,3,'NoEvents')],fixture={'identities':identities});self.assertEqual(b['run']['state'],'Passed');self.assertEqual(b['run']['gate'],'Passed');self.assertEqual(b['counts']['cores'],0)
 def test_06_comparison_mismatch_records_failed_with_complete_original_source(self):
  steps=workflow()[:2];b=self.blocked(self.invoke(steps=steps,assertions=[plan('registration','Rejected',1)]));self.assertEqual(b['run']['state'],'Failed');self.assertEqual(b['run']['reason'],'ASSERTION_MISMATCH');self.assertEqual(b['result']['source']['integrity'],'Verified');self.assertEqual(b['frameSummary']['availability'],'Available')
 def test_07_active_transaction_terminal_blocks_and_cleanup_never_fakes_ended(self):
  steps=workflow()[:4];b=self.blocked(self.invoke(steps=steps,assertions=[plan('transaction-active',True,3)]));self.assertEqual(b['run']['state'],'InfrastructureError');self.assertEqual([e['type'] for e in b['eventTypes']],['Started']);self.assertIn('TRANSACTION_NOT_ENDED',b['result']['current']['reasons'])
 def initial_failure(self,fault):
  b=self.blocked(self.invoke(fault=fault,allowFallbackDiagnostic=fault=='fence'));self.assertEqual(b['counts']['frames'],0);self.assertFalse(b['counts']['executionClaimed']);self.assertEqual(b['counts']['seals'],0);return b
 def test_08_current_role_denied_before_actual_protocol_traffic(self):self.initial_failure('role')
 def test_09_current_fixture_grant_denied_before_actual_protocol_traffic(self):self.initial_failure('grant')
 def test_10_current_station_binding_change_denied_before_protocol_traffic(self):self.initial_failure('source')
 def test_11_stale_fence_cannot_execute_or_finalize_replacement_owner(self):
  b=self.initial_failure('fence');self.assertEqual(b['run']['state'],'Running');self.assertEqual(b['run']['gate'],'Pending')
 def mutate_during_execution(self,kind):
  steps=workflow()[:2]+[{'id':'advance'+str(i),'title':'advance','description':'Original logical idle step.','kind':'advance','value':1000} for i in range(20)]
  path=self.file(steps=steps,assertions=[plan('registration','Accepted',len(steps)-1)],fault='pause',pauseAfterFrames=2)
  process=subprocess.Popen([str(NATIVE),str(path)],cwd=ROOT,env=self.env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);self.addCleanup(lambda:process.poll() is None and process.kill())
  ready=select.select([process.stdout],[],[],15)[0];self.assertTrue(ready,'No actual committed-frame checkpoint.');marker=json.loads(process.stdout.readline());self.assertTrue(marker['checkpointReady']);self.assertGreaterEqual(marker['committedFrames'],2)
  w=text(self.workspace);run=text(marker['runId']);query=f"UPDATE evlab.members SET active=false,revision=revision+1 WHERE workspace_id={w} AND identity='engineer'" if kind=='revoke' else f"UPDATE evlab.runs SET cancel_requested=true WHERE workspace_id={w} AND id={run}"
  with ThreadPoolExecutor(max_workers=1) as pool:
   mutation=pool.submit(self.lab.sql,query);time.sleep(.05);self.assertFalse(mutation.done(),'Owned mutation did not wait for the current actual authority fence.');mutation.result(timeout=10)
  out,err=process.communicate(timeout=45);self.assertEqual(process.returncode,0,out);self.assertEqual(err,'');lines=out.splitlines();self.assertEqual(len(lines),1,out);return self.record(json.loads(lines[0]),checkpoint=marker)
 def test_12_actual_member_revocation_during_wire_work_blocks_continuation(self):
  b=self.blocked(self.mutate_during_execution('revoke'));self.assertGreater(b['counts']['frames'],0);self.assertEqual(b['run']['state'],'InfrastructureError');self.assertEqual(b['counts']['seals'],0)
 def test_13_actual_cancel_during_wire_work_preserves_cancellation_cause(self):
  b=self.blocked(self.mutate_during_execution('cancel'));self.assertEqual(b['run']['state'],'Cancelled');self.assertEqual(b['run']['terminationReason'],'RUN_CANCELLED');self.assertTrue(b['reservation']['released'])
 def test_14_cleanup_persistence_failure_disposes_socket_without_passing_outcome(self):
  b=self.blocked(self.invoke(fault='cleanup',allowFallbackDiagnostic=True));self.assertEqual(b['counts']['seals'],0);self.assertEqual((b['run']['state'],b['run']['gate'],b['run']['cleanup']),('InfrastructureError','Blocked','Uncertain'))
 def test_15_terminal_and_fallback_storage_failures_never_leave_partial_passing_seal(self):
  b=self.blocked(self.invoke(fault='fallback',allowFallbackDiagnostic=True));self.assertEqual(b['counts']['seals'],0);self.assertEqual(b['run']['state'],'Running');self.assertEqual(b['run']['executionPhase'],'Cleanup')
if __name__=='__main__':unittest.main(verbosity=2)
