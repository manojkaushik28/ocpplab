"""Actual owned94→95 journal developer qualification; no normal identity/DB edits.

Only run after coordinator API/CLI/SDK freeze and exclusive identity/PG release.
Historical ocpp201_developer_parity_test.py is imported as a module, never as
TestCase classes; original historical methods are invoked explicitly only where
this new checkpoint intentionally reruns their behavior.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import parse_qs,urlsplit
import contextlib,hashlib,http.client,importlib.util,json,os,select,shutil,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));sys.path.insert(0,str(ROOT/'packages/clients/python'))
import workspace_lab
import ocpp201_developer_parity_test as historical
import ocpp201_resource_store_test as definitions
from evcharginglab import Client,LabError
identity_support=historical.identity_support
OUTPUT=ROOT/'.local/dev045-journal-developer';NEW_API=ROOT/'.local/dev045-journal-http/control-api';NEW_CLI=OUTPUT/'lab';OLD_API=ROOT/'.local/native/control-api';OLD_CLI=ROOT/'.local/native/lab'
OLD201_IDS=set(historical.NEW_IDS);NEW_IDS=OLD201_IDS|{'runs201.journal'};WRITE_IDS=set(historical.WRITE_IDS);READ_IDS=NEW_IDS-WRITE_IDS
IMAGES=historical.IMAGES
normal_config_hashes=historical.normal_config_hashes
text=historical.text

def normalized(value):
 value=historical.normalized(value)
 # Only the journal document evaluation timestamp is new and ephemeral.
 # Semantic core/sample/attempt timestamps, fingerprints and source refs remain.
 if isinstance(value,dict) and value.get('format')=='local-ocpp201-journal-document@1':value.pop('evaluatedAt',None)
 return value
class OwnedIdentity:
 def __init__(self,origin,database_port):
  self.project='ev-charging-lab-dev045-journal-parity-'+uuid.uuid4().hex[:10];self.state=OUTPUT/('identity-'+uuid.uuid4().hex[:10]);self.started=False;self.image_pins={}
  reserved={8792,8787,18881,8025,55439,urlsplit(origin).port,int(database_port)}
  for _ in range(20):
   self.identity_port=workspace_lab.free_port();self.mail_port=workspace_lab.free_port()
   if self.identity_port!=self.mail_port and self.identity_port not in reserved and self.mail_port not in reserved:break
  else:raise RuntimeError('Dedicated identity/mail ports must exclude normal and other owned services.')
  spec=importlib.util.spec_from_file_location('dev045_owned_identity_'+uuid.uuid4().hex,ROOT/'scripts/identity.py');self.module=importlib.util.module_from_spec(spec);spec.loader.exec_module(self.module)
  # Bind all state before settings/configure can read or write any credential.
  self.module.STATE=self.state;self.module.IDENTITY_PORT=self.identity_port;self.module.MAIL_PORT=self.mail_port;self.module.BASE='http://localhost:'+str(self.identity_port);self.module.PROJECT=self.project;self.origin=origin
 def guard(self):
  if not self.project.startswith('ev-charging-lab-dev045-journal-parity-') or self.state.is_symlink() or not self.state.resolve().is_relative_to(OUTPUT.resolve()) or self.module.STATE!=self.state or self.module.PROJECT!=self.project or self.module.BASE!='http://localhost:'+str(self.identity_port) or self.module.IDENTITY_PORT!=self.identity_port or self.module.MAIL_PORT!=self.mail_port:raise RuntimeError('Foreign identity fixture refused.')
  self.module.assert_project_owner()
 def start(self):
  self.guard()
  if self.module.assert_project_owner():raise RuntimeError('A pre-existing identity project is not this fresh fixture.')
  for image in IMAGES:
   r=subprocess.run(['docker','image','inspect','--format','{{.Id}}',image],capture_output=True,text=True,timeout=15)
   if r.returncode:raise RuntimeError('Owned identity requires pre-existing pinned images; no build/pull was attempted.')
   self.image_pins[image]=r.stdout.strip()
  self.module.settings();self.module.verify_start_ports()
  self.started=True;self.module.compose(['up','-d','--no-build','--pull','never']);self.guard()
  deadline=time.monotonic()+100
  while time.monotonic()<deadline:
   try:self.module.http('/realms/master/.well-known/openid-configuration');break
   except OSError:time.sleep(.4)
  else:raise RuntimeError('Owned identity readiness timed out.')
  with (self.state/'configure.log').open('w') as log,contextlib.redirect_stdout(log):self.module.configure(self.origin)
  self.guard()
 def close(self):
  self.guard()
  if self.started:self.module.compose(['down','--volumes','--remove-orphans'])
  remaining=self.module.assert_project_owner()
  volume=subprocess.run(['docker','volume','ls','-q','--filter','label=com.docker.compose.project='+self.project],capture_output=True,text=True,timeout=15)
  if volume.returncode or volume.stdout.strip():raise RuntimeError('Owned identity volumes remain after teardown.')
  network=subprocess.run(['docker','network','ls','-q','--filter','label=com.docker.compose.project='+self.project],capture_output=True,text=True,timeout=15)
  if network.returncode or network.stdout.strip():raise RuntimeError('Owned identity network remains after teardown.')
  if remaining:raise RuntimeError('Owned identity containers remain after teardown.')
  receipt={'project':self.project,'state':str(self.state.relative_to(ROOT)),'identityPort':self.identity_port,'mailPort':self.mail_port,'normalIdentityExcluded':self.identity_port!=18881,'normalMailExcluded':self.mail_port!=8025,'normalApiPreviewAndDatabasePortsExcluded':not({self.identity_port,self.mail_port}&{8792,8787,55439}),'containerAndVolumeTeardownRequested':self.started,'remainingContainers':0,'remainingVolumes':0,'remainingNetworks':0,'imageIds':self.image_pins}
  (OUTPUT/'identity-fixture-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
  for name in ['secrets.json','compose.env','app.json','providers.json','smtp.json']:
   path=self.state/name
   if path.is_symlink():raise RuntimeError('Unexpected link in owned identity state.')
   if path.is_file():path.unlink()
class JournalLab(workspace_lab.WorkspaceLab):
 def initialize49(self):
  self.guard();self.migrations={}
  for p in sorted((self.db.ROOT/'apps/api/migrations').glob('*.sql')):
   if int(p.name[:3])>49:p.unlink();continue
   self.migrations[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
  if len(self.migrations)!=49:raise RuntimeError('Exact001..049 migration source inventory required.')
  self.db.DATA.parent.mkdir(parents=True,exist_ok=True);done=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
  if done.returncode:raise RuntimeError('Owned journal developer PG initialization failed.')
  self.start_db();self.db.migrate(workspace_lab.DATABASE)
 def start_real_api(self,binary,identity,runner):
  self.guard();identity.guard();self.log=(self.output/'api.log').open('a');env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='keycloak',LAB_DB_PORT=self.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace_lab.DATABASE,LAB_API_PORT=str(self.port),LAB_PREVIEW_ORIGIN=self.origin,LAB_IDENTITY_CONFIG=str(identity.state/'app.json'),LAB_IDENTITY_PORT=str(identity.identity_port),LAB_IDENTITY_HOST='localhost',LAB_RUNNER='on' if runner else 'off',LAB_RETENTION='off',LAB_SCHEDULER='off',LAB_ASSISTANT_RUNNER='off',LAB_ASSISTANT_CONFIG=str(self.output/'no-assistant.json'),LAB_ENQUIRY_CONFIG=str(self.output/'no-enquiry.json'),LAB_WEBHOOK_CONFIG=str(self.output/'no-webhooks.json'))
  self.process=subprocess.Popen([str(binary)],cwd=ROOT,env=env,stdout=self.log,stderr=subprocess.STDOUT)
  for _ in range(150):
   try:
    if self.request('GET','/health/ready',identity=None)[0]==200:return
   except (OSError,http.client.HTTPException):pass
   if self.process.poll() is not None:raise RuntimeError('Owned journal OIDC API exited; inspect private fixture log.')
   time.sleep(.05)
  raise RuntimeError('Owned journal OIDC API readiness failed.')
class JournalDeveloper(unittest.TestCase):
 for name in ['fixture','login','otp','api','checked','old_human_token','organization','make_credential','pending','exchange','set_operations','client','python','typescript','mcp','replay','body','fixture201','finished']:
  locals()[name]=historical.Ocpp201DeveloperParity.__dict__[name]
 @classmethod
 def setUpClass(cls):
  OUTPUT.mkdir(parents=True,exist_ok=True)
  if shutil.disk_usage(ROOT).free<1024**3:raise RuntimeError('At least1GiB free required before owned identity/PG setup.')
  cls.users=[];cls.cases=[];cls.observations=[];cls.identity=None;cls.lab=None;cls.normal_before=normal_config_hashes();required=[OLD_API,OLD_CLI,NEW_API,NEW_CLI,ROOT/'packages/clients/typescript/dist/index.js']
  if any(not p.is_file() for p in required):raise RuntimeError('Wait for frozen dedicated95 API/CLI/SDK artifacts.')
  cls.pins={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in required}
  for base in ['apps/api','packages/contracts']:
   for p in (ROOT/base).glob('*.ts'):cls.pins[str(p.relative_to(ROOT))]=hashlib.sha256(p.read_bytes()).hexdigest()
  for name in ['tests/ocpp201_journal_developer_test.py','tests/ocpp201_developer_parity_test.py','packages/clients/operations.json','packages/clients/python/evcharginglab/__init__.py','packages/clients/python/evcharginglab/operations.py','packages/clients/typescript/dist/operations.js','package-lock.json']:
   cls.pins[name]=hashlib.sha256((ROOT/name).read_bytes()).hexdigest()
  cls.addClassCleanup(cls.cleanup_owned);cls.lab=JournalLab();cls.origin=cls.lab.origin;cls.port=cls.lab.port
  if cls.port in [8792,8787,18881,8025,55439]:raise RuntimeError('Normal API/preview/identity/mail/database port refused.')
  cls.identity=OwnedIdentity(cls.origin,cls.lab.db.PORT);cls.identity.start();cls.admin=cls.identity.module.admin_token();cls.realm='/admin/realms/'+cls.identity.module.REALM;cls.issuer=cls.identity.module.BASE+'/realms/'+cls.identity.module.REALM
  cls.original_identity_globals=(identity_support.identity_setup,identity_support.CALLBACK_URL,identity_support.BROWSER_ORIGIN);identity_support.identity_setup=cls.identity.module;identity_support.CALLBACK_URL=cls.origin+'/auth/callback';identity_support.BROWSER_ORIGIN=cls.origin
  cls.lab.initialize49();cls.old_api=OUTPUT/'old94-control-api';cls.new_api=OUTPUT/'new95-control-api';cls.old_cli=OUTPUT/'old94-lab'
  shutil.copy2(OLD_API,cls.old_api);shutil.copy2(NEW_API,cls.new_api);shutil.copy2(OLD_CLI,cls.old_cli)
  cls.lab.start_real_api(cls.old_api,cls.identity,False);cls.old_owner=cls.fixture();cls.old_tokens=cls.login(cls.old_owner,'2');cls.old_token_expires=time.monotonic()+int(cls.old_tokens.get('expires_in',60));old=cls.checked('GET','/v1/catalog',cls.old_human_token());assert old['revision']=='local-v1.27' and len(old['operations'])==94;cls.old_ids={op['id'] for op in old['operations']};assert 'runs201.journal' not in cls.old_ids and OLD201_IDS<=cls.old_ids
  org=cls.organization(cls.old_human_token(),'Original94 pre-journal fixture');cls.old_workspace=org['workspaceId'];cls.old_base='/v1/workspaces/'+cls.old_workspace+'/environments/local';cls.old_grant=cls.make_credential(cls.old_human_token(),cls.old_base,['read','write','export']);cls.old_pending,cls.old_form,cls.old_verifier=cls.pending(cls.old_workspace)
  # Same49 schema, same origin/issuer/data. Only the dedicated API binary changes.
  cls.lab.stop_api();cls.lab.start_real_api(cls.new_api,cls.identity,True);current=cls.checked('GET','/v1/catalog',cls.old_human_token());assert current['revision']=='local-v1.28' and len(current['operations'])==95;cls.catalog=current;cls.operations={op['id']:op for op in current['operations']};assert set(cls.operations)==cls.old_ids|{'runs201.journal'}
 @classmethod
 def cleanup_owned(cls):
  if cls.lab:
   cls.lab.close();cls.lab.guard();data=cls.lab.db.DATA
   if data.exists():
    stopped=subprocess.run([cls.lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode!=0
    if not stopped or data.is_symlink() or not data.resolve().is_relative_to(cls.lab.output.resolve()) or (data/'postmaster.pid').exists():raise RuntimeError('Foreign/running journal developer PGDATA removal refused.')
    shutil.rmtree(data);(OUTPUT/'postgres-fixture-receipt.json').write_text(json.dumps({'fixture':str(cls.lab.output.relative_to(ROOT)),'port':int(cls.lab.db.PORT),'apiPort':cls.lab.port,'normalDatabaseExcluded':int(cls.lab.db.PORT)!=55439,'normalApiExcluded':cls.lab.port!=8792,'normalPreviewExcluded':cls.lab.port!=8787,'apiStopped':True,'postgresStopped':True,'ownedPgdataRemoved':True,'migrationStages':[49,49],'migrationUpgradePerformed':False,'migrations':getattr(cls.lab,'migrations',{})},indent=2)+'\n')
  if cls.identity:cls.identity.close()
  after=normal_config_hashes();(OUTPUT/'normal-config-hash-receipt.json').write_text(json.dumps({'before':getattr(cls,'normal_before',{}),'after':after,'unchanged':getattr(cls,'normal_before',{})==after},indent=2)+'\n')
  if getattr(cls,'normal_before',{})!=after:raise RuntimeError('Protected normal configuration hashes changed; values were not inspected/restored.')
  if hasattr(cls,'original_identity_globals'):identity_support.identity_setup,identity_support.CALLBACK_URL,identity_support.BROWSER_ORIGIN=cls.original_identity_globals
  (OUTPUT/'report.json').write_text(json.dumps({'sourceAndBinaryHashes':getattr(cls,'pins',{}),'cases':getattr(cls,'cases',[]),'observations':getattr(cls,'observations',[]),'scope':'Dedicated real Keycloak PKCE/MFA, own49 PostgreSQL, actual94→95 native APIs, journal Python/TS/nativeCLI/read-onlyMCP qualification','normalIdentityDataAccessed':False,'externalPhysicalHosted':'Not run'},indent=2)+'\n')
 def setUp(self):
  self.owner=self.fixture();self.human=self.login(self.owner,'2')['access_token'];org=self.organization(self.human,'Owned journal developer fixture');self.workspace=org['workspaceId'];self.base='/v1/workspaces/'+self.workspace+'/environments/local';self.new=self.base+'/ocpp201';self.grant=self.make_credential(self.human,self.base,['read','write','export']);self.set_operations(self.grant,NEW_IDS)
 def tearDown(self):
  for p,digest in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/p).read_bytes()).hexdigest(),digest,'Frozen journal artifact changed.')
  self.cases.append({'test':self.id().split('.')[-1],'workspace':self.workspace,'writerOperationCeiling':'explicit22-current-fixture-ceiling'})
 def cli(self,operation,options,grant=None,binary=None,expected=0):
  grant=grant or self.grant;env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=grant['token'];done=subprocess.run([str(binary or NEW_CLI),'call','--operation',operation,'--port',str(self.port),'--workspace',self.workspace,'--environment','local','--file','-'],input=json.dumps(options),cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
  if grant['token'] in done.stdout+done.stderr:self.fail('Fixture credential appeared in native journal client output.')
  self.assertEqual(done.returncode,expected,'Unexpected dedicated native journal client status.');return json.loads(done.stdout) if expected==0 else done.stderr
 def arguments(self,model,suite,station,run):
  args=historical.Ocpp201DeveloperParity.arguments(self,model,suite,station,run);args['runs201.journal']={'id':run['id']};return args
 def reader(self,operations,scopes=None):
  grant=self.make_credential(self.human,self.base,scopes or ['read']);self.assertEqual(grant['roleCeiling'],'Viewer');self.set_operations(grant,operations);return grant
 def test_01_original94_manual_rotation_and_pending_consent_never_gain_journal(self):
  token=self.old_human_token();detail,consent=self.exchange(self.old_pending,self.old_form,self.old_verifier,token);self.assertEqual(set(detail['operations']),self.old_ids);self.assertEqual(set(consent['allowedOperations']),self.old_ids)
  self.checked('GET',self.old_base+'/ocpp201/runs/unknown-original-run/journal',self.old_grant['token'],status=403)
  rotated=self.checked('POST',self.old_base+'/credentials/'+self.old_grant['id']+'/rotate',token,{});self.assertEqual(set(rotated['allowedOperations']),self.old_ids)
  for grant in [rotated,consent]:
   self.assertNotIn('runs201.journal',grant['allowedOperations']);self.assertTrue(OLD201_IDS<=set(grant['allowedOperations']));self.checked('GET',self.old_base+'/ocpp201/runs/unknown-original-run/journal',grant['token'],status=403);names={x['name'] for x in self.mcp('tools/list',{},grant)['result']['tools']};self.assertNotIn('runs201_journal',names);self.assertTrue({x.replace('.','_') for x in historical.READ_IDS}<=names)
  old=Client(base_url=self.origin,token=rotated['token'],workspace_id=self.old_workspace,environment_id='local',request_timeout=20);old.call('models201.list');old.call('targets201.list');old.call('protocol201.validate',body={'protocol':'OCPP 2.0.1','baselineId':definitions.BASELINE,'profile':definitions.PROFILE,'action':'Heartbeat','direction':'Request','payload':{}})
  # A real old-ceiling201 write still works; the grant did not become inert.
  old.call('models201.create',body=definitions.model(name='Original94 retained write'),idempotency_key=uuid.uuid4().hex)
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=rotated['token'];done=subprocess.run([str(self.old_cli),'call','--operation','models201.list','--port',str(self.port),'--workspace',self.old_workspace,'--environment','local','--file','-'],input='{}',cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
  if rotated['token'] in done.stdout+done.stderr:self.fail('Fixture credential appeared in original94 CLI output.')
  self.assertEqual(done.returncode,0);self.assertIn('items',json.loads(done.stdout));self.observations.append({'kind':'old94-ceilings','manualDeniedJournal':True,'rotatedOperations':len(rotated['allowedOperations']),'pendingConsentOperations':len(consent['allowedOperations']),'old201WriteAndReadsWorked':True,'oldCliCompatible':True})
 def test_02_current95_consent_and_journal_only_reader_all_clients_no_extra_grants(self):
  pending,form,verifier=self.pending(self.workspace);detail,consent=self.exchange(pending,form,verifier,self.human);self.assertEqual(len(detail['operations']),95);self.assertEqual(set(detail['operations']),set(consent['allowedOperations']));self.assertIn('runs201.journal',consent['allowedOperations'])
  _,_,_,run=self.fixture201();reader=self.reader({'runs201.journal'});self.assertEqual(reader['scopes'],['read']);metadata=json.loads(self.lab.sql("SELECT json_build_object('principal',owner_id,'roleCeiling',role_ceiling,'scopes',scopes,'operations',allowed_operations) FROM evlab.developer_credentials WHERE id="+text(reader['id'])));self.assertEqual(metadata['roleCeiling'],'Viewer');self.assertEqual(metadata['operations'],['runs201.journal']);self.assertEqual(metadata['scopes'],['read'])
  # Journal ordinary reads do not require the owner's separate export grant.
  self.lab.sql('DELETE FROM evlab.export_grants WHERE workspace_id='+text(self.workspace)+" AND environment_id='local' AND identity="+text(metadata['principal']));before=self.lab.sql('SELECT count(*) FROM evlab.audit WHERE workspace_id='+text(self.workspace)+' AND resource_id='+text(run['id']));names={x['name'] for x in self.mcp('tools/list',{},reader)['result']['tools']};self.assertEqual(names,{'runs201_journal'})
  args={'id':run['id']};python=self.python('runs201.journal',args,reader);self.assertEqual(python['proof']['mode'],'TerminalWholeInventory');self.assertTrue(python['proof']['wholeInventoryVerified']);self.assertEqual(python['result']['source']['integrity'],'Verified');self.assertEqual(normalized(self.cli('runs201.journal',args,reader)),normalized(python));typed=self.typescript('runs201.journal',args,reader);self.assertTrue(typed['ok']);self.assertEqual(normalized(typed['value']),normalized(python));reply=self.mcp('tools/call',{'name':'runs201_journal','arguments':args},reader)['result'];self.assertFalse(reply['isError']);self.assertEqual(normalized(reply['structuredContent']),normalized(python))
  for suffix in ['', '/frames','/report']:self.checked('GET',self.new+'/runs/'+run['id']+suffix,reader['token'],status=403)
  self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.audit WHERE workspace_id='+text(self.workspace)+' AND resource_id='+text(run['id'])),before);self.observations.append({'kind':'journal-only-current-reader','consentOperations':95,'roleCeiling':metadata['roleCeiling'],'scopes':metadata['scopes'],'operations':metadata['operations'],'exportEntitlementAbsent':True,'allFourClientsMatched':True,'ordinaryAuditDelta':0,'cores':len(python['cores']),'attempts':len(python['attempts']),'comparisons':len(python['comparisons'])})
 def test_03_all13_nonwrite_operations_match_python_typescript_cli_mcp(self):
  args=self.arguments(*self.fixture201());reader=self.reader(READ_IDS,['read','export']);names={x['name'] for x in self.mcp('tools/list',{},reader)['result']['tools']};self.assertEqual(names,{x.replace('.','_') for x in READ_IDS});self.assertEqual(len(names),13);self.assertFalse(names&{x.replace('.','_') for x in WRITE_IDS})
  for operation in sorted(READ_IDS):
   options=args[operation];python=self.python(operation,options,reader);self.assertEqual(normalized(self.cli(operation,options,reader)),normalized(python));typed=self.typescript(operation,options,reader);self.assertTrue(typed['ok']);self.assertEqual(normalized(typed['value']),normalized(python));reply=self.mcp('tools/call',{'name':operation.replace('.','_'),'arguments':options},reader)['result'];self.assertFalse(reply['isError']);self.assertEqual(normalized(reply['structuredContent']),normalized(python))
  self.observations.append({'kind':'nonwrite-parity','operationCount':13,'operationIds':sorted(READ_IDS),'clients':['Python','TypeScript','NativeCLI','ActualReadOnlyMCP'],'writeToolsPresent':False})
 def test_04_nine_write_operations_and_if_match_replays_remain_compatible(self):
  historical.Ocpp201DeveloperParity.test_02_actual_three_client_writes_and_declared_header_replays(self)
 def test_05_declared_header_validation_remains_without_mutation(self):
  historical.Ocpp201DeveloperParity.test_09_clients_reject_undeclared_or_missing_headers_without_mutation(self)
 def workspace_lock(self):
  p=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d',workspace_lab.DATABASE,'-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);p.stdin.write("\\o /dev/null\nBEGIN;SELECT id FROM evlab.workspaces WHERE id="+text(self.workspace)+" FOR UPDATE;\n\\o\nSELECT 'OWNED_JOURNAL_LOCK_READY';\n");p.stdin.flush();self.assertTrue(select.select([p.stdout],[],[],5)[0]);self.assertEqual(p.stdout.readline().strip(),'OWNED_JOURNAL_LOCK_READY');return p
 def release_lock(self,p):
  p.stdin.write('ROLLBACK;\n');p.stdin.close();p.wait(timeout=6);self.assertEqual(p.returncode,0,p.stderr.read());p.stdout.close();p.stderr.close()
 def journal_wait_denial(self,mode):
  _,_,_,run=self.fixture201();reader=self.reader({'runs201.journal'});lock=self.workspace_lock();before=self.lab.sql('SELECT count(*) FROM evlab.audit WHERE workspace_id='+text(self.workspace)+' AND resource_id='+text(run['id']))
  try:
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'GET',self.new+'/runs/'+run['id']+'/journal',reader['token']);deadline=time.monotonic()+5
    while time.monotonic()<deadline:
     if self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%'")!='0':break
     time.sleep(.03)
    else:self.fail('Journal read did not reach actual workspace share-lock wait.')
    if mode=='revoke':self.set_operations(reader,set())
    else:self.lab.sql("UPDATE evlab.developer_credentials SET expires_at=clock_timestamp()-INTERVAL '1 second' WHERE id="+text(reader['id']))
    self.release_lock(lock);lock=None;status,body=pending.result(timeout=15);self.assertEqual(status,403);self.assertNotIn('cores',body);self.assertNotIn('comparisons',body)
   self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.audit WHERE workspace_id='+text(self.workspace)+' AND resource_id='+text(run['id'])),before);self.observations.append({'kind':'actual-journal-workspace-wait','mode':mode,'status':403,'journalPayloadReturned':False,'ordinaryAuditDelta':0})
  finally:
   if lock:self.release_lock(lock)
 def test_06_exact_journal_grant_removed_while_actual_workspace_wait(self):self.journal_wait_denial('revoke')
 def test_07_journal_credential_expires_while_actual_workspace_wait(self):self.journal_wait_denial('expire')
 def assert_client_error(self,run,reader,status,code):
  with self.assertRaises(LabError) as caught:self.python('runs201.journal',{'id':run['id']},reader)
  self.assertEqual(caught.exception.status,status);self.assertEqual(caught.exception.code,code);typed=self.typescript('runs201.journal',{'id':run['id']},reader);self.assertFalse(typed['ok']);self.assertEqual((typed['status'],typed['code']),(status,code));self.cli('runs201.journal',{'id':run['id']},reader,expected=2);reply=self.mcp('tools/call',{'name':'runs201_journal','arguments':{'id':run['id']}},reader)['result'];self.assertTrue(reply['isError']);error=json.loads(reply['content'][0]['text']);self.assertEqual(error['error']['code'],code);self.assertNotIn('structuredContent',reply)
 def test_08_foreign_missing_expired_and_closed_transport_stay_distinct(self):
  _,_,_,run=self.fixture201();reader=self.reader({'runs201.journal'});self.checked('GET',self.new+'/runs/'+run['id']+'/journal?mode=live',reader['token'],status=400)
  with self.assertRaises(LabError) as caught:self.python('runs201.journal',{'id':run['id'],'query':{'mode':'live'}},reader)
  self.assertEqual(caught.exception.code,'VALIDATION_FAILED');typed=self.typescript('runs201.journal',{'id':run['id'],'query':{'mode':'live'}},reader);self.assertFalse(typed['ok']);self.cli('runs201.journal',{'id':run['id'],'query':{'mode':'live'}},reader,expected=2);bad=self.mcp('tools/call',{'name':'runs201_journal','arguments':{'id':run['id'],'mode':'live'}},reader)['result'];self.assertTrue(bad['isError'])
  original=(self.workspace,self.base,self.new);foreign=self.organization(self.human,'Other owned journal source');self.workspace=foreign['workspaceId'];self.base='/v1/workspaces/'+self.workspace+'/environments/local';self.new=self.base+'/ocpp201'
  try:_,_,_,other=self.fixture201()
  finally:self.workspace,self.base,self.new=original
  self.assert_client_error(other,reader,404,'NOT_FOUND');self.lab.sql('DELETE FROM evlab.ocpp201_check_payloads WHERE workspace_id='+text(self.workspace)+" AND environment_id='local' AND run_id="+text(run['id']));self.assert_client_error(run,reader,503,'OCPP201_JOURNAL_SOURCE_UNAVAILABLE');_,_,_,expired=self.fixture201();self.lab.sql('UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id='+text(self.workspace)+" AND environment_id='local' AND id="+text(expired['id']));self.assert_client_error(expired,reader,410,'EVIDENCE_EXPIRED');self.observations.append({'kind':'transport-source-errors','foreign':404,'missingOriginalPayload':503,'expiredSource':410,'unsupportedLiveModeRejected':True,'clients':['Python','TypeScript','NativeCLI','ActualReadOnlyMCP']})
 def test_09_typed_journal_quickstart_compiles_and_runs_without_embedded_credentials(self):
  _,_,_,run=self.fixture201();reader=self.reader({'runs201.journal'});source=OUTPUT/'typed-journal.ts';source.write_text("import {Client,type OperationId,type RequestOptions} from '../../packages/clients/typescript/src/index.js';\nconst value=JSON.parse(process.env.OWNED_JOURNAL_TYPED??'{}');const operation:OperationId='runs201.journal';const options:RequestOptions={id:value.id};const journal=await new Client(value.config).call(operation,options);console.log(JSON.stringify({format:journal.format,proof:journal.proof.mode,integrity:journal.result.source.integrity,comparisons:journal.comparisons.length}));\n")
  checked=subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--noEmit','--strict','--skipLibCheck','--module','ES2022','--moduleResolution','Bundler','--target','ES2022',str(source)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(checked.returncode,0,'Typed journal operation did not compile against95 SDK.')
  output=OUTPUT/'typed-journal.mjs';built=subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(source),'--bundle','--platform=node','--format=esm','--outfile='+str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(built.returncode,0,'Typed journal quickstart bundling failed.')
  value={'id':run['id'],'config':{'baseUrl':self.origin,'token':reader['token'],'workspaceId':self.workspace,'environmentId':'local'}};done=subprocess.run(['node',str(output)],cwd=ROOT,env=dict(os.environ,OWNED_JOURNAL_TYPED=json.dumps(value)),capture_output=True,text=True,timeout=20)
  if reader['token'] in done.stdout+done.stderr+source.read_text():self.fail('Fixture credential entered typed journal source/output.')
  self.assertEqual(done.returncode,0,'Typed journal quickstart execution failed.');self.assertEqual(json.loads(done.stdout),{'format':'local-ocpp201-journal-document@1','proof':'TerminalWholeInventory','integrity':'Verified','comparisons':2});self.observations.append({'kind':'typed-journal-quickstart','operation':'runs201.journal','compilePassed':True,'runtimePassed':True,'credentialEmbedded':False})
if __name__=='__main__':unittest.main(verbosity=2)
