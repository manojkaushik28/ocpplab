"""Owned operational dependencies only; no auth, grant or HTTP implementation stub."""
from pathlib import Path
import contextlib,hashlib,http.client,importlib.util,json,os,shutil,socket,subprocess,time
ROOT=Path(__file__).resolve().parents[3]
BASE=ROOT/'.local/dev078-preupgrade-trace-credential'

def need(v,c):
 if not v:raise RuntimeError(c)
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

def adapters(config):
 support=load('preupgrade_qualified_support',ROOT/'tests/fixtures/native_journal_iam_http/support.py');res=support.resources;groups=support.groups
 class Database(res.Database):
  def guard(self):
   need(self.round.parent==BASE and self.round==self.round.resolve()and not self.round.is_symlink()and self.round.stat().st_uid==os.getuid()and self.data==self.round/'postgres'and self.workspace==self.round/'workspace'and self.db.DATA==self.data and self.socket.parent==Path('/private/tmp')and self.socket.name.startswith('evlab-journal-iam-')and not self.socket.is_symlink(),'OWN_PREUPGRADE_DATABASE_REQUIRED')
  def initialize(self):
   self.guard();folder=self.workspace/'apps/api/migrations';folder.mkdir(parents=True)
   selected=[p for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))if int(p.name[:3])<=51];need(len(selected)==51,'EXACT_OLD51_REQUIRED')
   for p in selected:shutil.copyfile(p,folder/p.name)
   v=self.command([self.tool('initdb'),'-D',str(self.data),'-U','lab','-A','trust','--no-locale','-E','UTF8'],60);res.private(self.round/'initdb-private.log',v.stdout+v.stderr);need(v.returncode==0,'OWN_INITDB_FAILED')
   self.started=True;v=self.command([self.tool('pg_ctl'),'-D',str(self.data),'-l',str(self.round/'postgres-private.log'),'-o',f'-h 127.0.0.1 -p {self.port} -k {self.socket} -c max_connections=40 -c shared_buffers=32MB -c fsync=on -c synchronous_commit=on','-w','start'],30);need(v.returncode==0,'OWN_PG_START_FAILED');self.db.verify_cluster()
   self.migrate();need(self.sql('SELECT count(*)FROM evlab.schema_migrations')=='51'and self.sql('SHOW fsync')=='on'and self.sql('SHOW synchronous_commit')=='on','ACTUAL_OLD51_DURABLE_REQUIRED')
  def migrate(self):
   self.guard();self.live()
   with(self.round/'migrate-private.log').open('a')as f:
    os.chmod(f.name,0o600)
    with contextlib.redirect_stdout(f):self.db.migrate('ev_charging_lab_test')
  def upgrade52(self):
   self.guard();folder=self.workspace/'apps/api/migrations';need(len(list(folder.glob('*.sql')))==51,'ONLY51_BEFORE_UPGRADE_REQUIRED');source=ROOT/'apps/api/migrations/052_offline_trace_payloads.sql';need(source.is_file(),'CANONICAL052_REQUIRED');shutil.copyfile(source,folder/source.name);self.migrate();need(self.sql('SELECT count(*)FROM evlab.schema_migrations')=='52','ACTUAL_UPGRADE52_REQUIRED')
 class Identity(support.Identity):
  def guard(self):
   need(self.round.parent==BASE and self.round==self.round.resolve()and not self.round.is_symlink(),'OWN_PREUPGRADE_IDENTITY_REQUIRED');return super().guard()
 class Main:
  def __init__(self,round_dir,db,identity,live,artifact,phase,port=None):
   need(phase in('old113','new117'),'CLOSED_MAIN_GENERATION_REQUIRED');self.round=round_dir;self.db=db;self.identity=identity;self.live=live;self.phase=phase;self.artifact=artifact;self.binary=ROOT/artifact['binary'];self.process=None;self.log=None;self.closed=False
   self.port=res.free_port({db.port,identity.port,identity.mail,identity.callback})if port is None else port;need(self.port not in{db.port,identity.port,identity.mail,identity.callback}|res.NORMAL_EXCLUDED_PORTS,'OWN_MAIN_PORT_REQUIRED');self.origin='http://127.0.0.1:'+str(self.port)
  def start(self):
   self.live();need(hashlib.sha256(self.binary.read_bytes()).hexdigest()==self.artifact['sha256'],'EXACT_MAIN_ARTIFACT_REQUIRED')
   with socket.socket()as probe:
    try:probe.bind(('127.0.0.1',self.port))
    except OSError:raise RuntimeError('OWN_API_ENDPOINT_NOT_FREE')from None
   app=self.round/'identity-app.json';need(app.is_file()and not app.is_symlink()and app.stat().st_mode&0o777==0o600,'SAME_OWN_IDENTITY_CONFIG_REQUIRED');self.log=(self.round/(self.phase+'-private.log')).open('x');os.chmod(self.log.name,0o600)
   env={k:os.environ[k]for k in ['PATH','HOME','USER','LOGNAME','TMPDIR','LANG','LC_ALL']if k in os.environ};env.update(LAB_MODE='local',LAB_AUTH_MODE='keycloak',LAB_DB_PORT=str(self.db.port),LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_API_PORT=str(self.port),LAB_QUALIFICATION_DATA_DIR=str(self.db.data),LAB_IDENTITY_CONFIG=str(app),LAB_IDENTITY_PORT=str(self.identity.port),LAB_IDENTITY_HOST='localhost',LAB_RUNNER='off',LAB_RETENTION='off',LAB_SCHEDULER='off',LAB_ASSISTANT_RUNNER='off',LAB_ASSISTANT_CONFIG=str(self.round/'absent-assistant.json'),LAB_ENQUIRY_CONFIG=str(self.round/'absent-enquiry.json'),LAB_WEBHOOK_CONFIG=str(self.round/'absent-webhook.json'))
   self.process=subprocess.Popen([str(self.binary)],cwd=ROOT,env=env,stdout=self.log,stderr=subprocess.STDOUT,start_new_session=True);until=time.monotonic()+30
   while time.monotonic()<until:
    self.live()
    try:
     status,value=self.call('GET','/health/ready',None)
     if status==200 and value.get('ready')is True:return
    except OSError:pass
    need(self.process.poll()is None,'OWN_MAIN_EXITED');time.sleep(.1)
   raise RuntimeError('OWN_MAIN_READINESS_REQUIRED')
  def call(self,method,path,token,body=None,headers=None,raw=None):
   self.live();outgoing={'Origin':self.origin,'Content-Type':'application/json','Accept':'application/json'}
   if token:outgoing['Authorization']='Bearer '+token
   outgoing.update(headers or {});data=raw if raw is not None else None if body is None else json.dumps(body,ensure_ascii=False,separators=(',',':')).encode('utf8');connection=http.client.HTTPConnection('127.0.0.1',self.port,timeout=10)
   try:
    connection.request(method,path,data,outgoing);response=connection.getresponse();content=response.read(33587201);need(len(content)<=33587200,'WHOLE_HTTP_RESPONSE_BOUND_REQUIRED');return response.status,json.loads(content)if content else None
   finally:connection.close()
  def close(self):
   if self.closed:return self.close_result
   result=groups.finish_owned_group(self.process)if self.process else{'gone':True,'mainExited':True}
   if self.log:self.log.close()
   with socket.socket()as s:s.settimeout(.3);absent=s.connect_ex(('127.0.0.1',self.port))!=0
   need(result['gone']and result['mainExited']and absent,'OLD_OR_NEW_MAIN_REMAINS');self.closed=True;self.close_result={'groupGone':True,'listenerAbsent':True};return self.close_result
 return Database,Identity,Main,res,groups
