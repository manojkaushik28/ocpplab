"""Actual disposable native HTTP/worker fixtures. Real-account/client gates are separate."""
from pathlib import Path
from copy import deepcopy
import hashlib,http.client,json,os,select,shutil,subprocess,sys,time,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
import workspace_lab
import ocpp201_resource_store_test as resources
import ocpp201_worker_test as worker_fixtures
import tariff_developer_parity_test as cost_fixtures
OUTPUT=ROOT/'.local/dev045-http';BINARY=Path(os.environ.get('EVLAB_OCPP201_HTTP_BINARY',str(OUTPUT/'control-api'))).resolve()
EXPECTED_IDS={'models201.'+s for s in ['list','get','create','revise']}|{'targets201.list'}|{'stations201.'+s for s in ['list','get','create','rebind','archive']}|{'suites201.'+s for s in ['list','get','create','revise']}|{'runs201.'+s for s in ['list','get','create','cancel','frames','report','journal']}|{'protocol201.validate'}
def text(value):return "'"+str(value).replace("'","''")+"'"
class OwnedHttpLab(workspace_lab.WorkspaceLab):
 def initialize(self):
  self.guard();migrations=self.db.ROOT/'apps/api/migrations'
  for p in migrations.glob('*.sql'):
   if int(p.name[:3])>49:p.unlink()
  self.migrations={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(migrations.glob('*.sql'))}
  if len(self.migrations)!=49:raise RuntimeError('HTTP fixture requires exact copied001..049 migration inventory.')
  self.db.DATA.parent.mkdir(parents=True,exist_ok=True);done=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
  if done.returncode:raise RuntimeError('Owned HTTP PostgreSQL initialization failed.')
  self.start_db();self.db.migrate(workspace_lab.DATABASE)
  self.sql("INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('pilot','http-other','engineering','Owned namespace scope fixture');")
  self.start_api()
 def start_api(self):
  self.guard()
  if BINARY!=(OUTPUT/'control-api').resolve() or not BINARY.is_file() or self.port in [8792,8787,55439]:raise RuntimeError('Explicit dedicated HTTP fixture API binary/port required.')
  self.log=(self.output/'api.log').open('a');env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace_lab.DATABASE,LAB_API_PORT=str(self.port),LAB_QUALIFICATION_DATA_DIR=str(self.db.DATA),LAB_RUNNER='on' if getattr(self,'runner_enabled',True) else 'off',LAB_RETENTION='off',LAB_SCHEDULER='off',LAB_ASSISTANT_RUNNER='off',LAB_ASSISTANT_CONFIG=str(self.output/'no-assistant.json'),LAB_ENQUIRY_CONFIG=str(self.output/'no-enquiry.json'),LAB_WEBHOOK_CONFIG=str(self.output/'no-webhooks.json'))
  self.process=subprocess.Popen([str(BINARY)],cwd=ROOT,env=env,stdout=self.log,stderr=subprocess.STDOUT)
  for _ in range(200):
   try:
    if self.request('GET','/health/ready',identity=None)[0]==200:break
   except (OSError,http.client.HTTPException):pass
   if self.process.poll() is not None:raise RuntimeError('Dedicated HTTP fixture API exited; inspect owned api.log.')
   time.sleep(.05)
  else:raise RuntimeError('Dedicated HTTP fixture API did not become ready.')
  for identity in ['admin','engineer','viewer']:
   status,headers,body=self.request('POST','/api/dev/session',{'identity':identity},identity=None)
   if status!=200:raise RuntimeError('Owned fixture development session failed.')
   self.cookies[identity]=headers['Set-Cookie'].split(';')[0]
