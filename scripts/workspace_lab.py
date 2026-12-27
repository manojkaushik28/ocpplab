"""Owned disposable PostgreSQL/native API fixture for workspace qualification."""
import http.client
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time

ROOT=Path(__file__).resolve().parents[1]
DATABASE='ev_charging_lab_test'
def free_port():
    with socket.socket() as sock:sock.bind(('127.0.0.1',0));return sock.getsockname()[1]

class WorkspaceLab:
    def __init__(self):
        parent=ROOT/'.local/qualification';parent.mkdir(parents=True,exist_ok=True)
        self.output=Path(tempfile.mkdtemp(prefix='dev007-',dir=parent))
        self.socket=Path(tempfile.mkdtemp(prefix='evlab-pg-',dir='/private/tmp'));self.socket.chmod(0o700)
        spec=importlib.util.spec_from_file_location('workspace_owned_db',ROOT/'scripts/local_db.py')
        self.db=importlib.util.module_from_spec(spec);spec.loader.exec_module(self.db)
        self.db.ROOT=self.output/'workspace';self.db.DATA=self.db.ROOT/'.local/postgres';self.db.SOCKET=self.socket
        self.db.PORT=str(free_port());self.port=free_port();self.origin=f'http://127.0.0.1:{self.port}'
        migrations=self.db.ROOT/'apps/api/migrations';migrations.mkdir(parents=True)
        for path in (ROOT/'apps/api/migrations').glob('*.sql'):shutil.copy2(path,migrations/path.name)
        self.process=None;self.log=None;self.cookies={};self.requests=[]
    def initialize(self):
        self.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        initialized=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
        if initialized.returncode:
            diagnostic=self.output/'initdb.log';diagnostic.write_text((initialized.stdout+initialized.stderr)[-16384:])
            raise RuntimeError('Owned disposable database initialization failed; inspect '+str(diagnostic.relative_to(ROOT)))
        self.start_db();self.db.migrate(DATABASE);self.start_api()
    def guard(self):
        if not self.output.resolve().is_relative_to(ROOT/'.local/qualification') or not self.output.name.startswith('dev007-') or int(self.db.PORT)==55439:
            raise RuntimeError('Refusing a foreign/application cluster.')
    def start_db(self):
        self.guard()
        subprocess.run([self.db.tool('pg_ctl'),'-D',str(self.db.DATA),'-l',str(self.output/'postgres.log'),'-o',f'-h 127.0.0.1 -p {self.db.PORT} -k {self.socket} -c max_connections=40 -c shared_buffers=32MB','-w','start'],check=True,capture_output=True,timeout=30)
        self.db.verify_cluster()
    def stop_db(self,mode='fast'):
        self.guard()
        if subprocess.run([self.db.tool('pg_ctl'),'-D',str(self.db.DATA),'status'],capture_output=True).returncode:return
        self.db.verify_cluster()
        subprocess.run([self.db.tool('pg_ctl'),'-D',str(self.db.DATA),'-m',mode,'-w','stop'],check=True,capture_output=True,timeout=30)
    def sql(self,query):return self.db.sql(query,DATABASE)
    def start_api(self):
        self.log=(self.output/'api.log').open('a')
        env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=DATABASE,LAB_API_PORT=str(self.port),LAB_RUNNER='on' if getattr(self,'runner_enabled',True) else 'off',LAB_RETENTION='on' if getattr(self,'retention_enabled',False) else 'off',LAB_SCHEDULER='off',LAB_ASSISTANT_RUNNER='off',LAB_ASSISTANT_CONFIG=str(self.output/'no-ai-configuration.json'),LAB_ENQUIRY_CONFIG=str(getattr(self,'enquiry_config',self.output/'no-enquiry-configuration.json')))
        if hasattr(self,'enquiry_config'):env['LAB_ENQUIRY_CONFIG']=str(self.enquiry_config)
        if hasattr(self,'preview_origin'):env['LAB_PREVIEW_ORIGIN']=self.preview_origin
        self.process=subprocess.Popen([str(ROOT/'.local/native/control-api')],cwd=ROOT,env=env,stdout=self.log,stderr=subprocess.STDOUT)
        for _ in range(100):
            try:
                if self.request('GET','/health/ready',identity=None)[0]==200:break
            except (OSError,http.client.HTTPException):pass
            if self.process.poll() is not None:raise RuntimeError('Owned API exited; see '+str(self.output/'api.log'))
            time.sleep(.05)
        else:raise RuntimeError('Owned API readiness failed.')
        for identity in ('admin','engineer','viewer'):
            result=self.request('POST','/api/dev/session',{'identity':identity},identity=None)
            assert result[0]==200,result[2];self.cookies[identity]=result[1]['Set-Cookie'].split(';')[0]
    def stop_api(self):
        if self.process:
            if self.process.poll() is None:self.process.terminate()
            try:self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:self.process.kill();self.process.wait(timeout=3)
        if self.log:self.log.close();self.log=None
    def request(self,method,path,body=None,identity='engineer',key=None,headers=None):
        connection=http.client.HTTPConnection('127.0.0.1',self.port,timeout=10)
        outgoing={'Origin':self.origin,'Content-Type':'application/json'}
        if identity:outgoing['Cookie']=self.cookies[identity]
        if key:outgoing['Idempotency-Key']=key
        outgoing.update(headers or {})
        try:
            connection.request(method,path,None if body is None else json.dumps(body),outgoing)
            response=connection.getresponse();payload=response.read().decode()
            self.requests.append({'method':method,'path':path.split('?')[0],'status':response.status})
            value=json.loads(payload) if 'application/json' in response.getheader('Content-Type','') else payload
            return response.status,dict(response.getheaders()),value
        finally:connection.close()
    def close(self):
        self.stop_api();self.stop_db()
        try:self.socket.rmdir()
        except OSError:pass
