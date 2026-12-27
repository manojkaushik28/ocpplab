#!/usr/bin/env python3
"""Exercise clean local tooling using only an owned source snapshot and services."""
import datetime
import hashlib
import http.client
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
import uuid

from qualify_clean_build import copy_source, failed_build_check
from build_artifacts import verify_native, verify_site

ROOT = Path(__file__).resolve().parents[1]


def free_ports(count):
    sockets = []
    try:
        for _ in range(count):
            sock = socket.socket();sock.bind(('127.0.0.1', 0));sockets.append(sock)
        return [sock.getsockname()[1] for sock in sockets]
    finally:
        for sock in sockets:sock.close()


def stop_group(process):
    if process and process.poll() is None:
        os.killpg(process.pid, signal.SIGTERM)
        try:process.wait(timeout=8)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL);process.wait(timeout=5)


def request(port, path, method='GET', value=None):
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=3)
    try:
        connection.request(method,path,body=None if value is None else json.dumps(value),
                           headers={'Origin':f'http://127.0.0.1:{port}','Content-Type':'application/json'})
        response=connection.getresponse();body=response.read()
        return response.status, body
    finally:connection.close()


class Qualification:
    def __init__(self):
        parent=ROOT/'.local/qualification';parent.mkdir(parents=True,exist_ok=True)
        self.output=Path(tempfile.mkdtemp(prefix='dev005-',dir=parent))
        self.snapshot=self.output/'source';self.snapshot.mkdir()
        self.inventory=copy_source(self.snapshot)
        (self.output/'source-inventory.json').write_text(json.dumps(self.inventory,indent=2)+'\n')
        self.api_port,self.preview_port,self.db_port,self.identity_port,self.mail_port=free_ports(5)
        self.env={k:v for k,v in os.environ.items() if not k.startswith(('LAB_','GOOGLE_','GEMINI_','OPENAI_','ANTHROPIC_','AWS_','AZURE_','SMTP_','KEYCLOAK_'))}
        self.project='ev-charging-lab-qual-'+uuid.uuid4().hex[:12]
        self.env.update(LAB_DB_PORT=str(self.db_port),LAB_IDENTITY_PORT=str(self.identity_port),LAB_MAILPIT_PORT=str(self.mail_port),
                        LAB_IDENTITY_PROJECT=self.project,LAB_IDENTITY_TEST_ORIGIN=f'http://127.0.0.1:{self.preview_port}')
        self.stack=None;self.stack_log=None
        self.record={'task':'DEV-005','startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'passed':False,
                     'completeQualification':False,'sourceInventory':self.inventory,'steps':[],
                     'ports':{'api':self.api_port,'preview':self.preview_port,'database':self.db_port,'identity':self.identity_port,'mail':self.mail_port},
                     'identityProject':self.project,'limitations':['Clean source/dependency/runtime state on the current prerequisite-equipped macOS ARM64 host, not a fresh operating system.',
                     'npm may use integrity-checked registry cache; Docker may reuse pinned image layers.',
                     'No external OAuth/SMTP, model, cloud, physical device or full release/NFR acceptance.'],
                     'snapshotRetained':True}

    def save(self):
        (self.output/'result.json').write_text(json.dumps(self.record,indent=2)+'\n')

    def run(self,name,command,expected=0,timeout=600):
        print('DEV-005: '+name,flush=True);then=time.monotonic()
        with (self.output/(name+'.log')).open('w') as log:
            process=subprocess.Popen(command,cwd=self.snapshot,env=self.env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
            try:code=process.wait(timeout=timeout)
            finally:stop_group(process)
        if (expected==0 and code!=0) or (expected!=0 and code==0):
            raise RuntimeError(name+' had unexpected exit code; inspect '+str((self.output/(name+'.log')).relative_to(ROOT)))
        self.record['steps'].append({'name':name,'passed':True,'exitCode':code,'seconds':round(time.monotonic()-then,3)})
        self.save()
        return (self.output/(name+'.log')).read_text()

    def python(self,name,script,*args,**options):
        return self.run(name,[sys.executable,script,*args],**options)

    def wait_file(self,marker,process):
        for _ in range(6000):
            if marker.exists():return
            if process.poll() is not None:raise RuntimeError('Build gate process exited before the fault fixture.')
            time.sleep(.02)
        raise RuntimeError('Build gate fixture timed out.')

    def interrupted_build(self,native=False):
        label='native' if native else 'browser'
        tool=self.snapshot/'node_modules/.bin'/('perry' if native else 'tsc')
        original=tool.with_name(tool.name+'.qualification-original')
        marker=self.snapshot/'.local'/('interrupted-'+label)
        tool.rename(original)
        wrapper="#!/usr/bin/env python3\nimport pathlib,sys,time\n"
        if native:wrapper+="if '--version' in sys.argv:\n print('perry 0.5.1665');sys.exit(0)\n"
        wrapper+='pathlib.Path('+repr(str(marker))+').touch()\ntime.sleep(90)\n'
        tool.write_text(wrapper);tool.chmod(0o700)
        site_before=verify_site(self.snapshot/'dist')
        binary=self.snapshot/'.local/native/control-api'
        native_before=verify_native(binary)
        process=None
        try:
            with (self.output/('killed-'+label+'-build.log')).open('w') as log:
                process=subprocess.Popen([sys.executable,'scripts/build_native.py' if native else 'scripts/build.py'],cwd=self.snapshot,env=self.env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
                self.wait_file(marker,process)
                os.killpg(process.pid,signal.SIGKILL);process.wait(timeout=5)
            if verify_site(self.snapshot/'dist')!=site_before or verify_native(binary)!=native_before:
                raise RuntimeError('Killed build changed last-good output.')
        finally:
            stop_group(process);tool.unlink();original.rename(tool)
        self.record['steps'].append({'name':'killed-'+label+'-build-preserves-last-good','passed':True})

    def interrupted_site_publication(self):
        root=self.snapshot;marker=root/'.local/publication-gate';before=verify_site(root/'dist')
        wrapper=root/'.local/kill-publication.py'
        wrapper.write_text("import pathlib,runpy,time,sys\nsys.path.insert(0,'scripts')\nr=pathlib.Path.cwd();old=pathlib.Path.rename\n"
                           "def rename(self,target):\n result=old(self,target)\n if self==r/'dist' and target==r/'.local/site-previous':\n  (r/'.local/publication-gate').touch();time.sleep(90)\n return result\n"
                           "pathlib.Path.rename=rename\nrunpy.run_path('scripts/build.py',run_name='__main__')\n")
        process=None
        try:
            with (self.output/'killed-publication.log').open('w') as log:
                process=subprocess.Popen([sys.executable,str(wrapper)],cwd=root,env=self.env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
                self.wait_file(marker,process);os.killpg(process.pid,signal.SIGKILL);process.wait(timeout=5)
            if (root/'dist').exists() or verify_site(root/'.local/site-previous')!=before:
                raise RuntimeError('Publication fault did not preserve the expected recoverable generation.')
            tool=root/'node_modules/.bin/tsc';missing=tool.with_name('tsc.qualification-missing');tool.rename(missing)
            try:self.python('restore-site-before-missing-tool-check','scripts/build.py',expected=1)
            finally:missing.rename(tool)
            if verify_site(root/'dist')!=before:raise RuntimeError('Interrupted publication did not restore last-good output.')
            self.python('rebuild-after-interrupted-publication','scripts/build.py')
        finally:stop_group(process)
        self.record['steps'].append({'name':'killed-site-publication-recovers-before-build','passed':True})

    def verify_no_build_guard(self):
        files=[self.snapshot/'dist/assets/site.css',self.snapshot/'.local/native/control-api.build.json']
        for number,path in enumerate(files):
            original=path.read_bytes()
            try:
                path.write_bytes(b'not-a-complete-artifact')
                log=self.python('refuse-incomplete-no-build-'+str(number),'scripts/dev_local.py','--no-build','--port',str(self.preview_port),'--api-port',str(self.api_port),expected=1,timeout=20)
                if 'before --no-build' not in log:raise RuntimeError('Incomplete build lacked actionable rebuild guidance.')
                if (self.snapshot/'.local/postgres').exists() or (self.snapshot/'.local/identity').exists():
                    raise RuntimeError('Rejected build started services or generated credentials.')
            finally:path.write_bytes(original)
        self.record['steps'].append({'name':'no-build-refuses-before-service-side-effects','passed':True})

    def start(self,fixtures=False,no_build=True):
        label='fixtures' if fixtures else 'accounts'
        self.stack_log=(self.output/('stack-'+label+'.log')).open('a')
        command=[sys.executable,'scripts/dev_local.py',*(['--no-build'] if no_build else []),'--port',str(self.preview_port),'--api-port',str(self.api_port)]
        if fixtures:command.append('--development-identities')
        # Unrelated shell overrides must not redirect the managed application
        # away from the owned database initialized by local_db.
        stack_env=dict(self.env,LAB_DB_NAME='must-not-use',LAB_DB_USER='must-not-use')
        self.stack=subprocess.Popen(command,cwd=self.snapshot,env=stack_env,stdout=self.stack_log,stderr=subprocess.STDOUT,start_new_session=True)
        for _ in range(1800):
            if self.stack.poll() is not None:raise RuntimeError('Clean stack exited; inspect stack-'+label+'.log')
            try:
                ready=request(self.api_port,'/health/ready')
                if ready[0]==200 and json.loads(ready[1]).get('ready') and request(self.preview_port,'/login')[0]==200:break
            except (OSError,ValueError,http.client.HTTPException):pass
            time.sleep(.1)
        else:raise RuntimeError('Clean stack startup exceeded its bounded qualification budget.')
        config=json.loads(request(self.preview_port,'/api/auth/config')[1])
        if config['mode']!=('development' if fixtures else 'keycloak'):raise RuntimeError('Wrong authentication mode.')
        if not fixtures:
            if request(self.api_port,'/api/dev/session','POST',{'identity':'engineer'})[0] != 404:
                raise RuntimeError('Fixture login was enabled in normal startup.')
            if request(self.identity_port,'/realms/ev-charging-lab/.well-known/openid-configuration')[0]!=200 or request(self.mail_port,'/api/v1/messages')[0]!=200:
                raise RuntimeError('Owned identity/mail readiness failed.')
            state=self.snapshot/'.local/identity'
            for name in ('secrets.json','app.json','providers.json','smtp.json','compose.env'):
                if (state/name).stat().st_mode & 0o077:raise RuntimeError('Local identity configuration is not protected.')
            providers=json.loads((state/'providers.json').read_text());smtp=json.loads((state/'smtp.json').read_text())
            if any(v.get('clientId') or v.get('clientSecret') for v in providers.values()) or smtp.get('host'):
                raise RuntimeError('Clean qualification unexpectedly enabled an external provider.')
        self.record['steps'].append({'name':'clean-'+label+'-startup-and-readiness','passed':True})
        self.save()

    def child_failure(self,preview=False):
        selected=self.preview_port if preview else self.api_port
        ids=subprocess.check_output(['lsof','-nP','-t',f'-iTCP:{selected}','-sTCP:LISTEN'],text=True).split()
        if len(ids)!=1:raise RuntimeError('Expected exactly one owned application listener.')
        child=int(ids[0])
        cwd=subprocess.check_output(['lsof','-a','-p',str(child),'-d','cwd','-Fn'],text=True)
        if '\nn'+str(self.snapshot)+'\n' not in cwd:raise RuntimeError('Refusing to stop an unowned listener.')
        os.kill(child,signal.SIGTERM)
        try:self.stack.wait(timeout=12)
        finally:stop_group(self.stack)
        self.stack_log.close();self.stack_log=None
        if self.stack.returncode==0:raise RuntimeError('A failed child appeared as a successful stack.')
        self.stack=None
        for selected in (self.api_port,self.preview_port):
            with socket.socket() as probe:
                probe.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1);probe.bind(('127.0.0.1',selected))
        self.record['steps'].append({'name':('preview' if preview else 'api')+'-failure-stops-owned-sibling-and-returns-nonzero','passed':True})

    def persistence_canary(self,write=False):
        # Original canaries in this disposable stack only. The SQL helper still
        # checks the actual server data directory before every statement.
        name='tooling-canary-'+self.project.removeprefix('ev-charging-lab-qual-')+'@example.test'
        code="import sys,json\nsys.path.insert(0,'scripts')\nimport local_db,identity\nfrom urllib.parse import quote\n"
        if write:
            code+="local_db.sql(\"CREATE TABLE evlab.qual_tooling_canary(value text PRIMARY KEY); INSERT INTO evlab.qual_tooling_canary VALUES ('committed-local-tooling');\")\n"
            code+="identity.http('/admin/realms/'+identity.REALM+'/users','POST',{'username':"+repr(name)+",'email':"+repr(name)+",'enabled':True,'emailVerified':True},identity.admin_token())\n"
        code+="users=identity.http('/admin/realms/'+identity.REALM+'/users?username='+quote("+repr(name)+"),token=identity.admin_token())\nassert len(users)==1\n"
        code+="print(json.dumps({'cluster':local_db.sql('SELECT system_identifier FROM pg_control_system();','postgres'),'value':local_db.sql('SELECT value FROM evlab.qual_tooling_canary;'),'identityUserId':users[0]['id']}))\n"
        result=json.loads(self.run('write-owned-persistence-canaries' if write else 'verify-owned-persistence-canaries',[sys.executable,'-c',code]))
        if result['value']!='committed-local-tooling':raise RuntimeError('Committed application canary did not survive restart.')
        if write:self.record['persistenceBeforeStop']=result
        elif result!=self.record['persistenceBeforeStop']:raise RuntimeError('Application cluster or identity canary changed after service restart.')
        else:self.record['persistenceAfterRestart']=result

    def stop(self,number=signal.SIGTERM):
        if not self.stack:return
        self.stack.send_signal(number)
        try:self.stack.wait(timeout=12)
        finally:stop_group(self.stack)
        self.stack_log.close();self.stack_log=None
        if self.stack.returncode!=0:raise RuntimeError('Owned stack did not stop cleanly.')
        self.stack=None
        for selected in (self.api_port,self.preview_port):
            with socket.socket() as probe:
                probe.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
                try:probe.bind(('127.0.0.1',selected))
                except OSError as error:raise RuntimeError('Owned application left a listener after shutdown.') from error
        self.record['steps'].append({'name':'sigint-releases-application-ports' if number==signal.SIGINT else 'sigterm-releases-application-ports','passed':True})

    def execute(self):
        self.python('prerequisites-before-install','scripts/doctor.py','--before-install','--json')
        self.run('locked-install',['npm','ci','--ignore-scripts'])
        self.record['hostTools']=json.loads(self.python('installed-prerequisites','scripts/doctor.py','--json'))
        for name,command in [('approved-standards',[sys.executable,'scripts/fetch_standards.py']),
                             ('selected-private-standards',[sys.executable,'scripts/prepare_selected_standards.py']),
                             ('native-api',[sys.executable,'scripts/build_native.py']),
                             ('native-cli',[sys.executable,'scripts/build_native.py','--source','apps/cli/main.ts','--output','.local/native/lab']),
                             ('browser',['npm','run','build']),('source-regressions',['npm','test']),('plan-viewer',['npm','run','docs:check'])]:
            self.run(name,command)
        self.record['buildRecovery']=failed_build_check(self.snapshot,self.output)
        self.interrupted_build();self.interrupted_build(native=True);self.interrupted_site_publication();self.verify_no_build_guard()
        self.start()
        self.python('occupied-port-refuses-second-coordinator','scripts/dev_local.py','--no-build','--port',str(self.preview_port),'--api-port',str(self.api_port),expected=1,timeout=15)
        if request(self.api_port,'/health/ready')[0]!=200:raise RuntimeError('Port-conflict check changed its existing owner.')
        self.run('isolated-native-api-regressions',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'])
        self.python('isolated-real-keycloak-regressions','tests/identity_integration.py')
        self.stop()
        self.start();self.stop(signal.SIGINT)
        self.start();self.child_failure();self.start();self.child_failure(preview=True)
        self.start(fixtures=True);self.stop()
        self.persistence_canary(write=True)
        self.python('owned-database-stop','scripts/local_db.py','stop')
        self.python('owned-identity-stop','scripts/identity.py','stop')
        self.start();self.persistence_canary();self.stop()
        self.record['builds']={name:verify_native(self.snapshot/'.local/native'/name) for name in ('control-api','lab')}
        verify_site(self.snapshot/'dist')
        current={name:hashlib.sha256((self.snapshot/name).read_bytes()).hexdigest() for name in self.inventory}
        if current!=self.inventory:raise RuntimeError('Source inputs changed during qualification.')
        self.record['sourceInventoryUnchanged']=True
        self.record['steps'].append({'name':'owned-data-retained-after-explicit-service-stop-and-restart','passed':True})
        self.record['passed']=True;self.record['completeQualification']=True

    def cleanup(self):
        if self.stack:
            try:self.stop()
            except Exception:stop_group(self.stack)
        for name,script in [('cleanup-owned-database','scripts/local_db.py'),('cleanup-owned-identity','scripts/identity.py')]:
            # Do not initialize settings/services merely to clean a failed build.
            needed=(self.snapshot/'.local/postgres/PG_VERSION').exists() if 'database' in name else (self.snapshot/'.local/identity/compose.env').exists()
            if needed:
                try:self.python(name,script,'stop',timeout=90)
                except Exception as error:
                    self.record['cleanupFailure']=str(error);self.record['passed']=False;self.record['completeQualification']=False


def main():
    qualification=Qualification()
    try:qualification.execute()
    except (Exception,KeyboardInterrupt) as error:
        qualification.record['failure']=str(error)
        print(str(error),file=sys.stderr)
    finally:
        qualification.cleanup()
        qualification.record['finishedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat();qualification.save()
        (ROOT/'.local/qualification/latest-dev005.json').write_text(json.dumps({'result':str((qualification.output/'result.json').relative_to(ROOT)),'passed':qualification.record['passed']})+'\n')
        print('Evidence: '+str((qualification.output/'result.json').relative_to(ROOT)),flush=True)
    return 0 if qualification.record['passed'] else 1


if __name__=='__main__':raise SystemExit(main())
