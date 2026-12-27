"""Independent real-identity review, withdrawal and immutable current case gates."""
import base64,copy,hashlib,hmac,json,os,select,subprocess,sys,threading,time,unittest,uuid
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import ci_schedule_test as support
ROOT=Path(__file__).resolve().parents[1]
class CaseReviews(unittest.TestCase):
 for name in ['api','fixture','login','otp','setUpClass','cleanup','environment','start','checked','credential','poll','stop_probe']:locals()[name]=support.CiSchedule.__dict__[name]
 runner_enabled=True
 @classmethod
 def environment(cls):
  return dict(support.CiSchedule.environment.__func__(cls),LAB_WEBHOOK_CONFIG=str(cls.lab.output/'case-webhooks.json'),LAB_WEBHOOK_WORKER='off')
 def setUp(self):
  support.CiSchedule.setUp(self);self.reviewer=self.fixture();self.reviewerToken=self.login(self.reviewer,'2')['access_token'];invitation=self.checked('POST',self.base+'/invitations',self.human,{'email':self.reviewer['username'],'role':'Administrator'},201);self.checked('POST','/v1/invitations/accept',self.reviewerToken,{'token':invitation['token']})
  item=next(row for row in self.checked('GET',self.base+'/cases',self.human)['items'] if row['id']=='internal-charge');self.suite=self.checked('POST',self.base+'/suites',self.human,item['definition'],201,str(uuid.uuid4()));self.run=self.admit();self.path=self.base+'/runs/'+self.run['id']+'/case-review';self.frames=self.checked('GET',self.base+'/runs/'+self.run['id']+'/frames',self.human)['items'];self.sequences=[str(frame['sequence']) for frame in self.frames if frame['action'] in ['StartTransaction','MeterValues','StopTransaction']]
 def tearDown(self):support.CiSchedule.tearDown(self)
 def admit(self):
  run=self.checked('POST',self.base+'/runs',self.human,{'stationId':self.station['id'],'suiteRevisionId':self.suite['revisionId'],'seed':43,'catalogCase':{'catalogRevision':'evlab-original-regressions@1','caseId':'internal-charge'}},202,str(uuid.uuid4()));return self.poll(lambda:self.checked('GET',self.base+'/runs/'+run['id'],self.human),lambda r:r['state'] not in ['Queued','Running'],'Owned catalog run did not finish')
 def current(self):return self.checked('GET',self.base+'/runs/'+self.run['id'],self.human)
 def body(self,revision=0,**changes):return {'checkId':'capture-continuity','expectedRevision':revision,'decision':'Confirmed','reason':'Owned original charging chronology reviewed','evidenceSequences':self.sequences,**changes}
 def record(self,revision=0,key=None,**changes):return self.checked('POST',self.path,self.reviewerToken,self.body(revision,**changes),201,key or str(uuid.uuid4()))
 def withdraw(self,revision=1):return self.checked('POST',self.path+'/withdraw',self.reviewerToken,{'checkId':'capture-continuity','expectedRevision':revision,'reason':'Owned confirmation withdrawn for explicit re-review'},201,str(uuid.uuid4()))
 def events(self):return int(self.lab.sql("SELECT count(*) FROM evlab.case_review_events WHERE workspace_id='"+self.workspace+"';"))
 def test_01_independent_confirmation_qualifies_current_reports_without_rewriting_execution(self):
  self.assertEqual((self.run['state'],self.run['recordedGate'],self.run['gate']),('Passed','Passed','Blocked'));event=self.record();self.assertEqual((event['revision'],event['decision']),(1,'Confirmed'));run=self.current();self.assertEqual((run['state'],run['gate'],run['verification']['gate']),('Passed','Passed','Passed'));self.assertEqual(run['catalogEvidence']['current'][0]['state'],'Confirmed');report=self.checked('GET',self.base+'/runs/'+run['id']+'/report?format=json',self.human);self.assertEqual(report['gate'],'Passed');self.assertEqual(report['run']['catalogEvidence']['history'][0]['id'],event['id'])
 def test_02_self_machine_foreign_and_missing_authority_cannot_review(self):
  self.checked('POST',self.path,self.human,self.body(),403,str(uuid.uuid4()));self.checked('POST',self.path,self.grant['token'],self.body(),403,str(uuid.uuid4()));other=self.fixture();token=self.login(other,'2')['access_token'];self.checked('POST',self.path,token,self.body(),404,str(uuid.uuid4()));self.assertEqual(self.events(),0)
 def test_03_inconclusive_and_withdrawn_confirmations_cannot_green_the_gate(self):
  self.record(decision='Inconclusive',evidenceSequences=[]);self.assertEqual(self.current()['catalogEvidence']['status'],'Inconclusive');self.assertEqual(self.current()['gate'],'Blocked');self.record(1);self.assertEqual(self.current()['gate'],'Passed');self.withdraw(2);run=self.current();self.assertEqual((run['state'],run['gate'],run['catalogEvidence']['status']),('Passed','Blocked','Withdrawn'));self.assertEqual([row['decision'] for row in run['catalogEvidence']['history']],['Withdrawn','Confirmed','Inconclusive']);self.record(3);self.assertEqual(self.current()['gate'],'Passed')
 def test_04_missing_foreign_duplicate_and_changed_evidence_are_refused_without_events(self):
  for sequences in [[],self.sequences[:5],self.sequences+[self.sequences[0]],['999999999']*6]:self.checked('POST',self.path,self.reviewerToken,self.body(evidenceSequences=sequences),400,str(uuid.uuid4()))
  self.checked('POST',self.path,self.reviewerToken,self.body(reason='x'),400,str(uuid.uuid4()));self.checked('POST',self.path,self.reviewerToken,{**self.body(),'script':'unreviewed'},400,str(uuid.uuid4()));self.assertEqual(self.events(),0)
 def test_05_competing_reviews_and_stale_versions_append_exactly_one_event(self):
  body=self.body()
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:self.api('POST',self.path,self.reviewerToken,body,str(uuid.uuid4())),range(2)))
  self.assertEqual(sorted(status for status,_ in results),[201,409]);self.assertEqual(self.events(),1);self.checked('POST',self.path+'/withdraw',self.reviewerToken,{'checkId':'capture-continuity','expectedRevision':0,'reason':'Owned stale withdrawal'},409,str(uuid.uuid4()));self.assertEqual(self.current()['gate'],'Passed')
 def test_06_same_key_retry_after_withdrawal_returns_original_event_without_reconfirmation(self):
  key=str(uuid.uuid4());first=self.record(key=key);self.withdraw();again=self.record(key=key);self.assertEqual(first,again);self.assertEqual(self.events(),2);self.assertEqual(self.current()['gate'],'Blocked');self.checked('POST',self.path,self.reviewerToken,self.body(reason='Owned conflicting original request'),409,key)
 def test_07_expiry_hides_and_purges_review_payload_but_preserves_history(self):
  self.record();self.lab.sql("UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '8 days' WHERE id='"+self.run['id']+"';");run=self.current();self.assertEqual((run['gate'],run['catalogEvidence']['status']),('Blocked','Expired'));self.assertIsNone(run['catalogEvidence']['history'][0]['reason']);self.assertIsNone(run['catalogEvidence']['history'][0]['evidenceSequences']);self.checked('GET',self.base+'/runs/'+self.run['id']+'/report?format=json',self.human,status=410);self.checked('POST',self.path,self.reviewerToken,self.body(1),409,str(uuid.uuid4()));self.checked('POST',self.base+'/retention/sweep',self.human,{});self.assertEqual(self.lab.sql("SELECT (reason IS NULL AND evidence_sequences IS NULL)::text FROM evlab.case_review_events WHERE run_id='"+self.run['id']+"';"),'true');self.assertEqual(self.events(),1)
 def test_08_latest_unreviewed_run_never_borrows_the_previous_confirmation(self):
  first=self.run;self.record();self.assertEqual(self.current()['gate'],'Passed');second=self.admit();history=self.checked('GET',self.base+'/cases/internal-charge/results',self.human);self.assertEqual((history['latestRun']['id'],history['latestRun']['gate']),(second['id'],'Blocked'));self.assertEqual(next(row['gate'] for row in history['historicalRuns'] if row['id']==first['id']),'Passed');self.assertEqual(second['catalogEvidence']['history'],[])
 def test_09_live_review_events_are_immutable_even_to_accidental_sql_updates(self):
  self.record();before=self.lab.sql("SELECT reason FROM evlab.case_review_events WHERE run_id='"+self.run['id']+"';")
  with self.assertRaises(RuntimeError):self.lab.sql("UPDATE evlab.case_review_events SET reason='Owned accidental rewrite' WHERE run_id='"+self.run['id']+"';")
  self.assertEqual(self.lab.sql("SELECT reason FROM evlab.case_review_events WHERE run_id='"+self.run['id']+"';"),before);self.assertEqual(self.current()['gate'],'Passed')
 def test_10_native_cli_and_both_sdk_gates_follow_current_review(self):
  from evcharginglab import Client,require_complete_pass,LabError
  client=Client(base_url=self.origin,token=self.grant['token'],workspace_id=self.workspace,environment_id='local');run=client.runs.get(self.run['id'])
  with self.assertRaises(LabError):require_complete_pass(run)
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=self.grant['token'];command=[str(ROOT/'.local/native/lab'),'runs','watch','--port',str(self.port),'--workspace',self.workspace,'--environment','local','--id',self.run['id'],'--timeout','1']
  result=subprocess.run(command,cwd=ROOT,env=env,capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,1,'Native review-required gate did not block.');self.assertNotIn(self.grant['token'],result.stdout+result.stderr)
  script="import {Client,requireCompletePass} from './packages/clients/typescript/dist/index.js';const c=JSON.parse(process.env.OWNED_CASE_CLIENT);const client=new Client(c);const run=await client.runs.get(process.env.OWNED_CASE_RUN);let code='Passed';try{requireCompletePass(run);}catch(error){code=error.code;}console.log(JSON.stringify({code,gate:run.gate}));"
  jsenv=dict(os.environ,OWNED_CASE_CLIENT=json.dumps({'baseUrl':self.origin,'token':self.grant['token'],'workspaceId':self.workspace,'environmentId':'local'}),OWNED_CASE_RUN=self.run['id']);result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=jsenv,capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,0,'TypeScript current case inspection failed.');self.assertEqual(json.loads(result.stdout),{'code':'RUN_GATE_BLOCKED','gate':'Blocked'})
  self.record();require_complete_pass(client.runs.get(self.run['id']));result=subprocess.run(command,cwd=ROOT,env=env,capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,0,'Native reviewed gate did not pass.');result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=jsenv,capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,0,'TypeScript reviewed case inspection failed.');self.assertEqual(json.loads(result.stdout),{'code':'Passed','gate':'Passed'})
 def test_11_session_revoked_during_observed_workspace_wait_cannot_review(self):
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write("BEGIN;SELECT id FROM evlab.workspaces WHERE id='"+self.workspace+"' FOR UPDATE;SELECT pg_sleep(2);COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),self.workspace)
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'POST',self.path,self.reviewerToken,self.body(),str(uuid.uuid4()))
    self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%';"),lambda n:n=='1','Native reviewer did not reach the owned lock wait')
    support.identity_setup.http(self.realm+'/users/'+self.reviewer['id']+'/logout','POST',token=support.identity_setup.admin_token());status,_=pending.result(timeout=8);self.assertEqual(status,403)
   self.assertEqual(self.events(),0);self.assertEqual(self.current()['gate'],'Blocked')
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
 def test_12_lost_original_capture_blocks_review_and_case_qualification(self):
  self.lab.sql("DELETE FROM evlab.frames WHERE run_id='"+self.run['id']+"' AND sequence='"+self.sequences[0]+"';");run=self.current();self.assertEqual((run['state'],run['gate'],run['catalogEvidence']['status']),('Passed','Blocked','AutomatedBlocked'));self.checked('POST',self.path,self.reviewerToken,self.body(),409,str(uuid.uuid4()));self.assertEqual(self.events(),0)
 def test_13_delivered_gate_is_a_terminal_observation_and_never_rewritten_by_later_review(self):
  secret=os.urandom(32);received=[];config=self.lab.output/'case-webhooks.json'
  class Receiver(BaseHTTPRequestHandler):
   def log_message(self,*args):pass
   def do_POST(self):
    raw=self.rfile.read(min(int(self.headers.get('Content-Length','0')),4097));event=self.headers.get('Webhook-Id','');stamp=self.headers.get('Webhook-Timestamp','');expected='v1,'+base64.b64encode(hmac.new(secret,(event+'.'+stamp+'.').encode()+raw,hashlib.sha256).digest()).decode();valid=self.path=='/evlab-result' and hmac.compare_digest(self.headers.get('Webhook-Signature',''),expected)
    received.append({'valid':valid,'raw':raw.decode(),'authorization':self.headers.get('Authorization'),'cookie':self.headers.get('Cookie')});self.send_response(200 if valid else 401);self.end_headers()
  server=ThreadingHTTPServer(('127.0.0.1',0),Receiver);threading.Thread(target=server.serve_forever,daemon=True).start()
  def probe(mode,row=None):
   command=[str(ROOT/'.local/dev043/webhook-native'),mode]
   if row is not None:
    path=self.lab.output/'claimed-webhook.json';path.write_text(json.dumps(row));command.append(str(path))
   result=subprocess.run(command,cwd=ROOT,env=self.environment(),capture_output=True,text=True,timeout=15);self.assertEqual(result.returncode,0,'Owned current-catalog webhook probe failed.');return json.loads(result.stdout)
  try:
   config.unlink(missing_ok=True);fd=os.open(config,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
   with os.fdopen(fd,'w') as stream:json.dump({'version':1,'enabled':True,'adapter':'local-result-webhook-v1','destinations':[{'alias':'owned-catalog-receiver','name':'Owned original catalog receiver','workspaceId':self.workspace,'environmentId':'local','url':f'http://127.0.0.1:{server.server_port}/evlab-result','secret':base64.b64encode(secret).decode()}]},stream)
   offer=self.checked('GET',self.base+'/webhooks',self.human)['destinations'][0];self.checked('POST',self.base+'/webhooks',self.human,{'destinationAlias':offer['alias'],'destinationRevision':offer['revision'],'credentialId':self.grant['id']},201,str(uuid.uuid4()))
   self.run=self.admit();self.path=self.base+'/runs/'+self.run['id']+'/case-review';self.sequences=[str(frame['sequence']) for frame in self.checked('GET',self.base+'/runs/'+self.run['id']+'/frames',self.human)['items'] if frame['action'] in ['StartTransaction','MeterValues','StopTransaction']]
   self.assertEqual(probe('enqueue')['created'],1);row=probe('claim')['row'];self.assertEqual(row['run_id'],self.run['id']);probe('dispatch',row);self.assertEqual(len(received),1);self.assertTrue(received[0]['valid']);self.assertIsNone(received[0]['authorization']);self.assertIsNone(received[0]['cookie']);payload=json.loads(received[0]['raw']);self.assertEqual((payload['result']['state'],payload['result']['gate']),('Passed','Blocked'));self.assertIn('CATALOG_REQUIRED_REVIEW',payload['result']['gateBlockers']);self.assertTrue(payload['observedAt'])
   self.record();self.assertEqual(self.current()['gate'],'Passed');self.assertEqual(probe('enqueue')['created'],0);self.assertIsNone(probe('claim')['row']);stored=json.loads(self.lab.sql("SELECT json_build_object('state',state,'body',body) FROM evlab.webhook_events WHERE id='"+row['id']+"';"));self.assertEqual(stored,{'state':'Acknowledged','body':received[0]['raw']});self.assertEqual(json.loads(stored['body'])['result']['gate'],'Blocked')
  finally:
   config.unlink(missing_ok=True);server.shutdown();server.server_close()
if __name__=='__main__':unittest.main(verbosity=2)
