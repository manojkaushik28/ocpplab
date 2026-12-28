"""Whole candidate Main under Node test tooling, development sessions and actual PG.

No product transforms are used. The deployment worker is enabled. The assistant worker stays disabled. No provider invocation, native compatibility, real IAM or token-cost
accounting is claimed. Normal Main/DB/config/binaries remain untouched.
"""
from contextlib import redirect_stdout
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,signal,socket,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];REFERENCE=ROOT if (ROOT/'.local/ocpp201-runtime/runtime').is_dir() else ROOT.parent/'ocpplab';NODE=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node'
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')]
from workspace_lab import WorkspaceLab,DATABASE,free_port
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def load(name,p):s=importlib.util.spec_from_file_location(name,p);v=importlib.util.module_from_spec(s);s.loader.exec_module(v);return v
@unittest.skipUnless(os.environ.get('EVLAB_FLEET_DEPLOYMENT_HTTP')=='root-slot-approved','Owned PG/whole-Main HTTP release required')
class FleetDeploymentHTTP(unittest.TestCase):
 def test_deployment_lifecycle(self):
  self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
  groups=load('fleet_groups',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py');bounded=load('fleet_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py')
  out=ROOT/'.local/qualification'/('dev091-http-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True,mode=0o700);binary=out/'main.cjs';env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL','USER','LOGNAME']if k in os.environ};env['PATH']=str(NODE.parent)+':/usr/bin:/bin:/usr/sbin:/sbin';env['EVLAB_FLEET_HTTP_BUILD']='root-slot-approved'
  build=bounded.run([str(NODE),str(ROOT/'tests/fixtures/fleet_deployment/http-build.mjs'),str(REFERENCE),str(binary)],ROOT,env,90)
  for k in ['stdout','stderr']:(out/('build.'+k)).write_text(build.pop(k))
  (out/'build.json').write_text(json.dumps(build,indent=2)+'\n');self.assertEqual(build['returncode'],0,'CLOSED_MAIN_BUILD_FAILED');self.assertTrue(build['ownedProcessGroupGone'])
  pins=json.loads(Path(str(binary)+'.review.json').read_text())['sourcePins'];pins.update({str(p):sha(p)for p in [Path(__file__),ROOT/'scripts/workspace_lab.py',ROOT/'scripts/local_db.py',ROOT/'tests/fixtures/fleet_deployment/http-build.mjs',*sorted((ROOT/'apps/api/migrations').glob('*.sql'))]})
  browser_enabled = os.environ.get("EVLAB_FLEET_BROWSER") == "root-slot-approved"
  session_enabled = os.environ.get('EVLAB_SESSION_FILTER_BROWSER')=='root-slot-approved'
  if session_enabled:
   self.assertTrue(browser_enabled)
   env['EVLAB_SESSION_FILTER_BROWSER']='root-slot-approved'
   pins.update({str(p):sha(p) for p in [ROOT/'apps/console/session_history.ts',ROOT/'apps/api/session_history.ts',ROOT/'apps/console/client.ts']})
  model_enabled = os.environ.get('EVLAB_MODEL_RECOVERY_BROWSER')=='root-slot-approved'
  if model_enabled:
   self.assertTrue(browser_enabled)
   env['EVLAB_MODEL_RECOVERY_BROWSER']='root-slot-approved'
   pins.update({str(p):sha(p) for p in [ROOT/'apps/console/catalog.ts',ROOT/'apps/console/client.ts',ROOT/'apps/console/model_catalog.ts']})
  energy_enabled = os.environ.get('EVLAB_LOCAL_ENERGY_BROWSER') == 'root-slot-approved'
  if energy_enabled:
   self.assertTrue(browser_enabled)
   env['EVLAB_LOCAL_ENERGY_BROWSER']='root-slot-approved'
   pins.update({str(p):sha(p) for p in [ROOT/'apps/console/fleet_energy.ts',ROOT/'apps/console/energy_simulation.ts',ROOT/'packages/contracts/energy_simulation.ts']})
  if browser_enabled:
   pins.update({str(p):sha(p) for p in [ROOT/'tests/fixtures/fleet_deployment/history_fleet_browser.mjs',ROOT/'dist/site-manifest.json',ROOT/'scripts/dev.py',ROOT/'scripts/configure_assistant_history.py']})
  names=json.loads((REFERENCE/'.local/dev046-entry-prepared-native-compile/review-v3.json').read_text())['protectedPaths'];normal={str(REFERENCE/p):sha(REFERENCE/p)for p in names};self.assertEqual(len(normal),164)
  excludes={8787,8792,55439,18881,8025,*range(61000,61700)}
  class Lab(WorkspaceLab):
   def __init__(self):
    super().__init__();self.output=out;self.db.ROOT=out/'workspace';self.db.DATA=self.db.ROOT/'.local/postgres';m=self.db.ROOT/'apps/api/migrations';m.mkdir(parents=True,exist_ok=True)
    for p in(ROOT/'apps/api/migrations').glob('*.sql'):shutil.copyfile(p,m/p.name)
    while int(self.db.PORT)in excludes:self.db.PORT=str(free_port())
    while self.port in excludes or self.port==int(self.db.PORT):self.port=free_port()
    self.origin='http://127.0.0.1:'+str(self.port);self.preview=free_port() if browser_enabled else None;self.policy=out/'history-policy.json';self.config=out/'assistant-config.json'
   def guard(self):
    if self.output!=out or self.db.DATA!=out/'workspace/.local/postgres' or int(self.db.PORT)in excludes:raise RuntimeError('OWNED_FLEET_CLUSTER_REQUIRED')
   def start_api(self):
    self.cookies.clear()
    self.log=(out/('api-'+uuid.uuid4().hex+'.log')).open('x');os.chmod(self.log.name,0o600)
    own=out/'.local'
    (own/'native').mkdir(parents=True,exist_ok=True)
    for link,target in [(own/'standards',REFERENCE/'.local/standards'),(own/'ocpp201-runtime',REFERENCE/'.local/ocpp201-runtime'),(out/'docs',ROOT/'docs')]:
     if link.is_symlink():
      if link.resolve()!=target.resolve():raise RuntimeError('OWNED_RESTART_LINK_MISMATCH')
     else:link.symlink_to(target,target_is_directory=True)
    self.process=subprocess.Popen([str(NODE),str(binary)],cwd=out,env={**env,**({'LAB_PREVIEW_ORIGIN':'http://127.0.0.1:'+str(self.preview)} if self.preview else {}),'LAB_MODE':'local','LAB_AUTH_MODE':'development','LAB_DB_PORT':self.db.PORT,'LAB_DB_USER':'lab','LAB_DB_NAME':DATABASE,'LAB_API_PORT':str(self.port),'LAB_RUNNER':'on','LAB_RETENTION':'off','LAB_SCHEDULER':'off','LAB_WEBHOOK_WORKER':'off','LAB_ASSISTANT_RUNNER':'off','LAB_ASSISTANT_CONFIG':str(self.config),'LAB_ASSISTANT_HISTORY_POLICY':str(self.policy),'LAB_ENQUIRY_CONFIG':str(out/'no-enquiry.json'),'LAB_WEBHOOK_CONFIG':str(out/'no-webhook.json')},stdout=self.log,stderr=subprocess.STDOUT,start_new_session=True)
    until=time.monotonic()+30
    while time.monotonic()<until:
     try:
      r=self.request('GET','/health/ready',identity=None)
      if r[0]==200 and r[2].get('ready')is True:break
     except OSError:pass
     if self.process.poll()is not None:raise RuntimeError('OWNED_FLEET_MAIN_EXITED')
     time.sleep(.05)
    else:raise RuntimeError('OWNED_FLEET_MAIN_READY_BOUND')
    for identity in ['admin','engineer','viewer']:
     r=self.request('POST','/api/dev/session',{'identity':identity},identity=None)
     if r[0]!=200:raise RuntimeError('OWNED_DEV_SESSION_REQUIRED')
     self.cookies[identity]=r[1]['Set-Cookie'].split(';')[0]
  lab=Lab();started=time.monotonic();cases=[];failure=None;cleanup={};old_alarm=signal.getsignal(signal.SIGALRM)
  def alarm(_s,_f):raise TimeoutError('OWNED_FLEET_180S_BOUND')
  def mark(name):cases.append(name)
  def browser():
   import datetime as dt
   setup=load('local_policy',ROOT/'scripts/configure_assistant_history.py')
   setup.apply(lab.policy,setup.text(dt.datetime.now(dt.timezone.utc)-dt.timedelta(minutes=2)))
   preview,debug=lab.preview,free_port()
   self.assertEqual(len({preview,debug,lab.port,int(lab.db.PORT)}),4)
   self.assertFalse({preview,debug}.intersection(excludes))
   profile=out/'chrome'
   chrome=Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
   self.assertTrue(chrome.is_file())
   origin='http://127.0.0.1:'+str(preview)
   children=[]
   try:
    for args in [[sys.executable,'scripts/dev.py','--no-build','--port',str(preview),'--api-port',str(lab.port)],
     [str(chrome),'--headless=new','--remote-debugging-port='+str(debug),'--remote-debugging-address=127.0.0.1','--user-data-dir='+str(profile),'--no-first-run','--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--disable-extensions','--metrics-recording-only','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','about:blank']]:
     children.append(subprocess.Popen(args,cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True))
    import http.client
    deadline=time.monotonic()+20
    for port,route in [(preview,'/dev-login'),(debug,'/json/version')]:
     observed.append({'waitingFor':'preview' if port==preview else 'browser'})
     while time.monotonic()<deadline:
      conn=http.client.HTTPConnection('127.0.0.1',port,timeout=1)
      try:
       conn.request('GET',route)
       if conn.getresponse().status==200:break
      except OSError:pass
      finally:conn.close()
      time.sleep(.1)
     else:raise RuntimeError('BROWSER_STARTUP_FAILED')
    result=bounded.run([str(NODE),str(ROOT/'tests/fixtures/fleet_deployment/history_fleet_browser.mjs'),origin,str(debug),str(out)],ROOT,env,90)
    self.assertTrue(result['ownedProcessGroupGone'])
    self.assertEqual(result['returncode'],0,'BROWSER_WORKFLOW_FAILED')
    self.assertTrue(json.loads((out/'browser-report.json').read_text())['passed'])
    observed.append({'browserReportSha256':sha(out/'browser-report.json'),'siteManifestSha256':sha(ROOT/'dist/site-manifest.json')})
    mark('ChromeFleetAndSessionFilter' if session_enabled else 'ChromeFleetAndHistory')
   finally:
    closed=[groups.finish_owned_group(child)['gone'] for child in reversed(children)]
    cleanup['browserChildrenGone']=len(closed)==2 and all(closed)
    if not all(closed):raise RuntimeError('BROWSER_CHILD_REMAINS')
    if profile.is_dir():shutil.rmtree(profile)
    cleanup['browserPortsAbsent']=False
    for port in (preview,debug):
     with socket.socket()as probe:
      probe.settimeout(.3)
      self.assertNotEqual(probe.connect_ex(('127.0.0.1',port)),0)
    cleanup['browserPortsAbsent']=True

  base='/v1/workspaces/pilot/environments/local'
  observed=[]
  def call(method,path='',body=None,status=200,identity='engineer',key=None):
   if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('ONE_GIB_DISK_FLOOR_REQUIRED')
   r=lab.request(method,base+path,body,identity,key);observed.append([method,path.split('/')[1],r[0],status]);self.assertEqual(r[0],status,'ACTUAL_FLEET_HTTP_STATUS_MISMATCH');return r[2]
  try:
   signal.signal(signal.SIGALRM,alarm);signal.alarm(180)
   with(out/'migration-private.log').open('x')as log:os.chmod(log.name,0o600);with_stdout=redirect_stdout(log);with_stdout.__enter__();lab.initialize();with_stdout.__exit__(None,None,None)
   self.assertEqual(lab.sql('SELECT count(*) FROM evlab.schema_migrations;'), '54')
   mark('FreshDatabase')
   if browser_enabled:
    call('POST','/sites',{'name':'Browser fleet site'},201,key='browser-site')
    if energy_enabled:
     call('POST','/models',{'name':'Browser energy AC','kind':'AC','maxPowerKw':7.4,'connectorType':'Type2'},201,key='energy-model')
    if session_enabled:
     from charging_lifecycle_test import ChargingLifecycle
     body=ChargingLifecycle.body(self,base=1000,register=1010)
     suite=call('POST','/suites',body,201,key='session-suite')
     station=call('POST','/stations',{'identity':'SessionFilterStation','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201,key='session-station')
     run=call('POST','/runs',{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':17},202,key='session-run')
     for _ in range(200):
      detail=call('GET','/runs/'+run['id'])
      if detail['state'] not in ['Queued','Running']:break
      time.sleep(.05)
     self.assertEqual(detail['state'],'Passed')
     selected=call('GET','/session-history?runState=Passed')
     self.assertEqual((selected['matchedCount'],selected['query']['runState'],selected['items'][0]['runId']),(1,'Passed',run['id']))
     self.assertEqual(call('GET','/session-history?runState=Failed')['matchedCount'],0)
     self.assertNotIn('runState',call('GET','/session-history')['query'])
     call('GET','/session-history?runState=Unknown',status=400)
     call('GET','/session-history/'+selected['items'][0]['id']+'?runState=Passed',status=400)
     mark('ActualPassedSessionAndClosedRunStateQuery')
    browser()
    if model_enabled:
     self.assertEqual(lab.sql("SELECT count(*) FROM evlab.models WHERE name='Recovered browser model';"),'1')
     self.assertEqual(lab.sql("SELECT count(*) FROM evlab.stations s JOIN evlab.models m USING(workspace_id,environment_id) WHERE s.identity='RecoveredStation' AND s.connection_state='NeverConnected' AND s.model_revision_id=m.revision_id AND m.name='Recovered browser model';"),'1')
     mark('ModelRecoveryAndExactStationRevision')
    self.assertEqual(lab.sql("SELECT count(*) FROM evlab.stations WHERE identity='BrowserFleet-01';"),'1')
    if not session_enabled:
     self.assertEqual(lab.sql("SELECT spent::text || '/' || call_limit::text FROM evlab.assistant_call_budgets WHERE workspace_id='pilot' AND environment_id='local' AND owner_id='engineer';"),'1/50')
     mark('OneStationAndOneAdmittedJobAfterConversationDeletion')
    if energy_enabled:
     self.assertEqual(lab.sql("SELECT count(*) FROM evlab.stations WHERE identity LIKE 'BrowserFleet-%' AND connection_state='NeverConnected';"),'2')
     self.assertEqual(lab.sql("SELECT count(*) FROM evlab.runs;"),'0')
     mark('TwoVirtualStationsNoRunOrCommandDispatch')
   else:
    models=call('GET','/models')['items']
    targets=call('GET','/targets')['items']
    site=call('POST','/sites',{'name':'Fleet test site'},201,key='site')
    plan={'siteId':site['id'],'siteRevision':1,'modelRevisionId':next(m['revisionId'] for m in models if m['runtimeCompatible']),'targetRevisionId':targets[0]['revisionId'],'prefix':'FleetA','count':3}
    endpoint='/fleet/deployments'
    call('POST',endpoint+'/preview',plan,403,'viewer')
    call('POST',endpoint+'/preview',{**plan,'count':11},400)
    preview=call('POST',endpoint+'/preview',plan)
    self.assertTrue(preview['ready'])
    self.assertEqual([x['identity'] for x in preview['items']],['FleetA-01','FleetA-02','FleetA-03'])
    mark('PreviewAndRoleValidation')
    data={'plan':plan,'fingerprint':preview['fingerprint']}
    job=call('POST',endpoint,data,202,key='fleet-a')
    self.assertEqual(call('POST',endpoint,data,202,key='fleet-a'),job)
    call('POST',endpoint,{**data,'plan':{**plan,'count':2}},409,key='fleet-a')
    call('POST',endpoint,data,409,key='competing')
    mark('ReplayAndCollision')
    deadline=time.monotonic()+15
    while time.monotonic()<deadline:
     detail=call('GET',endpoint+'/'+job['id'])
     if detail['state']=='Complete':break
     time.sleep(.2)
    self.assertEqual(detail['state'],'Complete')
    self.assertEqual(len({i['stationId'] for i in detail['items']}),3)
    self.assertEqual(lab.sql("SELECT count(*) FROM evlab.stations WHERE identity LIKE 'FleetA-%' AND connection_state='NeverConnected';"),'3')
    self.assertEqual(lab.sql("SELECT count(*) FROM evlab.run_reservations WHERE online_reserved_at IS NOT NULL;"),'0')
    mark('DurableCreationNoNetworkEffects')
    self.assertFalse(call('POST',endpoint+'/preview',plan)['ready'])
    call('POST',endpoint+'/'+job['id']+'/stop',{'revision':detail['revision']},409)
    mark('CompletedJobCannotBeStopped')
    def create(prefix):
     selected={**plan,'prefix':prefix,'count':4}
     pv=call('POST',endpoint+'/preview',selected)
     return call('POST',endpoint,{'plan':selected,'fingerprint':pv['fingerprint']},202,key=prefix)
    def stop_worker():
     self.assertTrue(groups.finish_owned_group(lab.process)['gone'])
     lab.log.close()
     lab.process=None
     lab.log=None
    stop_worker()
    lab.start_api()
    job=create('FleetB')
    path=endpoint+'/'+job['id']
    paused=call('POST',path+'/pause',{'revision':1})
    self.assertEqual(paused['state'],'Paused')
    call('POST',path+'/resume',{'revision':1},409)
    call('POST',path+'/resume',{'revision':paused['revision']},403,'viewer')
    stop_worker()
    lab.start_api()
    self.assertEqual(call('GET',path)['state'],'Paused')
    self.assertEqual(call('POST',path+'/resume',{'revision':paused['revision']})['state'],'Queued')
    mark('PauseRestartAndResume')
    stop_worker()
    lab.start_api()
    job=create('FleetC')
    path2=endpoint+'/'+job['id']
    individual={'identity':'FleetC-04','modelRevisionId':plan['modelRevisionId'],'targetRevisionId':plan['targetRevisionId']}
    call('POST','/stations',individual,409,key='reserved')
    stopped=call('POST',path2+'/stop',{'revision':1})
    self.assertEqual(stopped['state'],'Stopped')
    call('POST','/stations',individual,201,key='released')
    mark('ReservationAndStop')
    deadline=time.monotonic()+15
    while time.monotonic()<deadline:
     detail=call('GET',path)
     if detail['state']=='Complete':break
     time.sleep(.2)
    self.assertEqual(detail['state'],'Complete')
    self.assertEqual(lab.sql("SELECT count(*) FROM evlab.stations WHERE identity LIKE 'FleetB-%';"),'4')
    self.assertEqual(lab.sql("SELECT count(*) FROM evlab.stations WHERE identity LIKE 'FleetC-%';"),'1')
    mark('RecoveredOriginalProgress')
    job=create('FleetD')
    path=endpoint+'/'+job['id']
    deadline=time.monotonic()+10
    while time.monotonic()<deadline:
     detail=call('GET',path)
     if detail['state']=='Running':break
     time.sleep(.05)
    self.assertEqual(detail['state'],'Running')
    paused=call('POST',path+'/pause',{'revision':detail['revision']})
    self.assertEqual(paused['state'],'Paused')
    call('POST',path+'/stop',{'revision':paused['revision']})
    detail=call('GET',path)
    self.assertEqual(detail['state'],'Stopped')
    self.assertTrue(any(i['state']=='Created' for i in detail['items']))
    self.assertTrue(any(i['state']=='Stopped' for i in detail['items']))
    self.assertEqual(lab.sql("SELECT count(*) FROM evlab.stations WHERE identity LIKE 'FleetD-%';"),str(sum(i['state']=='Created' for i in detail['items'])))
    mark('StopAfterPartialProgress')
    job=create('FleetE')
    path=endpoint+'/'+job['id']
    paused=call('POST',path+'/pause',{'revision':1})
    lab.sql("UPDATE evlab.members SET active=false WHERE workspace_id='pilot' AND identity='engineer';")
    call('GET',path,status=404)
    lab.sql("UPDATE evlab.members SET active=true WHERE workspace_id='pilot' AND identity='engineer';")
    call('POST',path+'/resume',{'revision':paused['revision']},409)
    self.assertEqual(call('POST',path+'/stop',{'revision':paused['revision']},identity='admin')['state'],'Stopped')
    self.assertEqual(lab.sql("SELECT count(*) FROM evlab.fleet_deployment_items WHERE identity LIKE 'FleetE-%' AND state='Queued';"),'0')
    mark('MembershipLossPreventsResumptionAndAdminCanReleaseReservations')
  except BaseException as e:failure={'line':e.__traceback__.tb_lineno,'class':type(e).__name__,'stage':cases[-1]if cases else'OwnedSetup','code':'OWNED_FLEET_CHECKPOINT_FAILED'}
  finally:
   signal.alarm(0);signal.signal(signal.SIGALRM,old_alarm)
   try:
    if lab.process:cleanup['main']=groups.finish_owned_group(lab.process)
    if lab.log:lab.log.close()
    lab.stop_db();r=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True,timeout=10);cleanup['pgStatusBeforeDelete']=r.returncode
    if r.returncode!=3 or(lab.db.DATA/'postmaster.pid').exists():raise RuntimeError('OWNED_PG_STATUS3_REQUIRED')
    shutil.rmtree(lab.db.DATA);cleanup['dataAbsent']=not lab.db.DATA.exists();shutil.rmtree(lab.socket);cleanup['socketAbsent']=not lab.socket.exists()
    cleanup['portsAbsent']=True
    for port in [int(lab.db.PORT),lab.port]:
     with socket.socket()as sock:sock.settimeout(.3);cleanup['portsAbsent']&=sock.connect_ex(('127.0.0.1',port))!=0
    removed=[]
    if cleanup['portsAbsent']and cleanup.get('main',{}).get('gone',True):
     for p in [lab.policy,lab.config]:
      if p.exists():self.assertEqual(p.stat().st_mode&0o777,0o600);removed.append({'name':p.name,'sha256':sha(p),'mode':'0600'});p.unlink()
    cleanup['privateInputsRemoved']=removed
   except BaseException as e:cleanup['failure']=type(e).__name__
   stable=all(sha(p)==h for p,h in pins.items());protected=all(sha(p)==h for p,h in normal.items());passed=failure is None and'failure'not in cleanup and stable and protected and cleanup.get('portsAbsent',False)
   report={'format':'dev091-whole-main-http-pg@1','passed':passed,'seconds':round(time.monotonic()-started,3),'cases':cases,'observed':observed,'failure':failure,'cleanup':cleanup,'sourceInputsUnchanged':stable,'normalProtected164Unchanged':protected,'classification':'WholeCandidateMainNodeTestTooling_ActualPG_DevelopmentHumanSessions_ProviderAndAssistantWorkerDisabled','notRun':['NativeMain','RealIAM','ADKProviderInvocation','LiveStreaming','TokenOrCurrencyBudgets','BrowserAccessibility','FullDEV091Acceptance','FullDEV098Acceptance']};p=out/'report.json';p.write_text(json.dumps(report,indent=2)+'\n');p.chmod(0o600);print('DEV091 receipt: '+str(p.relative_to(ROOT)))
  self.assertTrue(passed,'OWNED_FLEET_CHECKPOINT_FAILED')
if __name__=='__main__':unittest.main(verbosity=2)
