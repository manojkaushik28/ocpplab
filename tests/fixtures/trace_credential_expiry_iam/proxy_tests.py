"""Prepared closed relay mechanics vectors; no auth/product imports or service."""
from pathlib import Path
import errno,importlib.util,socket,struct,threading,time,unittest
P=Path(__file__).with_name('pg_commit_proxy.py');spec=importlib.util.spec_from_file_location('controlled_pg_commit_proxy',P);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
MARKERS={'Grant':'SELECT controlled_grant','ProjectionContent':'SELECT controlled_projection','LiveContent':'SELECT controlled_live'}
def query(state,kind,tag=b'Q',armed=False):
 text={'Begin':'BEGIN','Commit':'COMMIT'}.get(kind,MARKERS.get(kind,'SELECT setup_value'))
 payload=text.encode()+b'\0'
 if tag==b'P':payload=b'\0'+payload+b'\0\0'
 state.frontend(tag,payload,armed)
 command=b'BEGIN\0'if kind=='Begin'else b'COMMIT\0'if kind=='Commit'else b'SELECT 1\0';state.backend(b'C',command);return state.backend(b'Z',b'I'if kind=='Commit'else b'T')
def target(state):
 query(state,'Begin',armed=True)
 for kind in ['Grant','Grant','ProjectionContent','Grant','Grant','LiveContent']:query(state,kind,tag=b'P'if kind=='Grant'else b'Q')
 return query(state,'Commit')
