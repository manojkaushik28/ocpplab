"""Actual native public enquiry delivery against an owned idempotent loopback receiver and DB."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import concurrent.futures,hashlib,http.client,json,os,socket,sys,threading,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class Receiver(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  self.server.unexpected_gets+=1;self.send_error(404)
 def do_POST(self):
  server=self.server;raw=self.rfile.read(int(self.headers.get('Content-Length','0')));key=self.headers.get('Idempotency-Key');body=json.loads(raw)
  if self.path!='/evlab-enquiries' or self.headers.get('Authorization')!='Bearer '+server.secret:self.send_error(403);return
  with server.lock:
   server.calls.append(key);mode=server.mode
   if key in server.records and server.records[key]['body']!=body:self.send_error(409);return
   if mode in ['accept','drop-ack','hang','stop-db'] and key not in server.records:server.records[key]={'body':body,'receipt':str(uuid.uuid4())}
   receipt=server.records.get(key,{}).get('receipt',str(uuid.uuid4()))
  server.received.set()
  if mode=='drop-ack':self.connection.shutdown(socket.SHUT_RDWR);self.connection.close();return
  if mode=='hang':time.sleep(3.4)
  if mode=='stop-db':server.lab.stop_db()
  value={'accepted':True,'receiptId':receipt,'idempotencyKey':key};status=202
  if mode=='wrong-key':value['idempotencyKey']=str(uuid.uuid4())
  if mode=='wrong-id':value['receiptId']='PRIVATE_UNTRUSTED_RECEIVER_TEXT'
  if mode=='reject':status=400;value={'error':'PRIVATE_UNTRUSTED_RECEIVER_TEXT'}
  if mode=='redirect':status=302
  payload=(b'x'*4096) if mode=='oversize' else json.dumps(value).encode()
  try:
   self.send_response(status)
   if mode=='redirect':self.send_header('Location',f'http://127.0.0.1:{server.server_port}/must-not-follow')
   self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload)
  except (BrokenPipeError,ConnectionResetError):pass

class EnquiryDelivery(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.receiver=ThreadingHTTPServer(('127.0.0.1',0),Receiver);cls.receiver.daemon_threads=True;cls.receiver.secret='OWNED_ENQUIRY_SECRET_'+'x'*32;cls.receiver.lock=threading.Lock();cls.thread=threading.Thread(target=cls.receiver.serve_forever,daemon=True);cls.thread.start()
  cls.lab=WorkspaceLab();cls.lab.runner_enabled=False;cls.lab.enquiry_config=cls.lab.output/'enquiry-config.json';cls.receiver.lab=cls.lab
  try:cls.lab.initialize()
  except BaseException:cls.lab.close();cls.receiver.shutdown();cls.receiver.server_close();raise
 @classmethod
 def tearDownClass(cls):
  cls.lab.close();cls.receiver.shutdown();cls.receiver.server_close();cls.thread.join()
  (cls.lab.output/'enquiry-result.json').write_text(json.dumps({'databasePort':int(cls.lab.db.PORT),'receiverPort':cls.receiver.server_port,'servicesStopped':True,'requests':cls.lab.requests},indent=2)+'\n')
 def setUp(self):
  self.receiver.records={};self.receiver.calls=[];self.receiver.mode='accept';self.receiver.received=threading.Event();self.receiver.unexpected_gets=0
  self.lab.sql('TRUNCATE evlab.public_enquiries;');self.configure()
 def configure(self,**overrides):
  p=self.lab.enquiry_config
  if p.is_symlink():p.unlink()
  p.write_text(json.dumps({'enabled':True,'adapter':'local-callback-v1','receiverUrl':f'http://127.0.0.1:{self.receiver.server_port}/evlab-enquiries','secret':self.receiver.secret,**overrides}));p.chmod(0o600)
 def draft(self,**overrides):return {'kind':'contact','name':'PRIVATE_ENQUIRY_MARKER','email':'private-enquiry@example.test','organization':'Private fixture','message':'PRIVATE_ENQUIRY_MESSAGE only in memory or owned receiver.','consent':True,**overrides}
 def submit(self,key=None,body=None,**options):return self.lab.request('POST','/api/public/enquiries',self.draft() if body is None else body,identity=None,key=key or str(uuid.uuid4()),**options)
 def availability(self):return self.lab.request('GET','/api/public/enquiries/config',identity=None)
 def age(self):self.lab.sql("UPDATE evlab.public_enquiries SET updated_at=now()-INTERVAL '16 seconds',lease_until=now()-INTERVAL '1 second';")
 def test_01_unconfigured_accepts_no_message(self):
  self.lab.enquiry_config.unlink();self.assertFalse(self.availability()[2]['configured']);self.assertEqual(self.submit()[2]['error']['code'],'ENQUIRY_NOT_CONFIGURED');self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.public_enquiries'),'0');self.assertFalse(self.receiver.calls)
 def test_02_disabled_invalid_permissions_and_external_destinations_fail_closed(self):
  for value in [{'enabled':False},{'receiverUrl':'http://localhost:9999/evlab-enquiries'},{'receiverUrl':'https://example.invalid/evlab-enquiries'},{'receiverUrl':'http://127.0.0.1:80/evlab-enquiries'},{'receiverUrl':f'http://127.0.0.1:{self.receiver.server_port}/evlab-enquiries?target=elsewhere'},{'secret':'short'},{'unknown':'not accepted'}]:
   with self.subTest(value=value):self.configure(**value);self.assertFalse(self.availability()[2]['configured']);self.assertEqual(self.submit()[0],503)
  self.configure();self.lab.enquiry_config.chmod(0o644);self.assertFalse(self.availability()[2]['configured']);self.configure();target=self.lab.output/'other-config.json';target.write_bytes(self.lab.enquiry_config.read_bytes());target.chmod(0o600);self.lab.enquiry_config.unlink();self.lab.enquiry_config.symlink_to(target);self.assertFalse(self.availability()[2]['configured']);self.assertFalse(self.receiver.calls)
 def test_03_server_validation_does_not_dispatch_or_persist_contact_data(self):
  for body in [self.draft(name=''),self.draft(email='invalid'),self.draft(consent=False),self.draft(kind='arbitrary'),self.draft(message='tiny'),self.draft(extra='field'),self.draft(name='bad\nname'),self.draft(message='x'*2001),self.draft(organization='x'*121),self.draft(message='€'*2000)]:
   with self.subTest(fields=list(body)):self.assertEqual(self.submit(body=body)[0],400)
  self.assertEqual(self.submit(key='not-a-random-uuid')[0],400);self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.public_enquiries'),'0');self.assertFalse(self.receiver.calls)
 def test_04_actual_receipt_and_idempotent_repeat(self):
  key=str(uuid.uuid4());first=self.submit(key);self.assertEqual(first[0],200,first[2]);self.assertEqual(first[2]['state'],'Accepted');self.assertEqual(first[2]['receiptId'],self.receiver.records[key]['receipt']);self.assertFalse(first[2]['externalDelivery']);self.assertEqual(self.submit(key)[2],first[2]);self.assertEqual(len(self.receiver.calls),1)
  stored=self.lab.sql('SELECT row_to_json(e) FROM evlab.public_enquiries e');self.assertNotIn('PRIVATE_ENQUIRY',stored);self.assertNotIn('private-enquiry@example.test',stored);self.assertNotIn(key,stored);self.assertNotIn(self.receiver.secret,stored);self.assertNotIn('PRIVATE_ENQUIRY',json.dumps(first[2]))
 def test_05_changed_input_conflicts_without_resend(self):
  key=str(uuid.uuid4());self.assertEqual(self.submit(key)[0],200);self.assertEqual(self.submit(key,self.draft(message='A changed message under an existing key.'))[0],409);self.assertEqual(len(self.receiver.calls),1)
 def test_06_concurrent_submissions_share_one_dispatch(self):
  key=str(uuid.uuid4())
  with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:results=list(pool.map(lambda _:self.submit(key),range(6)))
  self.assertTrue(all(x[0] in (200,202) for x in results),results);self.assertEqual(self.submit(key)[0],200);self.assertEqual(len(self.receiver.records),1);self.assertEqual(len(self.receiver.calls),1);self.assertEqual(self.lab.sql('SELECT attempts FROM evlab.public_enquiries'),'1')
 def test_07_uncertain_ack_retry_recovers_same_receipt(self):
  key=str(uuid.uuid4());self.receiver.mode='drop-ack';self.assertEqual(self.submit(key)[2]['error']['code'],'ENQUIRY_UNCONFIRMED');self.assertEqual(len(self.receiver.records),1);receipt=self.receiver.records[key]['receipt'];self.age();self.receiver.mode='accept';retry=self.submit(key);self.assertEqual(retry[0],200,retry[2]);self.assertEqual(retry[2]['receiptId'],receipt);self.assertEqual(len(self.receiver.records),1);self.assertEqual(len(self.receiver.calls),2)
 def test_08_restart_recovers_original_logical_submission(self):
  key=str(uuid.uuid4());self.receiver.mode='drop-ack';self.assertEqual(self.submit(key)[0],503);self.lab.stop_api();self.lab.start_api();self.age();self.receiver.mode='accept';self.assertEqual(self.submit(key)[0],200);self.assertEqual(len(self.receiver.records),1);self.assertEqual(self.lab.sql('SELECT attempts FROM evlab.public_enquiries'),'2')
 def test_09_active_lease_has_pending_state_without_another_delivery(self):
  key=str(uuid.uuid4());self.receiver.mode='hang'
  with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
   future=pool.submit(self.submit,key);self.assertTrue(self.receiver.received.wait(5));pending=self.submit(key);self.assertEqual(pending[0],202,pending[2]);self.assertEqual(pending[2]['state'],'Pending');self.assertEqual(future.result()[0],503)
  self.assertEqual(len(self.receiver.calls),1)
 def test_10_cooldown_and_maximum_attempts(self):
  self.receiver.mode='reject';key=str(uuid.uuid4());self.assertEqual(self.submit(key)[0],503);self.assertEqual(self.submit(key)[2]['error']['code'],'ENQUIRY_COOLDOWN')
  for _ in range(2):self.age();self.assertEqual(self.submit(key)[0],503)
  self.age();self.assertEqual(self.submit(key)[2]['error']['code'],'ENQUIRY_ATTEMPTS_EXHAUSTED');self.assertEqual(len(self.receiver.calls),3)
 def test_11_configuration_change_never_resends_under_new_destination_binding(self):
  key=str(uuid.uuid4());self.receiver.mode='drop-ack';self.assertEqual(self.submit(key)[0],503);self.age();self.configure(secret='OTHER_SECRET_'+'y'*40);self.assertEqual(self.submit(key)[2]['error']['code'],'ENQUIRY_CONFIGURATION_CHANGED');self.assertEqual(len(self.receiver.calls),1)
 def test_12a_confirmed_receipt_survives_receiver_rotation_without_dispatch(self):
  key=str(uuid.uuid4());first=self.submit(key);self.assertEqual(first[0],200);self.configure(secret='ROTATED_SECRET_'+'z'*40);self.assertEqual(self.submit(key)[2],first[2]);self.assertEqual(len(self.receiver.calls),1)
 def test_12_admission_budget_preserves_existing_receipt(self):
  key=str(uuid.uuid4());self.assertEqual(self.submit(key)[0],200)
  for _ in range(59):
   new=str(uuid.uuid4());self.lab.sql(f"INSERT INTO evlab.public_enquiries SELECT '{new}',md5('{new}')||md5('{new}'),salt,input_hash,configuration_hash,state,lease,attempts,receipt_id,created_at,updated_at,lease_until FROM evlab.public_enquiries LIMIT 1;")
  self.assertEqual(self.submit()[2]['error']['code'],'ENQUIRY_RATE_LIMIT');self.assertEqual(self.submit(key)[0],200);self.assertEqual(len(self.receiver.calls),1)
 def test_13_receiver_errors_never_become_success_or_leak_body(self):
  for mode in ['reject','wrong-key','wrong-id','oversize','redirect','hang']:
   with self.subTest(mode=mode):
    self.receiver.mode=mode;started=time.monotonic();result=self.submit();self.assertEqual(result[0],503,result[2]);self.assertLess(time.monotonic()-started,5);self.assertNotIn('PRIVATE_UNTRUSTED',json.dumps(result[2]));self.assertNotIn('receiptId',result[2])
  self.assertEqual(self.receiver.unexpected_gets,0)
 def test_14_same_origin_and_query_boundary(self):
  self.assertEqual(self.submit(headers={'Origin':'http://attacker.invalid'})[0],403);self.assertEqual(self.submit(headers={'Origin':'','Authorization':'Bearer unrelated'})[0],403);self.assertEqual(self.lab.request('GET','/api/public/enquiries/config?target=other',identity=None)[0],400);self.assertFalse(self.receiver.calls)
 def test_15_database_failure_before_admission_sends_nothing(self):
  self.lab.stop_db()
  try:self.assertEqual(self.submit()[0],503);self.assertFalse(self.receiver.calls)
  finally:self.lab.start_db()
  self.assertEqual(self.submit()[0],200)
 def test_16_receiver_acceptance_then_persistence_failure_is_unconfirmed_and_recovers(self):
  key=str(uuid.uuid4());self.receiver.mode='stop-db';result=self.submit(key);self.assertEqual(result[0],503,result[2]);self.assertEqual(len(self.receiver.records),1);receipt=self.receiver.records[key]['receipt'];self.lab.start_db();self.age();self.receiver.mode='accept';retry=self.submit(key);self.assertEqual(retry[0],200,retry[2]);self.assertEqual(retry[2]['receiptId'],receipt);self.assertEqual(len(self.receiver.records),1)
 def test_17_metadata_expiry_and_log_privacy(self):
  self.assertEqual(self.submit()[0],200);self.lab.sql("UPDATE evlab.public_enquiries SET created_at=now()-INTERVAL '8 days';");self.assertEqual(self.submit()[0],200);self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.public_enquiries'),'1');log=(self.lab.output/'api.log').read_text();self.assertNotIn('PRIVATE_ENQUIRY',log);self.assertNotIn('private-enquiry@example.test',log);self.assertNotIn(self.receiver.secret,log)
if __name__=='__main__':unittest.main(verbosity=2)
