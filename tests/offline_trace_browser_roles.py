"""Five finite installed-Chrome role/expiry cases on owned development resources.

No Docker/real IAM, normal service, native actor or full accessibility claim.
Expiry uses a canonical-guard-permitted past birth, then actual DB clock passage.
"""
from pathlib import Path
import argparse,contextlib,errno,hashlib,http.client,importlib.util,json,os,secrets,selectors,shutil,signal,socket,subprocess,sys,tempfile,time,types,uuid
ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'.local/dev046-device-offline-site-v4/dist'
SITE_SHA='f7270f602af2cb029df40cca9d3a22cd6025a77513fbc9494db88d0db6ee5739'
BINARY_SHA='a34f3d17c1a2cd9fdccbfd9b2077b531ea7aa9d365539bec5956bf02d5d0c5aa'
CHROME=Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def module(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

def owned_process_facade(popen):
 class ProcessFacade:
  def __getattr__(self,name):return getattr(subprocess,name)
  @staticmethod
  def Popen(command,*args,**kwargs):
   assert command==[str(ROOT/'.local/device-offline-main/control-api')] and 'start_new_session' not in kwargs
   return popen(command,*args,**kwargs,start_new_session=True)
 return ProcessFacade()

def preflight():
 # Controlled constructor mechanics only. The actual MountedLab.start_api body
 # runs with a recording Popen/request pair; no API/DB/Chrome/network is started.
 mounted=module('roles_preflight_mounted',ROOT/'tests/mounted_device_offline_test.py');calls=[];requests=[]
 with tempfile.TemporaryDirectory(prefix='evlab-roles-mechanics-')as directory:
  output=Path(directory)
  def popen(command,*args,**kwargs):calls.append((command,kwargs));return types.SimpleNamespace(poll=lambda:None)
  def request(method,path,body=None,identity=None):
   requests.append((method,path))
   return (200,{'Set-Cookie':'controlled-fixture-cookie=value; Path=/'},{'ready':True})
  def subject():return types.SimpleNamespace(guard=lambda:None,port=50001,output=output,db=types.SimpleNamespace(PORT='50002',DATA=output/'pg'),cookies={},request=request)
  original=mounted.subprocess
  class MissingConstant:
   Popen=staticmethod(popen)
  failed=subject()
  try:
   mounted.subprocess=MissingConstant
   try:mounted.MountedLab.start_api(failed)
   except AttributeError as error:assert 'STDOUT' in str(error)
   else:raise AssertionError('MISSING_CONSTANT_MUST_FAIL')
   assert calls==[]and requests==[]
   failed.log.close()
   mounted.subprocess=owned_process_facade(popen);assert mounted.subprocess.STDOUT==subprocess.STDOUT and mounted.subprocess.PIPE==subprocess.PIPE and mounted.subprocess.TimeoutExpired is subprocess.TimeoutExpired and mounted.subprocess.run is subprocess.run;good=subject();mounted.MountedLab.start_api(good)
   assert len(calls)==1 and calls[0][0]==[str(mounted.BINARY)]and calls[0][1]['start_new_session']is True and calls[0][1]['stderr']==subprocess.STDOUT
   assert len(requests)==4 and set(good.cookies)=={'admin','engineer','viewer'};good.log.close()
  finally:mounted.subprocess=original
 print(json.dumps({'status':'Passed','groups':2,'missingConstantBeforePopen':True,'exactOwnedNewSessionForwarding':True,'actualProcesses':0,'network':False,'scope':'Controlled constructor mechanics; no API/auth/PG/browser proof'}),flush=True)

def main():
 if os.environ.get('EVLAB_OFFLINE_TRACE_BROWSER_ROLES')!='root-slot-approved' or sys.flags.optimize:raise SystemExit('Explicit isolated browser roles release with assertions enabled required.')
 if shutil.disk_usage(ROOT).free<1073741824:raise SystemExit('Preserve one GiB free disk.')
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--preflight-only',action='store_true');args=parser.parse_args()
 if args.preflight_only:preflight();return
 assert SITE.is_dir() and not SITE.is_symlink() and sha(SITE/'site-manifest.json')==SITE_SHA and CHROME.is_file()
 sys.path.insert(0,str(ROOT/'scripts'));from build_artifacts import verify_site
 verify_site(SITE)
 mounted=module('roles_mounted',ROOT/'tests/mounted_device_offline_test.py');protection=module('roles_protection',ROOT/'tests/offline_trace_pg_test.py');groups=module('roles_groups',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py')
 assert sha(mounted.BINARY)==BINARY_SHA and json.loads(mounted.BINARY.with_suffix('.build.json').read_text())['binary_sha256']==BINARY_SHA
 before=protection.protection();assert len(before)>=164;normal=protection.normal_ready()
 source_files=[Path(__file__),ROOT/'tests/offline_trace_browser_roles.mjs',ROOT/'tests/offline_trace_browser.mjs',ROOT/'tests/offline_trace_browser_lab.py',ROOT/'tests/mounted_device_offline_test.py',ROOT/'scripts/workspace_lab.py',ROOT/'scripts/local_db.py',ROOT/'scripts/dev.py',ROOT/'apps/api/main.ts',ROOT/'apps/api/auth.ts',ROOT/'apps/api/store.ts',ROOT/'packages/contracts/catalog.ts',ROOT/'packages/contracts/trace_import_records.ts',ROOT/'.local/device-offline-main/source-pins.json',ROOT/'.local/device-offline-main/control-api.build.json',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py',*sorted((ROOT/'apps/api/offline_trace').glob('*')),*sorted((ROOT/'apps/api/migrations').glob('*.sql')),*sorted((ROOT/'apps/console').glob('offline_trace*.ts'))]
 pins={str(p.relative_to(ROOT)):sha(p)for p in source_files if p.is_file()};node=Path(shutil.which('node')).resolve();tool_hashes={'node':sha(node),'chrome':sha(CHROME)}
 held=[];ports=[]
 def allocate():
  for _ in range(40):
   offset=secrets.randbelow((61000-49152)+(65536-64001));port=49152+offset if offset<61000-49152 else 64001+offset-(61000-49152)
   if port in ports:continue
   probe=socket.socket()
   try:probe.bind(('127.0.0.1',port))
   except OSError:probe.close();continue
   held.append(probe);ports.append(port);return port
  raise RuntimeError('OWNED_PORT_UNAVAILABLE')
 # Same frozen Main and environment as MountedLab; only its Popen is put in an
 # owned new session, so independent group cleanup never signals a parent group.
 class RolesLab(mounted.MountedLab):
  def start_api(self):
   original=mounted.subprocess
   mounted.subprocess=owned_process_facade(subprocess.Popen)
   try:super().start_api()
   finally:mounted.subprocess=original
 old=mounted.workspace_lab.free_port
 try:mounted.workspace_lab.free_port=allocate;lab=RolesLab();preview_port=allocate();debug_port=allocate()
 finally:
  mounted.workspace_lab.free_port=old
  for sock in held:sock.close()
 out=lab.output;out.chmod(0o700);origin=f'http://127.0.0.1:{preview_port}';profile=out/'roles-chrome-profile';profile.mkdir(mode=0o700);processes=[];logs=[];failure=None;node_report=None;stage='OwnedSetup';started=time.monotonic();cleanup={};ipc_checks=[];expiry_id=None;expiry_original=None;canonical_bundle=None
 env={k:v for k,v in os.environ.items()if not k.startswith(('LAB_','EVLAB_','NODE_','PERRY_','PG','DYLD_'))};env.update(PYTHONOPTIMIZE='0',PYTHONDONTWRITEBYTECODE='1')
 previous=os.environ.get('LAB_PREVIEW_ORIGIN');os.environ['LAB_PREVIEW_ORIGIN']=origin
 def call(method,suffix,body=None,status=200,**kwargs):
  actual,_,value=lab.request(method,mounted.BASE+'/trace-imports'+suffix,body,key=uuid.uuid4().hex,**kwargs);assert actual==status;return value
 def fixture_action(action):
  nonlocal expiry_id,expiry_original
  if action=='VerifyViewerDenials':
   assert lab.sql('SELECT count(*) FROM evlab.offline_trace_imports;')=='2';assert lab.sql("SELECT count(*) FROM evlab.audit WHERE action='trace.exported';")=='0';return {'unchangedCount':2,'exportAudit':0}
  if action in ('RevokeExport','RestoreExport'):
   active='false' if action=='RevokeExport' else 'true';assert lab.sql("UPDATE evlab.export_grants SET active="+active+" WHERE workspace_id='pilot' AND environment_id='local' AND identity='engineer' RETURNING active;").splitlines()[0]==('f' if active=='false' else 't');return {'changed':True}
  if action in ('RevokeMember','RestoreMember'):
   active='false' if action=='RevokeMember' else 'true';assert lab.sql("UPDATE evlab.members SET active="+active+",revision=revision+1 WHERE workspace_id='pilot' AND identity='engineer' RETURNING active;").splitlines()[0]==('f' if active=='false' else 't');return {'changed':True}
  if action=='BirthExpiry':
   assert expiry_id is None and isinstance(canonical_bundle,str);expiry_id=str(uuid.uuid4());bundle=canonical_bundle;digest=hashlib.sha256(bundle.encode()).hexdigest();assert '$roles$'not in bundle
   lab.sql("BEGIN;INSERT INTO evlab.offline_trace_imports(workspace_id,environment_id,id,created_by,created_at,protocol,bundle_sha256,byte_length,event_count,connections,rpc_aliases,timestamp_regressions) VALUES('pilot','local','"+expiry_id+"','engineer',clock_timestamp()-INTERVAL '7 days'+INTERVAL '30 seconds','OCPP1.6J','"+digest+"',"+str(len(bundle.encode()))+",2,1,1,0);INSERT INTO evlab.offline_trace_import_payloads(workspace_id,environment_id,id,bundle_sha256,byte_length,bundle) VALUES('pilot','local','"+expiry_id+"','"+digest+"',"+str(len(bundle.encode()))+",$roles$"+bundle+"$roles$);COMMIT;")
   record=call('POST','/'+expiry_id+'/review',{'acknowledge':'EnvelopeAndCorrelationOnly'},headers={'If-Match':'"1"'});assert record['state']=='Reviewed'and record['revision']==2
   expiry_original=lab.sql("SELECT md5((to_jsonb(m)-ARRAY['expired_at','revision'])::text) FROM evlab.offline_trace_imports m WHERE id='"+expiry_id+"';");return {'id':expiry_id,'expiresAt':record['expiresAt'],'birth':'FixturePastBirth;CanonicalGuardsUnmodified','remainingMs':int(lab.sql("SELECT floor(extract(epoch FROM(expires_at-clock_timestamp()))*1000) FROM evlab.offline_trace_imports WHERE id='"+expiry_id+"';"))}
  if action=='ObserveDbExpiry':
   assert expiry_id;v=lab.sql("SELECT (expires_at<=clock_timestamp())::text||'|'||(expired_at IS NULL)::text||'|'||(SELECT count(*) FROM evlab.offline_trace_import_payloads p WHERE p.id=m.id)::text FROM evlab.offline_trace_imports m WHERE id='"+expiry_id+"';");assert v=='true|true|1';return {'dbClockExpired':True,'noClientPurgeOrTombstone':True}
  if action=='VerifyExpiryTombstone':
   assert expiry_id;v=lab.sql("SELECT (expired_at IS NOT NULL)::text||'|'||revision::text||'|'||(SELECT count(*) FROM evlab.offline_trace_import_payloads p WHERE p.id=m.id)::text FROM evlab.offline_trace_imports m WHERE id='"+expiry_id+"';");assert v=='true|3|0';assert lab.sql("SELECT md5((to_jsonb(m)-ARRAY['expired_at','revision'])::text) FROM evlab.offline_trace_imports m WHERE id='"+expiry_id+"';")==expiry_original;return {'tombstone':True,'payloadCount':0,'originalMetadataPreserved':True}
  raise RuntimeError('CLOSED_FIXTURE_ACTION_REQUIRED')
 def launch(command,name,**kwargs):
  log=(out/(name+'.log')).open('w');logs.append(log);child=subprocess.Popen(command,cwd=ROOT,env=env,start_new_session=True,stderr=log,**({'stdout':log}if 'stdout'not in kwargs else {}),**kwargs);processes.append(child);return child
 def deadline_signal(*_):raise TimeoutError('OWNED_OUTER_DEADLINE')
 signal.signal(signal.SIGALRM,deadline_signal);signal.setitimer(signal.ITIMER_REAL,240)
 try:
  with (out/'roles-setup.log').open('w')as log,contextlib.redirect_stdout(log):lab.initialize()
  assert lab.sql('SELECT count(*) FROM evlab.schema_migrations;')=='51'
  seed={'bundle':json.dumps(mounted.sanitized_bundle(),separators=(',',':'))};quarantine=call('POST','',seed,201);reviewed=call('POST','',seed,201);reviewed=call('POST','/'+reviewed['id']+'/review',{'acknowledge':'EnvelopeAndCorrelationOnly'},headers={'If-Match':'"1"'});canonical_bundle=call('GET','/'+reviewed['id'])['bundle']
  program="import sys;sys.path.insert(0,'scripts');import dev;from pathlib import Path;dev.DIST=Path(sys.argv[1]);sys.argv=['scripts/dev.py','--no-build','--port',sys.argv[2],'--api-port',sys.argv[3]];dev.main()"
  preview=launch([sys.executable,'-c',program,str(SITE),str(preview_port),str(lab.port)],'roles-preview')
  for _ in range(100):
   if preview.poll()is not None:raise RuntimeError('PREVIEW_EXITED')
   connection=http.client.HTTPConnection('127.0.0.1',preview_port,timeout=.3)
   try:
    connection.request('GET','/api/status');r=connection.getresponse();value=json.loads(r.read())
    if r.status==200 and value.get('controlApi')=='available':break
   except(OSError,ValueError,http.client.HTTPException):pass
   finally:connection.close()
   time.sleep(.1)
  else:raise RuntimeError('PREVIEW_UNAVAILABLE')
  chrome=launch([str(CHROME),'--headless=new',f'--remote-debugging-port={debug_port}','--remote-debugging-address=127.0.0.1',f'--user-data-dir={profile}','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--disable-extensions','--metrics-recording-only','--window-size=1280,900','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','about:blank'],'roles-chrome')
  private=out/'roles-input.json';private.write_text(json.dumps({'origin':origin,'debugPort':debug_port,'quarantineId':quarantine['id'],'reviewedId':reviewed['id'],'output':str(out),'bundle':seed['bundle']}));private.chmod(0o600)
  stage='BrowserBody';body=launch([str(node),str(ROOT/'tests/offline_trace_browser_roles.mjs'),str(private)],'roles-node',stdout=subprocess.PIPE,stdin=subprocess.PIPE,text=True,bufsize=1);selector=selectors.DefaultSelector();selector.register(body.stdout,selectors.EVENT_READ);deadline=time.monotonic()+180
  while body.poll()is None:
   if time.monotonic()>=deadline:raise RuntimeError('BROWSER_BODY_DEADLINE')
   if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('ONE_GIB_DISK_FLOOR_REQUIRED')
   for key,_ in selector.select(timeout=.25):
    line=key.fileobj.readline()
    if not line:continue
    data=json.loads(line);assert set(data)=={'id','action'}and type(data['id'])is int and isinstance(data['action'],str);result=fixture_action(data['action']);ipc_checks.append({'action':data['action'],'passed':True});body.stdin.write(json.dumps({'id':data['id'],'value':result})+'\n');body.stdin.flush()
  selector.close();code=body.wait(timeout=2)
  if (out/'roles-browser-report.json').is_file():node_report=json.loads((out/'roles-browser-report.json').read_text())
  assert code==0
  assert node_report['status']=='Passed'and len(node_report['checks'])==5
  stage='Completed'
 except BaseException as error:failure={'stage':stage,'code':type(error).__name__}
 finally:
  signal.setitimer(signal.ITIMER_REAL,0)
  group_results=[]
  for child in reversed(processes):group_results.append(groups.finish_owned_group(child))
  if lab.process:group_results.append(groups.finish_owned_group(lab.process))
  try:
   lab.close();status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True,timeout=10).returncode;cleanup['pgStatusBeforeDelete']=status
   if status==3 and not(lab.db.DATA/'postmaster.pid').exists()and not lab.db.DATA.is_symlink()and lab.db.DATA.resolve().is_relative_to(out.resolve()):shutil.rmtree(lab.db.DATA)
   cleanup['dataRemoved']=not lab.db.DATA.exists();cleanup['pgSocketRemoved']=not lab.socket.exists()
  except BaseException as error:cleanup['failureClass']=type(error).__name__
  cleanup['groupsGone']=all(g['gone']and g['mainExited']for g in group_results);cleanup['groups']=group_results
  for label,port in [('pg',int(lab.db.PORT)),('api',lab.port),('preview',preview_port),('debug',debug_port)]:
   with socket.socket()as s:s.settimeout(.3);cleanup[label+'PortClosed']=s.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED
  if cleanup['groupsGone']and profile.is_dir()and not profile.is_symlink():shutil.rmtree(profile)
  cleanup['profileRemoved']=not profile.exists()
  private=out/'roles-input.json'
  if private.is_file()and not private.is_symlink():private.unlink()
  cleanup['privateInputRemoved']=not private.exists()
  for log in logs:log.close()
  if previous is None:os.environ.pop('LAB_PREVIEW_ORIGIN',None)
  else:os.environ['LAB_PREVIEW_ORIGIN']=previous
  unchanged=all((ROOT/p).is_file()and sha(ROOT/p)==h for p,h in pins.items());protected_same=before==protection.protection();normal_after=protection.normal_ready();verify_site(SITE)
  okay=failure is None and stage=='Completed'and cleanup.get('pgStatusBeforeDelete')==3 and all(cleanup.get(k)is True for k in ['groupsGone','dataRemoved','pgSocketRemoved','pgPortClosed','apiPortClosed','previewPortClosed','debugPortClosed','profileRemoved','privateInputRemoved'])and unchanged and protected_same and normal==normal_after and sha(mounted.BINARY)==BINARY_SHA and sha(SITE/'site-manifest.json')==SITE_SHA
  result={'format':'offline-trace-browser-roles@1','status':'Passed'if okay else'Failed','failure':failure,'stage':stage,'seconds':round(time.monotonic()-started,3),'checks':node_report['checks']if node_report else[],'browserFailure':node_report.get('failure')if node_report else None,'fixtureActions':ipc_checks,'cleanup':cleanup,'sourcePins':pins,'sourcesUnchanged':unchanged,'binarySha256':BINARY_SHA,'siteManifestSha256':SITE_SHA,'toolHashes':tool_hashes,'bodyWatchdogSeconds':180,'outerWatchdogSeconds':240,'protectedFiles':len(before),'protectedUnchanged':protected_same,'normalBefore':normal,'normalAfter':normal_after,'scope':'Actual installed headless Chrome/native Main/ownedPG51; development identities and actual membership/export SQL','expiryFixture':'Past birth accepted by canonical INSERT guard; actual DB clock; no trigger disabling','notRun':['RealIAM','FullAT/WCAG','OSNetworkCapture','NativeDeviceControlExecution','PushRevocationBeforeAnotherRequest']}
  (out/'roles-report.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'status':result['status'],'stage':stage,'checkCount':len(result['checks']),'failure':failure,'report':str(out/'roles-report.json'),'cleanupOkay':cleanup.get('pgStatusBeforeDelete')==3 and all(cleanup.get(k)is True for k in ['groupsGone','dataRemoved','pgSocketRemoved','pgPortClosed','apiPortClosed','previewPortClosed','debugPortClosed','profileRemoved','privateInputRemoved'])}),flush=True)
 if not okay:raise SystemExit(1)
if __name__=='__main__':main()
