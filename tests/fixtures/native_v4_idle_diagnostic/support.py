"""Owned operational adapters. No application auth/authority/source implementation substitute."""
from pathlib import Path
import contextlib,hashlib,http.client,importlib.util,json,os,shutil,socket,subprocess,time,uuid
ROOT=Path(__file__).resolve().parents[3]
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value
resources=load('owned_journal_v5_resources',Path(__file__).with_name('resources.py'))
groups=load('owned_journal_http_groups',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py')
CONFIG=json.loads(Path(__file__).with_name('qualified-resources.json').read_text())
ARTIFACT=json.loads(Path(__file__).with_name('artifact.json').read_text())
BINARY=ROOT/ARTIFACT['binary']
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def private(p,v):resources.private(p,json.dumps(v,separators=(',',':')))
class Database(resources.Database):
 def initialize(self):
  self.guard();m=self.workspace/'apps/api/migrations';m.mkdir(parents=True)
  for p in sorted((ROOT/'apps/api/migrations').glob('*.sql')):shutil.copyfile(p,m/p.name)
  v=self.command([self.tool('initdb'),'-D',str(self.data),'-U','lab','-A','trust','--no-locale','-E','UTF8'],45);resources.private(self.round/'initdb-private.log',v.stdout+v.stderr);resources.need(v.returncode==0,'OWN_INITDB_FAILED')
  self.started=True;v=self.command([self.tool('pg_ctl'),'-D',str(self.data),'-l',str(self.round/'postgres-private.log'),'-o',f'-h 127.0.0.1 -p {self.port} -k {self.socket} -c max_connections=40 -c shared_buffers=32MB -c fsync=on -c synchronous_commit=on','-w','start'],30);resources.need(v.returncode==0,'OWN_PG_START_FAILED');self.db.verify_cluster()
  with(self.round/'migrations-private.log').open('x')as f:
   os.chmod(f.name,0o600)
   with contextlib.redirect_stdout(f):self.db.migrate('ev_charging_lab_test')
  resources.need(self.sql('SELECT count(*) FROM evlab.schema_migrations')=='52'and self.sql('SHOW fsync')=='on'and self.sql('SHOW synchronous_commit')=='on','OWN_CURRENT52_DURABLE_REQUIRED')
class Identity(resources.Identity):
 def __init__(self,*args):
  super().__init__(*args)
  def compose(command):
   # Exact qualified command/owner checks, with a fixture-only subprocess bound.
   self.module.assert_project_owner();self.module.settings();
   if not command or command[0]!='down':self.live()
   args=[self.a['externalTools']['docker']['path'],'compose','-p',self.project,'--env-file',str(self.state/'compose.env'),'-f',str(ROOT/'infra/identity/compose.yaml'),*command]
   child=None
   try:
    child=subprocess.Popen(args,cwd=ROOT,env=dict(os.environ,LAB_IDENTITY_PORT=str(self.port),LAB_MAILPIT_PORT=str(self.mail)),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
    out,err=child.communicate(timeout=60)
    with(self.round/'compose-bounded-private.log').open('a')as f:os.chmod(f.name,0o600);f.write(out+err)
    resources.need(child.returncode==0,'OWN_COMPOSE_FAILED')
   finally:
    if child:resources.need(groups.finish_owned_group(child)['gone'],'OWN_COMPOSE_GROUP_REMAINS')
  self.module.compose=compose
class Main:
 def __init__(self,round_dir,database,identity,live,binary_hash):
  self.round=round_dir;self.db=database;self.identity=identity;self.live=live;self.expected=binary_hash;self.port=resources.free_port({database.port,identity.port,identity.mail,identity.callback});self.origin='http://127.0.0.1:'+str(self.port);self.process=None;self.log=None
 def start(self):
  self.live();resources.need(sha(BINARY)==self.expected,'EXACT_FROZEN_MAIN_REQUIRED');config=self.round/'identity-app.json';resources.need(config.is_file()and not config.is_symlink()and config.stat().st_mode&0o777==0o600,'OWN_IDENTITY_CONFIG_REQUIRED');self.log=(self.round/'main-private.log').open('x');os.chmod(self.log.name,0o600)
  env={k:os.environ[k]for k in ['PATH','HOME','USER','LOGNAME','TMPDIR','LANG','LC_ALL']if k in os.environ}
  env.update(LAB_MODE='local',LAB_AUTH_MODE='keycloak',LAB_DB_PORT=str(self.db.port),LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_API_PORT=str(self.port),LAB_QUALIFICATION_DATA_DIR=str(self.db.data),EVLAB_LOCAL_START_DIAGNOSTICS='1',LAB_IDENTITY_CONFIG=str(config),LAB_IDENTITY_PORT=str(self.identity.port),LAB_IDENTITY_HOST='localhost',LAB_RUNNER='off',LAB_RETENTION='off',LAB_SCHEDULER='off',LAB_ASSISTANT_RUNNER='off',LAB_ASSISTANT_CONFIG=str(self.round/'absent-assistant.json'),LAB_ENQUIRY_CONFIG=str(self.round/'absent-enquiry.json'),LAB_WEBHOOK_CONFIG=str(self.round/'absent-webhooks.json'))
  self.process=subprocess.Popen([str(BINARY)],cwd=ROOT,env=env,stdout=self.log,stderr=subprocess.STDOUT,start_new_session=True)
  until=time.monotonic()+30
  while time.monotonic()<until:
   self.live()
   try:
    status,body=self.call('GET','/health/ready',None)
    if status==200 and body.get('ready')is True:return
   except OSError:pass
   resources.need(self.process.poll()is None,'OWN_MAIN_EXITED');time.sleep(.1)
  raise RuntimeError('OWN_MAIN_READY_TIMEOUT')
 def call(self,method,path,token,body=None):
  self.live();headers={'Origin':self.origin,'Content-Type':'application/json'}
  if token:headers['Authorization']='Bearer '+token
  connection=http.client.HTTPConnection('127.0.0.1',self.port,timeout=10)
  try:
   connection.request(method,path,None if body is None else json.dumps(body),headers);response=connection.getresponse();raw=response.read(16777217);resources.need(len(raw)<=16777216,'OWN_HTTP_BODY_BOUND');return response.status,json.loads(raw)if raw else None
  finally:connection.close()
 def close(self):
  result=groups.finish_owned_group(self.process)if self.process else {'gone':True,'mainExited':True}
  if self.log:self.log.close()
  with socket.socket()as s:s.settimeout(.3);closed=s.connect_ex(('127.0.0.1',self.port))!=0
  resources.need(result['gone']and result['mainExited']and closed,'OWN_MAIN_REMAINS');return{'groupGone':True,'listenerAbsent':True}
