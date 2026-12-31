"""Whole candidate Main under Node test tooling, development sessions and actual PG.

No product transforms are used. Provider and automatic worker stay disabled. No provider invocation, native compatibility, real IAM or token-cost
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
@unittest.skipUnless(os.environ.get('EVLAB_ASSISTANT_HISTORY_HTTP')=='root-slot-approved','Owned PG/whole-Main HTTP release required')
class AssistantHistoryHTTP(unittest.TestCase):
 def test_configured_history_quota_cancel_delete_and_expiry(self):
  self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
  groups=load('history_groups',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py');bounded=load('history_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py')
  out=ROOT/'.local/qualification'/('dev098-http-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True,mode=0o700);binary=out/'main.cjs';env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL','USER','LOGNAME']if k in os.environ};env['PATH']=str(NODE.parent)+':/usr/bin:/bin:/usr/sbin:/sbin';env['EVLAB_HISTORY_HTTP_BUILD']='root-slot-approved'
  build=bounded.run([str(NODE),str(ROOT/'tests/fixtures/assistant_history/http-build.mjs'),str(REFERENCE),str(binary)],ROOT,env,90)
  for k in ['stdout','stderr']:(out/('build.'+k)).write_text(build.pop(k))
  (out/'build.json').write_text(json.dumps(build,indent=2)+'\n');self.assertEqual(build['returncode'],0,'CLOSED_MAIN_BUILD_FAILED');self.assertTrue(build['ownedProcessGroupGone'])
  pins=json.loads(Path(str(binary)+'.review.json').read_text())['sourcePins'];pins.update({str(p):sha(p)for p in [Path(__file__),ROOT/'scripts/workspace_lab.py',ROOT/'scripts/local_db.py',ROOT/'tests/fixtures/assistant_history/http-build.mjs',*sorted((ROOT/'apps/api/migrations').glob('*.sql'))]})
  (out/'input-pins.json').write_text(json.dumps(pins,indent=2)+'\n')
  names=json.loads((REFERENCE/'.local/dev046-entry-prepared-native-compile/review-v3.json').read_text())['protectedPaths'];normal={str(REFERENCE/p):sha(REFERENCE/p)for p in names};self.assertEqual(len(normal),164);(out/'normal-pins.json').write_text(json.dumps(normal,indent=2)+'\n');(out/'normal-pins.json').chmod(0o600)
  excludes={8787,8792,55439,18881,8025,*range(61000,61700)}
  class Lab(WorkspaceLab):
   def __init__(self):
    super().__init__();self.output=out;self.db.ROOT=out/'workspace';self.db.DATA=self.db.ROOT/'.local/postgres';m=self.db.ROOT/'apps/api/migrations';m.mkdir(parents=True,exist_ok=True)
    for p in(ROOT/'apps/api/migrations').glob('*.sql'):shutil.copyfile(p,m/p.name)
    while int(self.db.PORT)in excludes:self.db.PORT=str(free_port())
    while self.port in excludes or self.port==int(self.db.PORT):self.port=free_port()
    self.origin='http://127.0.0.1:'+str(self.port);self.policy=out/'history-policy.json';self.config=out/'assistant-config.json'
   def guard(self):
    if self.output!=out or self.db.DATA!=out/'workspace/.local/postgres' or int(self.db.PORT)in excludes:raise RuntimeError('OWNED_HISTORY_CLUSTER_REQUIRED')
   def start_api(self):
    self.log=(out/'api-private.log').open('x');os.chmod(self.log.name,0o600)
    own=out/'.local';(own/'native').mkdir(parents=True);(own/'standards').symlink_to(REFERENCE/'.local/standards',target_is_directory=True);(own/'ocpp201-runtime').symlink_to(REFERENCE/'.local/ocpp201-runtime',target_is_directory=True);(out/'docs').symlink_to(ROOT/'docs',target_is_directory=True)
    self.process=subprocess.Popen([str(NODE),str(binary)],cwd=out,env={**env,'LAB_MODE':'local','LAB_AUTH_MODE':'development','LAB_DB_PORT':self.db.PORT,'LAB_DB_USER':'lab','LAB_DB_NAME':DATABASE,'LAB_API_PORT':str(self.port),'LAB_RUNNER':'off','LAB_RETENTION':'off','LAB_SCHEDULER':'off','LAB_WEBHOOK_WORKER':'off','LAB_ASSISTANT_RUNNER':'off','LAB_ASSISTANT_CONFIG':str(self.config),'LAB_ASSISTANT_HISTORY_POLICY':str(self.policy),'LAB_ENQUIRY_CONFIG':str(out/'no-enquiry.json'),'LAB_WEBHOOK_CONFIG':str(out/'no-webhook.json')},stdout=self.log,stderr=subprocess.STDOUT,start_new_session=True)
    until=time.monotonic()+30
    while time.monotonic()<until:
     try:
      r=self.request('GET','/health/ready',identity=None)
      if r[0]==200 and r[2].get('ready')is True:break
     except OSError:pass
     if self.process.poll()is not None:raise RuntimeError('OWNED_HISTORY_MAIN_EXITED')
     time.sleep(.05)
    else:raise RuntimeError('OWNED_HISTORY_MAIN_READY_BOUND')
    for identity in ['admin','engineer','viewer']:
     r=self.request('POST','/api/dev/session',{'identity':identity},identity=None)
     if r[0]!=200:raise RuntimeError('OWNED_DEV_SESSION_REQUIRED')
     self.cookies[identity]=r[1]['Set-Cookie'].split(';')[0]
    resource=json.loads((out/'owned-resource-paths.json').read_text());resource['mainPid']=self.process.pid;(out/'owned-resource-paths.json').write_text(json.dumps(resource,indent=2)+'\n')
  lab=Lab();(out/'owned-resource-paths.json').write_text(json.dumps({'mainPort':lab.port,'databasePort':int(lab.db.PORT),'dataDirectory':str(lab.db.DATA),'socketDirectory':str(lab.socket)},indent=2)+'\n');started=time.monotonic();cases=[];failure=None;cleanup={};old_alarm=signal.getsignal(signal.SIGALRM)
  def alarm(_s,_f):raise TimeoutError('OWNED_HISTORY_180S_BOUND')
  def mark(name):cases.append(name)
  base='/v1/workspaces/pilot/environments/local/assistant/conversations'
  def call(method,path='',body=None,status=200,identity='engineer',key=None):
   if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('ONE_GIB_DISK_FLOOR_REQUIRED')
   r=lab.request(method,base+path,body,identity,key);self.assertEqual(r[0],status,'ACTUAL_HISTORY_HTTP_STATUS_MISMATCH');return r[2]
  def policy(revision='fixture-policy-1',retention=3600):
   value={'revision':revision,'retentionSeconds':retention,'periodStart':time.strftime('%Y-%m-%dT%H:%M:%S.000Z',time.gmtime(time.time()-60)),'periodEnd':time.strftime('%Y-%m-%dT%H:%M:%S.000Z',time.gmtime(time.time()+600)),'callLimit':1,'unit':'admittedAssistantJobs'};lab.policy.write_text(json.dumps(value));lab.policy.chmod(0o600)
  try:
   signal.signal(signal.SIGALRM,alarm);signal.alarm(180)
   with(out/'migration-private.log').open('x')as log:
    os.chmod(log.name,0o600)
    with redirect_stdout(log):lab.initialize()
   self.assertEqual(lab.sql('SELECT count(*) FROM evlab.schema_migrations;'),'54');mark('Fresh54ActualMainHTTPDevelopmentSessions')
   s=call('GET','/status');self.assertFalse(s['enabled']);self.assertTrue(s['volatileDraft']);call('POST',body={},status=503,key='unconfigured');self.assertEqual(lab.sql('SELECT count(*) FROM evlab.assistant_conversations;'),'0');mark('MissingExplicitPolicyDeniesPersistence')
   setup=load('owned_history_policy_setup',ROOT/'scripts/configure_assistant_history.py');import datetime as dt;setup.apply(lab.policy,setup.text(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=1)));self.assertEqual(call('GET','/budget')['limit'],50);self.assertEqual(json.loads(lab.policy.read_text())['retentionSeconds'],2592000);mark('ApprovedPolicyToolAppliedOnlyToOwnedFixture')
   policy();s=call('GET','/status');self.assertTrue(s['enabled']);self.assertFalse(s['providerEnabled']);self.assertEqual(s['unit'],'admittedAssistantJobs');mark('ExplicitFixturePolicyNoProviderDispatch')
   first=call('POST',body={},status=201,key='create1');cid=first['id'];self.assertEqual(call('POST',body={},status=201,key='create1')['id'],cid);call('POST',body={},status=403,identity='viewer',key='viewer-create');mark('OwnerCreateOriginalKeyReplayAndViewerWriteDenied')
   question='Current failures? Bearer TEST_SECRET_DO_NOT_STORE person@example.invalid';draft=call('POST','/'+cid+'/draft',{'question':question,'intent':'fleet-summary','revision':1},key='draft1');self.assertEqual(draft['conversation']['revision'],2);tid=draft['turnId'];detail=call('GET','/'+cid);self.assertNotIn('TEST_SECRET',detail['turns'][0]['question']);self.assertNotIn('person@example',detail['turns'][0]['question']);call('GET','/'+cid,status=404,identity='admin');call('GET','/'+cid,status=404,identity='viewer');mark('RedactionBeforePersistenceAndOwnerIsolation')
   admitted=call('POST','/'+cid+'/submit',{'revision':2,'turnId':tid},status=202,key='submit1');same=call('POST','/'+cid+'/submit',{'revision':2,'turnId':tid},status=202,key='submit1');self.assertEqual(admitted['jobId'],same['jobId']);self.assertTrue(same['replayed']);self.assertEqual(lab.sql('SELECT count(*) FROM evlab.assistant_jobs;'),'1');self.assertEqual(call('GET','/budget')['spent'],1);mark('AtomicAdmittedJobQuotaAndNoRedispatchReplay')
   detail=call('GET','/'+cid);self.assertEqual(detail['turns'][0]['state'],'Complete');self.assertFalse(detail['turns'][0]['answer']['generated']);call('POST','/'+cid+'/cancel',{'revision':2,'turnId':tid},status=409);self.assertFalse(call('POST','/'+cid+'/cancel',{'revision':3,'turnId':tid})['cancelRequested']);detail=call('GET','/'+cid);self.assertEqual(detail['turns'][0]['state'],'Complete');self.assertEqual(call('GET','/budget')['spent'],1);mark('LateCancelCannotRewriteCompletedNoDataOrRefundQuota')
   next_=call('POST','/'+cid+'/draft',{'question':'Follow-up current facts','intent':'fleet-summary','revision':3},key='draft2');denied=call('POST','/'+cid+'/submit',{'revision':4,'turnId':next_['turnId']},status=429,key='submit2');self.assertEqual(denied['error']['code'],'AI_BUDGET_EXHAUSTED');detail=call('GET','/'+cid);self.assertEqual(detail['turns'][-1]['state'],'Draft');self.assertEqual(detail['turns'][-1]['question'],'Follow-up current facts');self.assertEqual(lab.sql('SELECT count(*) FROM evlab.assistant_jobs;'),'1');mark('ExhaustionPreservesDraftAndAdmittedCount')
   original_policy=lab.policy.read_bytes();value=json.loads(original_policy)
   for purpose,offset in [('SameWindowRevisionCannotResetQuota',0),('OverlappingWindowCannotCreateQuota',1)]:
    mutated={**value,'revision':'collision-'+str(offset)}
    if offset:mutated['periodStart']=time.strftime('%Y-%m-%dT%H:%M:%S.000Z',time.gmtime(__import__('datetime').datetime.fromisoformat(value['periodStart'].replace('Z','+00:00')).timestamp()+offset))
    lab.policy.write_text(json.dumps(mutated));lab.policy.chmod(0o600);other=call('POST',body={},status=201,key='collision-create-'+str(offset));td=call('POST','/'+other['id']+'/draft',{'question':'no allowance reset','intent':'fleet-summary','revision':1},key='collision-draft-'+str(offset));denial=call('POST','/'+other['id']+'/submit',{'revision':2,'turnId':td['turnId']},status=429,key='collision-submit-'+str(offset));self.assertEqual(denial['error']['code'],'AI_BUDGET_EXHAUSTED');self.assertEqual(lab.sql('SELECT count(*) FROM evlab.assistant_call_budgets;'),'1');call('POST','/'+other['id']+'/delete',{'revision':2});mark(purpose)
   lab.policy.write_bytes(original_policy);lab.policy.chmod(0o600)
   call('POST','/'+cid+'/delete',{'revision':3},status=409);call('POST','/'+cid+'/delete',{'revision':4});call('GET','/'+cid,status=404);call('POST',body={},status=404,key='create1');self.assertEqual(lab.sql("SELECT count(*) FROM evlab.assistant_conversation_turns WHERE question<>'';"),'0');mark('RevisionDeleteTombstoneAndNoRecreation')
   cancelled=call('POST',body={},status=201,key='cancel-create');draft=call('POST','/'+cancelled['id']+'/draft',{'question':'Draft cancelled before admission','intent':'fleet-summary','revision':1},key='cancel-draft');self.assertTrue(call('POST','/'+cancelled['id']+'/cancel',{'revision':2,'turnId':draft['turnId']})['cancelRequested']);self.assertEqual(call('GET','/'+cancelled['id'])['turns'][0]['state'],'Cancelled');call('POST','/'+cancelled['id']+'/delete',{'revision':3});mark('DraftCancellationBeforeDispatch')
   policy('fixture-expiry',1);exp=call('POST',body={},status=201,key='expiry-create');call('POST','/'+exp['id']+'/draft',{'question':'expiring synthetic draft','intent':'fleet-summary','revision':1},key='expiry-draft');time.sleep(1.1);call('GET','/'+exp['id'],status=404);self.assertNotIn(exp['id'],[r['id']for r in call('GET')['items']]);r=lab.request('POST','/v1/workspaces/pilot/environments/local/retention/sweep',{},'admin');self.assertEqual(r[0],200,'ACTUAL_RETENTION_SWEEP_FAILED');self.assertEqual(lab.sql("SELECT count(*) FROM evlab.assistant_conversation_turns WHERE question<>'';"),'0');mark('ActualExpiryAndScopedRetentionPurge')
   lab.sql("UPDATE evlab.members SET active=false WHERE workspace_id='pilot' AND identity='engineer';");call('GET',status=404);mark('CurrentMembershipRevocationDeniesHistory')
  except BaseException as e:failure={'class':type(e).__name__,'stage':cases[-1]if cases else'OwnedSetup','code':'OWNED_HISTORY_CHECKPOINT_FAILED'}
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
   report={'format':'dev098-whole-main-http-pg@1','passed':passed,'seconds':round(time.monotonic()-started,3),'cases':cases,'failure':failure,'cleanup':cleanup,'sourceInputsUnchanged':stable,'normalProtected164Unchanged':protected,'classification':'WholeCandidateMainNodeTestTooling_ActualPG_DevelopmentHumanSessions_ProviderAndWorkerDisabled','notRun':['NativeMain','RealIAM','ADKProviderInvocation','LiveStreaming','TokenOrCurrencyBudgets','BrowserAccessibility','FullDEV098Acceptance']};p=out/'report.json';p.write_text(json.dumps(report,indent=2)+'\n');p.chmod(0o600);print('DEV098 receipt: '+str(p.relative_to(ROOT)))
  self.assertTrue(passed,'OWNED_HISTORY_CHECKPOINT_FAILED')
if __name__=='__main__':unittest.main(verbosity=2)
