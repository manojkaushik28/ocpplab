"""SOURCE ONLY: owned-resource adapters, imported only after the reviewed body gate."""
from pathlib import Path
import contextlib,hashlib,importlib.util,json,os,secrets,shutil,socket,subprocess,tempfile,time,uuid,errno
R=Path(__file__).resolve().parents[3]
def need(v,c):
 if not v:raise RuntimeError(c)
def quote(v):return "'"+str(v).replace("'","''")+"'"
def module(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value
def private(path,value):
 need(path==path.resolve()and not path.is_symlink(),'OWN_PRIVATE_PATH_REQUIRED')
 fd=os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY|os.O_NOFOLLOW,0o600)
 with os.fdopen(fd,'w')as f:f.write(value)
@contextlib.contextmanager
def private_process_output(path):
 need(path==path.resolve()and not path.is_symlink(),'OWN_PROCESS_LOG_REQUIRED');fd=os.open(path,os.O_CREAT|os.O_APPEND|os.O_WRONLY|os.O_NOFOLLOW,0o600);old=[os.dup(1),os.dup(2)]
 try:os.dup2(fd,1);os.dup2(fd,2);yield
 finally:os.dup2(old[0],1);os.dup2(old[1],2);os.close(old[0]);os.close(old[1]);os.close(fd)
