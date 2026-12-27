"""One focused real PostgreSQL + scoped HTTP dispatcher checkpoint.

The principal selection is an explicit development fixture, not real IAM or a
mounted/native Main claim. Only owned disposable PG data/ports are used.
"""
from pathlib import Path
import contextlib,errno,hashlib,http.client,importlib.util,json,os,secrets,shutil,socket,subprocess,sys,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]

def free_ports(count):
    held=[];ports=[]
    try:
        start=secrets.randbelow(10000)
        for offset in range(400):
            port=49152+(start+offset)%11848
            if port in {55439,8787,8792,18881,8025,61527}:continue
            probe=socket.socket(socket.AF_INET,socket.SOCK_STREAM)
            try:probe.bind(('127.0.0.1',port))
            except OSError:probe.close();continue
            held.append(probe);ports.append(port)
            if len(ports)==count:return ports
        raise RuntimeError('No bounded owned fixture ports available.')
    finally:
        for probe in held:probe.close()

def protection():
    files=[ROOT/n for n in ['.local/native/control-api','.local/native/lab','dist/site-manifest.json','.local/identity/app.json','.local/identity/providers.json','.local/identity/secrets.json','.local/identity/smtp.json','.local/identity/compose.env','.local/assistant/config.json','.local/assistant/native-qualification.json']]
    files+=[p for folder in ['runtime','artifacts'] for p in (ROOT/'.local/ocpp201-runtime'/folder).rglob('*') if p.is_file()]
    return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in files if p.is_file()}

def normal_ready():
    connection=http.client.HTTPConnection('127.0.0.1',8792,timeout=2)
    try:
        connection.request('GET','/health/ready');r=connection.getresponse();return {'status':r.status,'ready':json.loads(r.read()).get('ready')}
    except (OSError,ValueError,http.client.HTTPException):return {'status':None,'ready':None}
    finally:connection.close()

