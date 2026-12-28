"""Owned transparent PG framing relay. Holds one original idle ReadyForQuery only.

No SQL, parameter, result, credential or cancel-secret logging/retention. Marker
constants must be extracted from the separately pinned product source and reviewed.
"""
import errno,socket,struct,threading,time
MAX_PACKET=1024*1024
class ProxyFault(RuntimeError):pass

def need(value,code):
 if not value:raise ProxyFault(code)

def classify_query(payload,markers):
 # The bytes exist only while forwarding this message. No query is recorded.
 if payload==b'BEGIN\0':return 'Begin'
 if payload==b'COMMIT\0':return 'Commit'
 for name,sql in markers.items():
  if payload==sql.encode('utf8')+b'\0':return name
 return 'Other'

def parse_sql(payload):
 # Parse packet: statement-name NUL, query NUL, int16 parameter count+OIDs.
 start=payload.find(b'\0');need(start>=0,'PG_PARSE_NAME_REQUIRED');end=payload.find(b'\0',start+1);need(end>=0 and len(payload)>=end+3,'PG_PARSE_QUERY_REQUIRED')
 count=struct.unpack('!H',payload[end+1:end+3])[0];need(len(payload)==end+3+4*count,'PG_PARSE_TYPES_REQUIRED');return payload[start+1:end+1]

class ConnectionLifetime:
 """Coordinate only this pair's EOF; preserve a peer's remaining response bytes."""
 def __init__(self,front,back):
  self.front=front;self.back=back;self.lock=threading.Lock();self.eof_directions=set();self.closed=False
 def _close(self):
  self.closed=True
  for endpoint in [self.front,self.back]:
   try:endpoint.shutdown(socket.SHUT_RDWR)
   except OSError:pass
   endpoint.close()
 def eof(self,frontend):
  with self.lock:
   if self.closed:return
   need(frontend not in self.eof_directions,'DUPLICATE_LINK_EOF_REQUIRED');self.eof_directions.add(frontend)
   # TCP EOF is directional. Forward FIN without closing the other reader,
   # which may still carry the backend's final response after a half-close.
   try:(self.back if frontend else self.front).shutdown(socket.SHUT_WR)
   except OSError as error:
    if error.errno!=errno.ENOTCONN:raise
   if len(self.eof_directions)==2:self._close()
 def abort(self):
  with self.lock:
   if not self.closed:self._close()

class TransactionWitness:
 def __init__(self,markers):
  need(set(markers)=={'Grant','ProjectionContent','LiveContent'},'EXACT_PRODUCT_MARKERS_REQUIRED');self.markers=markers;self.lock=threading.Lock();self.current=None;self.command=None;self.begun=False;self.target=False;self.grants=0;self.before_content=0;self.content=0;self.live=0;self.backend_pid=None;self.messages=0
 def frontend(self,tag,payload,claim_target=False):
  if tag not in[b'Q',b'P']:return
  kind=classify_query(payload if tag==b'Q'else parse_sql(payload),self.markers)
  with self.lock:
   need(self.current is None,'PG_QUERY_PIPELINING_UNSUPPORTED');self.current=kind;self.command=None
   if kind=='Begin':
    self.begun=False;self.target=claim_target;self.grants=0;self.before_content=0;self.content=0;self.live=0
 def backend(self,tag,payload):
  with self.lock:
   self.messages+=1
   if tag==b'K':
    need(len(payload)==8 and self.backend_pid is None,'EXACT_BACKEND_KEY_REQUIRED');self.backend_pid=struct.unpack('!I',payload[:4])[0] # Cancel secret is not retained.
   if tag==b'C':self.command='Commit'if payload==b'COMMIT\0'else'Begin'if payload==b'BEGIN\0'else'OneRow'if payload==b'SELECT 1\0'else'Other'
   if tag!=b'Z':return False
   need(payload in[b'I',b'T',b'E'],'PG_READY_STATE_REQUIRED');kind=self.current;command=self.command
   if kind=='Begin':
    if self.target:need(command=='Begin'and payload==b'T','EXACT_PRODUCT_BEGIN_REQUIRED')
    self.begun=command=='Begin'and payload==b'T'
   elif self.target and self.begun:
    if kind=='Grant':
     need(command=='OneRow'and payload==b'T'and self.grants<4,'ACTUAL_ONE_ROW_GRANT_RECEIPT_REQUIRED');self.grants+=1
    elif kind=='ProjectionContent':
     need(command=='OneRow'and payload==b'T'and self.content==0 and self.grants==2,'PRODUCT_CONTENT_AFTER_INITIAL_GRANTS_REQUIRED');self.content=1;self.before_content=self.grants
    elif kind=='LiveContent':
     need(command=='OneRow'and payload==b'T'and self.content==1 and self.grants==4 and self.live==0,'LIVE_CONTENT_AFTER_FINAL_GRANTS_REQUIRED');self.live=1
   target=kind=='Commit'and self.target and self.begun and self.content==1 and self.live==1 and self.grants==4 and command=='Commit'and payload==b'I'
   if kind=='Commit':
    if self.target:need(target,'EXACT_ARMED_PRODUCT_COMMIT_REQUIRED')
    self.begun=False;self.target=False
   self.current=None;self.command=None;return target
 def safe(self):
  with self.lock:return {'grantReceipts':self.grants,'projectionContentReceipts':self.content,'liveContentReceipts':self.live,'backendMessages':self.messages,'backendPid':self.backend_pid}

