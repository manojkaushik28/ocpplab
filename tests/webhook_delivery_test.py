"""Actual native signed deliveries and fault recovery in an owned real-account lab."""
import base64,hashlib,hmac,http.client,json,os,select,socket,sqlite3,subprocess,sys,threading,time,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import ci_schedule_test as support
ROOT=Path(__file__).resolve().parents[1]
class WebhookDelivery(unittest.TestCase):
 for name in ['api','fixture','login','otp','setUpClass','cleanup','start','checked','credential','poll','stop_probe']:locals()[name]=support.CiSchedule.__dict__[name]
 runner_enabled=True
 @classmethod
 def environment(cls):
  env=support.CiSchedule.environment.__func__(cls);env['LAB_WEBHOOK_CONFIG']=str(cls.lab.output/'webhooks.json');env['LAB_WEBHOOK_WORKER']='on' if getattr(cls,'webhook_worker_enabled',False) else 'off';return env
 def setUp(self):
  support.CiSchedule.setUp(self);self.grant=self.credential(['read']);self.config=self.lab.output/'webhooks.json';self.config.unlink(missing_ok=True);self.secret=base64.b64encode(os.urandom(32)).decode();self.mode='ack';self.received=[];self.db=self.lab.output/('receiver-'+uuid.uuid4().hex+'.sqlite')
  with sqlite3.connect(self.db) as connection:connection.execute('CREATE TABLE effects(id TEXT PRIMARY KEY,body TEXT)')
  owner=self
  class Receiver(BaseHTTPRequestHandler):
   def log_message(self,*args):pass
   def do_GET(self):owner.received.append({'unexpectedRedirect':True});self.send_response(400);self.end_headers()
   def do_POST(self):
    raw=self.rfile.read(min(int(self.headers.get('Content-Length','0')),4097));event=self.headers.get('Webhook-Id','');stamp=self.headers.get('Webhook-Timestamp','');sig=self.headers.get('Webhook-Signature','');valid=False
    if len(raw)<=4096 and stamp.isdigit() and abs(int(stamp)-int(time.time()))<=300:
     expected='v1,'+base64.b64encode(hmac.new(base64.b64decode(owner.secret),(event+'.'+stamp+'.').encode()+raw,hashlib.sha256).digest()).decode();valid=hmac.compare_digest(sig,expected)
    owner.received.append({'id':event,'body':raw.decode(errors='replace'),'valid':valid,'authorization':self.headers.get('Authorization'),'cookie':self.headers.get('Cookie')})
    if self.path!='/evlab-result' or not valid:self.send_response(401);self.end_headers();return
    mode=owner.mode
    if mode in ['reject','retry','rate','redirect']:
     self.send_response({'reject':400,'retry':503,'rate':429,'redirect':302}[mode]);self.send_header('Location','/must-not-follow');self.end_headers();return
    with sqlite3.connect(owner.db) as connection:connection.execute('INSERT OR IGNORE INTO effects(id,body) VALUES(?,?)',(event,raw.decode()))
    if mode=='lost':self.connection.shutdown(socket.SHUT_RDWR);self.connection.close();return
    if mode=='slow':time.sleep(4)
    body=(b'RECEIVER_PRIVATE_RESPONSE_'*220) if mode=='oversize' else b'{}'
    try:self.send_response(200);self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    except (BrokenPipeError,ConnectionResetError):pass
  self.server=ThreadingHTTPServer(('127.0.0.1',0),Receiver);self.server.daemon_threads=True;threading.Thread(target=self.server.serve_forever,daemon=True).start();self.addCleanup(self.server.server_close);self.addCleanup(self.server.shutdown)
 def tearDown(self):
  self.config.unlink(missing_ok=True)
  self.lab.sql("UPDATE evlab.webhook_subscriptions SET enabled=false WHERE workspace_id='"+self.workspace+"'; UPDATE evlab.webhook_events SET state='Blocked',last_code='OWNED_FIXTURE_END',finished_at=clock_timestamp(),fence=NULL,lease_until=NULL WHERE workspace_id='"+self.workspace+"' AND state IN ('Pending','Sending');")
  support.CiSchedule.tearDown(self)
 def configure(self,**changes):
  destination={'alias':'owned-receiver','name':'Owned original result receiver','workspaceId':self.workspace,'environmentId':'local','url':f'http://127.0.0.1:{self.server.server_port}/evlab-result','secret':self.secret,**changes};value={'version':1,'enabled':True,'adapter':'local-result-webhook-v1','destinations':[destination]};self.config.unlink(missing_ok=True);fd=os.open(self.config,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
  with os.fdopen(fd,'w') as stream:json.dump(value,stream)
 def subscribe(self):
  self.configure();offered=self.checked('GET',self.base+'/webhooks',self.human)['destinations'][0];return self.checked('POST',self.base+'/webhooks',self.human,{'destinationAlias':offered['alias'],'destinationRevision':offered['revision'],'credentialId':self.grant['id']},201,str(uuid.uuid4()))
 def result(self):
  run=self.checked('POST',self.base+'/runs',self.human,{'stationId':self.station['id'],'suiteRevisionId':'local-charge@1','seed':40},202,str(uuid.uuid4()));return self.poll(lambda:self.checked('GET',self.base+'/runs/'+run['id'],self.human),lambda r:r['state'] not in ['Queued','Running'],'Owned result did not finish')
 def probe(self,mode,row=None):
  command=[str(ROOT/'.local/dev040/webhook-native'),mode]
  if row is not None:
   path=self.lab.output/'claimed-webhook.json';path.write_text(json.dumps(row));command.append(str(path))
  value=subprocess.run(command,cwd=ROOT,env=self.environment(),capture_output=True,text=True,timeout=15);self.assertEqual(value.returncode,0,'Owned native webhook probe failed');return json.loads(value.stdout)
 def next_event(self):
  self.assertGreater(self.probe('enqueue')['created'],0);row=self.probe('claim')['row'];self.assertIsNotNone(row);self.assertEqual(row['workspace_id'],self.workspace);return row
 def history(self):return self.checked('GET',self.base+'/webhooks',self.human)
 def state(self,id):return json.loads(self.lab.sql("SELECT json_build_object('state',state,'attempts',attempts,'code',last_code) FROM evlab.webhook_events WHERE id='"+id+"';"))
 def due(self,id):self.lab.sql("UPDATE evlab.webhook_events SET next_at=clock_timestamp()-INTERVAL '1 second',lease_until=CASE WHEN state='Sending' THEN clock_timestamp()-INTERVAL '1 second' ELSE NULL END WHERE id='"+id+"';")
 def effects(self):
  with sqlite3.connect(self.db) as connection:return connection.execute('SELECT count(*) FROM effects').fetchone()[0]
 def test_01_unconfigured_and_denied_context_never_select_a_receiver(self):
  current=self.history();self.assertFalse(current['configured']);self.assertEqual(current['destinations'],[]);self.assertIsNone(self.probe('claim')['row']);self.assertEqual(self.probe('enqueue')['created'],0)
  self.checked('POST',self.base+'/webhooks',self.human,{'destinationAlias':'guessed','destinationRevision':'x','credentialId':self.grant['id']},503,str(uuid.uuid4()));self.checked('GET',self.base+'/webhooks',self.grant['token'],status=403);self.assertEqual(self.received,[])
 def test_02_approved_alias_revision_and_idempotency_bind_one_subscription(self):
  self.configure();offer=self.history()['destinations'][0];form={'destinationAlias':offer['alias'],'destinationRevision':offer['revision'],'credentialId':self.grant['id']};key=str(uuid.uuid4());first=self.checked('POST',self.base+'/webhooks',self.human,form,201,key);self.assertEqual(self.checked('POST',self.base+'/webhooks',self.human,form,201,key),first)
  self.checked('POST',self.base+'/webhooks',self.human,form,409,str(uuid.uuid4()));self.checked('POST',self.base+'/webhooks',self.human,{**form,'destinationAlias':'unapproved'},404,str(uuid.uuid4()));self.checked('POST',self.base+'/webhooks',self.human,{**form,'destinationRevision':'stale'},409,str(uuid.uuid4()));self.assertEqual(len(self.history()['items']),1)
 def test_03_signed_ack_is_minimal_and_never_changes_verified_run(self):
  self.subscribe();run=self.result();self.assertEqual(run['verification']['gate'],'Passed');row=self.next_event();self.probe('dispatch',row);self.assertEqual(self.state(row['id'])['state'],'Acknowledged');self.assertEqual(self.effects(),1)
  delivered=self.received[0];self.assertTrue(delivered['valid']);self.assertIsNone(delivered['authorization']);self.assertIsNone(delivered['cookie']);payload=json.loads(delivered['body']);self.assertEqual(payload['result']['gate'],'Passed');self.assertEqual(payload['runId'],run['id']);self.assertNotIn('frames',payload);self.assertNotIn(self.grant['token'],delivered['body']);self.assertNotIn(self.secret,delivered['body']);self.assertEqual(self.probe('enqueue')['created'],0);self.assertEqual(self.checked('GET',self.base+'/runs/'+run['id'],self.human)['state'],'Passed')
 def test_04_lost_ack_retries_stable_event_and_receiver_effect_occurs_once(self):
  self.subscribe();self.result();row=self.next_event();self.mode='lost';self.probe('dispatch',row);self.assertEqual(self.state(row['id'])['state'],'Pending');self.assertEqual(self.effects(),1);self.due(row['id']);again=self.probe('claim')['row'];self.assertEqual((again['id'],again['body']),(row['id'],row['body']));self.mode='ack';self.probe('dispatch',again);self.assertEqual(self.state(row['id'])['state'],'Acknowledged');self.assertEqual(self.effects(),1);self.assertEqual([a['state'] for a in sorted(self.history()['attempts'],key=lambda a:a['ordinal'])],['Uncertain','Acknowledged'])
 def test_05_retry_budget_exhausts_without_rewriting_test_verdict(self):
  self.subscribe();run=self.result();row=self.next_event();self.mode='retry'
  for attempt in range(5):
   self.probe('dispatch',row)
   if attempt<4:self.due(row['id']);row=self.probe('claim')['row']
  self.assertEqual(self.state(row['id']),{'state':'Exhausted','attempts':5,'code':'RECEIVER_REJECTED'});self.assertEqual(self.effects(),0);self.assertIsNone(self.probe('claim')['row']);current=self.checked('GET',self.base+'/runs/'+run['id'],self.human);self.assertEqual((current['state'],current['verification']['gate']),('Passed','Passed'))
 def test_06_terminal_rejection_and_redirect_are_not_followed(self):
  subscription=self.subscribe()
  for mode in ['reject','redirect']:
   self.result();row=self.next_event();self.mode=mode;self.probe('dispatch',row);self.assertEqual(self.state(row['id'])['state'],'Rejected')
  self.assertFalse(any(v.get('unexpectedRedirect') for v in self.received));self.assertEqual(self.effects(),0)
 def test_07_response_bound_and_total_deadline_remain_uncertain(self):
  self.subscribe()
  for mode in ['oversize','slow']:
   self.result();row=self.next_event();self.mode=mode;start=time.monotonic();self.probe('dispatch',row);self.assertLess(time.monotonic()-start,5);self.assertEqual(self.state(row['id'])['state'],'Pending')
  dump=self.lab.sql("SELECT row_to_json(a)::text FROM evlab.webhook_attempts a JOIN evlab.webhook_events e ON e.id=a.event_id WHERE e.workspace_id='"+self.workspace+"';");self.assertNotIn('RECEIVER_PRIVATE_RESPONSE_',dump);self.assertNotIn(self.secret,dump)
 def test_08_configuration_change_disable_and_grant_revocation_block_dispatch(self):
  subscription=self.subscribe();self.result();row=self.next_event();self.configure(secret=base64.b64encode(os.urandom(32)).decode());self.probe('dispatch',row);self.assertEqual(self.state(row['id'])['code'],'DESTINATION_CHANGED');self.assertEqual(self.effects(),0)
  self.configure();self.result();row=self.next_event();self.checked('PATCH',self.base+'/webhooks/'+subscription['id'],self.human,{'revision':subscription['revision'],'enabled':False});self.probe('dispatch',row);self.assertEqual(self.state(row['id'])['code'],'SUBSCRIPTION_CHANGED');self.assertEqual(self.effects(),0)
  current=self.history()['items'][0];self.checked('PATCH',self.base+'/webhooks/'+current['id'],self.human,{'revision':current['revision'],'enabled':True});self.result();row=self.next_event();self.checked('POST',self.base+'/credentials/'+self.grant['id']+'/revoke',self.human,{});self.probe('dispatch',row);self.assertEqual(self.state(row['id'])['code'],'WEBHOOK_AUTHORITY_LOST');self.assertEqual(self.effects(),0)
 def test_09_competing_claims_and_duplicate_dispatch_have_one_acknowledged_effect(self):
  self.subscribe();self.result();self.assertGreater(self.probe('enqueue')['created'],0)
  with ThreadPoolExecutor(max_workers=2) as pool:claims=list(pool.map(lambda _:self.probe('claim')['row'],range(2)))
  rows=[r for r in claims if r];self.assertEqual(len(rows),1);row=rows[0];path=self.lab.output/'claimed-webhook.json';path.write_text(json.dumps(row));command=[str(ROOT/'.local/dev040/webhook-native'),'dispatch',str(path)]
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:subprocess.run(command,cwd=ROOT,env=self.environment(),capture_output=True,text=True,timeout=12),range(2)))
  self.assertTrue(all(r.returncode==0 for r in results));self.assertEqual(self.effects(),1);self.assertEqual(len(self.received),1);self.assertEqual(self.state(row['id'])['state'],'Acknowledged')
 def test_10_killed_claimant_and_stale_fence_recover_original_event(self):
  self.subscribe();self.result();self.probe('enqueue');process=subprocess.Popen([str(ROOT/'.local/dev040/webhook-native'),'claim-wait'],cwd=ROOT,env=self.environment(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);self.addCleanup(self.stop_probe,process);self.assertTrue(select.select([process.stdout],[],[],8)[0]);row=json.loads(process.stdout.readline())['row'];process.kill();process.wait(timeout=5);self.assertEqual(process.returncode,-9);self.due(row['id']);recovered=self.probe('claim')['row'];self.assertEqual(recovered['id'],row['id']);self.assertNotEqual(recovered['fence'],row['fence']);self.probe('dispatch',row);self.assertEqual(self.effects(),0);self.probe('dispatch',recovered);self.assertEqual(self.effects(),1);self.assertTrue(any(a['code']=='WORKER_LOST' for a in self.history()['attempts']))
 def test_11_authority_expiring_during_observed_workspace_wait_cannot_send(self):
  self.subscribe();self.result();row=self.next_event();self.lab.sql("UPDATE evlab.developer_credentials SET expires_at=clock_timestamp()+INTERVAL '1 second' WHERE id='"+self.grant['id']+"';")
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);path=self.lab.output/'claimed-webhook.json';path.write_text(json.dumps(row))
  try:
   lock.stdin.write("BEGIN; SELECT id FROM evlab.workspaces WHERE id='"+self.workspace+"' FOR UPDATE; SELECT pg_sleep(2); COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),self.workspace)
   process=subprocess.Popen([str(ROOT/'.local/dev040/webhook-native'),'dispatch',str(path)],cwd=ROOT,env=self.environment(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);self.addCleanup(self.stop_probe,process)
   self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%';"),lambda n:n=='1','Native result dispatcher did not wait on the owned lock');process.communicate(timeout=8);self.assertEqual(process.returncode,0);self.assertEqual(self.effects(),0);self.assertEqual(self.state(row['id'])['code'],'WEBHOOK_AUTHORITY_LOST')
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
 def test_12_expired_payload_is_hidden_purged_and_never_reenqueued(self):
  self.subscribe();run=self.result();row=self.next_event();self.probe('dispatch',row);self.lab.sql("UPDATE evlab.webhook_events SET created_at=clock_timestamp()-INTERVAL '91 days' WHERE id='"+row['id']+"'; UPDATE evlab.webhook_attempts SET started_at=clock_timestamp()-INTERVAL '91 days' WHERE event_id='"+row['id']+"';")
  event=self.history()['events'][0];self.assertIsNone(event['result']);self.assertIsNone(event['observedAt']);self.assertEqual(self.history()['attempts'],[])
  self.checked('POST',self.base+'/retention/sweep',self.human,{});self.assertEqual(self.lab.sql("SELECT(payload IS NULL AND body IS NULL)::text FROM evlab.webhook_events WHERE id='"+row['id']+"';"),'true');self.assertEqual(self.probe('enqueue')['created'],0);self.assertEqual(self.checked('GET',self.base+'/runs/'+run['id'],self.human)['state'],'Passed')
 def test_13_unapproved_url_secret_file_mode_and_symlink_fail_closed(self):
  for url in ['https://example.test/evlab-result','http://localhost:54321/evlab-result','http://127.0.0.1:8792/evlab-result','http://127.0.0.1:54321/other','http://127.0.0.1:54321/evlab-result?token=synthetic']:
   self.configure(url=url);self.assertFalse(self.probe('config')['configured'])
  self.configure(secret='bad');self.assertFalse(self.probe('config')['configured']);self.configure();self.config.chmod(0o644);self.assertFalse(self.probe('config')['configured']);self.config.chmod(0o600)
  other=self.lab.output/'owned-config-copy.json';other.write_bytes(self.config.read_bytes());other.chmod(0o600);self.config.unlink();self.config.symlink_to(other);self.assertFalse(self.probe('config')['configured']);self.config.unlink();os.mkfifo(self.config);self.assertFalse(self.probe('config')['configured']);self.config.unlink();other.unlink();self.assertEqual(self.received,[])
 def test_14_mfa_foreign_access_and_changed_role_do_not_leak_or_dispatch(self):
  subscription=self.subscribe();self.result();row=self.next_event();weak=self.login(self.owner)['access_token'];self.checked('GET',self.base+'/webhooks',weak,status=403)
  foreign=self.fixture();token=self.login(foreign,'2')['access_token'];self.checked('GET',self.base+'/webhooks',token,status=404)
  dump=json.dumps(self.history());self.assertNotIn(self.secret,dump);self.assertNotIn(self.grant['token'],dump)
  self.lab.sql("UPDATE evlab.members SET role='Viewer' WHERE workspace_id='"+self.workspace+"';");self.probe('dispatch',row);self.assertEqual(self.effects(),0);self.assertEqual(self.state(row['id'])['code'],'WEBHOOK_AUTHORITY_LOST')
  # Restore only this disposable fixture for normal teardown; revoked grants remain revoked.
  self.lab.sql("UPDATE evlab.members SET role='Administrator' WHERE workspace_id='"+self.workspace+"';")
 def test_15_real_background_worker_acknowledges_future_result(self):
  self.subscribe();cls=type(self);cls.process.terminate();cls.process.wait(timeout=5);cls.webhook_worker_enabled=True;cls.start()
  try:
   run=self.result();history=self.poll(self.history,lambda h:any(e['runId']==run['id'] and e['state']=='Acknowledged' for e in h['events']),'Actual background result worker did not acknowledge');self.assertEqual(self.effects(),1);self.assertTrue(self.received[0]['valid']);self.assertEqual(self.checked('GET',self.base+'/runs/'+run['id'],self.human)['verification']['gate'],'Passed')
  finally:cls.process.terminate();cls.process.wait(timeout=5);cls.webhook_worker_enabled=False;cls.start()
 def test_16_signed_duplicates_and_reordered_events_are_one_effect_each(self):
  self.subscribe();first=self.result();self.probe('enqueue');first_row=self.probe('claim')['row'];second=self.result();self.probe('enqueue');second_row=self.probe('claim')['row'];self.assertNotEqual(first_row['id'],second_row['id'])
  self.probe('dispatch',second_row);self.mode='lost';self.probe('dispatch',first_row);self.due(first_row['id']);retry=self.probe('claim')['row'];self.mode='ack';self.probe('dispatch',retry);self.assertEqual(self.effects(),2);self.assertEqual([v['id'] for v in self.received],[second_row['id'],first_row['id'],first_row['id']]);self.assertEqual(self.checked('GET',self.base+'/runs/'+second['id'],self.human)['state'],'Passed')
 def test_17_reviewed_replacement_and_exact_event_inspection_preserve_old_history(self):
  subscription=self.subscribe();self.result();row=self.next_event();self.probe('dispatch',row);detail=self.checked('GET',self.base+'/webhooks/events/'+row['id'],self.human);self.assertEqual(detail['event']['observation']['eventId'],row['id']);self.assertEqual(detail['attempts'][0]['state'],'Acknowledged');self.checked('GET',self.base+'/webhooks/events/'+row['id'],self.grant['token'],status=403)
  foreign=self.fixture();foreign_token=self.login(foreign,'2')['access_token'];self.checked('GET',self.base+'/webhooks/events/'+row['id'],foreign_token,status=404)
  self.checked('POST',self.base+'/credentials/'+self.grant['id']+'/revoke',self.human,{});self.grant=self.credential(['read']);self.secret=base64.b64encode(os.urandom(32)).decode();self.configure();approved=self.history()['destinations'][0]
  replacement=self.checked('PATCH',self.base+'/webhooks/'+subscription['id'],self.human,{'revision':subscription['revision'],'enabled':True,'credentialId':self.grant['id'],'destinationRevision':approved['revision']});self.assertGreater(replacement['revision'],subscription['revision']);self.assertEqual(self.probe('enqueue')['created'],0)
  self.checked('PATCH',self.base+'/webhooks/'+subscription['id'],self.human,{'revision':subscription['revision'],'enabled':False},409);self.result();future=self.next_event();self.probe('dispatch',future);self.assertEqual(self.effects(),2);self.assertEqual(self.state(row['id'])['state'],'Acknowledged');self.assertEqual(self.state(future['id'])['state'],'Acknowledged')
 def test_18_configuration_bootstrap_is_private_disabled_and_preserves_existing_data(self):
  import configure_webhooks
  root=self.lab.output/'bootstrap';root.mkdir();result=configure_webhooks.bootstrap(root);self.assertTrue(result['created']);self.assertFalse(result['activated']);path=root/'.local/integrations/webhooks.json';self.assertEqual(path.stat().st_mode&0o777,0o600);self.assertEqual(path.parent.stat().st_mode&0o777,0o700);self.assertFalse(json.loads(path.read_text())['enabled'])
  before=b'owned-existing-configuration';path.write_bytes(before);self.assertTrue(configure_webhooks.bootstrap(root)['preservedExisting']);self.assertEqual(path.read_bytes(),before)
  target=root/'keep-owned-file';target.write_bytes(before);path.unlink();path.symlink_to(target);self.assertTrue(configure_webhooks.bootstrap(root)['preservedExisting']);self.assertEqual(target.read_bytes(),before)
if __name__=='__main__':unittest.main(verbosity=2)