PERMITTED_PORT_INTERVALS=((49152,60999),(64000,65535))
NORMAL_EXCLUDED_PORTS=frozenset({55439,8787,8792,18881,8025,61527})
def free_port(excluded):
 blocked=NORMAL_EXCLUDED_PORTS|excluded
 candidates=tuple(port for low,high in PERMITTED_PORT_INTERVALS for port in range(low,high+1)if port not in blocked)
 need(bool(candidates),'OWN_FREE_PORT_REQUIRED');start=secrets.randbelow(len(candidates));need(type(start)is int and 0<=start<len(candidates),'OWN_PORT_CANDIDATE_REQUIRED')
 count=min(40,len(candidates))
 for offset in range(count):
  candidate=candidates[(start+offset*len(candidates)//count)%len(candidates)];busy=False
  try:
   with socket.socket(socket.AF_INET,socket.SOCK_STREAM)as probe:
    try:probe.bind(('127.0.0.1',candidate))
    except OSError as error:
     if error.errno in {errno.EADDRINUSE,errno.EACCES,errno.EPERM}:busy=True
     else:raise RuntimeError('OWN_PORT_PROBE_FAILED')from None
  except OSError:raise RuntimeError('OWN_PORT_PROBE_FAILED')from None
  if not busy:return candidate
 raise RuntimeError('OWN_FREE_PORT_REQUIRED')
class Database:
 def __init__(self,round_dir,review,live):
  self.round=round_dir;self.a=review;self.live=live;self.port=free_port({55439,8787,8792,18881,8025,61527});self.data=round_dir/'postgres';self.workspace=round_dir/'workspace';self.socket=Path('/private/tmp')/('evlab-journal-iam-'+round_dir.name[6:]);self.socket.mkdir(mode=0o700);self.started=False
  self.db=module('journal_iam_owned_db_'+uuid.uuid4().hex,R/'scripts/local_db.py');self.db.ROOT=self.workspace;self.db.DATA=self.data;self.db.SOCKET=self.socket;self.db.PORT=str(self.port);self.db.tool=self.tool
 def tool(self,name):
  need(name in self.a['pgTools'],'CLOSED_PG_TOOL_REQUIRED');return self.a['pgTools'][name]['path']
 def guard(self):
  need(self.round.parent==R/'.local/dev046-journal-iam-qualification'and self.round==self.round.resolve()and not self.round.is_symlink()and self.round.stat().st_uid==os.getuid()and self.data==self.round/'postgres'and self.socket.parent==Path('/private/tmp')and self.socket.name.startswith('evlab-journal-iam-')and not self.socket.is_symlink(),'OWN_DATABASE_REQUIRED')
 def command(self,args,seconds=20,input=None):
  self.live();return subprocess.run(args,input=input,capture_output=True,text=True,timeout=seconds)
 def initialize(self):
  self.guard();m=self.workspace/'apps/api/migrations';m.mkdir(parents=True)
  for row in self.a['migrations']:shutil.copyfile(R/row['path'],m/row['name'])
  done=self.command([self.tool('initdb'),'-D',str(self.data),'-U','lab','-A','trust','--no-locale','-E','UTF8'],60);private(self.round/'initdb-private.log',done.stdout+done.stderr);need(done.returncode==0,'OWN_INITDB_FAILED')
  self.started=True;done=self.command([self.tool('pg_ctl'),'-D',str(self.data),'-l',str(self.round/'postgres-private.log'),'-o',f'-h 127.0.0.1 -p {self.port} -k {self.socket} -c max_connections=40 -c shared_buffers=32MB -c fsync=on -c synchronous_commit=on','-w','start'],30);need(done.returncode==0,'OWN_PG_START_FAILED');self.db.verify_cluster()
  with(self.round/'migrations-private.log').open('x')as f:
   os.chmod(f.name,0o600)
   with contextlib.redirect_stdout(f):self.db.migrate('ev_charging_lab_test')
  for row in self.a['schemas']:self.sql((R/row['path']).read_text())
  need(self.sql('SHOW fsync')=='on'and self.sql('SHOW synchronous_commit')=='on'and self.sql('SHOW data_directory')==str(self.data)and self.sql('SELECT count(*) FROM evlab.schema_migrations')=='49','OWN_DURABLE_DATABASE_REQUIRED')
 def sql(self,text):
  self.guard();guard="DO $$BEGIN IF current_setting('data_directory')<>"+quote(self.data)+" THEN RAISE EXCEPTION 'FOREIGN_DATABASE';END IF;END$$;\n"
  v=self.command([self.tool('psql'),'-q','-X','-w','-h','127.0.0.1','-p',str(self.port),'-U','lab','-d','ev_charging_lab_test','-v','ON_ERROR_STOP=1','-A','-t'],input=guard+text)
  if v.returncode:private(self.round/('sql-private-'+uuid.uuid4().hex+'.log'),v.stderr);raise RuntimeError('OWN_SQL_FAILED')
  return v.stdout.strip()
 def close(self):
  self.guard()
  if self.started:
   status=subprocess.run([self.tool('pg_ctl'),'-D',str(self.data),'status'],capture_output=True,timeout=10)
   if status.returncode==0:
    self.db.verify_cluster();v=subprocess.run([self.tool('pg_ctl'),'-D',str(self.data),'-m','fast','-w','stop'],capture_output=True,timeout=30);need(v.returncode==0,'OWN_PG_STOP_FAILED')
  status=subprocess.run([self.tool('pg_ctl'),'-D',str(self.data),'status'],capture_output=True,timeout=10);need(status.returncode!=0 and not(self.data/'postmaster.pid').exists(),'OWN_PG_STILL_RUNNING')
  if self.data.exists():need(not self.data.is_symlink()and self.data.parent==self.round,'OWN_STOPPED_DATA_REQUIRED');shutil.rmtree(self.data)
  if self.socket.exists():self.socket.rmdir()
  with socket.socket()as s:s.settimeout(.2);absent=s.connect_ex(('127.0.0.1',self.port))!=0
  need(absent,'OWN_PG_LISTENER_REMAINS');return{'stopped':True,'dataRemoved':not self.data.exists(),'socketRemoved':not self.socket.exists(),'listenerAbsent':True}
class Identity:
 def __init__(self,round_dir,review,live,db_port):
  self.round=round_dir;self.a=review;self.live=live;self.state=round_dir/'identity';self.state.mkdir(mode=0o700);self.project='ev-charging-lab-jiam-'+round_dir.name[6:];reserved={db_port,55439,8787,8792,18881,8025,61527};self.port=free_port(reserved);self.mail=free_port(reserved|{self.port});self.callback=free_port(reserved|{self.port,self.mail});self.origin='http://127.0.0.1:'+str(self.callback);self.started=False
  cfg=round_dir/'docker-config';cfg.mkdir(mode=0o700);private(cfg/'config.json','{"auths":{}}\n');plugins=cfg/'cli-plugins';plugins.mkdir(mode=0o700);(plugins/'docker-compose').symlink_to(review['externalTools']['compose']['path'])
  os.environ.update(DOCKER_CONFIG=str(cfg),DOCKER_HOST=review['dockerHost'],LAB_IDENTITY_PORT=str(self.port),LAB_MAILPIT_PORT=str(self.mail),LAB_IDENTITY_PROJECT=self.project)
  self.module=module('journal_iam_owned_identity_'+uuid.uuid4().hex,R/'scripts/identity.py');self.module.STATE=self.state;self.module.PROJECT=self.project;self.module.IDENTITY_PORT=self.port;self.module.MAIL_PORT=self.mail;self.module.BASE='http://localhost:'+str(self.port)
 def guard(self):
  need(self.state==self.round/'identity'and self.state==self.state.resolve()and not self.state.is_symlink()and self.project.startswith('ev-charging-lab-jiam-')and self.module.STATE==self.state and self.module.PROJECT==self.project and self.module.BASE=='http://localhost:'+str(self.port),'OWN_IDENTITY_REQUIRED');return self.module.assert_project_owner()
 def start(self):
  self.live();need(not self.guard(),'FRESH_IDENTITY_PROJECT_REQUIRED')
  for name,digest in self.a['images'].items():
   v=subprocess.run([self.a['externalTools']['docker']['path'],'image','inspect','--format','{{.Id}}',name],capture_output=True,text=True,timeout=15);need(v.returncode==0 and v.stdout.strip()==digest,'EXACT_CACHED_IMAGE_REQUIRED')
  self.module.settings();self.module.verify_start_ports();self.started=True
  with private_process_output(self.round/'compose-private.log'):self.module.compose(['up','-d','--no-build','--pull','never'])
  deadline=time.monotonic()+100
  while time.monotonic()<deadline:
   self.live()
   try:self.module.http('/realms/master/.well-known/openid-configuration');break
   except OSError:time.sleep(.4)
  else:raise RuntimeError('OWN_IDENTITY_READY_TIMEOUT')
  with(self.round/'identity-configure-private.log').open('x')as f:
   os.chmod(f.name,0o600)
   with contextlib.redirect_stdout(f):self.module.configure(self.origin)
  self.guard();private(self.round/'identity-app.json',(self.state/'app.json').read_text())
 def close(self):
  self.guard()
  if self.started:
   with private_process_output(self.round/'compose-private.log'):self.module.compose(['down','--volumes','--remove-orphans'])
  need(not self.guard(),'OWN_IDENTITY_CONTAINER_REMAINS')
  for kind in ['volume','network']:
   v=subprocess.run([self.a['externalTools']['docker']['path'],kind,'ls','-q','--filter','label=com.docker.compose.project='+self.project],capture_output=True,text=True,timeout=15);need(v.returncode==0 and not v.stdout.strip(),'OWN_IDENTITY_RESOURCE_REMAINS')
  for p in [self.port,self.mail]:
   with socket.socket()as s:s.settimeout(.2);need(s.connect_ex(('127.0.0.1',p))!=0,'OWN_IDENTITY_LISTENER_REMAINS')
  for name in ['secrets.json','compose.env','app.json','providers.json','smtp.json']:
   p=self.state/name
   if p.exists():need(p.is_file()and not p.is_symlink()and p==p.resolve(),'OWN_IDENTITY_PRIVATE_FILE_REQUIRED');p.unlink()
  config=self.round/'identity-app.json'
  if config.exists():need(config.is_file()and not config.is_symlink(),'OWN_IDENTITY_CONFIG_REQUIRED');config.unlink()
  link=self.round/'docker-config/cli-plugins/docker-compose';need(link.is_symlink()and os.readlink(link)==self.a['externalTools']['compose']['path'],'OWN_COMPOSE_LINK_REQUIRED');link.unlink();link.parent.rmdir();(self.round/'docker-config/config.json').unlink();link.parent.parent.rmdir()
  return{'containersRemoved':True,'volumesRemoved':True,'networksRemoved':True,'listenersAbsent':True,'privateIdentitySettingsRemoved':True,'ownDockerConfigRemoved':True}