class Ocpp201Http(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  if BINARY!=(OUTPUT/'control-api').resolve() or not BINARY.is_file():raise RuntimeError('Build only .local/dev045-http/control-api after shared freeze.')
  OUTPUT.mkdir(parents=True,exist_ok=True);cls.lab=OwnedHttpLab();cls.addClassCleanup(cls.cleanup_owned);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local';cls.new=cls.base+'/ocpp201';cls.binary=hashlib.sha256(BINARY.read_bytes()).hexdigest();cls.results=[];cls.pins={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in ['tests/ocpp201_http_test.py','apps/api/main.ts','apps/api/ocpp201_http.ts','apps/api/operation_authority201.ts','apps/api/capability201.ts','packages/contracts/ocpp201_capability.ts','apps/api/ocpp201_runs.ts','apps/api/worker201.ts','apps/api/ocpp201_admission.ts','apps/api/ocpp201_stations.ts','apps/api/ocpp201_resources.ts','apps/api/run_dispatch.ts','apps/api/protocol_scope.ts','packages/contracts/catalog.ts','packages/contracts/ocpp201_schemas.ts','apps/api/ocpp201_journal_read.ts','apps/api/ocpp201_journal_projection.ts','apps/api/ocpp201_result_store.ts','apps/api/ocpp201_result_gate.ts','packages/contracts/ocpp201_journal_projection.ts','packages/contracts/operation_schemas.ts','apps/api/control_contracts.ts','package.json','package-lock.json']}
 @classmethod
 def cleanup_owned(cls):
  lab=cls.lab;lab.close();lab.guard();data=lab.db.DATA
  if data.exists():
   status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode
   if status==0 or data.is_symlink() or not data.resolve().is_relative_to(lab.output.resolve()) or (data/'postmaster.pid').exists():raise RuntimeError('Refusing foreign/running HTTP fixture PGDATA removal.')
   receipt={'fixture':str(lab.output.relative_to(ROOT)),'databasePort':int(lab.db.PORT),'apiPort':lab.port,'normalDatabaseExcluded':int(lab.db.PORT)!=55439,'normalApiExcluded':lab.port!=8792,'normalPreviewExcluded':lab.port!=8787,'apiStopped':lab.process is None or lab.process.poll() is not None,'postgresStopped':True,'ownedPgdataRemoved':True,'migrations':lab.migrations};shutil.rmtree(data);(OUTPUT/'postgres-fixture-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
  if hasattr(cls,'binary'):(OUTPUT/'report.json').write_text(json.dumps({'nativeSha256':cls.binary,'sourceHashes':cls.pins,'requests':lab.requests,'cases':cls.results,'scope':'actual native HTTP+PostgreSQL+owned worker using development human fixture authentication','realAccountCredentialConsentSdkCliMcpQualification':'Not run','hostedExternalPhysical':'Not run'},indent=2)+'\n')
 def call(self,method,path,body=None,status=200,identity='engineer',key=None,headers=None):
  actual,h,value=self.lab.request(method,path,body,identity=identity,key=key,headers=headers);self.assertEqual(actual,status,value);self.results.append({'test':self.id().split('.')[-1],'method':method,'path':path.split('?')[0],'status':actual})
  self.assertEqual(hashlib.sha256(BINARY.read_bytes()).hexdigest(),self.binary,'Frozen HTTP binary changed.')
  for name,digest in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),digest,name+' changed during HTTP qualification')
  return value
 def model(self,body=None,key=None):return self.call('POST',self.new+'/models',body or resources.model(name='HTTP model '+uuid.uuid4().hex[:10]),201,key=key or uuid.uuid4().hex)
 def suite(self,body=None,key=None):return self.call('POST',self.new+'/suites',body or self.body(),201,key=key or uuid.uuid4().hex)
 def body(self,steps=None,assertions=None,**changes):
  steps=steps or worker_fixtures.workflow()[:2]+[worker_fixtures.step('advance',60000)]+worker_fixtures.workflow()[2:]
  return resources.suite(name='HTTP suite '+uuid.uuid4().hex[:10],steps=steps,assertions=assertions or [worker_fixtures.plan('transaction-active',False,len(steps)-1,'Closed'),worker_fixtures.plan('energy-wh',1250,len(steps)-1,'Energy')],**changes)
 def station(self,model=None,key=None):return self.call('POST',self.new+'/stations',{'identity':'HTTP-'+uuid.uuid4().hex[:14],'modelRevisionId':(model or self.model())['revisionId'],'targetRevisionId':'ocpp201-internal@1'},201,key=key or uuid.uuid4().hex)
 def admitted(self,station=None,suite=None,key=None,headers=None):
  body={'stationId':(station or self.station())['id'],'suiteRevisionId':(suite or self.suite())['revisionId'],'seed':17};actual,h,value=self.lab.request('POST',self.new+'/runs',body,key=key or uuid.uuid4().hex,headers=headers);self.assertEqual(actual,202,value);self.assertEqual(h.get('Location'),self.new+'/runs/'+value['id']);self.assertEqual(value['state'],'Queued');self.assertNotIn('snapshot',value);self.assertNotIn('authority',value);return value,body
 def finished(self,run,station=None):
  deadline=time.monotonic()+25;seen=[]
  while time.monotonic()<deadline:
   value=self.call('GET',self.new+'/runs/'+run['id'])
   if station:seen.append(self.call('GET',self.new+'/stations/'+station['id'])['connection'])
   if value['result']['recorded']['state'] not in ['Queued','Running']:return value,seen
   time.sleep(.03)
  self.fail('Owned HTTP201 run did not finish.')
 def counts(self):return self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.runs),(SELECT count(*) FROM evlab.frames),(SELECT count(*) FROM evlab.stations),(SELECT count(*) FROM evlab.idempotency));")
 def test_01_catalog_exact_new_operations_and_old_client_revision_compatibility(self):
  c=self.call('GET','/v1/catalog');ops={op['id']:op for op in c['operations']};self.assertEqual({k for k in ops if k.split('.')[0] in ['models201','targets201','stations201','suites201','runs201','protocol201']},EXPECTED_IDS);self.assertNotEqual(c['revision'],'local-v1.26');self.assertIn('local-v1.26',c['supportedClientRevisions']);self.assertEqual(ops['runs201.create']['successStatus'],202);self.assertTrue(ops['runs201.create']['asynchronous']);self.assertEqual(ops['runs201.report']['capability'],'export');self.assertEqual(ops['protocol201.validate']['capability'],'read');self.assertTrue(all(ops[k]['path'].startswith('ocpp201/') for k in EXPECTED_IDS));targets=self.call('GET',self.new+'/targets');self.assertEqual([t['revisionId'] for t in targets['items']],['ocpp201-internal@1'])
  self.call('GET',self.base+'/models',headers={'X-EVLab-API-Revision':'local-v1.26'});self.call('GET',self.base+'/models',status=406,headers={'X-EVLab-API-Revision':'unreleased-foreign-revision'})
  for op in ['stations201.rebind','stations201.archive']:self.assertIn('If-Match',ops[op]['headers']['properties'])
 def test_02_model_suite_original_revisions_and_exact_receipt_replay(self):
  key=uuid.uuid4().hex;body=resources.model(name='HTTP original revision');first=self.model(body,key);second=self.call('POST',self.new+'/models/'+first['revisionId']+'/revisions',{**body,'name':'HTTP later revision'},201,key=uuid.uuid4().hex);self.assertEqual(second['parentRevisionId'],first['revisionId']);self.assertEqual(self.model(body,key),first);self.call('POST',self.new+'/models/'+first['revisionId']+'/revisions',body,409,key=uuid.uuid4().hex);self.call('POST',self.new+'/models',{**body,'name':'Different'},409,key=key)
  body=self.body();key=uuid.uuid4().hex;first=self.suite(body,key);later=self.call('POST',self.new+'/suites/'+first['revisionId']+'/revisions',{**body,'name':'HTTP later suite'},201,key=uuid.uuid4().hex);self.assertEqual(later['parentRevisionId'],first['revisionId']);self.assertEqual(self.suite(body,key),first);self.call('POST',self.new+'/suites/'+first['revisionId']+'/revisions',body,409,key=uuid.uuid4().hex)
 def test_03_station_if_match_rebind_archive_and_idempotency(self):
  a,b=self.model(),self.model();s=self.station(a);self.assertRegex(s['id'],r'^[a-f0-9-]{36}$');self.assertEqual(s['connection']['state'],'NeverConnected');self.assertEqual(s['physicalCapability'],'Unverified');body={'modelRevisionId':b['revisionId'],'targetRevisionId':'ocpp201-internal@1'};key=uuid.uuid4().hex;path=self.new+'/stations/'+s['id']+'/rebind';h={'If-Match':'"1"'};changed=self.call('POST',path,body,200,key=key,headers=h);self.assertEqual((changed['revision'],changed['identity']),(2,s['identity']));self.assertEqual(self.call('POST',path,body,key=key,headers=h),changed);self.call('POST',path,body,409,key=uuid.uuid4().hex,headers=h)
  key=uuid.uuid4().hex;path=self.new+'/stations/'+s['id']+'/archive';archived=self.call('POST',path,{},key=key,headers={'If-Match':'"2"'});self.assertIsNotNone(archived['archivedAt']);self.assertEqual(self.call('POST',path,{},key=key,headers={'If-Match':'"2"'}),archived);self.assertFalse(any(v['id']==s['id'] for v in self.call('GET',self.new+'/stations')['items']))
 def duplicate_if_match(self,path,body):
  connection=http.client.HTTPConnection('127.0.0.1',self.lab.port,timeout=10);data=json.dumps(body).encode();connection.putrequest('POST',path)
  for name,value in [('Origin',self.lab.origin),('Content-Type','application/json'),('Cookie',self.lab.cookies['engineer']),('Idempotency-Key',uuid.uuid4().hex),('If-Match','"1"'),('If-Match','"1"'),('Content-Length',str(len(data)))]:connection.putheader(name,value)
  connection.endheaders(data);response=connection.getresponse();value=response.read();connection.close();return response.status,value
 def test_04_invalid_or_duplicate_if_match_has_no_revision_or_receipt_effect(self):
  s=self.station();body={'modelRevisionId':s['modelRevisionId'],'targetRevisionId':s['targetRevisionId']};path=self.new+'/stations/'+s['id']+'/rebind';before=self.counts()
  for value in [None,'*','W/"1"','"0"','"1", "2"','1','"2147483647"']:
   self.call('POST',path,body,400,key=uuid.uuid4().hex,headers={} if value is None else {'If-Match':value})
  self.assertEqual(self.duplicate_if_match(path,body)[0],400);self.assertEqual(self.counts(),before);self.assertEqual(self.call('GET',self.new+'/stations/'+s['id'])['revision'],1)
 def test_05_real_five_action_worker_status_result_frames_and_json_report(self):
  s=self.station();steps=worker_fixtures.workflow()[:2]+[worker_fixtures.step('advance',60000)]+worker_fixtures.workflow()[2:];steps=steps[:-1]+[{'id':'observe_idle_'+str(i),'title':'Observe internal status','description':'Legitimate logical advance while observing the actual worker.','kind':'advance','value':1000} for i in range(12)]+steps[-1:];run,body=self.admitted(s,self.suite(self.body(steps=steps)));detail,seen=self.finished(run,s);self.assertEqual(detail['result']['current']['gate'],'Passed');self.assertEqual(detail['result']['source']['integrity'],'Verified');self.assertNotIn('snapshot',detail);self.assertNotIn('authority',json.dumps(detail));self.assertTrue(any(v['state']=='Ready' and v['qualification']=='ObservedInternal' for v in seen),seen);self.assertEqual(seen[-1]['state'],'Disconnected')
  frames=self.call('GET',self.new+'/runs/'+run['id']+'/frames');self.assertEqual(frames['availability'],'Available');self.assertEqual(frames['expectedCount'],frames['returnedCount']);self.assertEqual({f['action'] for f in frames['items']},{'BootNotification','Heartbeat','StatusNotification','Authorize','TransactionEvent'});self.assertTrue(all(f['captureRole']=='Station' for f in frames['items']));self.assertTrue(all(f['wire'][1].startswith('rpc-') for f in frames['items']));report=self.call('GET',self.new+'/runs/'+run['id']+'/report');self.assertEqual(report['run']['id'],run['id']);self.assertEqual(report['frames'],frames);self.assertNotIn('identity_seed',json.dumps(report));self.assertNotIn('referenceState',detail)
 def test_06_run_admission_same_key_resolves_original_and_changed_body_conflicts(self):
  s=self.station();suite=self.suite();key=uuid.uuid4().hex;run,body=self.admitted(s,suite,key);same=self.call('POST',self.new+'/runs',body,202,key=key);self.assertEqual(same,run);self.call('POST',self.new+'/runs',{**body,'seed':18},409,key=key);self.finished(run)
 def test_07_expected_negative_boot_and_authorization_are_complete_zero_event_results(self):
  for status in ['Rejected','Pending']:
   body=self.body(steps=[worker_fixtures.step('connect'),worker_fixtures.step('boot')],assertions=[worker_fixtures.plan('registration',status,1)]);body['fixture']['bootResponses']=[{'status':status,'intervalSeconds':60}];run,_=self.admitted(suite=self.suite(body));d,_=self.finished(run);self.assertEqual(d['result']['current']['gate'],'Passed');self.assertEqual(d['result']['delivery']['totalCores'],0)
  body=self.body(steps=worker_fixtures.workflow()[:4],assertions=[worker_fixtures.plan('authorized',False,3)]);body['fixture']['identities'][0]['decision']='Blocked';run,_=self.admitted(suite=self.suite(body));d,_=self.finished(run);self.assertEqual(d['result']['current']['gate'],'Passed');self.assertEqual(d['result']['delivery']['totalCores'],0)
 def test_08_complete_failed_comparison_can_export_original_proof(self):
  body=self.body(steps=worker_fixtures.workflow()[:2],assertions=[worker_fixtures.plan('registration','Rejected',1)]);run,_=self.admitted(suite=self.suite(body));d,_=self.finished(run);self.assertEqual(d['result']['recorded']['state'],'Failed');self.assertEqual(d['result']['current']['gate'],'Blocked');report=self.call('GET',self.new+'/runs/'+run['id']+'/report');self.assertEqual(report['frames']['availability'],'Available')
 def test_09_viewer_read_is_separate_from_write_and_export_entitlement(self):
  s=self.station();self.call('GET',self.new+'/stations/'+s['id'],identity='viewer');self.call('POST',self.new+'/models',resources.model(),403,'viewer',key=uuid.uuid4().hex);self.call('POST',self.new+'/stations/'+s['id']+'/archive',{},403,'viewer',key=uuid.uuid4().hex,headers={'If-Match':'"1"'});run,_=self.admitted(s);self.finished(run);self.call('GET',self.new+'/runs/'+run['id'],identity='viewer');self.call('GET',self.new+'/runs/'+run['id']+'/report',status=403,identity='viewer')
 def legacy_resources(self):
  m=self.call('POST',self.base+'/models',{'name':'HTTP original16 '+uuid.uuid4().hex[:8],'kind':'AC','maxPowerKw':22,'connectorType':'Type2'},201,key=uuid.uuid4().hex);s=self.call('POST',self.base+'/stations',{'identity':'HTTP16-'+uuid.uuid4().hex[:12],'modelRevisionId':m['revisionId'],'targetRevisionId':'internal-reference@1'},201,key=uuid.uuid4().hex);q=self.call('POST',self.base+'/suites',{'name':'HTTP legacy suite','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':12},{'kind':'local-stop'}]},201,key=uuid.uuid4().hex);return m,s,q
 def test_10_old_routes_cannot_read_mutate_or_revise_new_ids(self):
  m=self.model();s=self.station(m);q=self.suite();run,_=self.admitted(s,q);self.finished(run)
  self.call('GET',self.base+'/targets/ocpp201-internal@1',status=404);self.assertFalse(any(t['revisionId']=='ocpp201-internal@1' for t in self.call('GET',self.base+'/targets')['items']));self.assertTrue(any(t['revisionId']=='ocpp201-internal@1' for t in self.call('GET',self.new+'/targets')['items']))
  for path in ['/models/'+m['revisionId'],'/stations/'+s['id'],'/suites/'+q['revisionId'],'/runs/'+run['id'],'/runs/'+run['id']+'/frames','/runs/'+run['id']+'/report','/operations/'+run['id']]:self.call('GET',self.base+path,status=404)
  self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{},404);self.call('PATCH',self.base+'/stations/'+s['id'],{'revision':s['revision'],'archived':True},404);self.call('POST',self.base+'/models/'+m['revisionId']+'/revisions',{'name':'Blocked legacy child','kind':'AC','maxPowerKw':22,'connectorType':'Type2'},404,key=uuid.uuid4().hex);self.call('POST',self.base+'/suites/'+q['revisionId']+'/revisions',{'name':'Blocked legacy child','steps':[{'kind':'connect'}]},404,key=uuid.uuid4().hex);self.call('GET',self.new+'/stations/'+s['id'])
 def test_11_new_namespace_rejects_legacy_ids_and_mixed_bindings(self):
  m,s,q=self.legacy_resources()
  for path in ['/models/'+m['revisionId'],'/stations/'+s['id'],'/suites/'+q['revisionId']]:self.call('GET',self.new+path,status=404)
  new_station=self.station();new_suite=self.suite();self.call('POST',self.new+'/runs',{'stationId':s['id'],'suiteRevisionId':new_suite['revisionId'],'seed':0},404,key=uuid.uuid4().hex);self.call('POST',self.new+'/runs',{'stationId':new_station['id'],'suiteRevisionId':q['revisionId'],'seed':0},404,key=uuid.uuid4().hex);self.call('POST',self.base+'/runs',{'stationId':new_station['id'],'suiteRevisionId':q['revisionId'],'seed':0},404,key=uuid.uuid4().hex)
 def test_12_version_filtered_lists_and_foreign_scope_no_resource_projection(self):
  m=self.model();s=self.station(m);q=self.suite();run,_=self.admitted(s,q);self.finished(run)
  for kind,key,value in [('models','revisionId',m['revisionId']),('stations','id',s['id']),('suites','revisionId',q['revisionId']),('runs','id',run['id'])]:
   self.assertFalse(any(v[key]==value for v in self.call('GET',self.base+'/'+kind)['items']));new=self.call('GET',self.new+'/'+kind);self.assertTrue(any(v[key]==value for v in new['items']));self.assertEqual(new['returnedCount'],len(new['items']));self.assertFalse(new['truncated']);self.call('GET',self.new.replace('/local/','/http-other/')+'/'+kind+'/'+value,status=404)
  listing=self.call('GET',self.new+'/runs');self.assertTrue(all(v['qualification']=='NotEvaluated' and 'result' not in v for v in listing['items']))
 def test_13_missing_required_payload_is_unproven_and_export_unavailable(self):
  run,_=self.admitted();self.finished(run);self.lab.sql('DELETE FROM evlab.ocpp201_check_payloads WHERE workspace_id=\'pilot\' AND run_id='+text(run['id']));d=self.call('GET',self.new+'/runs/'+run['id']);self.assertEqual(d['result']['current']['gate'],'Blocked');self.assertEqual(d['result']['source']['integrity'],'Unproven');self.assertEqual(self.call('GET',self.new+'/runs/'+run['id']+'/frames')['availability'],'Incomplete');self.call('GET',self.new+'/runs/'+run['id']+'/report',status=503)
 def test_14_expired_detail_metadata_survives_but_payload_endpoints_deny(self):
  run,_=self.admitted();self.finished(run);self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id='pilot' AND id="+text(run['id']));d=self.call('GET',self.new+'/runs/'+run['id']);self.assertEqual(d['result']['source']['state'],'Expired');self.assertEqual(d['result']['recorded']['gate'],'Passed');self.call('GET',self.new+'/runs/'+run['id']+'/frames',status=410);self.call('GET',self.new+'/runs/'+run['id']+'/report',status=410)
 def test_15_queued_cancel_minimal_receipt_no_execution_or_duplicate_audit(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:
   run,_=self.admitted();path=self.new+'/runs/'+run['id']+'/cancel';first=self.call('POST',path,{});self.assertEqual(first['state'],'Cancelled');self.assertTrue(first['accepted']);self.assertNotIn('result',first);self.assertEqual(self.call('POST',path,{}),first);n=self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.audit WHERE action='run201.cancel.requested' AND resource_id="+text(run['id'])+"),(SELECT count(*) FROM evlab.ocpp201_execution_metadata WHERE run_id="+text(run['id'])+"));");self.assertEqual(json.loads(n),[1,0])
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def test_16_validator_is_offline_pinned_and_rejects_foreign_context_without_dispatch(self):
  ctx={'protocol':'OCPP 2.0.1','baselineId':resources.BASELINE,'profile':resources.PROFILE,'action':'Heartbeat','direction':'Request','payload':{}};before=self.counts();v=self.call('POST',self.new+'/protocol/validate',ctx);self.assertTrue(v['verdict']['valid']);self.assertFalse(v['verdict']['protocolActionsEnabled']);self.assertEqual(v['verdict']['phase'],'validator-only');invalid=self.call('POST',self.new+'/protocol/validate',{**ctx,'action':'BootNotification'});self.assertFalse(invalid['verdict']['valid']);self.assertNotIn('schema',invalid)
  for change in [{'protocol':'OCPP 1.6J'},{'baselineId':'foreign-baseline'},{'profile':'foreign-profile'},{'action':'Reset'},{'direction':'Other'},{'payload':[]}]:self.call('POST',self.new+'/protocol/validate',{**ctx,**change},400)
  self.assertEqual(self.counts(),before)
 def test_17_body_bounds_unknown_fields_queries_and_junit_are_not_silently_accepted(self):
  self.call('POST',self.new+'/models',{**resources.model(),'extra':'unexpected'},400,key=uuid.uuid4().hex);self.call('GET',self.new+'/runs?limit=2',status=400);self.call('POST',self.new+'/protocol/validate',{'protocol':'OCPP 2.0.1','baselineId':resources.BASELINE,'profile':resources.PROFILE,'action':'Heartbeat','direction':'Request','payload':{'oversize':'x'*65536}},413);run,_=self.admitted();self.finished(run);self.call('GET',self.new+'/runs/'+run['id']+'/report?format=junit',status=400)
 def test_18_legacy_execution_and_response_shape_remain_on_old_operation(self):
  m,s,q=self.legacy_resources();h={'X-EVLab-API-Revision':'local-v1.26'};run=self.call('POST',self.base+'/runs',{'stationId':s['id'],'suiteRevisionId':q['revisionId'],'seed':0},202,key=uuid.uuid4().hex,headers=h);deadline=time.monotonic()+20
  while time.monotonic()<deadline:
   d=self.call('GET',self.base+'/runs/'+run['id'],headers=h)
   if d['state'] not in ['Queued','Running']:break
   time.sleep(.03)
  self.assertEqual(d['gate'],'Passed');self.assertIn('referenceState',d);self.assertNotIn('result',d);self.assertEqual(d['snapshot']['model']['protocol'],'OCPP 1.6J');self.call('GET',self.new+'/runs/'+run['id'],status=404);frames=self.call('GET',self.base+'/runs/'+run['id']+'/frames');self.assertTrue(any(f['action']=='StartTransaction' for f in frames['items']))
 def test_19_current_environment_capability_is_scoped_and_future_environment_has_target(self):
  engineer=self.call('GET',self.base)['ocpp201'];self.assertEqual(engineer['format'],'local-ocpp201-capability@1');self.assertEqual(engineer['qualification'],'InternalFiveActionSubset');self.assertEqual(engineer['source'],{'state':'Available','reasonCode':None});self.assertEqual(engineer['validForMs'],30000);self.assertEqual(set(engineer['allowedOperations']),EXPECTED_IDS-{'runs201.journal'});self.assertTrue(engineer['canExport']);self.assertTrue(engineer['runnerEnabled']);self.assertEqual(set(engineer['actions']),{'BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'})
  viewer=self.call('GET',self.base,identity='viewer')['ocpp201'];writes={op['id'] for op in self.call('GET','/v1/catalog')['operations'] if op['id'] in EXPECTED_IDS and op['capability']=='write'};self.assertEqual(set(viewer['allowedOperations']),EXPECTED_IDS-writes-{'runs201.report','runs201.journal'});self.assertFalse(viewer['canExport']);self.assertEqual(viewer['source']['state'],'Available')
  environment=self.call('POST','/v1/workspaces/pilot/environments',{'name':'Owned capability '+uuid.uuid4().hex[:8],'projectId':'engineering'},201,identity='admin',key=uuid.uuid4().hex);base='/v1/workspaces/pilot/environments/'+environment['id'];cap=self.call('GET',base,identity='admin')['ocpp201'];self.assertEqual(cap['environmentId'],environment['id']);self.assertEqual(cap['source']['state'],'Available');targets=self.call('GET',base+'/ocpp201/targets',identity='admin');self.assertEqual([t['revisionId'] for t in targets['items']],['ocpp201-internal@1'])
 def test_20_original16_session_history_cost_preview_seal_detail_and_export(self):
  model,station,suite=self.legacy_resources();tariff=self.call('POST',self.base+'/test-tariffs',cost_fixtures.tariff_body(),201,key=uuid.uuid4().hex);association=self.call('POST',self.base+'/test-tariff-associations',{'format':'local-test-tariff-association@1','name':'HTTP original16 association','description':'Original E1/C1 test price binding.','store':'StationTest','protocol':'OCPP 1.6J','stationId':station['id'],'expectedStationRevision':station['revision'],'evseId':1,'connectorId':1,'tariffRevisionId':tariff['revisionId'],'validFrom':tariff['definition']['validFrom'],'validUntil':tariff['definition']['validUntil']},201,key=uuid.uuid4().hex);run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':0},202,key=uuid.uuid4().hex);deadline=time.monotonic()+20
  while time.monotonic()<deadline:
   detail=self.call('GET',self.base+'/runs/'+run['id'])
   if detail['state'] not in ['Queued','Running']:break
   time.sleep(.03)
  self.assertEqual(detail['gate'],'Passed');history=self.call('GET',self.base+'/session-history?runId='+run['id']);self.assertEqual(len(history['items']),1);session=history['items'][0];self.call('GET',self.base+'/session-history/'+session['id']);self.call('GET',self.base+'/session-history/'+session['id']+'/export');preview=self.call('POST',self.base+'/session-history/'+session['id']+'/cost-preview',{'associationRevisionId':association['revisionId']});self.assertEqual((preview['state'],preview['basis']['originalBinding']['state']),('Known','Known'));estimate=self.call('POST',self.base+'/session-history/'+session['id']+'/cost-estimates',{'associationRevisionId':association['revisionId'],'expectedEvidenceFingerprint':preview['evidenceFingerprint']},201,key=uuid.uuid4().hex);self.assertEqual(estimate['observation']['basis']['energyWh'],'12');self.assertEqual(self.call('GET',self.base+'/session-cost-estimates/'+estimate['id']),estimate);self.assertEqual(self.call('GET',self.base+'/session-cost-estimates/'+estimate['id']+'/export'),estimate)
 def test_21_active_transaction_reconnect_uses_two_epochs_same_identity_and_complete_proof(self):
  steps=worker_fixtures.workflow()[:-1]+[worker_fixtures.step('disconnect'),worker_fixtures.step('reconnect'),{**worker_fixtures.step('meter',1500),'id':'meter_after_reconnect'},worker_fixtures.step('stop')];body=self.body(steps=steps,assertions=[worker_fixtures.plan('transaction-active',False,len(steps)-1,'Closed'),worker_fixtures.plan('energy-wh',1500,len(steps)-1,'Energy')]);station=self.station();run,_=self.admitted(station,self.suite(body));detail,_=self.finished(run);self.assertEqual((detail['result']['recorded']['state'],detail['result']['current']['gate']),('Passed','Passed'));self.assertEqual(detail['result']['source']['integrity'],'Verified');frames=self.call('GET',self.new+'/runs/'+run['id']+'/frames');self.assertEqual(frames['availability'],'Available');self.assertEqual({f['epoch'] for f in frames['items']},{'ocpp201:1','ocpp201:2'});requests=[f for f in frames['items'] if f['direction']=='out' and f['wire'][0]==2];self.assertEqual(sum(f['action']=='BootNotification' for f in requests),1);events=[f['wire'][3] for f in requests if f['action']=='TransactionEvent'];self.assertEqual(sum(e['eventType']=='Started' for e in events),1);self.assertEqual(sum(e['eventType']=='Ended' for e in events),1);self.assertEqual({e['transactionInfo']['transactionId'] for e in events},{'tx-1'});self.assertEqual([e['seqNo'] for e in events],list(range(len(events))));self.assertTrue(any(f['epoch']=='ocpp201:2' and f['action']=='TransactionEvent' for f in requests));self.assertEqual(self.call('GET',self.new+'/stations/'+station['id'])['connection']['state'],'Disconnected');self.assertEqual(self.call('GET',self.new+'/runs/'+run['id']+'/report')['run']['result']['current']['gate'],'Passed')
 def test_22_disconnected_active_transaction_without_end_is_blocked_without_fake_ended(self):
  steps=worker_fixtures.workflow()[:-1]+[worker_fixtures.step('disconnect')];body=self.body(steps=steps,assertions=[worker_fixtures.plan('transaction-active',True,len(steps)-1,'ActiveAtDisconnect'),worker_fixtures.plan('energy-wh',1250,len(steps)-1,'Energy')]);station=self.station();run,_=self.admitted(station,self.suite(body));detail,_=self.finished(run);result=detail['result'];self.assertEqual(result['recorded']['state'],'InfrastructureError');self.assertEqual(result['current']['gate'],'Blocked');self.assertEqual(result['delivery']['activeTransactions'],1);self.assertIn('TRANSACTION_NOT_ENDED',result['current']['reasons']);frames=self.call('GET',self.new+'/runs/'+run['id']+'/frames');events=[f['wire'][3] for f in frames['items'] if f['direction']=='out' and f['wire'][0]==2 and f['action']=='TransactionEvent'];self.assertTrue(any(e['eventType']=='Started' for e in events));self.assertFalse(any(e['eventType']=='Ended' for e in events));self.assertEqual({f['epoch'] for f in frames['items']},{'ocpp201:1'});self.assertEqual(self.call('GET',self.new+'/stations/'+station['id'])['connection']['state'],'Disconnected')
 def audit_rows(self,run):
  self.lab.guard()
  return json.loads(self.lab.sql("SELECT coalesce(json_agg(json_build_object('workspaceId',workspace_id,'environmentId',environment_id,'principal',principal,'action',action,'resourceId',resource_id,'requestId',request_id) ORDER BY id),'[]'::json) FROM evlab.audit WHERE workspace_id='pilot' AND environment_id='local' AND action='run201.report.exported' AND resource_id="+text(run['id'])))
 def report_with_request_id(self,run,status=200,identity='engineer'):
  path=self.new+'/runs/'+run['id']+'/report';actual,headers,value=self.lab.request('GET',path,identity=identity);self.assertEqual(actual,status,value)
  request_id=next((v for k,v in headers.items() if k.lower()=='x-request-id'),None);self.assertIsInstance(request_id,str);self.assertRegex(request_id,r'^[a-f0-9-]{36}$')
  self.results.append({'test':self.id().split('.')[-1],'method':'GET','path':path,'status':actual,'serverRequestId':request_id})
  self.assertEqual(hashlib.sha256(BINARY.read_bytes()).hexdigest(),self.binary,'Frozen HTTP binary changed.')
  for name,digest in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),digest,name+' changed during HTTP qualification')
  return request_id,value
 def assert_report_audit(self,row,run,request_id):
  self.assertEqual(row,{'workspaceId':'pilot','environmentId':'local','principal':'engineer','action':'run201.report.exported','resourceId':run['id'],'requestId':request_id})
 def report_fixture_run(self):
  # A short, actual registration workflow still proves complete original
  # source and supports export; no fabricated frame or terminal seal is inserted.
  body=self.body(steps=worker_fixtures.workflow()[:2],assertions=[worker_fixtures.plan('registration','Accepted',1)])
  run,_=self.admitted(suite=self.suite(body));detail,_=self.finished(run);self.assertEqual(detail['result']['current']['gate'],'Passed');return run
 def test_23_successful_report_exports_commit_one_audit_per_actual_request_id(self):
  run=self.report_fixture_run();self.assertEqual(self.audit_rows(run),[])
  first,_=self.report_with_request_id(run);rows=self.audit_rows(run);self.assertEqual(len(rows),1);self.assert_report_audit(rows[0],run,first)
  second,_=self.report_with_request_id(run);self.assertNotEqual(second,first);rows=self.audit_rows(run);self.assertEqual(len(rows),2);self.assert_report_audit(rows[0],run,first);self.assert_report_audit(rows[1],run,second)
 def test_24_denied_and_unavailable_report_exports_never_commit_audit(self):
  run=self.report_fixture_run();self.report_with_request_id(run,403,'viewer');self.assertEqual(self.audit_rows(run),[])
  self.lab.guard();grant="workspace_id='pilot' AND environment_id='local' AND identity='engineer'";self.assertEqual(self.lab.sql('SELECT active FROM evlab.export_grants WHERE '+grant),'t')
  try:
   self.lab.sql('UPDATE evlab.export_grants SET active=false WHERE '+grant);self.report_with_request_id(run,403);self.assertEqual(self.audit_rows(run),[])
  finally:self.lab.sql('UPDATE evlab.export_grants SET active=true WHERE '+grant)
  self.lab.sql("DELETE FROM evlab.ocpp201_check_payloads WHERE workspace_id='pilot' AND environment_id='local' AND run_id="+text(run['id']));self.report_with_request_id(run,503);self.assertEqual(self.audit_rows(run),[])
  expired=self.report_fixture_run();self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id='pilot' AND environment_id='local' AND id="+text(expired['id']));self.report_with_request_id(expired,410);self.assertEqual(self.audit_rows(expired),[])
 def test_25_audit_serialization_retry_commits_once_with_original_http_request_id(self):
  run=self.report_fixture_run();self.lab.guard();name='owned_http_report_retry_'+uuid.uuid4().hex[:12];sequence=name+'_count';request_sequence=name+'_request'
  # PostgreSQL sequences survive rollback. The first audit INSERT raises 40001;
  # its request-ID fingerprint remains independently checkable on the retry.
  # The committed full request ID is also compared with the actual HTTP header.
  condition="NEW.workspace_id='pilot' AND NEW.environment_id='local' AND NEW.principal='engineer' AND NEW.action='run201.report.exported' AND NEW.resource_id="+text(run['id'])
  try:
   self.lab.sql(f"CREATE SEQUENCE evlab.{sequence};CREATE SEQUENCE evlab.{request_sequence} MINVALUE 1 MAXVALUE 4294967296;CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ DECLARE ordinal bigint; expected bigint; BEGIN IF {condition} THEN ordinal:=nextval('evlab.{sequence}');IF ordinal=1 THEN PERFORM setval('evlab.{request_sequence}',hashtext(NEW.request_id)::bigint+2147483649,true);RAISE EXCEPTION USING ERRCODE='40001',MESSAGE='Owned report audit serialization fixture';END IF;SELECT last_value INTO expected FROM evlab.{request_sequence};IF expected<>hashtext(NEW.request_id)::bigint+2147483649 THEN RAISE EXCEPTION 'Owned retry request ID changed';END IF;END IF;RETURN NEW;END $$;CREATE TRIGGER {name} AFTER INSERT ON evlab.audit FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
   request_id,_=self.report_with_request_id(run);self.assertEqual(self.lab.sql(f'SELECT last_value FROM evlab.{sequence}'),'2');rows=self.audit_rows(run);self.assertEqual(len(rows),1);self.assert_report_audit(rows[0],run,request_id)
  finally:self.lab.sql(f'DROP TRIGGER IF EXISTS {name} ON evlab.audit;DROP FUNCTION IF EXISTS evlab.{name}();DROP SEQUENCE IF EXISTS evlab.{sequence};DROP SEQUENCE IF EXISTS evlab.{request_sequence};')
 def test_26_post_audit_current_export_denial_rolls_back_audit_and_temporary_revocation(self):
  run=self.report_fixture_run();self.lab.guard();name='owned_http_report_revoke_'+uuid.uuid4().hex[:12];sequence=name+'_count';grant="workspace_id='pilot' AND environment_id='local' AND identity='engineer'";self.assertEqual(self.lab.sql('SELECT active FROM evlab.export_grants WHERE '+grant),'t')
  condition="NEW.workspace_id='pilot' AND NEW.environment_id='local' AND NEW.principal='engineer' AND NEW.action='run201.report.exported' AND NEW.resource_id="+text(run['id'])
  try:
   self.lab.sql(f"CREATE SEQUENCE evlab.{sequence};CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF {condition} THEN PERFORM nextval('evlab.{sequence}');UPDATE evlab.export_grants SET active=false WHERE {grant};END IF;RETURN NEW;END $$;CREATE TRIGGER {name} AFTER INSERT ON evlab.audit FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
   self.report_with_request_id(run,403);self.assertEqual(self.lab.sql(f"SELECT last_value::text||':'||is_called::text FROM evlab.{sequence}"),'1:true');self.assertEqual(self.audit_rows(run),[]);self.assertEqual(self.lab.sql('SELECT active FROM evlab.export_grants WHERE '+grant),'t','End-of-read denial must roll back its temporary grant update as well as its audit.')
  finally:self.lab.sql(f'DROP TRIGGER IF EXISTS {name} ON evlab.audit;DROP FUNCTION IF EXISTS evlab.{name}();DROP SEQUENCE IF EXISTS evlab.{sequence};')
 def journal(self,run,status=200,identity='engineer'):
  return self.call('GET',self.new+'/runs/'+run['id']+'/journal',status=status,identity=identity,headers={'X-EVLab-API-Revision':'local-v1.28'})
 def test_27_terminal_journal_preserves_actual_originals_and_reference_strings(self):
  run,_=self.admitted();self.finished(run);value=self.journal(run);self.assertEqual(value['format'],'local-ocpp201-journal-document@1');self.assertTrue(value['proof']['wholeInventoryVerified']);self.assertEqual(value['result']['current']['gate'],'Passed');self.assertEqual(value['scope'],{'workspaceId':'pilot','environmentId':'local','runId':run['id']})
  for table,key,array,payload in [('ocpp201_event_payloads','core_id','cores','core'),('ocpp201_attempt_payloads','record_id','attempts','attempt')]:
   original=json.loads(self.lab.sql("SELECT coalesce(json_object_agg("+key+",payload),'{}'::json) FROM evlab."+table+" WHERE workspace_id='pilot' AND environment_id='local' AND run_id="+text(run['id'])))
   self.assertEqual({row['coreId' if array=='cores' else 'recordId']:row[payload] for row in value[array]},original)
  originals=json.loads(self.lab.sql("SELECT json_object_agg(check_id,payload) FROM evlab.ocpp201_check_payloads WHERE workspace_id='pilot' AND environment_id='local' AND run_id="+text(run['id'])))
  for check in value['comparisons']:
   original=originals[check['checkId']];self.assertEqual((check['title'],check['description'],check['expected'],check['recorded']['actual'],check['current']['actual']),(original['title'],original['description'],original['expected'],original['actual'],original['actual']));self.assertEqual(check['recorded']['status'],original['status']);self.assertTrue(all(isinstance(ref['id'],str) for ref in check['refs']))
  for name in ['"privateSeed"','"wire"','"snapshot"','"validator"','"identity_seed"','"idToken"','"transactionId"']:self.assertNotIn(name,json.dumps(value))
  self.assertEqual(self.audit_rows(run),[])
 def test_28_capability_v2_is_negotiated_without_expanding_v1(self):
  for headers in [None,{'X-EVLab-API-Revision':'local-v1.27'},{'X-EVLab-API-Revision':'local-v1.26'}]:
   value=self.call('GET',self.base,headers=headers)['ocpp201'];self.assertEqual(value['format'],'local-ocpp201-capability@1');self.assertEqual(set(value['allowedOperations']),EXPECTED_IDS-{'runs201.journal'})
  value=self.call('GET',self.base,headers={'X-EVLab-API-Revision':'local-v1.28'})['ocpp201'];self.assertEqual(value['format'],'local-ocpp201-capability@2');self.assertEqual(set(value['allowedOperations']),EXPECTED_IDS)
  self.call('GET',self.base,status=406,headers={'X-EVLab-API-Revision':'local-v1.29'})
 def test_29_journal_is_viewer_read_without_export_grant_or_report_audit(self):
  run=self.report_fixture_run();value=self.journal(run,identity='viewer');self.assertEqual(value['result']['source']['integrity'],'Verified');self.assertEqual(self.audit_rows(run),[])
  self.lab.sql("UPDATE evlab.export_grants SET active=false WHERE workspace_id='pilot' AND environment_id='local' AND identity='engineer'")
  try:self.journal(run);self.call('GET',self.new+'/runs/'+run['id']+'/report',status=403);self.assertEqual(self.audit_rows(run),[])
  finally:self.lab.sql("UPDATE evlab.export_grants SET active=true WHERE workspace_id='pilot' AND environment_id='local' AND identity='engineer'")
 def test_30_journal_missing_and_expired_originals_never_become_empty_success(self):
  run,_=self.admitted();self.finished(run);self.lab.sql("DELETE FROM evlab.ocpp201_event_payloads WHERE workspace_id='pilot' AND environment_id='local' AND run_id="+text(run['id']));missing=self.journal(run,503);self.assertEqual(missing['error']['code'],'OCPP201_JOURNAL_SOURCE_UNAVAILABLE');self.assertNotIn('cores',missing)
  run=self.report_fixture_run();self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id='pilot' AND id="+text(run['id']));self.assertEqual(self.journal(run,410)['error']['code'],'EVIDENCE_EXPIRED');self.assertEqual(self.audit_rows(run),[])
 def test_31_nonterminal_and_queued_cancel_without_seal_are_distinct(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:
   run,_=self.admitted();self.assertEqual(self.journal(run,409)['error']['code'],'OCPP201_JOURNAL_NOT_TERMINAL');self.call('POST',self.new+'/runs/'+run['id']+'/cancel',{});self.assertEqual(self.journal(run,503)['error']['code'],'OCPP201_JOURNAL_SOURCE_UNAVAILABLE');self.assertEqual(self.audit_rows(run),[])
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def test_32_journal_exact_route_namespace_and_closed_query(self):
  run=self.report_fixture_run();self.call('GET',self.new+'/runs/'+run['id']+'/journal?limit=1',status=400);self.call('GET',self.new.replace('/local/','/http-other/')+'/runs/'+run['id']+'/journal',status=404);self.call('GET',self.base+'/runs/'+run['id']+'/journal',status=404)
  legacy_model,station,suite=self.legacy_resources();legacy=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':0},202,key=uuid.uuid4().hex);self.journal(legacy,404)
 def test_33_negative_zero_event_and_failed_comparison_remain_authentic(self):
  for expected,boot in [('Rejected','Rejected'),('Rejected','Accepted')]:
   body=self.body(steps=worker_fixtures.workflow()[:2],assertions=[worker_fixtures.plan('registration',expected,1)]);body['fixture']['bootResponses']=[{'status':boot,'intervalSeconds':60}];run,_=self.admitted(suite=self.suite(body));self.finished(run);value=self.journal(run);self.assertEqual(value['cores'],[]);self.assertEqual(value['attempts'],[]);self.assertEqual(value['comparisons'][0]['current']['actual'],boot);self.assertEqual(value['proof']['sourceIntegrity'],'Verified');self.assertEqual(value['comparisons'][0]['current']['status'],'Passed' if boot==expected else 'Failed')
 def test_34_clock_only_retention_expiry_during_actual_workspace_wait(self):
  run=self.report_fixture_run();self.lab.guard();self.lab.sql("UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '7 days'+INTERVAL '2 seconds' WHERE workspace_id='pilot' AND id="+text(run['id']))
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d',workspace_lab.DATABASE,'-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  lock.stdin.write("\\o /dev/null\nBEGIN;SELECT id FROM evlab.workspaces WHERE id='pilot' FOR UPDATE;\n\\o\nSELECT 'OWNED_TTL_LOCK_READY';\n");lock.stdin.flush()
  try:
   self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),'OWNED_TTL_LOCK_READY')
   with ThreadPoolExecutor(max_workers=1) as pool:
    future=pool.submit(self.journal,run,410);deadline=time.monotonic()+5
    try:
     while time.monotonic()<deadline:
      waiting=self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE '%SELECT id FROM evlab.workspaces%'")
      if waiting!='0':break
      time.sleep(.02)
     self.assertNotEqual(waiting,'0');self.assertEqual(self.lab.sql("SELECT finished_at>clock_timestamp()-INTERVAL '7 days' FROM evlab.runs WHERE workspace_id='pilot' AND id="+text(run['id'])),'t','The clock must cross after the actual wait begins.')
     while time.monotonic()<deadline and self.lab.sql("SELECT finished_at<=clock_timestamp()-INTERVAL '7 days' FROM evlab.runs WHERE workspace_id='pilot' AND id="+text(run['id']))!='t':time.sleep(.03)
     self.assertEqual(self.lab.sql("SELECT finished_at<=clock_timestamp()-INTERVAL '7 days' FROM evlab.runs WHERE workspace_id='pilot' AND id="+text(run['id'])),'t')
    finally:
     if lock.poll() is None:
      lock.stdin.write('ROLLBACK;\n');lock.stdin.close();lock.wait(timeout=5)
    self.assertEqual(lock.returncode,0,lock.stderr.read());value=future.result(timeout=10);self.assertEqual(value['error']['code'],'EVIDENCE_EXPIRED');self.assertNotIn('cores',value)
   self.assertEqual(self.lab.sql("SELECT evidence_expired_at IS NULL FROM evlab.runs WHERE workspace_id='pilot' AND id="+text(run['id'])),'t');self.assertEqual(self.audit_rows(run),[])
  finally:
   if lock.poll() is None:lock.kill();lock.communicate(timeout=5)
   for stream in [lock.stdout,lock.stderr]:
    if stream:stream.close()
if __name__=='__main__':unittest.main(verbosity=2)
