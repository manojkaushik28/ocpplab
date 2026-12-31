"""Small no-service preparation check; never starts Docker, PG, auth or Main."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,socket,subprocess,sys,time
ROOT=Path(__file__).resolve().parents[3]
HERE=Path(__file__).resolve().parent
BASE=ROOT/'.local/trace-credential-expiry-iam'
def need(v,c):
 if not v:raise RuntimeError(c)
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def load(name,p):
 spec=importlib.util.spec_from_file_location(name,p);v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v);return v
def main():
 need(os.environ.get('EVLAB_TRACE_EXPIRY_PREFLIGHT')=='root-slot-approved'and sys.flags.optimize==0,'EXPLICIT_EXPIRY_PREFLIGHT_REQUIRED')
 for p in [ROOT/'tests/native_trace_credential_expiry_iam_test.py',*HERE.glob('*.py')]:compile(p.read_text(),str(p),'exec')
 a=json.loads((HERE/'artifact.json').read_text());need(a['status']=='RootReviewedFreshNativeArtifact','FIXED_NATIVE_REVIEW_REQUIRED')
 for path,key in [('binary','binarySha256'),('buildMetadata','buildMetadataSha256'),('sourceManifest','sourceManifestSha256')]:need(sha(ROOT/a[path])==a[key],'EXACT_FIXED_NATIVE_REQUIRED')
 m=json.loads((ROOT/a['sourceManifest']).read_text());need(len(m['sourcePins'])==404 and m['actualBundleInputs']==348 and m['migrationCount']==52,'EXACT404_348_52_REQUIRED');need(all(sha(ROOT/p)==h for p,h in m['sourcePins'].items())and m['sourcePins']['apps/api/offline_trace/authority.ts']==a['authoritySha256'],'CURRENT_FIXED_SOURCE_REQUIRED')
 sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')];support=load('expiry_constructor_preflight',HERE/'support.py');markers=support.product_markers();need(set(markers)=={'Grant','ProjectionContent','LiveContent'}and 'remaining'in markers['Grant'],'FIXED_GRANT_REMAINING_MARKER_REQUIRED');original_popen=subprocess.Popen;original_socket=socket.socket;free1=support.resources.free_port;free2=support.launcher_resources.free_port;oldenv=dict(os.environ);out=None;db=None;values=iter([49450,49451,49452,49453,49454]);count=0
 def deny(*_args,**_kw):raise RuntimeError('PREFLIGHT_PROCESS_OR_SOCKET_FORBIDDEN')
 try:
  subprocess.Popen=deny;socket.socket=deny;support.resources.free_port=lambda _excluded:next(values);support.launcher_resources.free_port=lambda _excluded:next(values)
  BASE.mkdir(exist_ok=True);out=BASE/('round-preflight-'+str(os.getpid()));need(not out.exists(),'FRESH_PREFLIGHT_DIRECTORY_REQUIRED');out.mkdir(mode=0o700)
  db=support.Database(out,support.CONFIG,lambda:None);identity=support.Identity(out,support.CONFIG,lambda:None,db.port);proxy=type('ControlledPort',(),{'port':49460})();main=support.Main(out,db,identity,lambda:None,a['binarySha256'],proxy);db.guard();need(main.db.port==proxy.port and main.db.data==db.data and main.binary==ROOT/a['binary'],'EXACT_PROXY_NATIVE_CONSTRUCTOR_REQUIRED');count=3
 finally:
  subprocess.Popen=original_popen;socket.socket=original_socket;support.resources.free_port=free1;support.launcher_resources.free_port=free2;os.environ.clear();os.environ.update(oldenv)
  if db and db.socket.exists():need(not db.socket.is_symlink()and not any(db.socket.iterdir()),'OWN_EMPTY_PREFLIGHT_SOCKET_REQUIRED');db.socket.rmdir()
  if out and out.exists():need(out.parent==BASE and not out.is_symlink(),'OWN_PREFLIGHT_OUTPUT_REQUIRED');shutil.rmtree(out)
 poison={k:oldenv[k]for k in ['PATH','HOME','USER','LOGNAME','LANG']if k in oldenv};poison.update(PYTHONOPTIMIZE='0',PYTHONDONTWRITEBYTECODE='1',LAB_DB_PORT='not-a-port',LAB_IDENTITY_CONFIG='/forbidden-config',DOCKER_HOST='unix:///forbidden-endpoint');child=None
 try:
  child=subprocess.Popen([sys.executable,str(ROOT/'tests/native_trace_credential_expiry_iam_test.py')],cwd=ROOT,env=poison,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True);stdout,stderr=child.communicate(timeout=15);need(child.returncode==0 and 'skipped=1'in stderr,'NOARGS_POISON_SKIP_REQUIRED')
 finally:
  if child:need(support.groups.finish_owned_group(child)['gone'],'OWN_NOARGS_GROUP_REMAINS')
 receipt={'format':'trace-expiry-no-service-preflight@1','passed':True,'constructorsNoPopenOrSocket':count,'noargsPoisonSkippedBeforeHelpers':True,'fixedNativeArtifactSha256':a['binarySha256'],'source404Unchanged':all(sha(ROOT/p)==h for p,h in m['sourcePins'].items()),'markers':{k:hashlib.sha256(v.encode()).hexdigest()for k,v in markers.items()},'servicesStarted':False};p=BASE/'preflight-report.json';need(not p.exists(),'PREFLIGHT_ONCE_REQUIRED');p.write_text(json.dumps(receipt,indent=2)+'\n');p.chmod(0o600);print(str(p.relative_to(ROOT)))
if __name__=='__main__':main()
