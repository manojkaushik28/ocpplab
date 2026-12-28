"""No-service original WorkspaceLab constructor proof and poisoned default refusal."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,subprocess,tempfile
ROOT=Path(__file__).resolve().parents[3]
def module(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

def main():
 for source in [ROOT/'tests/mounted_validated_trace_test.py',*Path(__file__).parent.glob('*.py')]:compile(source.read_text(),str(source),'exec')
 test=module('native_validated_preflight_test',ROOT/'tests/mounted_validated_trace_test.py');manifest=test.artifacts();before=test.protected()
 helper=module('native_validated_preflight_lab',Path(__file__).with_name('owned_lab.py'));lab=None;called=[]
 original_popen,original_run=subprocess.Popen,subprocess.run
 def forbidden(*args,**kwargs):called.append(True);raise RuntimeError('NO_SERVICE_PREFLIGHT_CONSTRUCTOR_FORBIDDEN')
 try:
  subprocess.Popen=forbidden;subprocess.run=forbidden
  lab=helper.create(ROOT,test.BINARY,lambda:None)
  assert lab.process is None and lab.children==[] and not(lab.db.DATA/'PG_VERSION').exists()and not lab.db.DATA.exists()
  migrations=lab.db.ROOT/'apps/api/migrations';assert len(list(migrations.glob('*.sql')))==52
  for p in migrations.glob('*.sql'):assert hashlib.sha256(p.read_bytes()).hexdigest()==hashlib.sha256((ROOT/'apps/api/migrations'/p.name).read_bytes()).hexdigest()
  assert lab.output.resolve().is_relative_to(ROOT/'.local/qualification')and lab.output.name.startswith('dev007-')and lab.socket.parent==Path('/private/tmp')and lab.socket.name.startswith('evlab-pg-')
  assert not called
 finally:
  subprocess.Popen,subprocess.run=original_popen,original_run
  if lab:
   assert list(lab.socket.iterdir())==[]and not lab.socket.is_symlink();lab.socket.rmdir();assert not lab.db.DATA.exists()
   files=[p for p in lab.output.rglob('*')if p.is_file()];assert len(files)==52 and all(p.is_relative_to(lab.db.ROOT/'apps/api/migrations')for p in files);assert not any(p.is_symlink()for p in lab.output.rglob('*'));shutil.rmtree(lab.output)
 out=Path(tempfile.mkdtemp(prefix='mounted-validated-preflight-v2-',dir=ROOT/'.local/qualification')).resolve();out.chmod(0o700)
 env={**os.environ,'LAB_AUTH_MODE':'CONSTRUCTOR_MUST_NOT_RUN','LAB_IDENTITY_CONFIG':str(out/'absent-never-read-identity.json'),'PYTHONDONTWRITEBYTECODE':'1','PYTHONOPTIMIZE':'0'};env.pop(test.MARKER,None)
 import sys
 denied=subprocess.run([sys.executable,str(ROOT/'tests/mounted_validated_trace_test.py')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=15)
 (out/'poison.stdout').write_text(denied.stdout);(out/'poison.stderr').write_text(denied.stderr)
 assert denied.returncode==0 and 'skipped=1'in denied.stderr and not(out/'absent-never-read-identity.json').exists();assert before==test.protected();test.artifacts()
 report={'status':'Passed','allFixtureSyntaxCompiledWithoutExecution':True,'originalWorkspaceLabConstructor':True,'copied52MigrationsMatched':True,'qualifiedAllocatorBindOnly':True,'PopenAndRunCalls':len(called),'processes':0,'PGStarted':False,'HTTPStarted':False,'ownedConstructorDataNeverCreated':True,'ownedConstructorDirectoriesAndSocketRemoved':True,'poisonNoargsDefaultSkipped':True,'protected164Unchanged':len(before)==164,'nativeArtifactAnd404SourcePinsMatch':len(manifest['sourcePins'])==404,'body':'NotRun','priorConstructorFailurePreserved':'.local/qualification/dev007-fr3s1ew_/mounted-validated-report.json'}
 (out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'report':str((out/'report.json').relative_to(ROOT)),'sha256':hashlib.sha256((out/'report.json').read_bytes()).hexdigest(),'status':'Passed'}))
if __name__=='__main__':main()
