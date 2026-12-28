"""Owned, opt-in browser resources; browser assertions are recorded separately.

Reuses the mounted native Main harness and the real preview handler. Never
changes normal dist, API binary, database, identity configuration or sessions.
"""
from pathlib import Path
import argparse,contextlib,errno,hashlib,http.client,importlib.util,json,os,secrets,shutil,signal,socket,subprocess,sys,time
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))


def module(name,path):
    spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--site',type=Path,required=True);args=parser.parse_args()
    if os.environ.get('EVLAB_OFFLINE_TRACE_BROWSER')!='root-slot-approved':raise SystemExit('Explicit owned browser fixture release required.')
    site=args.site.resolve();own=ROOT/'.local'
    if args.site.is_symlink() or not site.is_relative_to(own) or not(site/'site-manifest.json').is_file():raise SystemExit('Owned sealed site required.')
    if shutil.disk_usage(ROOT).free<1024**3:raise SystemExit('Preserve at least 1 GiB free disk before the browser fixture.')
    mounted=module('browser_mounted_native',ROOT/'tests/mounted_device_offline_test.py');protected=module('browser_protection',ROOT/'tests/offline_trace_pg_test.py')
    from build_artifacts import verify_site
    verify_site(site)
    binary=mounted.BINARY;binary_sha=hashlib.sha256(binary.read_bytes()).hexdigest();before=protected.protection();normal=protected.normal_ready()
    held=[];chosen=[]
    def allocate():
        for _ in range(128):
            index=secrets.randbelow((61000-49152)+(65536-64001));port=49152+index if index<61000-49152 else 64001+index-(61000-49152)
            if port in chosen:continue
            s=socket.socket()
            try:s.bind(('127.0.0.1',port))
            except OSError:s.close();continue
            held.append(s);chosen.append(port);return port
        raise RuntimeError('Bounded owned fixture port allocation failed.')
    old=mounted.workspace_lab.free_port
    try:
        mounted.workspace_lab.free_port=allocate;lab=mounted.MountedLab();preview_port=allocate();debug_port=allocate()
    finally:
        mounted.workspace_lab.free_port=old
        for s in held:s.close()
    output=lab.output;output.chmod(0o700);origin=f'http://127.0.0.1:{preview_port}';stop=output/'browser-stop';ready=output/'browser-ready.json';preview=None;preview_log=None;started=False;cleanup={};failure=None
    if stop.exists() or ready.exists():raise RuntimeError('Duplicate browser fixture ownership.')
    env={k:v for k,v in os.environ.items() if not k.startswith(('LAB_','EVLAB_','PERRY_','NODE_','PG'))};env.update(LAB_PREVIEW_ORIGIN=origin,PYTHONDONTWRITEBYTECODE='1')
    previous={key:os.environ.get(key) for key in ['LAB_PREVIEW_ORIGIN']};os.environ['LAB_PREVIEW_ORIGIN']=origin
    closing=False
    def end(*_):
        nonlocal closing;closing=True
    signal.signal(signal.SIGTERM,end);signal.signal(signal.SIGINT,end)
    try:
        with (output/'setup.log').open('w') as log,contextlib.redirect_stdout(log):lab.initialize()
        started=True
        preview_log=(output/'preview.log').open('w')
        # Fixture-only exact dev.DIST redirection; its original Main/handler and
        # all proxy/host/body limits are retained. Normal site is not published.
        program="import sys;sys.path.insert(0,'scripts');import dev;from pathlib import Path;dev.DIST=Path(sys.argv[1]);sys.argv=['scripts/dev.py','--no-build','--port',sys.argv[2],'--api-port',sys.argv[3]];dev.main()"
        preview=subprocess.Popen([sys.executable,'-c',program,str(site),str(preview_port),str(lab.port)],cwd=ROOT,env=env,stdout=preview_log,stderr=subprocess.STDOUT,start_new_session=True)
        for _ in range(100):
            if preview.poll() is not None:raise RuntimeError('Owned preview exited; inspect preview.log.')
            c=http.client.HTTPConnection('127.0.0.1',preview_port,timeout=.3)
            try:
                c.request('GET','/api/status');response=c.getresponse();value=json.loads(response.read())
                if response.status==200 and value.get('controlApi')=='available':break
            except(OSError,ValueError,http.client.HTTPException):pass
            finally:c.close()
            time.sleep(.1)
        else:raise RuntimeError('Owned preview did not become ready.')
        data={'format':'offline-trace-browser-resources@1','origin':origin,'entry':origin+'/dev-login','workspace':origin+'/w/pilot/e/local/trace-replay','databasePort':int(lab.db.PORT),'apiPort':lab.port,'previewPort':preview_port,'debugPort':debug_port,'output':str(output),'stopFile':str(stop),'binarySha256':binary_sha,'site':str(site),'identity':'ExplicitDevelopmentFixture;NotRealIAM'}
        fd=os.open(ready,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
        with os.fdopen(fd,'w')as f:json.dump(data,f)
        print(json.dumps(data),flush=True)
        deadline=time.monotonic()+900
        while not closing and not stop.exists() and time.monotonic()<deadline:time.sleep(.2)
        if not closing and not stop.exists():failure='BROWSER_FIXTURE_DEADLINE'
    except BaseException as error:
        failure=type(error).__name__;raise
    finally:
        if preview:
            if preview.poll() is None:preview.terminate()
            try:preview.wait(timeout=5)
            except subprocess.TimeoutExpired:preview.kill();preview.wait(timeout=3)
            cleanup['previewExited']=preview.poll() is not None
            try:os.killpg(preview.pid,0);cleanup['previewGroupGone']=False
            except ProcessLookupError:cleanup['previewGroupGone']=True
            except PermissionError:cleanup['previewGroupGone']=False
        if preview_log:preview_log.close()
        lab.close();cleanup['apiExited']=lab.process is None or lab.process.poll() is not None
        status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True,timeout=10).returncode;cleanup['pgStatusBeforeDelete']=status
        if status==3 and not(lab.db.DATA/'postmaster.pid').exists() and not lab.db.DATA.is_symlink() and lab.db.DATA.resolve().is_relative_to(output.resolve()):
            if lab.db.DATA.exists():shutil.rmtree(lab.db.DATA)
        cleanup['dataRemoved']=not lab.db.DATA.exists()
        for label,port in [('database',int(lab.db.PORT)),('api',lab.port),('preview',preview_port)]:
            with socket.socket() as s:s.settimeout(.3);cleanup[label+'PortClosed']=s.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED
        for key,value in previous.items():
            if value is None:os.environ.pop(key,None)
            else:os.environ[key]=value
        if all(v is True for k,v in cleanup.items() if k!='pgStatusBeforeDelete') and status==3:
            for p in [ready,stop]:
                if p.exists() and not p.is_symlink():p.unlink()
        report={'format':'offline-trace-browser-resource-cleanup@1','failure':failure,'started':started,'cleanup':cleanup,'sourceBinaryUnchanged':binary_sha==hashlib.sha256(binary.read_bytes()).hexdigest(),'protectedFiles':len(before),'protectedUnchanged':before==protected.protection(),'normalBefore':normal,'normalAfter':protected.normal_ready(),'site':str(site),'browserFunctionalVerdict':'RecordedSeparately;NotInferredFromResources'}
        (output/'browser-resource-report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report),flush=True)
        if failure or not report['protectedUnchanged'] or report['normalBefore']!=report['normalAfter'] or status!=3 or not all(v is True for k,v in cleanup.items() if k!='pgStatusBeforeDelete'):raise RuntimeError('Browser fixture cleanup/integrity not confirmed.')
if __name__=='__main__':main()
