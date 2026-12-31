"""Finite independent launcher; no service constructors or utility imports."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,subprocess,sys,time
ROOT=Path(__file__).resolve().parents[3]
FIXTURE=Path(__file__).resolve().parent
BASE=ROOT/'.local/dev078-preupgrade-trace-credential'
def need(v,c):
 if not v:raise RuntimeError(c)
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def run():
 need(len(sys.argv)==4 and sys.argv[1]in['preflight','body'],'EXACT_LAUNCH_STAGE_AND_REVIEW_REQUIRED');stage,review_path,expected=sys.argv[1:]
 need(os.environ.get('EVLAB_PREUPGRADE_TRACE_LAUNCH')=='root-slot-approved'and os.environ.get('PYTHONOPTIMIZE')=='0','EXPLICIT_ASSERTIONS_ON_LAUNCH_REQUIRED');review=ROOT/review_path;need(review.parent==BASE and review.name=='review.json'and not review.is_symlink()and sha(review)==expected,'EXACT_PREUPGRADE_REVIEW_REQUIRED');r=json.loads(review.read_text());need(r['format']=='preupgrade-credential-preparation@1','EXACT_REVIEW_FORMAT_REQUIRED')
 for path,digest in r['sourcePins'].items():need(not(ROOT/path).is_symlink()and sha(ROOT/path)==digest,'SOURCE_FREEZE_REQUIRED')
 for path,digest in r['protectedPins'].items():need(sha(ROOT/path)==digest,'PROTECTED164_FREEZE_REQUIRED')
 a=json.loads((FIXTURE/'config.json').read_text());python=a['externalTools']['python'];need(Path(sys.executable).resolve()==Path(python['path']).resolve()and sha(python['path'])==python['sha256'],'EXACT_PINNED_PYTHON_REQUIRED');need(shutil.disk_usage(ROOT).free>=1024**3,'DISK_FLOOR_REQUIRED')
 out=BASE/('launch-'+stage);need(not out.exists()and not out.is_symlink(),'OWN_FRESH_ONCE_OUTPUT_REQUIRED');out.mkdir(mode=0o700)
 spec=importlib.util.spec_from_file_location('compat_launcher_owned_groups',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py');groups=importlib.util.module_from_spec(spec);spec.loader.exec_module(groups)
 env={'PATH':str(Path(a['externalTools']['docker']['path']).parent)+':/opt/homebrew/bin:/usr/bin:/bin','HOME':str(Path.home()),'USER':os.environ.get('USER',''),'LOGNAME':os.environ.get('LOGNAME',''),'TMPDIR':'/tmp','LANG':'en_US.UTF-8','PYTHONOPTIMIZE':'0','PYTHONDONTWRITEBYTECODE':'1','EVLAB_PREUPGRADE_TRACE_'+('PREFLIGHT'if stage=='preflight'else'CREDENTIAL'):'root-slot-approved'}
 args=[python['path'],str(ROOT/'tests/preupgrade_trace_credential_compat_test.py')]+(['--preflight']if stage=='preflight'else[]);started=time.monotonic();child=None;failure=None;cleanup=None
 try:
  child=subprocess.Popen(args,cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
  stdout,stderr=child.communicate(timeout=90 if stage=='preflight'else 720)
 except BaseException as error:failure=type(error).__name__;stdout=stderr=''
 finally:
  if child:cleanup=groups.finish_owned_group(child)
  for name,text in [('stdout-private.log',stdout),('stderr-private.log',stderr)]:
   fd=os.open(out/name,os.O_CREAT|os.O_EXCL|os.O_WRONLY|os.O_NOFOLLOW,0o600)
   with os.fdopen(fd,'w')as f:f.write(text)
  unchanged=all(sha(ROOT/p)==h for p,h in r['sourcePins'].items());normal=all(sha(ROOT/p)==h for p,h in r['protectedPins'].items());review_stable=sha(review)==expected
  report={'format':'preupgrade-credential-launch@1','stage':stage,'passed':failure is None and child is not None and child.returncode==0 and cleanup['gone']and cleanup['mainExited']and unchanged and normal and review_stable,'failure':failure,'exitCode':None if child is None else child.returncode,'seconds':round(time.monotonic()-started,3),'sourceInputsUnchanged':unchanged,'protected164Unchanged':normal,'reviewUnchanged':review_stable,'groupCleanup':cleanup,'reviewSha256':expected,'stageBoundSeconds':90 if stage=='preflight'else 720,'bodyClockSeconds':600,'environmentKeys':sorted(env),'noHTTPRedirects':True}
  (out/'report.json').write_text(json.dumps(report,indent=2)+'\n');(out/'report.json').chmod(0o600);print(str((out/'report.json').relative_to(ROOT)));need(report['passed'],'PREUPGRADE_LAUNCH_FAILED')
if __name__=='__main__':run()