class ClosedProxyVectors(unittest.TestCase):
 def test_exact_commit_and_no_arbitrary_text_matching(self):
  self.assertEqual(m.classify_query(b'COMMIT\0',MARKERS),'Commit')
  for value in [b'COMMIT;\0',b' commit\0',b'COMMIT\n\0',b'BEGIN;COMMIT\0',b'SELECT \'COMMIT\'\0'] :self.assertNotEqual(m.classify_query(value,MARKERS),'Commit')
 def test_parse_extracts_only_query_and_rejects_malformed_oid_count(self):
  self.assertEqual(m.parse_sql(b'\0COMMIT\0\0\0'),b'COMMIT\0')
  for v in [b'x',b'\0x\0',b'\0x\0\0\1',b'\0x\0\0\0extra']:
   with self.assertRaises(m.ProxyFault):m.parse_sql(v)
 def test_unarmed_envelope_transaction_does_not_require_projection_sequence(self):
  s=m.TransactionWitness(MARKERS);query(s,'Begin');query(s,'Grant');query(s,'LiveContent');self.assertFalse(query(s,'Commit'));self.assertEqual(s.grants,0)
 def test_unrelated_setup_then_positive_then_armed_target_same_connection(self):
  s=m.TransactionWitness(MARKERS);query(s,'Other');query(s,'Begin')
  for k in ['Grant','Grant','ProjectionContent','Grant','Grant','LiveContent']:query(s,k)
  self.assertFalse(query(s,'Commit'));self.assertTrue(target(s));self.assertEqual(s.grants,4);self.assertEqual(s.content,1)
 def test_begin_resets_previous_counters(self):
  s=m.TransactionWitness(MARKERS);self.assertTrue(target(s));self.assertTrue(target(s));self.assertEqual(s.grants,4)
 def test_armed_missing_grants_fails_instead_of_selecting_later_commit(self):
  s=m.TransactionWitness(MARKERS);query(s,'Begin',armed=True)
  with self.assertRaisesRegex(m.ProxyFault,'EXACT_ARMED_PRODUCT_COMMIT_REQUIRED'):query(s,'Commit')
 def test_wrong_content_order_fails(self):
  s=m.TransactionWitness(MARKERS);query(s,'Begin',armed=True)
  with self.assertRaisesRegex(m.ProxyFault,'PRODUCT_CONTENT_AFTER_INITIAL_GRANTS_REQUIRED'):query(s,'ProjectionContent')
 def test_zero_grant_row_not_an_actual_receipt(self):
  s=m.TransactionWitness(MARKERS);query(s,'Begin',armed=True);s.frontend(b'Q',MARKERS['Grant'].encode()+b'\0');s.backend(b'C',b'SELECT 0\0')
  with self.assertRaisesRegex(m.ProxyFault,'ACTUAL_ONE_ROW_GRANT_RECEIPT_REQUIRED'):s.backend(b'Z',b'T')
 def test_duplicate_content_and_extra_grant_rejected(self):
  s=m.TransactionWitness(MARKERS);query(s,'Begin',armed=True)
  for k in ['Grant','Grant','ProjectionContent']:query(s,k)
  with self.assertRaises(m.ProxyFault):query(s,'ProjectionContent')
  s=m.TransactionWitness(MARKERS);query(s,'Begin',armed=True)
  for k in ['Grant','Grant','ProjectionContent','Grant','Grant']:query(s,k)
  with self.assertRaises(m.ProxyFault):query(s,'Grant')
 def test_commit_must_be_confirmed_by_original_backend(self):
  s=m.TransactionWitness(MARKERS);query(s,'Begin',armed=True)
  for k in ['Grant','Grant','ProjectionContent','Grant','Grant','LiveContent']:query(s,k)
  s.frontend(b'Q',b'COMMIT\0');s.backend(b'C',b'ROLLBACK\0')
  with self.assertRaises(m.ProxyFault):s.backend(b'Z',b'I')
 def test_backend_key_retains_pid_only_and_rejects_duplicate(self):
  s=m.TransactionWitness(MARKERS);s.backend(b'K',struct.pack('!II',1234,987654));self.assertEqual(s.safe()['backendPid'],1234);self.assertNotIn('987654',repr(s.__dict__))
  with self.assertRaises(m.ProxyFault):s.backend(b'K',struct.pack('!II',1234,987654))
 def test_pipelining_unsupported_fail_closed(self):
  s=m.TransactionWitness(MARKERS);s.frontend(b'Q',b'SELECT setup\0')
  with self.assertRaises(m.ProxyFault):s.frontend(b'Q',b'COMMIT\0')
 def test_arm_once_and_no_synthetic_release(self):
  p=m.CommitReadyProxy(49161,49162,MARKERS,time.monotonic()+30)
  with self.assertRaises(m.ProxyFault):p.release_once()
  p.arm()
  with self.assertRaises(m.ProxyFault):p.arm()
 def test_fragmented_loopback_byte_forwarding_and_only_ready_z_held(self):
  def bind_listener(excluded):
   for port in range(49300,49340):
    if port in excluded:continue
    sock=socket.socket()
    try:sock.bind(('127.0.0.1',port))
    except OSError:sock.close();continue
    sock.listen(1);sock.settimeout(3);return sock,port
   self.fail('OWN_CONTROLLED_CALIBRATION_PORT_REQUIRED')
  listener,backend_port=bind_listener(set());probe,proxy_port=bind_listener({backend_port});probe.close();proxy=m.CommitReadyProxy(proxy_port,backend_port,MARKERS,time.monotonic()+20);received=[];backend_errors=[];client=None
  def read(sock,n):
   out=b''
   while len(out)<n:
    piece=sock.recv(n-len(out))
    if not piece:raise AssertionError('CONTROLLED_PACKET_EOF')
    out+=piece
   return out
  def packet(tag,body):return tag+struct.pack('!I',len(body)+4)+body
  def server():
   conn=None
   try:
    conn,_=listener.accept();conn.settimeout(3);size=read(conn,4);body=read(conn,struct.unpack('!I',size)[0]-4);received.append(size+body);conn.sendall(packet(b'R',struct.pack('!I',0))+packet(b'K',struct.pack('!II',12345,67890))+packet(b'Z',b'I'));inside=False
    for _ in range(17):
     header=read(conn,5);body=read(conn,struct.unpack('!I',header[1:])[0]-4);received.append(header+body)
     if body==b'BEGIN\0':inside=True;command=b'BEGIN\0'
     elif body==b'COMMIT\0':inside=False;command=b'COMMIT\0'
     else:command=b'SELECT 1\0'
     value=packet(b'C',command)+packet(b'Z',b'T'if inside else b'I');conn.sendall(value[:2]);conn.sendall(value[2:])
   except BaseException as error:backend_errors.append(type(error).__name__)
   finally:
    if conn:conn.close()
  thread=threading.Thread(target=server,name='owned-synthetic-pg-backend',daemon=True);thread.start();proxy.start()
  def until_ready():
   frames=[]
   while True:
    header=read(client,5);body=read(client,struct.unpack('!I',header[1:])[0]-4);frames.append(header+body)
    if header[:1]==b'Z':return frames
  try:
   client=socket.create_connection(('127.0.0.1',proxy_port),timeout=3);client.settimeout(3);startup=struct.pack('!I',196608)+b'user\0controlled\0\0';startup=struct.pack('!I',len(startup)+4)+startup;client.sendall(startup[:3]);client.sendall(startup[3:]);self.assertEqual(until_ready()[-1],packet(b'Z',b'I'))
   # Unrelated setup then positive read run before the single armed target.
   recipe=['Other','Begin','Grant','Grant','ProjectionContent','Grant','Grant','LiveContent','Commit']
   expected=[startup]
   for kind in recipe:
    sql={'Begin':'BEGIN','Commit':'COMMIT'}.get(kind,MARKERS.get(kind,'SELECT setup_value'));frame=packet(b'Q',sql.encode()+b'\0');expected.append(frame);client.sendall(frame);until_ready()
   proxy.arm()
   for kind in ['Begin','Grant','Grant','ProjectionContent','Grant','Grant','LiveContent']:
    sql={'Begin':'BEGIN'}.get(kind,MARKERS.get(kind));frame=packet(b'Q',sql.encode()+b'\0');expected.append(frame);client.sendall(frame);until_ready()
   frame=packet(b'Q',b'COMMIT\0');expected.append(frame);client.sendall(frame);witness=proxy.wait_held();self.assertEqual(witness['backendPid'],12345);self.assertEqual(witness['grantReceipts'],4);self.assertEqual(read(client,5),b'C'+struct.pack('!I',11));self.assertEqual(read(client,7),b'COMMIT\0');client.settimeout(.1)
   with self.assertRaises(socket.timeout):client.recv(1)
   client.settimeout(3);proxy.release_once();self.assertEqual(read(client,6),packet(b'Z',b'I'));self.assertEqual(received,expected);self.assertEqual(proxy.gates,1)
  finally:
   if client:client.close()
   result=proxy.close();listener.close();thread.join(3)
  self.assertFalse(thread.is_alive());self.assertEqual(backend_errors,[]);self.assertTrue(result['threadsGone']);self.assertTrue(result['listenerAbsent'])
 def listener(self,excluded):
  for port in range(49400,49440):
   if port in excluded:continue
   sock=socket.socket()
   try:sock.bind(('127.0.0.1',port))
   except OSError:sock.close();continue
   sock.listen(2);sock.settimeout(3);return sock,port
  self.fail('OWN_LIFECYCLE_CALIBRATION_PORT_REQUIRED')
 @staticmethod
 def packet(tag,body):return tag+struct.pack('!I',len(body)+4)+body
 @staticmethod
 def read_exact(sock,n):
  value=b''
  while len(value)<n:
   part=sock.recv(n-len(value))
   if not part:raise EOFError('CONTROLLED_PACKET_EOF')
   value+=part
  return value
 def read_frame(self,sock):
  header=self.read_exact(sock,5);return header[:1],self.read_exact(sock,struct.unpack('!I',header[1:])[0]-4)
 def ready(self,sock):
  frames=[]
  while True:
   tag,body=self.read_frame(sock);frames.append((tag,body))
   if tag==b'Z':return frames
 def normal_lifecycle(self,count,half_close_before_response):
  listener,backend_port=self.listener(set());reservation,proxy_port=self.listener({backend_port});reservation.close();proxy=m.CommitReadyProxy(proxy_port,backend_port,MARKERS,time.monotonic()+20);errors=[];accepted=[];client=None
  def server():
   conn=None
   try:
    for index in range(count):
     conn,_=listener.accept();conn.settimeout(3);accepted.append(index);length=struct.unpack('!I',self.read_exact(conn,4))[0];self.read_exact(conn,length-4);conn.sendall(self.packet(b'R',struct.pack('!I',0))+self.packet(b'K',struct.pack('!II',1000+index,8888))+self.packet(b'Z',b'I'))
     self.assertEqual(self.read_frame(conn),(b'Q',b'SELECT setup_value\0'))
     if half_close_before_response:self.assertEqual(conn.recv(1),b'')
     conn.sendall(self.packet(b'C',b'SELECT 1\0')+self.packet(b'Z',b'I'))
     if not half_close_before_response:
      self.assertEqual(self.read_frame(conn),(b'X',b''));self.assertEqual(conn.recv(1),b'')
     conn.close();conn=None
   except BaseException as error:errors.append(type(error).__name__)
   finally:
    if conn:conn.close()
  thread=threading.Thread(target=server,name='owned-lifecycle-backend',daemon=True);thread.start();proxy.start()
  try:
   for index in range(count):
    client=socket.create_connection(('127.0.0.1',proxy_port),timeout=3);client.settimeout(3);body=struct.pack('!I',196608)+b'user\0controlled\0\0';client.sendall(struct.pack('!I',len(body)+4)+body);self.assertEqual(self.ready(client)[-1],(b'Z',b'I'));client.sendall(self.packet(b'Q',b'SELECT setup_value\0'))
    if half_close_before_response:client.shutdown(socket.SHUT_WR)
    self.assertEqual(self.ready(client),[(b'C',b'SELECT 1\0'),(b'Z',b'I')])
    if not half_close_before_response:client.sendall(self.packet(b'X',b''));client.shutdown(socket.SHUT_WR)
    self.assertEqual(client.recv(1),b'');client.close();client=None
    until=time.monotonic()+2
    while (len(proxy.lifetimes)<=index or not proxy.lifetimes[index].closed)and time.monotonic()<until:time.sleep(.01)
    self.assertTrue(proxy.lifetimes[index].closed);self.assertFalse(proxy.stop.is_set());self.assertIsNone(proxy.failure)
   self.assertEqual(len(proxy.links),count);self.assertEqual(proxy.gates,0)
  finally:
   if client:client.close()
   result=proxy.close();listener.close();thread.join(3)
  self.assertEqual(accepted,list(range(count)));self.assertEqual(errors,[]);self.assertFalse(thread.is_alive());self.assertTrue(result['threadsGone']);self.assertIsNone(result['failure'])
 def test_two_completed_connections_remain_independent_after_first_eof(self):
  self.normal_lifecycle(2,False)
 def test_frontend_half_close_preserves_pending_backend_response(self):
  self.normal_lifecycle(1,True)
 def test_partial_packet_eof_still_stops_proxy_as_real_protocol_failure(self):
  listener,backend_port=self.listener(set());reservation,proxy_port=self.listener({backend_port});reservation.close();proxy=m.CommitReadyProxy(proxy_port,backend_port,MARKERS,time.monotonic()+20);errors=[];client=None
  def server():
   conn=None
   try:
    conn,_=listener.accept();conn.settimeout(3);length=struct.unpack('!I',self.read_exact(conn,4))[0];self.read_exact(conn,length-4);conn.sendall(self.packet(b'R',struct.pack('!I',0))+self.packet(b'K',struct.pack('!II',1234,5678))+self.packet(b'Z',b'I'))
    while conn.recv(1024):pass
   except BaseException as error:errors.append(type(error).__name__)
   finally:
    if conn:conn.close()
  thread=threading.Thread(target=server,name='owned-malformed-backend',daemon=True);thread.start();proxy.start()
  try:
   client=socket.create_connection(('127.0.0.1',proxy_port),timeout=3);client.settimeout(3);body=struct.pack('!I',196608)+b'user\0controlled\0\0';client.sendall(struct.pack('!I',len(body)+4)+body);self.ready(client);client.sendall(b'Q'+struct.pack('!I',10)+b'ab');client.shutdown(socket.SHUT_WR)
   until=time.monotonic()+2
   while proxy.failure is None and time.monotonic()<until:time.sleep(.01)
   self.assertEqual(proxy.failure,'PG_PARTIAL_MESSAGE_EOF');self.assertTrue(proxy.stop.is_set());self.assertEqual(proxy.gates,0)
  finally:
   if client:client.close()
   result=proxy.close();listener.close();thread.join(3)
  self.assertEqual(errors,[]);self.assertFalse(thread.is_alive());self.assertTrue(result['threadsGone'])
 def test_unexpected_shutdown_error_is_not_swallowed_as_normal_eof(self):
  class Endpoint:
   def __init__(self,fail=False):self.fail=fail;self.closed=False
   def shutdown(self,mode):
    if self.fail:raise OSError(errno.EIO,'controlled')
   def close(self):self.closed=True
  front,back=Endpoint(),Endpoint(True);lifetime=m.ConnectionLifetime(front,back)
  try:
   with self.assertRaises(OSError)as observed:lifetime.eof(True)
   self.assertEqual(observed.exception.errno,errno.EIO);self.assertFalse(lifetime.closed)
  finally:lifetime.abort()
  self.assertTrue(front.closed and back.closed)
if __name__=='__main__':unittest.main(verbosity=2)
