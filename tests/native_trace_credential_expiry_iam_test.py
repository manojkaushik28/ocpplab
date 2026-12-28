"""Explicit owned native post-COMMIT manual-credential expiry regression.

This purpose deliberately has no retained source author or device journal read.
It reuses the qualified cloned-service adapters; no normal identity/DB is touched.
"""
from pathlib import Path
import hashlib,importlib.util,json,os,re,shutil,signal,socket,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
FIXTURE=ROOT/'tests/fixtures/trace_credential_expiry_iam'
ARTIFACT=json.loads((FIXTURE/'artifact.json').read_text())
MAIN_SHA=ARTIFACT['binarySha256']
CONSUMER_SHA='092ae81e0b18ae93fafd1ef4d75285e3abe3d252638302507a56d016596c4da9'
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value
def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def need(value,code):
 if not value:raise RuntimeError(code)
@unittest.skipUnless(os.environ.get('EVLAB_TRACE_CREDENTIAL_EXPIRY_IAM')=='root-slot-approved','Explicit central owned native expiry-tail checkpoint required')
class TraceCredentialExpiryIAM(unittest.TestCase):
 def test_native_postcommit_manual_credential_expiry(self):
  sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')]
  need(ARTIFACT['status']=='RootReviewedFreshNativeArtifact'and MAIN_SHA!='PENDING','FRESH_FIXED_NATIVE_ARTIFACT_NOT_RELEASED')
  binary=ROOT/ARTIFACT['binary'];meta=ROOT/ARTIFACT['buildMetadata'];source=ROOT/ARTIFACT['sourceManifest'];need(sha(binary)==MAIN_SHA and sha(meta)==ARTIFACT['buildMetadataSha256']and sha(source)==ARTIFACT['sourceManifestSha256'],'EXACT_FIXED_NATIVE_ARTIFACT_REQUIRED')
  manifest=json.loads(source.read_text());need(manifest['migrationCount']==52 and manifest['actualBundleInputs']==348 and len(manifest['sourcePins'])==404,'EXACT_FIXED_NATIVE_SOURCE_MANIFEST_REQUIRED');need(manifest['sourcePins']['apps/api/offline_trace/authority.ts']==ARTIFACT['authoritySha256']and all(sha(ROOT/p)==h for p,h in manifest['sourcePins'].items()),'FIXED_NATIVE_CURRENT_SOURCE_REQUIRED')
  support=load('expiry_owned_main_support',FIXTURE/'support.py');res=support.resources;a=support.CONFIG
  need(os.environ.get('EVLAB_TRACE_CREDENTIAL_EXPIRY_CONSUMER')=='root-slot-approved','ATTACHED_CONSUMER_RELEASE_REQUIRED')
  need(sha(support.BINARY)==MAIN_SHA and json.loads(support.BINARY.with_suffix('.build.json').read_text())['binary_sha256']==MAIN_SHA,'EXACT_NATIVE_MAIN_REQUIRED')
  need(sha(FIXTURE/'consumer.py')==CONSUMER_SHA,'EXACT_ATTACHED_CONSUMER_REQUIRED');need(shutil.disk_usage(ROOT).free>=1024**3,'DISK_FLOOR_REQUIRED')
  for section in ['externalTools','pgTools']:
   for row in a[section].values():need(sha(row['path'])==row['sha256'],'EXACT_OWNED_TOOL_REQUIRED')
  paths=[Path(__file__).resolve(),ROOT/'tests/identity_integration.py',ROOT/'scripts/identity.py',ROOT/'scripts/local_db.py',ROOT/'scripts/local_config.py',ROOT/'infra/identity/compose.yaml',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py',binary,meta,source]+[ROOT/p for p in manifest['sourcePins']]
  paths+=list(FIXTURE.glob('*'))+list((ROOT/'tests/fixtures/native_journal_iam_http').glob('*.py'))+list((ROOT/'tests/fixtures/native_journal_iam_http').glob('*.json'))+list((ROOT/'tests/fixtures/validated_trace_sdk_iam').glob('*.py'))+list((ROOT/'tests/fixtures/validated_trace_sdk_iam').glob('*.json'))+list((ROOT/'tests/fixtures/preupgrade_trace_credential').glob('*.py'))
  pins={str(p.relative_to(ROOT)):sha(p)for p in paths if p.is_file()};names=json.loads((ROOT/'.local/dev046-entry-prepared-native-compile/review-v3.json').read_text())['protectedPaths'];protected={p:sha(ROOT/p)for p in names};need(len(protected)==164,'EXACT_CURRENT_PROTECTED164_REQUIRED')
  base=support.BASE;base.mkdir(exist_ok=True);out=base/('round-'+uuid.uuid4().hex[:12]);out.mkdir(mode=0o700)
  started=time.monotonic();deadline=started+600;stage='ReadOnlyEndpointPreflight';cases=[];observations=[];cleanup={};failure=None;sdk_result=None;db=identity=main=proxy=None;private_files=[];old_alarm=signal.getsignal(signal.SIGALRM)
  def save(name,value):support.private(out/name,value)
  def progress():
   path=out/'progress.json';path.write_text(json.dumps({'stage':stage,'completedCheckpoints':len(cases),'seconds':round(time.monotonic()-started,3)}));path.chmod(0o600)
  def live(reserve=0):need(time.monotonic()+reserve<deadline and shutil.disk_usage(ROOT).free>=1024**3,'OWNED_BODY_CLOCK_OR_DISK_BOUND')
  def checkpoint(name):cases.append(name);progress()
  def alarm(_s,_f):raise TimeoutError('OWNED_TRACE_EXPIRY_IAM_600S_BOUND')
  try:
   signal.signal(signal.SIGALRM,alarm);signal.alarm(600);progress()
   endpoint=a['dockerHost'];need(endpoint=='unix://'+str(Path.home()/'.kiri/run/docker.sock'),'EXACT_KIRI_ENDPOINT_REQUIRED');docker=a['externalTools']['docker']['path'];env={'PATH':str(Path(docker).parent)+':/usr/bin:/bin','HOME':str(Path.home()),'DOCKER_HOST':endpoint}
   info=subprocess.run([docker,'info','--format','{{json .ServerVersion}}'],env=env,capture_output=True,text=True,timeout=15);need(info.returncode==0,'OWNED_KIRI_ENDPOINT_UNAVAILABLE')
   for image,digest in a['images'].items():
    value=subprocess.run([docker,'image','inspect','--format','{{.Id}}',image],env=env,capture_output=True,text=True,timeout=15);need(value.returncode==0 and value.stdout.strip()==digest,'EXACT_CACHED_IDENTITY_IMAGE_REQUIRED')
   save('endpoint-readonly.json',{'dockerHost':endpoint,'serverVersion':json.loads(info.stdout),'cachedImages':a['images'],'normalEndpointSwitched':False});checkpoint('ExactKiriEndpointAndCachedImagesReadOnly')
   stage='OwnedPG52AndIdentity';progress();db=support.Database(out,a,live);db.initialize();identity=support.Identity(out,a,live,db.port);identity.start();checkpoint('OwnedDurablePG52AndClonedIdentity')
   stage='ActualNativeMainAndMFA';progress();proxy_module=load('owned_expiry_commit_proxy',FIXTURE/'pg_commit_proxy.py');proxy_port=res.free_port({db.port,identity.port,identity.mail,identity.callback});proxy=proxy_module.CommitReadyProxy(proxy_port,db.port,support.product_markers(),deadline);proxy.start();main=support.Main(out,db,identity,live,MAIN_SHA,proxy);main.start();save('owned-resources.json',{'databasePort':db.port,'dataDirectory':str(db.data),'socketDirectory':str(db.socket),'identityPort':identity.port,'mailPort':identity.mail,'project':identity.project,'mainPort':main.port,'mainPid':main.process.pid,'proxyPort':proxy.port})
   login=load('sdk_actual_keycloak_login',ROOT/'tests/identity_integration.py');login.identity_setup=identity.module;login.CALLBACK_URL=identity.origin+'/auth/callback';login.BROWSER_ORIGIN=identity.origin
   cls=type('OwnedActualSDKHuman',(object,),{'users':[],'realm':'/admin/realms/ev-charging-lab','issuer':identity.module.BASE+'/realms/ev-charging-lab','admin':identity.module.admin_token(),'fixture':classmethod(login.IdentityTests.fixture.__func__),'login':classmethod(login.IdentityTests.login.__func__),'otp':staticmethod(login.IdentityTests.otp)})
   human=cls.fixture();token=cls.login(human,'2')['access_token'];status,session=main.call('GET','/api/auth/session',token);observations.append({'purpose':'ActualHumanMFA','status':status});need(status==200 and session.get('mode')=='keycloak'and session.get('acr')=='2','ACTUAL_NATIVE_MFA_SESSION_REQUIRED');status,catalog=main.call('GET','/v1/catalog',token);observations.append({'purpose':'Current117Catalog','status':status});need(status==200 and catalog.get('revision')=='local-v1.30'and len(catalog.get('operations',[]))==117,'CURRENT117_CATALOG_REQUIRED');checkpoint('ActualNativeMainMFAAnd117Catalog')
   stage='AttachedPostCommitExpiry';progress();live(120);token_path=out/'human-bearer';res.private(token_path,token);private_files.append(token_path)
   descriptor={'format':'owned-native-trace-expiry-input@1','apiPort':main.port,'dataDirectory':str(db.data),'databasePort':db.port,'psqlPath':a['pgTools']['psql']['path'],'deadlineMonotonic':deadline,'humanTokenPath':str(token_path),'output':str(out)}
   consumer=load('actual_native_postcommit_expiry_consumer',FIXTURE/'consumer.py');sdk_result=consumer.run_attached(descriptor,proxy);need(type(sdk_result)is dict and sdk_result.get('status')=='Passed','ACTUAL_POSTCOMMIT_EXPIRY_FAILED');checkpoint('ActualNativePostCommitManualExpiry403');stage='Complete'
  except BaseException as error:
   failure={'class':type(error).__name__,'code':str(error)if type(error)is RuntimeError and re.fullmatch('[A-Z0-9_]{1,100}',str(error))else'OWNED_TRACE_EXPIRY_IAM_FAILED'}
  finally:
   signal.alarm(0);signal.signal(signal.SIGALRM,old_alarm)
   if proxy and proxy.held and not proxy.release.is_set():proxy.release.set()
   for name,obj in [('main',main),('proxy',proxy),('identity',identity),('database',db)]:
    if obj:
     try:
      if name=='database'and db.started:
       db.guard();v=subprocess.run([db.tool('pg_ctl'),'-D',str(db.data),'status'],capture_output=True,timeout=10)
       if v.returncode==0:
        db.db.verify_cluster();v=subprocess.run([db.tool('pg_ctl'),'-D',str(db.data),'-m','fast','-w','stop'],capture_output=True,timeout=30);need(v.returncode==0,'OWN_PG_STOP_FAILED')
       v=subprocess.run([db.tool('pg_ctl'),'-D',str(db.data),'status'],capture_output=True,timeout=10);need(v.returncode==3 and not(db.data/'postmaster.pid').exists(),'OWN_PG_STATUS3_BEFORE_DELETE_REQUIRED');cleanup['pgStatusBeforeDelete']=3
      cleanup[name]=obj.close()
     except BaseException as error:cleanup[name]={'failed':type(error).__name__}
   independent={'portsAbsent':True,'identityLabelCounts':{},'mainGroupGone':True,'databaseDataAbsent':db is None or not db.data.exists(),'socketAbsent':db is None or not db.socket.exists()}
   for port in ([]if db is None else[db.port])+([]if identity is None else[identity.port,identity.mail])+([]if main is None else[main.port])+([]if proxy is None else[proxy.port]):
    with socket.socket()as probe:probe.settimeout(.3);independent['portsAbsent']&=probe.connect_ex(('127.0.0.1',port))!=0
   if main and main.process:
    try:os.killpg(main.process.pid,0);independent['mainGroupGone']=False
    except ProcessLookupError:pass
    except PermissionError:independent['mainGroupGone']=False
   if identity:
    for kind,args in [('containers',['ps','-aq']),('volumes',['volume','ls','-q']),('networks',['network','ls','-q'])]:
     v=subprocess.run([a['externalTools']['docker']['path'],*args,'--filter','label=com.docker.compose.project='+identity.project],capture_output=True,text=True,timeout=15);independent['identityLabelCounts'][kind]=len(v.stdout.splitlines())if v.returncode==0 else-1
   clean=all('failed'not in value for value in cleanup.values()if type(value)is dict)and all(independent[k]for k in ['portsAbsent','mainGroupGone','databaseDataAbsent','socketAbsent'])and all(v==0 for v in independent['identityLabelCounts'].values())
   removal=[]
   if clean:
    for path in private_files:
     need(path.is_file()and not path.is_symlink()and path.stat().st_uid==os.getuid()and path.stat().st_mode&0o777==0o600,'OWN_PRIVATE0600_FILE_REQUIRED');removal.append({'name':path.name,'sha256':sha(path),'mode':'0600'});path.unlink()
   unchanged=all(sha(ROOT/path)==value for path,value in pins.items());normal_unchanged=all(sha(ROOT/path)==value for path,value in protected.items());passed=failure is None and clean and unchanged and normal_unchanged and stage=='Complete'
   report={'format':'native-trace-postcommit-credential-expiry@1','passed':passed,'stage':stage,'failure':failure,'seconds':round(time.monotonic()-started,3),'cases':cases,'httpObservations':observations,'expiryResult':sdk_result,'sourcePins':pins,'sourceInputsUnchanged':unchanged,'protected164Unchanged':normal_unchanged,'binarySha256':sha(support.BINARY),'cleanup':cleanup,'independentCleanup':independent,'privateInputRemoval':removal,'privateInputFilesAbsent':all(not p.exists()for p in private_files),'notRun':['AllOtherIAMLifecyclePaths','NativeDeviceCommandTiming','NaturalDatabaseRowLockTail','NormalIdentityOrDatabaseModification']};save('report.json',report)
   print('Owned post-COMMIT expiry receipt: '+str((out/'report.json').relative_to(ROOT)))
  self.assertTrue(passed,'OWNED_TRACE_EXPIRY_IAM_CHECKPOINT_FAILED')
if __name__=='__main__':unittest.main(verbosity=2)
