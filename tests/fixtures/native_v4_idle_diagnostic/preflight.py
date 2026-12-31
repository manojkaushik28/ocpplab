"""Prepared pure parser/constructor/noargs gates. No Main, PG or IdP startup."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,socket,subprocess,sys
ROOT=Path(__file__).resolve().parents[3];HERE=Path(__file__).resolve().parent;BASE=ROOT/'.local/native-v4-idle-host-diagnostic'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def need(v,c):
 if not v:raise RuntimeError(c)
def load(name,p):
 spec=importlib.util.spec_from_file_location(name,p);v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v);return v
def main():
 need(os.environ.get('EVLAB_NATIVE_V4_IDLE_PREFLIGHT')=='root-slot-approved'and sys.flags.optimize==0,'EXPLICIT_V4_PREFLIGHT_REQUIRED')
 need(not(BASE/'preflight-report.json').exists(),'PREFLIGHT_ONCE_REQUIRED')
 for p in [ROOT/'tests/native_v4_idle_host_diagnostic_test.py',*HERE.glob('*.py')]:compile(p.read_text(),str(p),'exec')
 artifact=json.loads((HERE/'artifact.json').read_text());need(artifact['status']=='RootReviewedCompiledNativeV4','V4_ARTIFACT_STILL_PENDING')
 for name,key in [('binary','binarySha256'),('buildMetadata','buildMetadataSha256'),('sourceManifest','sourceManifestSha256')]:
  p=ROOT/artifact[name];need(p.resolve()==p and p.is_file()and not p.is_symlink()and sha(p)==artifact[key],'EXACT_V4_ARTIFACT_REQUIRED')
 manifest=json.loads((ROOT/artifact['sourceManifest']).read_text());need(len(manifest['sourcePins'])==405 and manifest['actualBundleInputs']==349 and manifest['migrationCount']==52,'EXACT405_349_52_REQUIRED');need(all(sha(ROOT/k)==v for k,v in manifest['sourcePins'].items())and all(manifest['sourcePins'].get(k)==v for k,v in artifact['diagnosticSourcePins'].items()),'CURRENT_V4_SOURCE_REQUIRED')
 sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')];support=load('v4_idle_constructor_preflight',HERE/'support.py');bounded=load('v4_idle_preflight_bound',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');env={k:os.environ[k]for k in ['PATH','HOME','USER','LOGNAME','LANG']if k in os.environ};env.update(PYTHONOPTIMIZE='0',PYTHONDONTWRITEBYTECODE='1')
 result=bounded.run([sys.executable,'-I',str(HERE/'parser_tests.py')],ROOT,env,90);stdout=result.pop('stdout');stderr=result.pop('stderr');need(result['returncode']==0 and result['ownedProcessGroupGone']and 'Ran 15 tests'in stderr and '\nOK\n'in stderr and stdout=='','V4_CLOSED_PARSER_VECTORS_REQUIRED')
 old_popen,old_socket,old_free=subprocess.Popen,socket.socket,support.resources.free_port;old_environment=dict(os.environ);values=iter([49500,49501,49502,49503,49504]);out=db=None
 def deny(*_args,**_kwargs):raise RuntimeError('PREFLIGHT_PROCESS_OR_SOCKET_FORBIDDEN')
 try:
  subprocess.Popen=deny;socket.socket=deny;support.resources.free_port=lambda _excluded:next(values);BASE.mkdir(exist_ok=True);out=BASE/('round-preflight-'+str(os.getpid()));need(not out.exists(),'FRESH_PREFLIGHT_NAMESPACE_REQUIRED');out.mkdir(mode=0o700)
  db=support.Database(out,support.CONFIG,lambda:None);identity=support.Identity(out,support.CONFIG,lambda:None,db.port);main=support.Main(out,db,identity,lambda:None,artifact['binarySha256']);db.guard();need(main.expected==artifact['binarySha256']and support.BINARY==ROOT/artifact['binary'],'EXACT_NATIVE_CONSTRUCTOR_REQUIRED')
 finally:
  subprocess.Popen=old_popen;socket.socket=old_socket;support.resources.free_port=old_free;os.environ.clear();os.environ.update(old_environment)
  if db and db.socket.exists():need(not db.socket.is_symlink()and not any(db.socket.iterdir()),'OWN_EMPTY_PREFLIGHT_SOCKET_REQUIRED');db.socket.rmdir()
  if out and out.exists():need(out.parent==BASE and not out.is_symlink(),'OWN_PREFLIGHT_OUTPUT_REQUIRED');shutil.rmtree(out)
 poison={**env,'LAB_DB_PORT':'not-a-port','LAB_IDENTITY_CONFIG':'/forbidden-config','DOCKER_HOST':'unix:///forbidden-endpoint'}
 skip=bounded.run([sys.executable,'-I',str(ROOT/'tests/native_v4_idle_host_diagnostic_test.py')],ROOT,poison,15);stdout=skip.pop('stdout');stderr=skip.pop('stderr');need(skip['returncode']==0 and skip['ownedProcessGroupGone']and 'skipped=1'in stderr,'V4_POISON_NOARGS_SKIP_REQUIRED')
 report={'status':'Passed','parserTests':15,'parserResult':result,'constructorsNoPopenNoSocket':3,'poisonNoargsSkipped':True,'poisonResult':skip,'source405Unchanged':all(sha(ROOT/k)==v for k,v in manifest['sourcePins'].items()),'nativeMainBody':'NotRun','PG_IdP_Services':'NotRun'};p=BASE/'preflight-report.json';p.write_text(json.dumps(report,indent=2)+'\n');p.chmod(0o600);print(str(p.relative_to(ROOT)))
if __name__=='__main__':main()
