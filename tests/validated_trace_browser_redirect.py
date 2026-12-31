"""Explicit owned Chrome/native117/fresh52 opt-in payload workflow.

Preparation does not start a service. Actual execution needs Root's frozen site
and separate release. Normal API, profiles, database and dist are never changed.
"""
from pathlib import Path
import argparse,contextlib,errno,hashlib,http.client,importlib.util,json,os,re,selectors,shutil,signal,socket,subprocess,sys,tempfile,time,types
ROOT=Path(__file__).resolve().parents[1]
CHROME=Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
BINARY=ROOT/'.local/validated-trace-main-v2/control-api'
BINARY_SHA='1ec66b6c0a8cae2cef1748f3656b663b0e8ff4b58706ca0e15cbb2750edba293'
METADATA_SHA='fb62652fc7c3d3d4f6d705d7df58f07521e8b9e3aafa0cfa730e63b1cf73c20b'
SOURCE_SHA='de9ba91bb7b67cebfef08e5caf4dcdd40d71ece388ccfdadd96fd1f53c269785'
BLOCKED=frozenset(range(61000,64001))|{55439,8787,8792,18881,8025,61527}
SENTINELS=('VALIDATED_BROWSER_RAW_SECRET','VALIDATED_RAW_CONNECTION','VALIDATED_RAW_RPC')
EXPECTED_CASES=['DefaultLocalReviewNoRawRequest','FirstRawRedirectDeniedOriginalKeyRetained','ExplicitLocalConsentBaselineRawClearAndQuarantine','ActualSavedReportReopenSeparateSchemaAndEffects','KeyboardAckAndRevisionReviewPersistsBothLayers','Narrow375ReducedMotion','BrowserZoom200','ActualReviewedSafeDetailDownloadNoRaw','ActualCurrentExportRevoke403Clears','ActualDeletePhysicalBodiesAndOriginalKeyTombstone','BrowserStorageNoRaw']
sha=lambda path:hashlib.sha256(Path(path).read_bytes()).hexdigest()
def module(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value
def need(value,code):
 if not value:raise RuntimeError(code)
def permitted(port):return type(port)is int and ((49152<=port<=60999)or(64001<=port<=65535))and port not in BLOCKED
def safe_pick(pick,used):
 port=pick(set(used)|BLOCKED);need(permitted(port)and port not in used,'OWN_EXPLICIT_PORT_REQUIRED');used.add(port);return port
def preview_process_facade(popen,origin):
 need(re.fullmatch(r'http://127\.0\.0\.1:[0-9]{5}',origin)is not None and permitted(int(origin.rsplit(':',1)[1])),'OWN_PREVIEW_ORIGIN_REQUIRED')
 class Facade:
  def __getattr__(self,name):return getattr(subprocess,name)
  @staticmethod
  def Popen(command,*args,**kwargs):
   need(command==[str(BINARY)]and kwargs.get('start_new_session')is True and isinstance(kwargs.get('env'),dict),'EXACT_NATIVE_LAUNCH_REQUIRED')
   env=dict(kwargs['env']);need('LAB_PREVIEW_ORIGIN'not in env,'UNEXPECTED_PREVIEW_OVERRIDE');env['LAB_PREVIEW_ORIGIN']=origin;kwargs['env']=env;return popen(command,*args,**kwargs)
 return Facade()
def pure_preflight():
 calls=[];facade=preview_process_facade(lambda command,*a,**kw:calls.append((command,kw)), 'http://127.0.0.1:50001')
 facade.Popen([str(BINARY)],env={'LAB_MODE':'local'},start_new_session=True);need(len(calls)==1 and calls[0][1]['env']=={'LAB_MODE':'local','LAB_PREVIEW_ORIGIN':'http://127.0.0.1:50001'}and facade.STDOUT==subprocess.STDOUT,'PREVIEW_FACADE_FAILED')
 for command in [[str(ROOT/'.local/native/control-api')],['node']]:
  try:facade.Popen(command,env={},start_new_session=True)
  except RuntimeError:pass
  else:raise RuntimeError('FOREIGN_BINARY_NOT_REFUSED')
 used=set();received=[]
 def pick(blocked):received.append(blocked);return 50001+len(received)
 need(safe_pick(pick,used)==50002 and safe_pick(pick,used)==50003 and all(BLOCKED<=v for v in received),'SCOPED_ALLOCATOR_FAILED')
 for candidate in [1024,49151,61000,64000,65536,50002]:
  try:safe_pick(lambda excluded:candidate,used)
  except RuntimeError:pass
  else:raise RuntimeError('OUTSIDE_OR_DUPLICATE_PORT_NOT_REFUSED')
 # Execute the exact qualified start_api body with a recording Popen/request
 # and a constructor-only fake WorkspaceLab. No socket/DB/native process starts.
 owned=module('validated_browser_full_constructor_preflight',ROOT/'tests/fixtures/mounted_validated_trace/owned_lab.py')
 with tempfile.TemporaryDirectory(prefix='validated-browser-constructor-')as directory:
  folder=Path(directory);workspace=types.SimpleNamespace(DATABASE='controlled',free_port=lambda:50001);launches=[];http_calls=[]
  class Parent:
   def __init__(self):self.output=folder;self.port=workspace.free_port();self.db=types.SimpleNamespace(PORT=str(workspace.free_port()),DATA=folder/'pg');self.cookies={};self.log=None;self.process=None
   def guard(self):return None
  workspace.WorkspaceLab=Parent
  ports=types.SimpleNamespace(NORMAL_EXCLUDED_PORTS=BLOCKED,free_port=lambda used:next(v for v in [50002,50003]if v not in used))
  group=types.SimpleNamespace(finish_owned_group=lambda child:{'gone':True,'mainExited':True})
  def fake_module(name,filename):
   if Path(filename)==ROOT/'scripts/workspace_lab.py':return workspace
   if Path(filename)==ROOT/'tests/fixtures/native_journal_iam_http/resources.py':return ports
   if Path(filename)==ROOT/'tests/fixtures/offline_trace/qualification/owned-group-v2.py':return group
   raise RuntimeError('UNKNOWN_CONSTRUCTOR_IMPORT')
  def popen(command,*a,**kw):launches.append((command,kw));return types.SimpleNamespace(poll=lambda:None)
  def request(method,request_path,body=None,identity=None):http_calls.append((method,request_path));return 200,{'Set-Cookie':'controlled-fixture=value; Path=/'},{'ready':True}
  old_module,old_subprocess=owned.module,owned.subprocess
  try:
   owned.module=fake_module;subject=owned.create(ROOT,BINARY,lambda:None);subject.request=request
   owned.subprocess=types.SimpleNamespace(Popen=popen)
   try:subject.start_api()
   except AttributeError:pass
   else:raise RuntimeError('MISSING_FACADE_CONSTANT_NOT_REFUSED')
   need(not launches and not http_calls,'NO_POPEN_BEFORE_FULL_FACADE_REQUIRED');subject.log.close()
   owned.subprocess=preview_process_facade(popen,'http://127.0.0.1:50001');subject=owned.create(ROOT,BINARY,lambda:None);subject.request=request;subject.start_api();subject.log.close()
   need(len(launches)==1 and launches[0][1]['env']['LAB_PREVIEW_ORIGIN']=='http://127.0.0.1:50001'and launches[0][1]['start_new_session']is True and len(http_calls)==4 and set(subject.cookies)=={'admin','engineer','viewer'},'FULL_NATIVE_CONSTRUCTOR_FORWARDING_REQUIRED')
  finally:owned.module=old_module;owned.subprocess=old_subprocess
 env={k:v for k,v in os.environ.items()if k in {'PATH','HOME','TMPDIR','LANG','LC_ALL'}}
 result=subprocess.run(['node',str(ROOT/'tests/validated_trace_browser_redirect.mjs'),'--preflight'],cwd=ROOT,env=env,capture_output=True,text=True,timeout=15)
 need(result.returncode==0 and result.stderr=='','NODE_PREFLIGHT_FAILED');body=json.loads(result.stdout);need(body['status']=='Passed'and body['services']==0,'NODE_PREFLIGHT_RESULT_REQUIRED')
 print(json.dumps({'status':'Passed','pythonChecks':12,'node':body,'services':0,'socketBinds':0,'nativeExecution':False,'fullConstructorRecordingOnly':True}),flush=True)
def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--preflight-only',action='store_true');parser.add_argument('--site',type=Path);parser.add_argument('--site-sha');args=parser.parse_args()
 need(not sys.flags.optimize,'ASSERTIONS_ENABLED_REQUIRED')
 if args.preflight_only:pure_preflight();return
 need(os.environ.get('EVLAB_VALIDATED_TRACE_BROWSER_REDIRECT')=='root-slot-approved','EXPLICIT_BROWSER_RELEASE_REQUIRED')
 need(shutil.disk_usage(ROOT).free>=1024**3,'ONE_GIB_FLOOR_REQUIRED')
 need(args.site is not None and args.site_sha is not None and re.fullmatch('[a-f0-9]{64}',args.site_sha),'FROZEN_SITE_ARGUMENTS_REQUIRED')
 site=args.site.resolve();need(not args.site.is_symlink()and site.is_relative_to(ROOT/'.local')and site.is_dir()and sha(site/'site-manifest.json')==args.site_sha,'EXACT_OWNED_SITE_REQUIRED')
 need(CHROME.is_file()and not CHROME.is_symlink(),'INSTALLED_CHROME_REQUIRED')
 mounted=module('validated_browser_artifacts',ROOT/'tests/mounted_validated_trace_test.py');manifest=mounted.artifacts()
 need(mounted.BINARY==BINARY and sha(BINARY)==BINARY_SHA and sha(BINARY.with_suffix('.build.json'))==METADATA_SHA and sha(BINARY.parent/'source-pins.json')==SOURCE_SHA,'FROZEN_NATIVE117_REQUIRED')
 sys.path.insert(0,str(ROOT/'scripts'));from build_artifacts import verify_site
 verify_site(site);protection=module('validated_browser_protection',ROOT/'tests/offline_trace_pg_test.py');groups=module('validated_browser_groups',ROOT/'tests/fixtures/offline_trace/qualification/owned-group-v2.py');owned=module('validated_browser_lab',ROOT/'tests/fixtures/mounted_validated_trace/owned_lab.py');allocator=module('validated_browser_allocator',ROOT/'tests/fixtures/native_journal_iam_http/resources.py')
 protected=mounted.protected();need(len(protected)>=164,'PROTECTED164_REQUIRED');normal=protection.normal_ready();files=[Path(__file__).resolve(),ROOT/'tests/validated_trace_browser_redirect.mjs',ROOT/'tests/mounted_validated_trace_test.py',ROOT/'tests/fixtures/mounted_validated_trace/owned_lab.py',ROOT/'tests/fixtures/native_journal_iam_http/resources.py',ROOT/'tests/fixtures/offline_trace/qualification/owned-group-v2.py',ROOT/'scripts/dev.py',ROOT/'scripts/workspace_lab.py',ROOT/'scripts/local_db.py',*sorted((ROOT/'apps/console').glob('*trace*.ts'))];pins={str(p.relative_to(ROOT)):sha(p)for p in files};tools={'node':sha(Path(shutil.which('node')).resolve()),'chrome':sha(CHROME),'python':sha(Path(sys.executable).resolve())}
 started=time.monotonic();stage='OwnedSetup';lab=None;children=[];logs=[];failure=None;body_report=None;cleanup={};private=None;profile=None;origin=None;preview_port=None;debug_port=None;actions=[]
 def live():
  need(time.monotonic()-started<300,'BROWSER_ROUND_DEADLINE');need(shutil.disk_usage(ROOT).free>=1024**3,'ONE_GIB_FLOOR_REQUIRED');need(sha(BINARY)==BINARY_SHA,'FROZEN_NATIVE_BINARY_REQUIRED')
 def deadline(*_):raise TimeoutError('BROWSER_ROUND_DEADLINE')
 previous=signal.signal(signal.SIGALRM,deadline);signal.setitimer(signal.ITIMER_REAL,300)
 original_module=owned.module
 def scoped_module(name,path):
  value=original_module(name,path)
  if Path(path)==ROOT/'tests/fixtures/native_journal_iam_http/resources.py':
   original=value.free_port;value.free_port=lambda used:original(set(used)|BLOCKED)
  return value
 env={k:v for k,v in os.environ.items()if k in {'PATH','HOME','TMPDIR','LANG','LC_ALL'}};env.update(PYTHONDONTWRITEBYTECODE='1',PYTHONOPTIMIZE='0')
 def launch(command,name,**kwargs):
  log=(lab.output/(name+'.log')).open('x');os.chmod(log.name,0o600);logs.append(log);child=subprocess.Popen([str(v)for v in command],cwd=ROOT,env=env,start_new_session=True,stderr=log,**({'stdout':log}if 'stdout'not in kwargs else {}),**kwargs);children.append(child);return child
 def action(value):
  need(set(value)=={'id','action','recordId'}and type(value['id'])is int and value['action']in {'RevokeExport','RestoreExport','VerifyDeleted','VerifyRedirectPreServer'},'CLOSED_BROWSER_FIXTURE_ACTION_REQUIRED')
  if value['action']=='VerifyRedirectPreServer':
   result=lab.sql("SELECT (SELECT count(*) FROM evlab.offline_trace_imports)::text||'|'||(SELECT count(*) FROM evlab.offline_trace_import_payloads)::text||'|'||(SELECT count(*) FROM evlab.offline_trace_payload_contents)::text;");need(result=='0|0|0','INTERCEPTED_REDIRECT_MUST_NOT_REACH_STORAGE');return{'imports':0,'envelopeBodies':0,'projectionBodies':0}
  if value['action']in {'RevokeExport','RestoreExport'}:
   active='true'if value['action']=='RestoreExport'else'false';result=lab.sql("UPDATE evlab.export_grants SET active="+active+" WHERE workspace_id='pilot' AND environment_id='local' AND identity='engineer' RETURNING active;");need(result==('t'if active=='true'else'f'),'OWN_EXPORT_UPDATE_REQUIRED');return{'changed':True}
  identifier=value['recordId'];need(isinstance(identifier,str)and re.fullmatch('[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}',identifier),'OWN_RESOURCE_ID_REQUIRED')
  result=lab.sql("SELECT (deleted_at IS NOT NULL)::text||'|'||(SELECT count(*) FROM evlab.offline_trace_import_payloads p WHERE p.id=m.id)::text||'|'||(SELECT count(*) FROM evlab.offline_trace_payload_contents p WHERE p.id=m.id)::text FROM evlab.offline_trace_imports m WHERE workspace_id='pilot' AND environment_id='local' AND id='"+identifier+"';");need(result=='true|0|0','DELETED_BOTH_CONTENT_FAMILIES_REQUIRED');return{'tombstone':True,'envelopeBodies':0,'projectionBodies':0}
 try:
  owned.module=scoped_module
  try:lab=owned.create(ROOT,BINARY,live)
  finally:owned.module=original_module
  used={int(lab.db.PORT),lab.port};need(all(permitted(v)for v in used),'OWN_LAB_PORTS_REQUIRED');preview_port=safe_pick(allocator.free_port,used);debug_port=safe_pick(allocator.free_port,used);origin=f'http://127.0.0.1:{preview_port}';profile=lab.output/'validated-chrome-profile';profile.mkdir(mode=0o700)
  previous_subprocess=owned.subprocess;owned.subprocess=preview_process_facade(subprocess.Popen,origin)
  try:
   with(lab.output/'browser-setup.log').open('x')as setup,contextlib.redirect_stdout(setup):lab.initialize()
  finally:owned.subprocess=previous_subprocess
  need(lab.sql('SELECT count(*) FROM evlab.schema_migrations;')=='52','FRESH52_REQUIRED');status,_,catalog=lab.request('GET','/v1/catalog');need(status==200 and catalog['revision']=='local-v1.30'and len(catalog['operations'])==117,'CATALOG117_REQUIRED')
  status,_,environment=lab.request('GET','/v1/workspaces/pilot/environments/local',headers={'X-EVLab-API-Revision':'local-v1.30'});need(status==200 and environment.get('workspaceId')=='pilot'and environment.get('environmentId')=='local'and environment.get('role')=='Operator'and environment.get('supportsTracePayloadValidation')is True and environment.get('mode')=='local','EXACT_NAMESPACE_PAYLOAD_FLAG_REQUIRED')
  program="import sys;sys.path.insert(0,'scripts');import dev;from pathlib import Path;dev.DIST=Path(sys.argv[1]);sys.argv=['scripts/dev.py','--no-build','--port',sys.argv[2],'--api-port',sys.argv[3]];dev.main()"
  preview=launch([sys.executable,'-c',program,site,preview_port,lab.port],'validated-preview')
  for _ in range(100):
   live();need(preview.poll()is None,'OWN_PREVIEW_EXITED');connection=http.client.HTTPConnection('127.0.0.1',preview_port,timeout=.3)
   try:
    connection.request('GET','/api/status');response=connection.getresponse();data=json.loads(response.read())
    if response.status==200 and data.get('controlApi')=='available':break
   except(OSError,ValueError,http.client.HTTPException):pass
   finally:connection.close()
   time.sleep(.1)
  else:raise RuntimeError('OWN_PREVIEW_UNAVAILABLE')
  launch([CHROME,'--headless=new',f'--remote-debugging-port={debug_port}','--remote-debugging-address=127.0.0.1',f'--user-data-dir={profile}','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--disable-extensions','--metrics-recording-only','--window-size=1280,900','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','about:blank'],'validated-chrome')
  private=lab.output/'validated-browser-input.json';fd=os.open(private,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
  with os.fdopen(fd,'w')as f:json.dump({'format':'validated-trace-browser-input@1','origin':origin,'previewPort':preview_port,'debugPort':debug_port,'output':str(lab.output),'entry':origin+'/dev-login','workspace':origin+'/w/pilot/e/local/trace-replay'},f)
  stage='BrowserBody';node=launch([Path(shutil.which('node')).resolve(),ROOT/'tests/validated_trace_browser_redirect.mjs',private],'validated-browser-node',stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1);selector=selectors.DefaultSelector();selector.register(node.stdout,selectors.EVENT_READ);limit=time.monotonic()+180
  while node.poll()is None:
   live();need(time.monotonic()<limit,'BROWSER_CHILD_DEADLINE')
   for item,_ in selector.select(timeout=.2):
    line=item.fileobj.readline()
    if line:
     command=json.loads(line);result=action(command);actions.append({'action':command['action'],'passed':True});node.stdin.write(json.dumps({'id':command['id'],'value':result})+'\n');node.stdin.flush()
  selector.close();code=node.wait(timeout=3);report_path=lab.output/'validated-browser-redirect-report.json'
  if report_path.is_file():body_report=json.loads(report_path.read_text())
  need(code==0 and body_report and body_report['status']=='Passed','BROWSER_BODY_FAILED');need([v['case']for v in body_report['checks']]==EXPECTED_CASES and all(v.get('passed')is True for v in body_report['checks']if v['case']!='BrowserZoom200')and next(v for v in body_report['checks']if v['case']=='BrowserZoom200')['status']=='NotRun','EXACT_BROWSER_CHECKPOINTS_REQUIRED');need((lab.output/'validated-browser-node.log').stat().st_size==0,'NODE_STDERR_REQUIRED_EMPTY');stage='Completed'
 except BaseException as error:failure={'stage':stage,'code':type(error).__name__}
 finally:
  signal.setitimer(signal.ITIMER_REAL,90)
  results=[]
  for child in reversed(children):results.append(groups.finish_owned_group(child))
  if lab:
   try:
    lab.close();results+=list(lab.group_results.values());status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True,timeout=10).returncode;cleanup['pgStatusBeforeDelete']=status
    if status==3 and not(lab.db.DATA/'postmaster.pid').exists()and not lab.db.DATA.is_symlink()and lab.db.DATA.resolve().is_relative_to(lab.output.resolve())and lab.db.DATA.exists():shutil.rmtree(lab.db.DATA)
    cleanup['dataRemoved']=not lab.db.DATA.exists();cleanup['socketRemoved']=not lab.socket.exists()
   except BaseException as error:cleanup['failureClass']=type(error).__name__
   cleanup['groupsGone']=all(r['gone']and r['mainExited']for r in results);cleanup['groups']=results
   for name,port in [('pg',int(lab.db.PORT)),('api',lab.port),('preview',preview_port),('debug',debug_port)]:
    if port is None:cleanup[name+'PortClosed']=True;continue
    with socket.socket()as sock:sock.settimeout(.3);cleanup[name+'PortClosed']=sock.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED
   clean=cleanup.get('pgStatusBeforeDelete')==3 and all(cleanup.get(k)is True for k in ['groupsGone','dataRemoved','socketRemoved','pgPortClosed','apiPortClosed','previewPortClosed','debugPortClosed'])
   if clean and profile and profile.is_dir()and not profile.is_symlink():shutil.rmtree(profile)
   if clean and private and private.is_file()and not private.is_symlink():private.unlink()
   cleanup['profileRemoved']=profile is None or not profile.exists();cleanup['privateInputRemoved']=private is None or not private.exists()
   for log in logs:log.close()
   log_raw=any(any(v.encode()in path.read_bytes()for v in SENTINELS)for path in lab.output.glob('*.log')if path.is_file())
   sources=all((ROOT/name).is_file()and sha(ROOT/name)==digest for name,digest in pins.items());api_sources=all((ROOT/name).is_file()and sha(ROOT/name)==digest for name,digest in manifest['sourcePins'].items());protected_same=protected==mounted.protected();normal_after=protection.normal_ready();verify_site(site)
   tools_same=tools=={'node':sha(Path(shutil.which('node')).resolve()),'chrome':sha(CHROME),'python':sha(Path(sys.executable).resolve())}
   artifacts_same=sha(BINARY)==BINARY_SHA and sha(BINARY.with_suffix('.build.json'))==METADATA_SHA and sha(BINARY.parent/'source-pins.json')==SOURCE_SHA
   okay=failure is None and stage=='Completed'and clean and cleanup['profileRemoved']and cleanup['privateInputRemoved']and not log_raw and sources and api_sources and protected_same and tools_same and artifacts_same and normal==normal_after and sha(site/'site-manifest.json')==args.site_sha
   result={'format':'validated-trace-actual-browser-redirect-resources@1','status':'Passed'if okay else'Failed','failure':failure,'stage':stage,'seconds':round(time.monotonic()-started,3),'body':body_report,'fixtureActions':actions,'cleanup':cleanup,'sourcePins':pins,'sourcesUnchanged':sources,'compiledApiSourcesUnchanged':api_sources,'protectedCount':len(protected),'protectedUnchanged':protected_same,'normalBefore':normal,'normalAfter':normal_after,'rawSentinelInOwnedLogs':log_raw,'binarySha256':BINARY_SHA,'nativeArtifactsUnchanged':artifacts_same,'siteManifestSha256':args.site_sha,'toolHashes':tools,'toolsUnchanged':tools_same,'budgets':{'body':180,'outerBody':300,'cleanup':90},'scope':'Actual installed headless Chrome/frozen native117/freshPG52; development identity/current SQL','notRun':['RealIAM','FullATOrWCAG','OSWideEgressOrStorageCapture','NativeDeviceControls','FullTaskRelease']}
   path=lab.output/'validated-browser-redirect-resource-report.json';path.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'status':result['status'],'stage':stage,'report':str(path),'cleanupOkay':clean,'failure':failure}),flush=True)
  else:okay=False;print(json.dumps({'status':'Failed','failure':failure,'servicesBeforeLab':False}),flush=True)
  signal.setitimer(signal.ITIMER_REAL,0);signal.signal(signal.SIGALRM,previous)
 if not okay:raise SystemExit(1)
if __name__=='__main__':main()
