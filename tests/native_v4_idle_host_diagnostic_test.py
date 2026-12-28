"""Explicit genuine native Main/real-MFA idle device and retained journal integration.

All device resources, startup, idle finish and journal reads use actual Main HTTP.
It reuses the qualified cloned-service adapters; no normal identity/DB is touched.
"""
from pathlib import Path
import hashlib,importlib.util,json,os,re,shutil,signal,socket,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
FIXTURE=ROOT/'tests/fixtures/native_v4_idle_diagnostic'
ARTIFACT=json.loads((FIXTURE/'artifact.json').read_text())
MAIN_SHA=ARTIFACT['binarySha256']
CONSUMER_SHA='53427ac24ba89a9272fb3c759d9d1ed0dd9539a6d12a533a0497bc1488fbc1d4'
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value
def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def need(value,code):
 if not value:raise RuntimeError(code)
@unittest.skipUnless(os.environ.get('EVLAB_NATIVE_V4_DEVICE_IDLE_IAM')=='root-slot-approved','Explicit central owned real-IAM idle device checkpoint required')
class NativeV4MainIdleHostDiagnosticIAM(unittest.TestCase):
 def test_native_v4_genuine_idle_host_diagnostic(self):
  sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')]
  need(ARTIFACT['status']=='RootReviewedCompiledNativeV4'and MAIN_SHA!='PENDING','ROOT_REVIEWED_V4_ARTIFACT_REQUIRED')
  for name,key in [('binary','binarySha256'),('buildMetadata','buildMetadataSha256'),('sourceManifest','sourceManifestSha256')]:
   p=ROOT/ARTIFACT[name];need(p.resolve()==p and p.is_file()and not p.is_symlink()and p.is_relative_to(ROOT/'.local')and sha(p)==ARTIFACT[key],'EXACT_V4_ARTIFACT_REQUIRED')
  support=load('diagnostic_owned_main_support',ROOT/'tests/fixtures/native_v4_idle_diagnostic/support.py');res=support.resources;a=support.CONFIG
  need(os.environ.get('EVLAB_NATIVE_V4_DEVICE_IDLE_IAM')=='root-slot-approved','ATTACHED_CONSUMER_RELEASE_REQUIRED')
  need(sha(support.BINARY)==MAIN_SHA and json.loads(support.BINARY.with_suffix('.build.json').read_text())['binary_sha256']==MAIN_SHA,'EXACT_NATIVE_MAIN_REQUIRED')
  need(sha(ROOT/'tests/fixtures/native_v4_idle_diagnostic/consumer.py')==CONSUMER_SHA,'EXACT_ATTACHED_CONSUMER_REQUIRED');need(shutil.disk_usage(ROOT).free>=1024**3,'DISK_FLOOR_REQUIRED')
  for section in ['externalTools','pgTools']:
   for row in a[section].values():need(sha(row['path'])==row['sha256'],'EXACT_OWNED_TOOL_REQUIRED')
  source405=ROOT/ARTIFACT['sourceManifest'];actual_source=json.loads(source405.read_text());need(len(actual_source['sourcePins'])==405 and actual_source['actualBundleInputs']==349 and actual_source['migrationCount']==52,'EXACT_CURRENT405_SOURCE_349_AND52_REQUIRED');need(all(sha(ROOT/p)==h for p,h in actual_source['sourcePins'].items()),'CURRENT_COMPILED_SOURCE405_CHANGED');need(all(actual_source['sourcePins'].get(p)==h for p,h in ARTIFACT['diagnosticSourcePins'].items()),'EXACT_FOUR_DIAGNOSTIC_SOURCES_REQUIRED')
  paths=[Path(__file__).resolve(),ROOT/'tests/identity_integration.py',ROOT/'scripts/identity.py',ROOT/'scripts/local_db.py',ROOT/'scripts/local_config.py',ROOT/'infra/identity/compose.yaml',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py',source405,support.BINARY,support.BINARY.with_suffix('.build.json'),source405.parent/'source-closure.meta.json']
  paths += [ROOT/p for p in actual_source['sourcePins']]+sorted((ROOT/'tests/fixtures/native_v4_idle_diagnostic').glob('*.py'))+sorted((ROOT/'tests/fixtures/native_v4_idle_diagnostic').glob('*.json'))
  pins={str(p.relative_to(ROOT)):sha(p)for p in paths if p.is_file()};names=json.loads((ROOT/'.local/dev046-entry-prepared-native-compile/review-v3.json').read_text())['protectedPaths'];protected={p:sha(ROOT/p)for p in names};need(len(protected)==164,'EXACT_CURRENT_PROTECTED164_REQUIRED')
  base=ROOT/'.local/native-v4-idle-host-diagnostic';base.mkdir(exist_ok=True);out=base/('round-'+uuid.uuid4().hex[:12]);out.mkdir(mode=0o700)
  safe_log=load('closed_owned_startup_log',ROOT/'tests/fixtures/native_v4_idle_diagnostic/safe_log.py')
  started=time.monotonic();deadline=started+600;stage='ReadOnlyEndpointPreflight';cases=[];observations=[];cleanup={};failure=None;feature_result=None;startup_diagnostics={'kind':'NoLog','markers':[]};db=identity=main=None;private_files=[];old_alarm=signal.getsignal(signal.SIGALRM)
  def save(name,value):support.private(out/name,value)
  def progress():
   path=out/'progress.json';path.write_text(json.dumps({'stage':stage,'completedCheckpoints':len(cases),'seconds':round(time.monotonic()-started,3)}));path.chmod(0o600)
  def live(reserve=0):need(time.monotonic()+reserve<deadline and shutil.disk_usage(ROOT).free>=1024**3,'OWNED_BODY_CLOCK_OR_DISK_BOUND')
  def checkpoint(name):cases.append(name);progress()
  def alarm(_s,_f):raise TimeoutError('OWNED_DEVICE_IDLE_IAM_600S_BOUND')
  try:
   signal.signal(signal.SIGALRM,alarm);signal.alarm(600);progress()
   endpoint=a['dockerHost'];need(endpoint=='unix://'+str(Path.home()/'.kiri/run/docker.sock'),'EXACT_KIRI_ENDPOINT_REQUIRED');docker=a['externalTools']['docker']['path'];env={'PATH':str(Path(docker).parent)+':/usr/bin:/bin','HOME':str(Path.home()),'DOCKER_HOST':endpoint}
   info=subprocess.run([docker,'info','--format','{{json .ServerVersion}}'],env=env,capture_output=True,text=True,timeout=15);need(info.returncode==0,'OWNED_KIRI_ENDPOINT_UNAVAILABLE')
   for image,digest in a['images'].items():
    value=subprocess.run([docker,'image','inspect','--format','{{.Id}}',image],env=env,capture_output=True,text=True,timeout=15);need(value.returncode==0 and value.stdout.strip()==digest,'EXACT_CACHED_IDENTITY_IMAGE_REQUIRED')
   save('endpoint-readonly.json',{'dockerHost':endpoint,'serverVersion':json.loads(info.stdout),'cachedImages':a['images'],'normalEndpointSwitched':False});checkpoint('ExactKiriEndpointAndCachedImagesReadOnly')
   stage='OwnedPG52AndIdentity';progress();db=support.Database(out,a,live);db.initialize();identity=support.Identity(out,a,live,db.port);identity.start();checkpoint('OwnedDurablePG52AndClonedIdentity')
   stage='ActualNativeMainAndMFA';progress();main=support.Main(out,db,identity,live,MAIN_SHA);main.start();save('owned-resources.json',{'databasePort':db.port,'dataDirectory':str(db.data),'socketDirectory':str(db.socket),'identityPort':identity.port,'mailPort':identity.mail,'project':identity.project,'mainPort':main.port,'mainPid':main.process.pid})
   login=load('sdk_actual_keycloak_login',ROOT/'tests/identity_integration.py');login.identity_setup=identity.module;login.CALLBACK_URL=identity.origin+'/auth/callback';login.BROWSER_ORIGIN=identity.origin
   cls=type('OwnedActualSDKHuman',(object,),{'users':[],'realm':'/admin/realms/ev-charging-lab','issuer':identity.module.BASE+'/realms/ev-charging-lab','admin':identity.module.admin_token(),'fixture':classmethod(login.IdentityTests.fixture.__func__),'login':classmethod(login.IdentityTests.login.__func__),'otp':staticmethod(login.IdentityTests.otp)})
   human=cls.fixture();viewer_human=cls.fixture();token=cls.login(human,'2')['access_token'];viewer_token=cls.login(viewer_human,'2')['access_token'];status,session=main.call('GET','/api/auth/session',token);observations.append({'purpose':'ActualHumanMFA','status':status});need(status==200 and session.get('mode')=='keycloak'and session.get('acr')=='2','ACTUAL_NATIVE_MFA_SESSION_REQUIRED');status,catalog=main.call('GET','/v1/catalog',token);observations.append({'purpose':'Current117Catalog','status':status});need(status==200 and catalog.get('revision')=='local-v1.30'and len(catalog.get('operations',[]))==117,'CURRENT117_CATALOG_REQUIRED');checkpoint('ActualNativeMainMFAAnd117Catalog')
   stage='GenuineIdleDeviceAndJournal';progress();live(120);token_path=out/'human-bearer';viewer_path=out/'viewer-bearer';descriptor=out/'idle-fixture.json';res.private(token_path,token);private_files.append(token_path);res.private(viewer_path,viewer_token);private_files.append(viewer_path);support.private(descriptor,{'format':'evlab-owned-native-v4-idle-iam@1','apiOrigin':main.origin,'apiBinaryPath':str(support.BINARY),'apiBinarySha256':MAIN_SHA,'dataDirectory':str(db.data),'databasePort':db.port,'psqlPath':a['pgTools']['psql']['path'],'viewerEmail':viewer_human['username'],'viewerTokenPath':str(viewer_path),'deadlineMonotonic':deadline,'humanTokenPath':str(token_path)});private_files.append(descriptor)
   os.environ['EVLAB_NATIVE_V4_DEVICE_IDLE']='root-slot-approved'
   sdk=load('genuine_idle_actual_consumer',ROOT/'tests/fixtures/native_v4_idle_diagnostic/consumer.py');feature_result=sdk.run_attached(descriptor);need(type(feature_result)is dict and feature_result.get('status')=='Passed','ATTACHED_GENUINE_IDLE_FAILED');checkpoint('GenuineHTTPDeviceReadyIdleFinishJournalAndViewerManual');stage='Complete'
  except BaseException as error:
   failure={'class':type(error).__name__,'code':str(error)if type(error)is RuntimeError and re.fullmatch('[A-Z0-9_]{1,100}',str(error))else'OWNED_DEVICE_IDLE_IAM_FAILED'}
  finally:
   signal.alarm(0);signal.signal(signal.SIGALRM,old_alarm)
   for name,obj in [('main',main),('identity',identity),('database',db)]:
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
   for port in ([]if db is None else[db.port])+([]if identity is None else[identity.port,identity.mail])+([]if main is None else[main.port]):
    with socket.socket()as probe:probe.settimeout(.3);independent['portsAbsent']&=probe.connect_ex(('127.0.0.1',port))!=0
   if main and main.process:
    try:os.killpg(main.process.pid,0);independent['mainGroupGone']=False
    except ProcessLookupError:pass
    except PermissionError:independent['mainGroupGone']=False
   if identity:
    for kind,args in [('containers',['ps','-aq']),('volumes',['volume','ls','-q']),('networks',['network','ls','-q'])]:
     v=subprocess.run([a['externalTools']['docker']['path'],*args,'--filter','label=com.docker.compose.project='+identity.project],capture_output=True,text=True,timeout=15);independent['identityLabelCounts'][kind]=len(v.stdout.splitlines())if v.returncode==0 else-1
   clean=all('failed'not in value for value in cleanup.values()if type(value)is dict)and all(independent[k]for k in ['portsAbsent','mainGroupGone','databaseDataAbsent','socketAbsent'])and all(v==0 for v in independent['identityLabelCounts'].values())
   startup_diagnostics=safe_log.read(out/'main-private.log')
   diagnostics_valid=(startup_diagnostics['kind']=='ClosedMarkers' or main is None and startup_diagnostics['kind']=='NoLog')and startup_diagnostics.get('invalidMarkers',0)==0
   partial_feature=None;consumer_report=out/'genuine-idle-consumer-report.json'
   if consumer_report.is_file()and not consumer_report.is_symlink()and consumer_report.stat().st_mode&0o777==0o600 and consumer_report.stat().st_size<=1048576:
    try:partial_feature=json.loads(consumer_report.read_text())
    except(ValueError,OSError):pass
   functional_observed=safe_log.functional_observations(partial_feature)
   removal=[]
   if clean:
    for path in private_files:
     need(path.is_file()and not path.is_symlink()and path.stat().st_uid==os.getuid()and path.stat().st_mode&0o777==0o600,'OWN_PRIVATE0600_FILE_REQUIRED');removal.append({'name':path.name,'sha256':sha(path),'mode':'0600'});path.unlink()
   unchanged=all(sha(ROOT/path)==value for path,value in pins.items());normal_unchanged=all(sha(ROOT/path)==value for path,value in protected.items());functional_outcome=safe_log.functional_outcome(feature_result,partial_feature);workflow_passed=functional_outcome=='Passed';passed=failure is None and clean and unchanged and normal_unchanged and diagnostics_valid and workflow_passed and stage=='Complete'
   report={'format':'native-v4-startup-diagnostic-idle-journal@1','passed':passed,'functionalOutcome':functional_outcome,'diagnosticCollection':'Collected'if startup_diagnostics['kind']=='ClosedMarkers'and diagnostics_valid else'NotRun'if startup_diagnostics['kind']=='NoLog'else'Unavailable','diagnosticMarkerCount':len(startup_diagnostics['markers']),'actualFunctionalWitnesses':functional_observed,'stage':stage,'failure':failure,'seconds':round(time.monotonic()-started,3),'cases':cases,'httpObservations':observations,'featureResult':feature_result,'startupDiagnostics':startup_diagnostics,'sourcePins':pins,'sourceInputsUnchanged':unchanged,'protected164Unchanged':normal_unchanged,'binarySha256':sha(support.BINARY),'cleanup':cleanup,'independentCleanup':independent,'privateInputRemoval':removal,'privateInputFilesAbsent':all(not p.exists()for p in private_files),'notRun':['AnyControlDispatch','NativeDeviceCommandTiming','RealIAMDeviceSourceWriter','NormalIdentityOrDatabaseModification']};save('report.json',report)
   print('Owned genuine idle/IAM receipt: '+str((out/'report.json').relative_to(ROOT)))
  self.assertTrue(passed,'OWNED_DEVICE_IDLE_IAM_CHECKPOINT_FAILED')
if __name__=='__main__':unittest.main(verbosity=2)
