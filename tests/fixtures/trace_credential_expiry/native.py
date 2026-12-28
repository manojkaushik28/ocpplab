"""Reproduce the numeric receipt leaf using existing bounded native tools only.

Source recipe added after the recorded historical leaf; it is not a new run.
No Main, identity, service, authority grant or actual SQL is supplied by this leaf.
"""
from pathlib import Path
import argparse,hashlib,importlib.util,json,os,shutil,sys
ROOT=Path(__file__).resolve().parents[3]
AUTHORITY_SHA='cd1b5734b9c60fed713e4fab43ef5b50f19ee6454023c7d11ee8a9859e00bd85'
SUFFIX='\nexport {credentialExpiry as __fixtureCredentialExpiry,checkCredentialExpiry as __fixtureCheckCredentialExpiry};\n'
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def main():
 if os.environ.get('EVLAB_TRACE_CREDENTIAL_NATIVE')!='root-slot-approved':raise SystemExit('Explicit isolated native-leaf release required.')
 parser=argparse.ArgumentParser();parser.add_argument('--output',required=True);args=parser.parse_args();out=(ROOT/args.output).absolute()
 if out!=out.resolve()or not out.is_relative_to(ROOT/'.local')or out.exists()or shutil.disk_usage(ROOT).free<1024**3:raise SystemExit('Fresh owned local output and1GiB floor required.')
 source=ROOT/'apps/api/offline_trace/authority.ts'
 if sha(source)!=AUTHORITY_SHA:raise SystemExit('Reviewed authority bytes required; do not reassign historical proof.')
 out.mkdir(parents=True,mode=0o700);graph=out/'graph';target=graph/'apps/api/offline_trace/authority.ts';target.parent.mkdir(parents=True);text=source.read_text();target.write_text(text+SUFFIX)
 if target.read_text()[:-len(SUFFIX)]!=text:raise SystemExit('Exact removable test export required.')
 fixture=Path(__file__).parent
 for original,destination in [(fixture/'native.ts',graph/'native.ts'),(fixture/'native-auth.ts',graph/'apps/api/auth.ts'),(fixture/'native-store.ts',graph/'apps/api/store.ts'),*[(ROOT/'packages/contracts'/name,graph/'packages/contracts'/name)for name in ['local.ts','trace_import_records.ts','imported_trace.ts']]]:
  destination.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(original,destination)
 spec=importlib.util.spec_from_file_location('expiry_native_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');guard=importlib.util.module_from_spec(spec);spec.loader.exec_module(guard)
 llvm=Path.home()/'.rustup/toolchains/nightly-aarch64-apple-darwin/lib/rustlib/aarch64-apple-darwin/bin';env={k:os.environ[k]for k in ['HOME','USER','LOGNAME','TMPDIR','LANG','LC_ALL']if k in os.environ};env.update(PATH='/Users/manojkaushik/.local/share/fnm/node-versions/v22.23.2/installation/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',PYTHONDONTWRITEBYTECODE='1',PERRY_LLVM_OBJCOPY=str(llvm/'llvm-objcopy'))
 pins={str(p.relative_to(ROOT)):sha(p)for p in graph.rglob('*.ts')};reports={}
 for name,command,seconds in [('compile',[sys.executable,'-B',str(ROOT/'scripts/build_native.py'),'--source',str((graph/'native.ts').relative_to(ROOT)),'--output',str((out/'leaf').relative_to(ROOT))],360),('body',[str(out/'leaf')],15)]:
  v=guard.run(command,ROOT,env,seconds);stdout=v.pop('stdout');stderr=v.pop('stderr');(out/(name+'.stdout')).write_text(stdout);(out/(name+'.stderr')).write_text(stderr);reports[name]=v;(out/'report.json').write_text(json.dumps({'format':'credential-expiry-native-reproduction@1','sourcePins':pins,'reports':reports},indent=2)+'\n')
  if v['returncode']!=0 or stderr or not v['ownedProcessGroupGone']:raise SystemExit('Native leaf failed; preserve report without automatic retry.')
  if name=='body'and json.loads(stdout)!={'format':'native-credential-expiry-receipt@1','status':'Passed','checks':8,'SQL':False,'IAM':False,'Main':False}:raise SystemExit('Exact native receipt result required.')
 if not all(sha(ROOT/p)==h for p,h in pins.items())or sha(source)!=AUTHORITY_SHA:raise SystemExit('Source changed during native leaf.')
 print('Native receipt: '+str((out/'report.json').relative_to(ROOT)))
if __name__=='__main__':main()
