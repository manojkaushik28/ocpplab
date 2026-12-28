"""Dedicated native Main fixture; imported only after artifact/release guards.

WorkspaceLab provides its original schema/PG lifecycle; only the allocator and
owned binary launch are scoped here. No normal binary, fake HTTP or Node backend.
"""
from pathlib import Path
import http.client,importlib.util,os,subprocess,sys,time

def module(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

def create(root,binary,live):
 scripts=str(root/'scripts')
 if scripts not in sys.path:sys.path.insert(0,scripts)
 workspace=module('mounted_validated_workspace',root/'scripts/workspace_lab.py')
 ports=module('mounted_validated_allocator',root/'tests/fixtures/native_journal_iam_http/resources.py')
 groups=module('mounted_validated_groups',root/'tests/fixtures/offline_trace/qualification/owned-group-v2.py')
 used=set()
 def allocate():
  selected=ports.free_port(used);used.add(selected);return selected
 class Lab(workspace.WorkspaceLab):
  def __init__(self):
   super().__init__();self.children=[];self.group_results={};self.output.chmod(0o700)
  def start_api(self):
   live();self.guard()
   if binary.is_symlink()or not binary.is_file()or self.port in ports.NORMAL_EXCLUDED_PORTS:raise RuntimeError('DEDICATED_NATIVE_MAIN_REQUIRED')
   self.log=(self.output/'api.log').open('a');os.chmod(self.log.name,0o600)
   env={k:v for k,v in os.environ.items()if not k.startswith(('LAB_','EVLAB_','NODE_','PERRY_','PG','DYLD_'))}
   env.update(LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace.DATABASE,LAB_API_PORT=str(self.port),LAB_QUALIFICATION_DATA_DIR=str(self.db.DATA),LAB_RUNNER='off',LAB_RETENTION='off',LAB_SCHEDULER='off',LAB_ASSISTANT_RUNNER='off',LAB_IDENTITY_CONFIG=str(self.output/'absent-identity.json'),LAB_ASSISTANT_CONFIG=str(self.output/'absent-assistant.json'),LAB_ENQUIRY_CONFIG=str(self.output/'absent-enquiry.json'),LAB_WEBHOOK_CONFIG=str(self.output/'absent-webhook.json'))
   self.process=subprocess.Popen([str(binary)],cwd=root,env=env,stdout=self.log,stderr=subprocess.STDOUT,start_new_session=True);self.children.append(self.process)
   for _ in range(200):
    live()
    try:
     if self.request('GET','/health/ready',identity=None)[0]==200:break
    except(OSError,http.client.HTTPException):pass
    if self.process.poll()is not None:raise RuntimeError('OWNED_NATIVE_MAIN_EXITED')
    time.sleep(.05)
   else:raise RuntimeError('OWNED_NATIVE_READINESS_REQUIRED')
   for identity in ('admin','engineer','viewer'):
    status,headers,_=self.request('POST','/api/dev/session',{'identity':identity},identity=None)
    if status!=200:raise RuntimeError('DEVELOPMENT_SESSION_REQUIRED')
    self.cookies[identity]=next(value for name,value in headers.items()if name.lower()=='set-cookie').split(';')[0]
  def stop_api(self):
   if self.process:
    result=self.group_results.get(self.process)
    if result is None:result=groups.finish_owned_group(self.process);self.group_results[self.process]=result
    if not result['gone']or not result['mainExited']:raise RuntimeError('OWNED_NATIVE_GROUP_REMAINS')
   if self.log:self.log.close();self.log=None
  def request(self,method,path,body=None,identity='engineer',key=None,headers=None):
   live();connection=http.client.HTTPConnection('127.0.0.1',self.port,timeout=10)
   outgoing={'Origin':self.origin,'Content-Type':'application/json'}
   if identity:outgoing['Cookie']=self.cookies[identity]
   if key:outgoing['Idempotency-Key']=key
   outgoing.update(headers or {})
   import json
   data=None if body is None else json.dumps(body,ensure_ascii=False,separators=(',',':')).encode('utf8')
   try:
    connection.request(method,path,data,outgoing);response=connection.getresponse();payload=response.read(2*16*1024*1024+32768+1);self.last_response_bytes=len(payload);
    if len(payload)>2*16*1024*1024+32768:raise RuntimeError('COMPLETE_RESPONSE_BOUND_REQUIRED')
    declared=response.getheader('Content-Length')
    if declared is not None and int(declared)!=len(payload):raise RuntimeError('COMPLETE_RESPONSE_LENGTH_REQUIRED')
    value=json.loads(payload.decode('utf8'))if'application/json'in response.getheader('Content-Type','')else payload.decode('utf8');self.requests.append({'method':method,'path':path.split('?')[0],'status':response.status});return response.status,dict(response.getheaders()),value
   finally:connection.close()
  def raw_request(self,method,path,data,headers=None,identity='engineer',key=None):
   live();connection=http.client.HTTPConnection('127.0.0.1',self.port,timeout=10);outgoing={'Origin':self.origin,'Content-Type':'application/json'}
   if identity:outgoing['Cookie']=self.cookies[identity]
   if key:outgoing['Idempotency-Key']=key
   outgoing.update(headers or {})
   try:
    connection.request(method,path,data,outgoing);response=connection.getresponse();payload=response.read(2*16*1024*1024+32768+1);self.last_response_bytes=len(payload);
    if len(payload)>2*16*1024*1024+32768:raise RuntimeError('COMPLETE_RESPONSE_BOUND_REQUIRED')
    return response.status,dict(response.getheaders()),payload
   finally:connection.close()
 old=workspace.free_port
 try:workspace.free_port=allocate;lab=Lab()
 finally:workspace.free_port=old
 return lab
