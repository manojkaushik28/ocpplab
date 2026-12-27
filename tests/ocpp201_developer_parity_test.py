"""Owned real-OIDC upgrade/client qualification. Never touches normal identity/DB.

Run only after the coordinator freezes dedicated new API/CLI/SDK artifacts and
assigns the single identity/PG slot. Docker images must already be present; this
harness never builds/pulls images or reads the owner's identity configuration.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import parse_qs,urlsplit
import base64,contextlib,hashlib,http.client,importlib.util,json,os,secrets,select,shutil,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));sys.path.insert(0,str(ROOT/'packages/clients/python'))
import workspace_lab
import identity_integration as identity_support
import ocpp201_resource_store_test as definitions
import ocpp201_worker_test as workflows
from evcharginglab import Client,LabError
OUTPUT=ROOT/'.local/dev045-developer';NEW_API=ROOT/'.local/dev045-http/control-api';NEW_CLI=OUTPUT/'lab';OLD_API=ROOT/'.local/native/control-api';OLD_CLI=ROOT/'.local/native/lab'
NEW_IDS={'models201.'+s for s in ['list','get','create','revise']}|{'targets201.list'}|{'stations201.'+s for s in ['list','get','create','rebind','archive']}|{'suites201.'+s for s in ['list','get','create','revise']}|{'runs201.'+s for s in ['list','get','create','cancel','frames','report']}|{'protocol201.validate'}
WRITE_IDS={'models201.create','models201.revise','suites201.create','suites201.revise','stations201.create','stations201.rebind','stations201.archive','runs201.create','runs201.cancel'}
READ_IDS=NEW_IDS-WRITE_IDS
NORMAL_CONFIGS=['.local/identity/app.json','.local/identity/providers.json','.local/identity/secrets.json','.local/identity/smtp.json','.local/assistant/config.json','.local/assistant/native-qualification.json','.local/identity/compose.env']
def normal_config_hashes():return {name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() if (ROOT/name).is_file() else None for name in NORMAL_CONFIGS}
IMAGES=['ev-charging-lab-keycloak:26.8.4','postgres@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42','axllent/mailpit@sha256:1f1a10999bb1ff72519f4d2693b1e08d878dd90f3beeb6abb5ecf1889f960721']
def text(value):return "'"+str(value).replace("'","''")+"'"
def protected(path,value):
 path.parent.mkdir(parents=True,exist_ok=True,mode=0o700);fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
 with os.fdopen(fd,'w') as f:f.write(value)
def normalized(value):
 value=json.loads(json.dumps(value))
 def visit(v):
  if isinstance(v,list):
   for child in v:visit(child)
  if isinstance(v,dict):
   if 'current' in v and isinstance(v['current'],dict):v['current'].pop('evaluatedAt',None)
   for child in v.values():visit(child)
 visit(value);return value
class OwnedIdentity:
 def __init__(self,origin,database_port):
  self.project='ev-charging-lab-dev045-parity-'+uuid.uuid4().hex[:10];self.state=OUTPUT/('identity-'+uuid.uuid4().hex[:10]);self.started=False;self.image_pins={}
  reserved={8792,8787,18881,8025,55439,urlsplit(origin).port,int(database_port)}
  for _ in range(20):
   self.identity_port=workspace_lab.free_port();self.mail_port=workspace_lab.free_port()
   if self.identity_port!=self.mail_port and self.identity_port not in reserved and self.mail_port not in reserved:break
  else:raise RuntimeError('Dedicated identity/mail ports must exclude normal and other owned services.')
  spec=importlib.util.spec_from_file_location('dev045_owned_identity_'+uuid.uuid4().hex,ROOT/'scripts/identity.py');self.module=importlib.util.module_from_spec(spec);spec.loader.exec_module(self.module)
  # Bind all state before settings/configure can read or write any credential.
  self.module.STATE=self.state;self.module.IDENTITY_PORT=self.identity_port;self.module.MAIL_PORT=self.mail_port;self.module.BASE='http://localhost:'+str(self.identity_port);self.module.PROJECT=self.project;self.origin=origin
 def guard(self):
  if not self.project.startswith('ev-charging-lab-dev045-parity-') or self.state.is_symlink() or not self.state.resolve().is_relative_to(OUTPUT.resolve()) or self.module.STATE!=self.state or self.module.PROJECT!=self.project or self.module.BASE!='http://localhost:'+str(self.identity_port) or self.module.IDENTITY_PORT!=self.identity_port or self.module.MAIL_PORT!=self.mail_port:raise RuntimeError('Foreign identity fixture refused.')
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
class UpgradeLab(workspace_lab.WorkspaceLab):
 def initialize_old(self):
  self.guard();self.held=self.output/'later-migrations';self.held.mkdir();self.migrations={}
  for p in sorted((self.db.ROOT/'apps/api/migrations').glob('*.sql')):
   number=int(p.name[:3])
   if number>49:p.unlink();continue
   self.migrations[p.name]=hashlib.sha256(p.read_bytes()).hexdigest()
   if number>44:shutil.move(p,self.held/p.name)
  if len(self.migrations)!=49:raise RuntimeError('Exact001..049 migration source inventory required.')
  self.db.DATA.parent.mkdir(parents=True,exist_ok=True);r=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
  if r.returncode:raise RuntimeError('Owned parity PostgreSQL init failed.')
  self.start_db();self.db.migrate(workspace_lab.DATABASE)
 def start_real_api(self,binary,identity,runner):
  self.guard();self.log=(self.output/'api.log').open('a');env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='keycloak',LAB_DB_PORT=self.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace_lab.DATABASE,LAB_API_PORT=str(self.port),LAB_PREVIEW_ORIGIN=self.origin,LAB_IDENTITY_CONFIG=str(identity.state/'app.json'),LAB_IDENTITY_PORT=str(identity.identity_port),LAB_IDENTITY_HOST='localhost',LAB_RUNNER='on' if runner else 'off',LAB_RETENTION='off',LAB_SCHEDULER='off',LAB_ASSISTANT_RUNNER='off',LAB_ENQUIRY_CONFIG=str(self.output/'no-enquiry.json'),LAB_WEBHOOK_CONFIG=str(self.output/'no-webhooks.json'))
  self.process=subprocess.Popen([str(binary)],cwd=ROOT,env=env,stdout=self.log,stderr=subprocess.STDOUT)
  for _ in range(150):
   try:
    if self.request('GET','/health/ready',identity=None)[0]==200:return
   except (OSError,http.client.HTTPException):pass
   if self.process.poll() is not None:raise RuntimeError('Owned real-OIDC API exited; inspect private fixture log.')
   time.sleep(.05)
  raise RuntimeError('Owned real-OIDC API readiness failed.')
 def upgrade(self):
  self.stop_api()
  for p in self.held.glob('*.sql'):shutil.copy2(p,self.db.ROOT/'apps/api/migrations'/p.name)
  self.db.migrate(workspace_lab.DATABASE)
class Ocpp201DeveloperParity(unittest.TestCase):
 for name in ['fixture','login','otp']:locals()[name]=identity_support.IdentityTests.__dict__[name]
 @classmethod
 def fixture(cls,verified=True):
  # Master admin tokens are intentionally short lived. Acquire only this fresh
  # fixture stack's token before creating each original synthetic account.
  cls.identity.guard();cls.admin=cls.identity.module.admin_token()
  return identity_support.IdentityTests.fixture.__func__(cls,verified)
 @classmethod
 def api(cls,method,path,token=None,value=None,key=None):
  h={'Origin':cls.origin,'Content-Type':'application/json'}
  if token:h['Authorization']='Bearer '+token
  if key:h['Idempotency-Key']=key
  if path=='/mcp':h.update({'Accept':'application/json, text/event-stream','MCP-Protocol-Version':'2025-11-25'})
  c=http.client.HTTPConnection('127.0.0.1',cls.lab.port,timeout=20)
  try:c.request(method,path,None if value is None else json.dumps(value),h);r=c.getresponse();data=r.read(16777217);return r.status,json.loads(data) if data else None
  finally:c.close()
 @classmethod
 def checked(cls,method,path,token=None,value=None,status=200,key=None):
  actual,body=cls.api(method,path,token,value,key)
  if actual!=status:raise AssertionError('Owned developer HTTP status '+str(actual)+'; expected '+str(status)+'.')
  return body
 @classmethod
 def setUpClass(cls):
  OUTPUT.mkdir(parents=True,exist_ok=True);cls.users=[];cls.cases=[];cls.identity=None;cls.lab=None;cls.normal_before=normal_config_hashes()
  required=[OLD_API,OLD_CLI,NEW_API,NEW_CLI,ROOT/'packages/clients/typescript/dist/index.js']
  if any(not p.is_file() for p in required):raise RuntimeError('Wait for frozen dedicated API/CLI/SDK artifacts.')
  cls.pins={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in required}
  for base in ['apps/api','packages/contracts']:
   for p in (ROOT/base).glob('*.ts'):cls.pins[str(p.relative_to(ROOT))]=hashlib.sha256(p.read_bytes()).hexdigest()
  for name in ['tests/ocpp201_developer_parity_test.py','packages/clients/operations.json','packages/clients/python/evcharginglab/__init__.py','packages/clients/python/evcharginglab/operations.py','packages/clients/typescript/dist/operations.js']:
   cls.pins[name]=hashlib.sha256((ROOT/name).read_bytes()).hexdigest()
  cls.addClassCleanup(cls.cleanup_owned);cls.lab=UpgradeLab();cls.origin=cls.lab.origin;cls.port=cls.lab.port
  if cls.port in [8792,8787,18881,8025,55439]:raise RuntimeError('Foreign service port refused.')
  cls.identity=OwnedIdentity(cls.origin,cls.lab.db.PORT);cls.identity.start();cls.admin=cls.identity.module.admin_token();cls.realm='/admin/realms/'+cls.identity.module.REALM;cls.issuer=cls.identity.module.BASE+'/realms/'+cls.identity.module.REALM
  # Reuse only the real PKCE/MFA form logic with isolated identity globals.
  cls.original_identity_globals=(identity_support.identity_setup,identity_support.CALLBACK_URL,identity_support.BROWSER_ORIGIN)
  identity_support.identity_setup=cls.identity.module;identity_support.CALLBACK_URL=cls.origin+'/auth/callback';identity_support.BROWSER_ORIGIN=cls.origin
  cls.lab.initialize_old();cls.old_api=OUTPUT/'old-control-api';cls.new_api=OUTPUT/'new-control-api';cls.old_cli=OUTPUT/'old-lab'
  shutil.copy2(OLD_API,cls.old_api);shutil.copy2(NEW_API,cls.new_api);shutil.copy2(OLD_CLI,cls.old_cli)
  cls.lab.start_real_api(cls.old_api,cls.identity,False);cls.old_owner=cls.fixture();cls.old_tokens=cls.login(cls.old_owner,'2');cls.old_token_expires=time.monotonic()+int(cls.old_tokens.get('expires_in',60));old=cls.checked('GET','/v1/catalog',cls.old_human_token());assert old['revision']=='local-v1.26' and len(old['operations'])==73;cls.old_ids={op['id'] for op in old['operations']}
  org=cls.organization(cls.old_human_token(),'Original pre-upgrade grant fixture');cls.old_workspace=org['workspaceId'];cls.old_base='/v1/workspaces/'+cls.old_workspace+'/environments/local'
  cls.old_grant=cls.make_credential(cls.old_human_token(),cls.old_base,['read','write','export']);cls.old_pending,cls.old_form,cls.old_verifier=cls.pending(cls.old_workspace)
  cls.lab.upgrade();cls.lab.start_real_api(cls.new_api,cls.identity,True);current=cls.checked('GET','/v1/catalog',cls.old_human_token());assert current['revision']=='local-v1.27' and len(current['operations'])==94;assert NEW_IDS<={op['id'] for op in current['operations']}
  cls.catalog=current;cls.operations={op['id']:op for op in current['operations']}
 @classmethod
 def old_human_token(cls):
  # Keep the real enrolled MFA session current via the provider's established
  # refresh flow; never manufacture acr or re-enroll the authenticator.
  if time.monotonic()+30>=cls.old_token_expires:
   cls.old_tokens=cls.identity.module.http('/realms/'+cls.identity.module.REALM+'/protocol/openid-connect/token','POST',form={'grant_type':'refresh_token','client_id':'evlab-browser','refresh_token':cls.old_tokens['refresh_token']})
   cls.old_token_expires=time.monotonic()+int(cls.old_tokens.get('expires_in',60))
  return cls.old_tokens['access_token']
 @classmethod
 def cleanup_owned(cls):
  if cls.lab:
   cls.lab.close();cls.lab.guard();data=cls.lab.db.DATA
   if data.exists():
    stopped=subprocess.run([cls.lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode!=0
    if not stopped or data.is_symlink() or not data.resolve().is_relative_to(cls.lab.output.resolve()) or (data/'postmaster.pid').exists():raise RuntimeError('Foreign/running parity PostgreSQL removal refused.')
    shutil.rmtree(data);(OUTPUT/'postgres-fixture-receipt.json').write_text(json.dumps({'fixture':str(cls.lab.output.relative_to(ROOT)),'port':int(cls.lab.db.PORT),'apiPort':cls.lab.port,'normalDatabaseExcluded':int(cls.lab.db.PORT)!=55439,'normalApiExcluded':cls.lab.port!=8792,'normalPreviewExcluded':cls.lab.port!=8787,'apiStopped':True,'postgresStopped':True,'ownedPgdataRemoved':True,'migrationStages':[44,49],'migrations':getattr(cls.lab,'migrations',{})},indent=2)+'\n')
  if cls.identity:cls.identity.close()
  normal_after=normal_config_hashes();(OUTPUT/'normal-config-hash-receipt.json').write_text(json.dumps({'before':getattr(cls,'normal_before',{}),'after':normal_after,'unchanged':getattr(cls,'normal_before',{})==normal_after},indent=2)+'\n')
  if getattr(cls,'normal_before',{})!=normal_after:raise RuntimeError('Protected normal configuration hashes changed; no values were inspected or restored.')
  if hasattr(cls,'original_identity_globals'):identity_support.identity_setup,identity_support.CALLBACK_URL,identity_support.BROWSER_ORIGIN=cls.original_identity_globals
  (OUTPUT/'report.json').write_text(json.dumps({'sourceAndBinaryHashes':getattr(cls,'pins',{}),'cases':getattr(cls,'cases',[]),'scope':'dedicated real Keycloak/PKCE/MFA, own044-to049PostgreSQL, actual native APIs/CLI, SDKs and read-only MCP','normalIdentityDataAccessed':False,'externalPhysicalHosted':'Not run'},indent=2)+'\n')
 def setUp(self):
  self.owner=self.fixture();self.human=self.login(self.owner,'2')['access_token'];org=self.organization(self.human,'Owned201 developer parity');self.workspace=org['workspaceId'];self.base='/v1/workspaces/'+self.workspace+'/environments/local';self.new=self.base+'/ocpp201';self.grant=self.make_credential(self.human,self.base,['read','write','export']);self.set_operations(self.grant,NEW_IDS)
 def tearDown(self):
  for path,digest in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),digest,'Frozen parity artifact changed.')
  self.cases.append({'test':self.id().split('.')[-1],'workspace':self.workspace,'operationCeiling':'explicit21fixture-ceiling'})
 @classmethod
 def organization(cls,token,name):return cls.checked('POST','/v1/organizations',token,{'organizationName':name,'workspaceName':'Owned developer fixture','entityType':'company','country':'IN'},201,uuid.uuid4().hex)
 @classmethod
 def make_credential(cls,human,base,scopes):return cls.checked('POST',base+'/credentials',human,{'name':'Owned201 client credential','scopes':scopes,'expiresAt':datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat()},201)
 @classmethod
 def pending(cls,workspace,scopes=None):
  verifier=secrets.token_hex(32);form={'clientId':'evlab-native-cli','name':'Owned upgrade consent','workspaceId':workspace,'environmentId':'local','scopes':scopes or ['read','write','export'],'expiresAt':datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat(),'redirectUri':'http://127.0.0.1:'+str(workspace_lab.free_port())+'/evlab/oauth/callback','state':secrets.token_hex(32),'codeChallenge':base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('='),'codeChallengeMethod':'S256'}
  return cls.checked('POST','/api/developer/requests',value=form,status=201),form,verifier
 def exchange(self,pending,form,verifier,human):
  detail=self.checked('GET','/api/developer/requests/'+pending['authorizationId'],human);approved=self.checked('POST','/api/developer/requests/'+pending['authorizationId'],human,{'decision':'approve'});code=parse_qs(urlsplit(approved['redirectUri']).query)['code'][0];grant=self.checked('POST','/api/developer/token',value={'grantType':'authorization_code','clientId':'evlab-native-cli','authorizationId':pending['authorizationId'],'code':code,'codeVerifier':verifier,'redirectUri':form['redirectUri']});return detail,grant
 def set_operations(self,grant,operations):self.lab.sql('UPDATE evlab.developer_credentials SET allowed_operations='+text(json.dumps(sorted(operations)))+'::jsonb WHERE id='+text(grant['id']))
 def client(self,grant=None):return Client(base_url=self.origin,token=(grant or self.grant)['token'],workspace_id=self.workspace,environment_id='local',request_timeout=20)
 def python(self,operation,options,grant=None):
  value=dict(options)
  if 'idempotencyKey' in value:value['idempotency_key']=value.pop('idempotencyKey')
  return self.client(grant).call(operation,**value)
 def cli(self,operation,options,grant=None,binary=None,expected=0):
  grant=grant or self.grant;env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=grant['token'];r=subprocess.run([str(binary or NEW_CLI),'call','--operation',operation,'--port',str(self.port),'--workspace',self.workspace,'--environment','local','--file','-'],input=json.dumps(options),cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
  if grant['token'] in r.stdout+r.stderr:self.fail('A fixture credential appeared in native client output.')
  self.assertEqual(r.returncode,expected,'Unexpected dedicated native client status.');return json.loads(r.stdout) if expected==0 else r.stderr
 def typescript(self,operation,options,grant=None):
  grant=grant or self.grant;script="import {Client} from './packages/clients/typescript/dist/index.js';const v=JSON.parse(process.env.OWNED_201_CLIENT);try{console.log(JSON.stringify({ok:true,value:await new Client(v.config).call(v.op,v.options)}));}catch(e){console.log(JSON.stringify({ok:false,status:e.status,code:e.code}));}"
  payload={'config':{'baseUrl':self.origin,'token':grant['token'],'workspaceId':self.workspace,'environmentId':'local'},'op':operation,'options':options};r=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=dict(os.environ,OWNED_201_CLIENT=json.dumps(payload)),capture_output=True,text=True,timeout=30)
  if grant['token'] in r.stdout+r.stderr:self.fail('A fixture credential appeared in TypeScript client output.')
  self.assertEqual(r.returncode,0,'TypeScript fixture failed.');return json.loads(r.stdout)
 def mcp(self,method,params,grant=None):
  grant=grant or self.grant;v=self.checked('POST','/mcp',grant['token'],{'jsonrpc':'2.0','id':1,'method':method,'params':params})
  if grant['token'] in json.dumps(v):self.fail('A fixture credential appeared in MCP output.')
  return v
 def replay(self,operation,options):
  a=self.python(operation,options);self.assertEqual(self.cli(operation,options),a);b=self.typescript(operation,options);self.assertTrue(b['ok']);self.assertEqual(b['value'],a);return a
 def body(self):
  steps=workflows.workflow()[:2]+[workflows.step('advance',60000)]+workflows.workflow()[2:];return definitions.suite(name='Owned real-account suite',steps=steps,assertions=[workflows.plan('transaction-active',False,len(steps)-1,'Closed'),workflows.plan('energy-wh',1250,len(steps)-1,'Energy')])
 def fixture201(self):
  model=self.checked('POST',self.new+'/models',self.human,definitions.model(),201,uuid.uuid4().hex);suite=self.checked('POST',self.new+'/suites',self.human,self.body(),201,uuid.uuid4().hex);station=self.checked('POST',self.new+'/stations',self.human,{'identity':'DX201-'+uuid.uuid4().hex[:12],'modelRevisionId':model['revisionId'],'targetRevisionId':'ocpp201-internal@1'},201,uuid.uuid4().hex);run=self.checked('POST',self.new+'/runs',self.human,{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':1},202,uuid.uuid4().hex);self.finished(run);return model,suite,station,run
 def finished(self,run):
  deadline=time.monotonic()+40
  while time.monotonic()<deadline:
   value=self.checked('GET',self.new+'/runs/'+run['id'],self.human)
   if value['result']['recorded']['state'] not in ['Queued','Running']:return value
   time.sleep(.05)
  self.fail('Owned real-account201 run did not finish.')
 def arguments(self,model,suite,station,run):
  ctx={'protocol':'OCPP 2.0.1','baselineId':definitions.BASELINE,'profile':definitions.PROFILE}
  return {'models201.list':{},'models201.get':{'id':model['revisionId']},'targets201.list':{},'stations201.list':{},'stations201.get':{'id':station['id']},'suites201.list':{},'suites201.get':{'id':suite['revisionId']},'runs201.list':{},'runs201.get':{'id':run['id']},'runs201.frames':{'id':run['id']},'runs201.report':{'id':run['id']},'protocol201.validate':{'body':{**ctx,'action':'Heartbeat','direction':'Request','payload':{}}},'models201.create':{'body':definitions.model()},'models201.revise':{'id':model['revisionId'],'body':definitions.model()},'suites201.create':{'body':self.body()},'suites201.revise':{'id':suite['revisionId'],'body':self.body()},'stations201.create':{'body':{'identity':'DENIED201','modelRevisionId':model['revisionId'],'targetRevisionId':'ocpp201-internal@1'}},'stations201.rebind':{'id':station['id'],'headers':{'If-Match':'"1"'},'body':{'modelRevisionId':model['revisionId'],'targetRevisionId':'ocpp201-internal@1'}},'stations201.archive':{'id':station['id'],'headers':{'If-Match':'"1"'},'body':{}},'runs201.create':{'body':{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':0}},'runs201.cancel':{'id':run['id'],'body':{}}}
 def test_01_actual_old_grant_rotation_and_preupgrade_pending_consent_keep73(self):
  fresh=self.old_human_token();detail,consent=self.exchange(self.old_pending,self.old_form,self.old_verifier,fresh);self.assertEqual(set(detail['operations']),self.old_ids);self.assertEqual(set(consent['allowedOperations']),self.old_ids)
  rotated=self.checked('POST',self.old_base+'/credentials/'+self.old_grant['id']+'/rotate',fresh,{});old_scope=Client(base_url=self.origin,token=rotated['token'],workspace_id=self.old_workspace,environment_id='local');old_scope.call('models.list');actual=json.loads(self.lab.sql('SELECT allowed_operations FROM evlab.developer_credentials WHERE id='+text(self.old_grant['id'])));self.assertEqual(set(actual),self.old_ids)
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=rotated['token'];legacy_cli=subprocess.run([str(self.old_cli),'call','--operation','models.list','--port',str(self.port),'--workspace',self.old_workspace,'--environment','local','--file','-'],input='{}',cwd=ROOT,env=env,capture_output=True,text=True,timeout=20)
  if rotated['token'] in legacy_cli.stdout+legacy_cli.stderr:self.fail('Fixture token appeared in original CLI output.')
  self.assertEqual(legacy_cli.returncode,0,'Qualified original73-operation CLI lost compatibility.');self.assertIn('items',json.loads(legacy_cli.stdout))
  # Both persisted pre-upgrade operation ceilings deny new routes/tools. Body
  # validation must not confer the absent new grants.
  for grant in [rotated,consent]:
   for operation in sorted(NEW_IDS):
    op=self.operations[operation];path=self.old_base+'/'+op['path'].replace('{id}','unavailable-owned-id');status,_=self.api(op['method'],path,grant['token'],{} if op.get('body') else None,uuid.uuid4().hex if op.get('idempotency') else None);self.assertEqual(status,403,'Old frozen grant gained a new operation.')
   names={v['name'] for v in self.mcp('tools/list',{},grant)['result']['tools']};self.assertFalse({v.replace('.','_') for v in NEW_IDS}&names)
 def test_02_actual_three_client_writes_and_declared_header_replays(self):
  model=self.replay('models201.create',{'body':definitions.model(),'idempotencyKey':uuid.uuid4().hex});later=self.replay('models201.revise',{'id':model['revisionId'],'body':definitions.model(name='Later201 model'),'idempotencyKey':uuid.uuid4().hex});suite=self.replay('suites201.create',{'body':self.body(),'idempotencyKey':uuid.uuid4().hex});suite=self.replay('suites201.revise',{'id':suite['revisionId'],'body':{**self.body(),'name':'Later201 suite'},'idempotencyKey':uuid.uuid4().hex});station=self.replay('stations201.create',{'body':{'identity':'REPLAY201-'+uuid.uuid4().hex[:10],'modelRevisionId':model['revisionId'],'targetRevisionId':'ocpp201-internal@1'},'idempotencyKey':uuid.uuid4().hex});station=self.replay('stations201.rebind',{'id':station['id'],'body':{'modelRevisionId':later['revisionId'],'targetRevisionId':'ocpp201-internal@1'},'headers':{'If-Match':'"1"'},'idempotencyKey':uuid.uuid4().hex});run=self.replay('runs201.create',{'body':{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':2},'idempotencyKey':uuid.uuid4().hex});self.assertEqual(self.finished(run)['result']['current']['gate'],'Passed');self.replay('runs201.cancel',{'id':run['id'],'body':{}});self.replay('stations201.archive',{'id':station['id'],'body':{},'headers':{'If-Match':'"2"'},'idempotencyKey':uuid.uuid4().hex})
 def test_03_all12_nonwrite_operations_match_sdks_cli_and_actual_mcp(self):
  args=self.arguments(*self.fixture201());reader=self.make_credential(self.human,self.base,['read','export']);self.set_operations(reader,READ_IDS);names={v['name'] for v in self.mcp('tools/list',{},reader)['result']['tools']};self.assertEqual(names,{op.replace('.','_') for op in READ_IDS})
  for operation in sorted(READ_IDS):
   options=args[operation];a=self.python(operation,options,reader);self.assertEqual(normalized(self.cli(operation,options,reader)),normalized(a));b=self.typescript(operation,options,reader);self.assertTrue(b['ok']);self.assertEqual(normalized(b['value']),normalized(a));reply=self.mcp('tools/call',{'name':operation.replace('.','_'),'arguments':options},reader)['result'];self.assertFalse(reply['isError']);self.assertEqual(normalized(reply['structuredContent']),normalized(a))
 def test_04_new_run_only_grant_executes_without_legacy_runs_create_or_extra_read(self):
  model,suite,station,_=self.fixture201();grant=self.make_credential(self.human,self.base,['write']);self.set_operations(grant,{'runs201.create'});run=self.python('runs201.create',{'body':{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':4},'idempotencyKey':uuid.uuid4().hex},grant);self.assertEqual(self.finished(run)['result']['current']['gate'],'Passed');self.assertEqual(set(json.loads(self.lab.sql('SELECT allowed_operations FROM evlab.developer_credentials WHERE id='+text(grant['id'])))),{'runs201.create'})
 def test_05_real_viewer_foreign_export_and_mcp_write_denials(self):
  model,suite,station,run=self.fixture201();viewer=self.fixture();token=self.login(viewer,'2')['access_token'];invite=self.checked('POST',self.base+'/invitations',self.human,{'email':viewer['username'],'role':'Viewer'},201);self.checked('POST','/v1/invitations/accept',token,{'token':invite['token']});self.checked('GET',self.new+'/runs/'+run['id'],token);self.checked('POST',self.new+'/models',token,definitions.model(),403,uuid.uuid4().hex);self.checked('GET',self.new+'/runs/'+run['id']+'/report',token,status=403)
  foreign=self.fixture();other=self.login(foreign,'2')['access_token'];self.checked('GET',self.new+'/models/'+model['revisionId'],other,status=404)
  for operation in WRITE_IDS:self.assertEqual(self.mcp('tools/call',{'name':operation.replace('.','_'),'arguments':{}})['error']['code'],-32602)
 def waiting_write(self,mutate):
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d',workspace_lab.DATABASE,'-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write('BEGIN;SELECT id FROM evlab.workspaces WHERE id='+text(self.workspace)+' FOR UPDATE;SELECT pg_sleep(2);COMMIT;\n');lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),self.workspace)
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'POST',self.new+'/models',self.grant['token'],definitions.model(),uuid.uuid4().hex);deadline=time.monotonic()+5
    while time.monotonic()<deadline:
     if self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%';")!='0':break
     time.sleep(.03)
    else:self.fail('New operation did not reach the owned workspace wait.')
    mutate();self.assertEqual(pending.result(timeout=10)[0],403)
  finally:
   lock.stdin.close();lock.wait(timeout=6);lock.stdout.close();lock.stderr.close()
  self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.models WHERE workspace_id='+text(self.workspace)+" AND protocol='OCPP 2.0.1';"),'0')
 def test_06_exact_operation_removed_while_waiting_denies_effect(self):self.waiting_write(lambda:self.set_operations(self.grant,{'runs201.create'}))
 def test_07_credential_expiry_while_waiting_denies_effect(self):self.waiting_write(lambda:self.lab.sql("UPDATE evlab.developer_credentials SET expires_at=clock_timestamp()-INTERVAL '1 second' WHERE id="+text(self.grant['id'])))
 def test_08_exact_read_discovery_does_not_grant_other_reads(self):
  reader=self.make_credential(self.human,self.base,['read']);self.set_operations(reader,{'protocol201.validate'});names={v['name'] for v in self.mcp('tools/list',{},reader)['result']['tools']};self.assertEqual(names,{'protocol201_validate'});body={'protocol':'OCPP 2.0.1','baselineId':definitions.BASELINE,'profile':definitions.PROFILE,'action':'Heartbeat','direction':'Request','payload':{}};self.assertTrue(self.python('protocol201.validate',{'body':body},reader)['verdict']['valid']);self.checked('GET',self.new+'/models',reader['token'],status=403)
 def test_09_clients_reject_undeclared_or_missing_headers_without_mutation(self):
  model=self.python('models201.create',{'body':definitions.model(),'idempotencyKey':uuid.uuid4().hex});station=self.python('stations201.create',{'body':{'identity':'HEADER201-'+uuid.uuid4().hex[:10],'modelRevisionId':model['revisionId'],'targetRevisionId':'ocpp201-internal@1'},'idempotencyKey':uuid.uuid4().hex});options={'id':station['id'],'body':{},'idempotencyKey':uuid.uuid4().hex}
  for change in [{},{'headers':{'Authorization':'invalid'}},{'headers':{'If-Match':'W/"1"'}}]:
   with self.assertRaises(LabError) as caught:self.python('stations201.archive',{**options,**change})
   self.assertEqual(caught.exception.code,'VALIDATION_FAILED');self.assertFalse(self.typescript('stations201.archive',{**options,**change})['ok']);self.cli('stations201.archive',{**options,**change},expected=2)
  self.assertEqual(self.checked('GET',self.new+'/stations/'+station['id'],self.human)['revision'],1)
 def test_10_current_new_consent_explicitly_includes_new_operations(self):
  pending,form,verifier=self.pending(self.workspace);detail,grant=self.exchange(pending,form,verifier,self.human);self.assertTrue(NEW_IDS<=set(detail['operations']));self.assertEqual(set(detail['operations']),set(grant['allowedOperations']));self.assertEqual(len(grant['allowedOperations']),94)
 def test_11_typed_typescript_quickstart_compiles_and_executes_without_embedded_secret(self):
  source=OUTPUT/'typed-client.ts';source.write_text("import {Client,type OperationId,type RequestOptions} from '../../packages/clients/typescript/src/index.js';\nconst value=JSON.parse(process.env.OWNED_201_TYPED??'{}');const operation:OperationId='protocol201.validate';const options:RequestOptions={body:value.body};const result=await new Client(value.config).call(operation,options);console.log(JSON.stringify({valid:result.verdict.valid,phase:result.verdict.phase}));\n")
  checked=subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--noEmit','--strict','--skipLibCheck','--module','ES2022','--moduleResolution','Bundler','--target','ES2022',str(source)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(checked.returncode,0,'Typed201 quickstart did not compile.')
  output=OUTPUT/'typed-client.mjs';built=subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(source),'--bundle','--platform=node','--format=esm','--outfile='+str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(built.returncode,0,'Typed201 quickstart bundle failed.')
  body={'protocol':'OCPP 2.0.1','baselineId':definitions.BASELINE,'profile':definitions.PROFILE,'action':'Heartbeat','direction':'Request','payload':{}};config={'baseUrl':self.origin,'token':self.grant['token'],'workspaceId':self.workspace,'environmentId':'local'};r=subprocess.run(['node',str(output)],cwd=ROOT,env=dict(os.environ,OWNED_201_TYPED=json.dumps({'config':config,'body':body})),capture_output=True,text=True,timeout=20)
  if self.grant['token'] in r.stdout+r.stderr+source.read_text():self.fail('Fixture credential entered quickstart source/output.')
  self.assertEqual(r.returncode,0,'Typed201 quickstart execution failed.');self.assertEqual(json.loads(r.stdout),{'valid':True,'phase':'validator-only'})
 def test_12_real_read_export_only_mcp_report_commits_two_current_audits(self):
  # Use the existing real-human-issued writer grant for actual worker admission.
  model=self.python('models201.create',{'body':definitions.model(),'idempotencyKey':uuid.uuid4().hex});suite=self.python('suites201.create',{'body':self.body(),'idempotencyKey':uuid.uuid4().hex});station=self.python('stations201.create',{'body':{'identity':'MCPAUDIT201-'+uuid.uuid4().hex[:10],'modelRevisionId':model['revisionId'],'targetRevisionId':'ocpp201-internal@1'},'idempotencyKey':uuid.uuid4().hex});run=self.python('runs201.create',{'body':{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':12},'idempotencyKey':uuid.uuid4().hex});self.assertEqual(self.finished(run)['result']['current']['gate'],'Passed')
  reader=self.make_credential(self.human,self.base,['read','export']);self.assertEqual(reader['roleCeiling'],'Viewer');self.assertEqual(set(reader['scopes']),{'read','export'});self.set_operations(reader,READ_IDS);self.lab.guard()
  metadata=json.loads(self.lab.sql("SELECT json_build_object('principal',owner_id,'roleCeiling',role_ceiling,'scopes',scopes,'allowedOperations',allowed_operations) FROM evlab.developer_credentials WHERE id="+text(reader['id'])))
  self.assertEqual(metadata['roleCeiling'],'Viewer');self.assertEqual(set(metadata['scopes']),{'read','export'});self.assertEqual(set(metadata['allowedOperations']),READ_IDS);self.assertFalse(set(metadata['allowedOperations'])&WRITE_IDS);self.assertEqual(self.lab.sql('SELECT created_by FROM evlab.runs WHERE workspace_id='+text(self.workspace)+" AND environment_id='local' AND id="+text(run['id'])),metadata['principal'])
  names={v['name'] for v in self.mcp('tools/list',{},reader)['result']['tools']};self.assertEqual(names,{op.replace('.','_') for op in READ_IDS});self.assertIn('runs201_report',names);self.assertFalse(names&{op.replace('.','_') for op in WRITE_IDS})
  audit_query="SELECT coalesce(json_agg(json_build_object('workspaceId',workspace_id,'environmentId',environment_id,'principal',principal,'action',action,'resourceId',resource_id,'requestId',request_id) ORDER BY id),'[]'::json) FROM evlab.audit WHERE workspace_id="+text(self.workspace)+" AND environment_id='local' AND action='run201.report.exported' AND resource_id="+text(run['id'])
  self.assertEqual(json.loads(self.lab.sql(audit_query)),[]);observations=[]
  for ordinal in [1,2]:
   payload={'jsonrpc':'2.0','id':ordinal,'method':'tools/call','params':{'name':'runs201_report','arguments':{'id':run['id']}}};headers={'Origin':self.origin,'Content-Type':'application/json','Authorization':'Bearer '+reader['token'],'Accept':'application/json, text/event-stream','MCP-Protocol-Version':'2025-11-25'}
   connection=http.client.HTTPConnection('127.0.0.1',self.port,timeout=20)
   try:
    connection.request('POST','/mcp',json.dumps(payload),headers);response=connection.getresponse();data=response.read(16777217);self.assertEqual(response.status,200);outer_request_id=response.getheader('X-Request-Id');self.assertRegex(outer_request_id or '',r'^[a-f0-9-]{36}$');reply=json.loads(data)
   finally:connection.close()
   if reader['token'] in json.dumps(reply):self.fail('Fixture credential appeared in actual MCP output.')
   self.assertEqual(reply['id'],ordinal);self.assertFalse(reply['result']['isError']);report=reply['result']['structuredContent'];self.assertEqual(report['format'],'local-ocpp201-report@1');self.assertEqual(report['run']['id'],run['id']);self.assertEqual(report['frames']['availability'],'Available');self.assertEqual(report['frames']['expectedCount'],report['frames']['returnedCount']);self.assertEqual(report['run']['result']['current']['gate'],'Passed');self.assertEqual(report['run']['result']['source']['integrity'],'Verified');self.assertTrue(report['run']['result']['provenance']['wholeInventoryVerified'])
   rows=json.loads(self.lab.sql(audit_query));self.assertEqual(len(rows),ordinal);row=rows[-1];self.assertRegex(row['requestId'],r'^[a-f0-9-]{36}$');self.assertEqual({k:v for k,v in row.items() if k!='requestId'},{'workspaceId':self.workspace,'environmentId':'local','principal':metadata['principal'],'action':'run201.report.exported','resourceId':run['id']});observations.append({'ordinal':ordinal,'outerMcpRequestId':outer_request_id,'committedInnerApiAudit':row,'framesAvailability':report['frames']['availability'],'sourceIntegrity':report['run']['result']['source']['integrity']})
  self.assertEqual(len({v['committedInnerApiAudit']['requestId'] for v in observations}),2);self.assertEqual(len({v['outerMcpRequestId'] for v in observations}),2)
  (OUTPUT/'mcp-audit-focus.json').write_text(json.dumps({'format':'local-ocpp201-real-mcp-audit-evidence@1','status':'Passed','method':'test_12_real_read_export_only_mcp_report_commits_two_current_audits','apiSha256':self.pins[str(NEW_API.relative_to(ROOT))],'workspaceId':self.workspace,'environmentId':'local','runId':run['id'],'credentialMetadata':metadata,'discoveredTools':sorted(names),'observations':observations,'requestIdRelationship':'Each outer MCP call is correlated by its unique sequential before/after audit count. The MCP wrapper does not expose the inner API response header. Inner audit IDs and outer response IDs are observed separately; there is no propagated-ID equality claim.','whole11ParityOnThisBinary':'Not run','externalPhysicalHosted':'Not run'},indent=2)+'\n')
if __name__=='__main__':unittest.main(verbosity=2)
