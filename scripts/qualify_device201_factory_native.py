#!/usr/bin/env python3
"""Native retained-factory construction/denial only; explicit compiler slot, no services or database."""
from pathlib import Path
import hashlib,importlib.util,json,os,re,shutil,subprocess,sys,time
ROOT=Path(__file__).resolve().parents[1]
OUTPUT=ROOT/'.local/dev046-retained-factory-native'
ENTRY=ROOT/'tests/fixtures/device201_retained_factory/native.ts'
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def save(name,value):(OUTPUT/name).write_text(json.dumps(value,indent=2)+'\n')
def sources():
 todo=[ENTRY,ROOT/'apps/api/ocpp201-private.d.ts'];seen={}
 while todo:
  p=todo.pop().resolve()
  if p in seen:continue
  if not p.is_relative_to(ROOT):raise RuntimeError('FOREIGN_FACTORY_SOURCE')
  seen[p]=sha(p)
  if p.suffix not in {'.ts','.js','.mjs'}:continue
  for raw in re.findall(r'''(?:from\s*|import\s*)['"]([^'"]+)['"]''',p.read_text()):
   if not raw.startswith('.'):continue
   base=p.parent/raw;child=next((x for x in [base,Path(str(base)+'.ts'),Path(str(base)+'.d.ts'),base/'index.ts'] if x.is_file()),None)
   if child is None:raise RuntimeError('FACTORY_RELATIVE_IMPORT_MISSING')
   todo.append(child)
 for name in ['package.json','package-lock.json','scripts/build_native.py','scripts/runtime_compat.py','scripts/prepare_selected_standards.py',str(Path(__file__).relative_to(ROOT))]:seen[ROOT/name]=sha(ROOT/name)
 return {str(p.relative_to(ROOT)):v for p,v in sorted(seen.items())}
def main():
 if os.environ.get('EVLAB_FACTORY_NATIVE')!='root-slot-approved':raise RuntimeError('ROOT_COMPILER_SLOT_REQUIRED')
 OUTPUT.mkdir(parents=True,exist_ok=True)
 if (OUTPUT/'report.json').exists():raise RuntimeError('PRESERVE_PRIOR_FACTORY_CHECKPOINT')
 if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('FACTORY_NATIVE_DISK_FLOOR')
 spec=importlib.util.spec_from_file_location('factory_native_protection',ROOT/'tests/device201_source_store_test.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
 before=m.protected_hashes();pins=sources();save('source-pins.json',pins);save('protected-before.json',before);start=time.monotonic();binary=OUTPUT/'factory-probe'
 command=[sys.executable,str(ROOT/'scripts/build_native.py'),'--source',str(ENTRY.relative_to(ROOT)),'--output',str(binary.relative_to(ROOT)),'--ocpp201-private']
 result=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,timeout=300);(OUTPUT/'build-driver.log').write_text(result.stdout+result.stderr)
 if pins!=sources() or before!=m.protected_hashes():raise RuntimeError('FROZEN_FACTORY_BUILD_INPUT_CHANGED')
 if result.returncode:raise RuntimeError('FACTORY_NATIVE_BUILD_FAILED_INSPECT_LOCAL_LOG')
 metadata=json.loads(binary.with_suffix('.build.json').read_text());assert metadata['binary_sha256']==sha(binary)
 guard=subprocess.run([str(binary)],cwd=ROOT,capture_output=True,text=True,timeout=15);(OUTPUT/'guard.stdout').write_text(guard.stdout);(OUTPUT/'guard.stderr').write_text(guard.stderr)
 assert guard.returncode==2 and json.loads(guard.stdout.strip().splitlines()[-1])['code']=='OWNED_FIXTURE_REQUIRED'
 probe=subprocess.run([str(binary),'--owned-construction-probe',str(ROOT)],cwd=ROOT,capture_output=True,text=True,timeout=30);(OUTPUT/'probe.stdout').write_text(probe.stdout);(OUTPUT/'probe.stderr').write_text(probe.stderr)
 if probe.returncode:raise RuntimeError('FACTORY_NATIVE_PROBE_FAILED_INSPECT_LOCAL_LOG')
 observed=json.loads(probe.stdout.strip().splitlines()[-1]);assert observed['ok'] and observed['checks']==4 and observed['databaseCalls']==0 and observed['socketEpoch']==0
 if pins!=sources() or before!=m.protected_hashes():raise RuntimeError('FROZEN_FACTORY_PROBE_INPUT_CHANGED')
 save('report.json',{'format':'local-device201-native-factory-qualification@1','status':'PassedConstructionAndDenialOnly','seconds':round(time.monotonic()-start,3),'nativeChecks':4,'guardSmoke':True,'sourceFiles':len(pins),'sourceInventorySha256':sha(OUTPUT/'source-pins.json'),'protectedCount':len(before),'protectedUnchanged':True,'compiler':metadata['compiler'],'llvm':metadata['llvm_object_tools'],'binarySha256':sha(binary),'binaryBytes':binary.stat().st_size,'metadataSha256':sha(binary.with_suffix('.build.json')),'observed':observed,'notRun':['Actual retained PostgreSQL/current IAM/socket start and Ready','Step outcome and common terminal integration','Full native device protocol execution','Normal API/catalog/migration activation and final source-only fresh install']})
 print(json.dumps({'status':'PassedConstructionAndDenialOnly','nativeChecks':4,'binarySha256':sha(binary),'protectedUnchanged':len(before),'servicesStarted':False}))
if __name__=='__main__':main()