@unittest.skipUnless(os.environ.get('EVLAB_OFFLINE_TRACE_PG')=='root-slot-approved','Explicit isolated PG checkpoint required')
class OfflineTracePersistence(unittest.TestCase):
    def test_actual_service_and_scoped_http(self):
        sources=[ROOT/'packages/contracts/imported_trace.ts',ROOT/'packages/contracts/trace_import_records.ts',*sorted((ROOT/'apps/api/offline_trace').glob('*')),ROOT/'tests/fixtures/offline_trace_service/build.mjs',ROOT/'tests/fixtures/offline_trace_service/probe.ts',Path(__file__).resolve()];source_before={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in sources if p.is_file()}
        before=protection();ready_before=normal_ready();(ROOT/'.local/qualification').mkdir(parents=True,exist_ok=True);out=Path(tempfile.mkdtemp(prefix='offline-trace-',dir=ROOT/'.local/qualification'));out.chmod(0o700)
        node=Path(shutil.which('node')).resolve();env={k:v for k,v in os.environ.items() if not k.startswith(('LAB_','EVLAB_','PERRY_','NODE_','PG'))};env.update(PATH=str(node.parent)+os.pathsep+env.get('PATH',''),LAB_MODE='local',LAB_AUTH_MODE='development',PYTHONDONTWRITEBYTECODE='1')
        sys.path.insert(0,str(ROOT/'scripts'));spec=importlib.util.spec_from_file_location('offline_trace_owned_db',ROOT/'scripts/local_db.py');db=importlib.util.module_from_spec(spec);spec.loader.exec_module(db)
        db.ROOT=out/'workspace';db.DATA=db.ROOT/'.local/postgres';db.SOCKET=Path(tempfile.mkdtemp(prefix='offline-trace-pg-',dir='/private/tmp'));db.SOCKET.chmod(0o700);db_port,api_port=free_ports(2);db.PORT=str(db_port);env.update(LAB_DB_PORT=str(db_port),LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',EVLAB_OFFLINE_TRACE_PG='root-slot-approved')
        migrations=db.ROOT/'apps/api/migrations';migrations.mkdir(parents=True)
        for p in sorted((ROOT/'apps/api/migrations').glob('*.sql')):
            if int(p.name[:3])<=49:shutil.copyfile(p,migrations/p.name)
        self.assertEqual(len(list(migrations.glob('*.sql'))),49)
        observed=None;failure=None;cleanup={};private=out/'input.json'
        def run(name,command,seconds=90):
            p=subprocess.Popen(command,cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
            try:stdout,stderr=p.communicate(timeout=seconds)
            finally:
                if p.poll() is None:
                    os.killpg(p.pid,15)
                    try:p.wait(timeout=3)
                    except subprocess.TimeoutExpired:os.killpg(p.pid,9);p.wait(timeout=3)
            (out/(name+'.stdout')).write_text(stdout);(out/(name+'.stderr')).write_text(stderr);self.assertEqual(p.returncode,0,name+': '+stdout+'\n'+stderr);self.assertEqual(stderr,'',name);return stdout
        try:
            run('strict',[str(node),str(ROOT/'node_modules/typescript/bin/tsc'),'--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',str(ROOT/'tests/fixtures/offline_trace_service/probe.ts')])
            run('build',[str(node),str(ROOT/'tests/fixtures/offline_trace_service/build.mjs'),str(out)])
            with (out/'setup.log').open('w') as log,contextlib.redirect_stdout(log):
                db.start();db.migrate('ev_charging_lab_test');db.sql((ROOT/'apps/api/offline_trace/schema.proposal.sql').read_text(),'ev_charging_lab_test')
            private.write_text(json.dumps({'port':db_port,'apiPort':api_port,'dataDirectory':str(db.DATA)})+'\n');private.chmod(0o600)
            observed=json.loads(run('actual',[str(node),str(out/'probe.cjs'),str(private)],90));self.assertEqual(observed['status'],'Passed',observed);self.assertEqual(observed['caseCount'],18,observed)
        except BaseException as error:failure=type(error).__name__;raise
        finally:
            if (db.DATA/'PG_VERSION').is_file():
                db.stop();status=subprocess.run([db.tool('pg_ctl'),'-D',str(db.DATA),'status'],capture_output=True,timeout=10);cleanup['pgStatusBeforeDelete']=status.returncode
                if status.returncode==3 and not(db.DATA/'postmaster.pid').exists():shutil.rmtree(db.DATA)
            cleanup['dataRemoved']=not db.DATA.exists()
            for label,port in [('database',db_port),('api',api_port)]:
                with socket.socket() as probe:probe.settimeout(.3);cleanup[label+'PortClosed']=probe.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED
            if db.SOCKET.exists():db.SOCKET.rmdir()
            if cleanup['dataRemoved'] and cleanup['databasePortClosed'] and cleanup['apiPortClosed'] and private.exists():private.unlink()
            cleanup['privateInputRemoved']=not private.exists();stable=before==protection();ready_after=normal_ready();source_after={n:hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in source_before};record={'status':'Passed' if observed and observed['status']=='Passed' and not failure and stable and ready_before==ready_after and source_before==source_after and all(v is True for k,v in cleanup.items() if k!='pgStatusBeforeDelete') else 'Failed','observed':observed,'failure':failure,'cleanup':cleanup,'sourceSha256':source_before,'sourceUnchanged':source_before==source_after,'normalArtifactsConfigurationsUnchanged':stable,'normalReadyBefore':ready_before,'normalReadyAfter':ready_after,'protectedFiles':len(before),'scope':'ActualPGAndHTTPDispatcherWithDevelopmentIdentityFixture','notRun':['RealIAM','NativeMainMount','Browser','FullTaskAcceptance']};(out/'report.json').write_text(json.dumps(record,sort_keys=True,indent=2)+'\n');print('Offline trace checkpoint: '+str((out/'report.json').relative_to(ROOT)))
            self.assertTrue(stable);self.assertEqual(source_before,source_after);self.assertEqual(ready_before,ready_after);self.assertTrue(all(v is True for k,v in cleanup.items() if k!='pgStatusBeforeDelete'),cleanup)

if __name__=='__main__':unittest.main(verbosity=2)