class CommitReadyProxy:
 def __init__(self,port,backend_port,markers,deadline):
  need(type(port)is int and type(backend_port)is int and port!=backend_port,'DISTINCT_OWN_PG_PORTS_REQUIRED');need(0<deadline-time.monotonic()<=600,'BOUNDED_PROXY_CLOCK_REQUIRED');self.port=port;self.backend_port=backend_port;self.markers=markers;self.deadline=deadline;self.stop=threading.Event();self.gate=threading.Event();self.release=threading.Event();self.guard=threading.Lock();self.armed=False;self.armed_once=False;self.held=False;self.gates=0;self.links=[];self.lifetimes=[];self.threads=[];self.listener=None;self.failure=None;self.witness=None;self.target_state=None;self.started_at=None;self.released_at=None
 def start(self):
  need(self.listener is None,'OWN_PROXY_ONCE_REQUIRED');self.listener=socket.socket(socket.AF_INET,socket.SOCK_STREAM);self.listener.bind(('127.0.0.1',self.port));self.listener.listen(8);self.listener.settimeout(.2);thread=threading.Thread(target=self.accept,name='owned-pg-proxy-accept',daemon=True);self.threads.append(thread);thread.start()
 def arm(self):
  with self.guard:need(not self.armed_once and self.failure is None and not self.stop.is_set(),'OWN_PROXY_SINGLE_ARM_REQUIRED');self.armed=True;self.armed_once=True
 def fail(self,error):
  with self.guard:
   if self.failure is None:self.failure=str(error)if isinstance(error,ProxyFault)else'OWN_PROXY_TRANSPORT_FAILED'
  self.release.set();self.stop.set()
 def live(self):need(not self.stop.is_set()and time.monotonic()<self.deadline,'OWN_PROXY_CLOCK_OR_STOP')
 def exact(self,sock,size):
  out=bytearray()
  while len(out)<size:
   self.live()
   try:part=sock.recv(size-len(out))
   except socket.timeout:continue
   if not part:
    if not out:return None
    raise ProxyFault('PG_PARTIAL_MESSAGE_EOF')
   out.extend(part)
  return bytes(out)
 def accept(self):
  try:
   while not self.stop.is_set():
    self.live()
    try:front,_=self.listener.accept()
    except socket.timeout:continue
    need(len(self.links)<128,'OWN_PROXY_CONNECTION_BOUND');back=socket.create_connection(('127.0.0.1',self.backend_port),timeout=3);front.settimeout(.2);back.settimeout(.2);state=TransactionWitness(self.markers);lifetime=ConnectionLifetime(front,back);self.links.append((front,back,state));self.lifetimes.append(lifetime)
    for direction,args in [('frontend',(front,back,state,True)),('backend',(back,front,state,False))]:
     thread=threading.Thread(target=self.forward,args=(*args,lifetime),name='owned-pg-proxy-'+direction,daemon=True);self.threads.append(thread);thread.start()
  except BaseException as error:
   if not self.stop.is_set():self.fail(error)
 def forward(self,source,target,state,frontend,lifetime):
  normal_eof=False
  try:
   if frontend:
    size=self.exact(source,4)
    if size is None:normal_eof=True;return
    length=struct.unpack('!I',size)[0];need(8<=length<=MAX_PACKET,'PG_STARTUP_LENGTH_REQUIRED');payload=self.exact(source,length-4);need(payload is not None and payload[:4]==struct.pack('!I',196608),'PG_V3_PLAINTEXT_STARTUP_REQUIRED');target.sendall(size+payload)
   while not self.stop.is_set():
    header=self.exact(source,5)
    if header is None:normal_eof=True;return
    tag=header[:1];length=struct.unpack('!I',header[1:])[0];need(4<=length<=MAX_PACKET,'PG_MESSAGE_LENGTH_REQUIRED');payload=self.exact(source,length-4)if length>4 else b'';need(payload is not None,'PG_MESSAGE_BODY_REQUIRED')
    if frontend:
     kind=classify_query(payload if tag==b'Q'else parse_sql(payload),self.markers)if tag in[b'Q',b'P']else None;claim=False
     if kind=='Begin':
      with self.guard:
       if self.armed:
        need(self.target_state is None,'ONE_ARMED_TRANSACTION_REQUIRED');self.target_state=state;claim=True
     state.frontend(tag,payload,claim)
    else:
     target_commit=state.backend(tag,payload)
     with self.guard:
      gate=target_commit and self.armed and self.target_state is state
      if gate:
       need(not self.held and self.gates==0 and state.backend_pid is not None,'ONE_EXACT_COMMIT_GATE_REQUIRED');self.held=True;self.armed=False;self.gates=1;self.witness=state;self.started_at=time.monotonic();self.gate.set()
     if gate:
      while not self.release.wait(.02):self.live();need(time.monotonic()-self.started_at<8,'COMMIT_Z_HOLD_8S_BOUND')
      self.live();need(time.monotonic()-self.started_at<8,'COMMIT_Z_HOLD_8S_BOUND');self.released_at=time.monotonic()
    target.sendall(header+payload)
  except BaseException as error:
   if not self.stop.is_set():self.fail(error)
  finally:
   if normal_eof:
    try:lifetime.eof(frontend)
    except BaseException as error:
     if not self.stop.is_set():self.fail(error)
     lifetime.abort()
   else:lifetime.abort()
 def wait_held(self,seconds=4):
  need(0<seconds<=4,'OWN_GATE_WAIT_BOUND');need(self.gate.wait(seconds),'ACTUAL_TARGET_COMMIT_GATE_NOT_OBSERVED');need(self.failure is None and self.witness is not None,'OWN_PROXY_FAILED');return self.witness.safe()
 def release_once(self):
  need(self.held and self.gates==1 and not self.release.is_set(),'EXACT_HELD_GATE_RELEASE_REQUIRED');self.release.set()
 def close(self):
  self.release.set();self.stop.set()
  if self.listener:self.listener.close()
  for lifetime in self.lifetimes:lifetime.abort()
  until=time.monotonic()+3
  for thread in self.threads:thread.join(max(0,until-time.monotonic()))
  need(all(not t.is_alive()for t in self.threads),'OWN_PROXY_THREADS_REMAIN')
  with socket.socket()as probe:probe.settimeout(.2);need(probe.connect_ex(('127.0.0.1',self.port))!=0,'OWN_PROXY_LISTENER_REMAINS')
  return {'threadsGone':True,'listenerAbsent':True,'connections':len(self.links),'gates':self.gates,'failure':self.failure,'heldMilliseconds':None if self.started_at is None or self.released_at is None else round((self.released_at-self.started_at)*1000,3)}
