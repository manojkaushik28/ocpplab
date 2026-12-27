"""Explicit native leaf qualification: python3 tests/offline_trace_native_test.py.

Compiles the actual canonical contract. No API, storage, browser, IAM or network
capture qualification; no change to normal artifacts or owner configuration.
"""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,sys,unittest,uuid
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1]
FIXTURE=ROOT/'tests/fixtures/offline_trace'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()

class NativeOfflineTrace(unittest.TestCase):
 def test_actual_perry_envelope_leaf(self):
  self.assertTrue(__debug__,'Run without Python optimization')
  node=Path(shutil.which('node')).resolve();python=Path(sys.executable).resolve()
  self.assertTrue((ROOT/'node_modules/.bin/perry').is_file(),'Install the locked project dependencies first')
  names=[ROOT/'packages/contracts/imported_trace.ts',FIXTURE/'native.ts',Path(__file__).resolve(),ROOT/'package.json',ROOT/'package-lock.json',ROOT/'node_modules/.bin/perry',*[ROOT/'scripts'/n for n in ['build_native.py','runtime_compat.py','build_artifacts.py']],*[FIXTURE/'qualification'/n for n in ['bounded-child-v2.py','owned-group-v2.py']]]
  trees=[ROOT/p for p in ['node_modules/@perryts/perry','node_modules/@perryts/perry-darwin-arm64','node_modules/@perryts/perry-ext-aarch64-apple-darwin','node_modules/ws','.local/runtime-compat/ws']]
  self.assertTrue(all(p.is_dir()for p in trees),'This explicit qualification currently covers the installed macOS arm64 toolchain')
  def inventory():
   files=set(names)|{p for d in trees for p in d.rglob('*')if p.is_file()};return{str(p):{'sha256':sha(p),'link':os.readlink(p)if p.is_symlink()else None}for p in sorted(files)}
  protectedNames=['.local/native/control-api','.local/native/lab','dist/site-manifest.json','.local/identity/app.json','.local/identity/providers.json','.local/identity/secrets.json','.local/identity/smtp.json','.local/identity/compose.env','.local/assistant/config.json','.local/assistant/native-qualification.json']
  def protected():
   files={ROOT/n for n in protectedNames if(ROOT/n).is_file()}|{p for name in ['artifacts','runtime']for p in(ROOT/'.local/ocpp201-runtime'/name).rglob('*')if p.is_file()};return{str(p):sha(p)for p in sorted(files)}
  before=inventory();private=protected();tools={str(p):sha(p)for p in [node,python]}
  root=ROOT/'.local/qualification';root.mkdir(parents=True,exist_ok=True);out=root/('offline-trace-native-'+uuid.uuid4().hex[:12]);out.mkdir(mode=0o700)
  spec=importlib.util.spec_from_file_location('offline_native_bounded',FIXTURE/'qualification/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  env={'PATH':str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(Path.home()),'TMPDIR':'/private/tmp','LANG':'C','LC_ALL':'C','PYTHONDONTWRITEBYTECODE':'1','PYTHONOPTIMIZE':'0'}
  discovery=[]
  for name in ['rustup','llvm-objcopy']:
   found=shutil.which(name)
   if found:
    tool=Path(found).resolve();self.assertTrue(tool.is_file());tools[str(tool)]=sha(tool);discovery.append(str(Path(found).absolute().parent))
  env['PATH']=':'.join(dict.fromkeys([*discovery,*env['PATH'].split(':')]))
  # Resolve the standard LLVM tool choice once, then pin those exact tools for
  # this compile instead of inheriting tool overrides from the caller.
  sys.path.insert(0,str(ROOT/'scripts'))
  try:
   builder=importlib.util.spec_from_file_location('offline_native_builder',ROOT/'scripts/build_native.py');buildModule=importlib.util.module_from_spec(builder);builder.loader.exec_module(buildModule)
   with patch.dict(os.environ,env,clear=True):resolved,_=buildModule.llvm_environment()
  finally:sys.path.pop(0)
  for key in ['PERRY_LLVM_AR','PERRY_LLVM_NM','PERRY_LLVM_OBJCOPY']:
   self.assertIn(key,resolved);tool=Path(resolved[key]).resolve();self.assertTrue(tool.is_file());env[key]=str(tool);tools[str(tool)]=sha(tool)
  records={};observed=None;artifacts={};failure=None
  def run(name,command,seconds,code):
   r=bounded.run(command,ROOT,env,seconds);stdout=r.pop('stdout');stderr=r.pop('stderr');(out/(name+'.stdout')).write_text(stdout);(out/(name+'.stderr')).write_text(stderr);records[name]=r
   self.assertEqual(r['returncode'],code,name);self.assertEqual(r['stderrBytes'],0,name);self.assertTrue(r['ownedProcessGroupGone'],name);self.assertFalse(r['timedOut']or r['diskFloorAborted'],name);self.assertIsNone(r['failureClass']);self.assertIsNone(r['cleanupFailureClass']);return stdout
  try:
   binary=out/'offline-leaf';metadata=binary.with_suffix('.build.json')
   run('compile',[str(python),str(ROOT/'scripts/build_native.py'),'--source','tests/fixtures/offline_trace/native.ts','--output',str(binary.relative_to(ROOT))],360,0)
   m=json.loads(metadata.read_text());self.assertEqual(set(m),{'compiler','llvm_object_tools','entrypoint','flags','compatibility','binary_sha256'});self.assertEqual(m['compiler'],'perry '+json.loads((ROOT/'node_modules/@perryts/perry/package.json').read_text())['version']);self.assertEqual(m['entrypoint'],'tests/fixtures/offline_trace/native.ts');self.assertEqual(m['binary_sha256'],sha(binary));self.assertEqual(m['flags'],['--no-codegen','--module-alias','ws=./.local/runtime-compat/ws/wrapper.mjs']);artifacts={str(p):sha(p)for p in[binary,metadata]}
   self.assertEqual(json.loads(run('noargs',[str(binary)],15,64)),{'status':'Denied','code':'EXPLICIT_OFFLINE_LEAF_REQUIRED','checks':0})
   lines=[json.loads(line)for line in run('body',[str(binary),'controlled-offline-envelopes-v1'],15,0).splitlines()]
   self.assertEqual(lines[:-1],[{'case':i,'stage':stage}for i in range(1,54)for stage in (['Start','InputPrepared','Passed']if i==23 else ['Start','Passed'])]);observed=lines[-1];self.assertEqual(observed,{'status':'Passed','checks':53,'scope':'ControlledOfflineEnvelopeLeaf','transport':'NoAdapter','protocolPayloadValidation':'NotEvaluated','deviceEffect':'NotEvaluated','testGate':'NotEvaluated'})
   self.assertEqual(artifacts,{p:sha(Path(p))for p in artifacts});self.assertEqual(before,inventory());self.assertEqual(private,protected());self.assertEqual(tools,{p:sha(Path(p))for p in tools})
  except BaseException as error:
   failure=type(error).__name__;raise
  finally:
   stable=before==inventory()and private==protected()and tools=={p:sha(Path(p))for p in tools}
   report={'format':'offline-trace-permanent-native-leaf@1','passed':failure is None and stable,'failure':failure,'sourceToolProtectedUnchanged':stable,'sourceAndToolInputs':before,'tools':tools,'protectedCount':len(private),'observed':observed,'records':records,'artifacts':artifacts,'nativeCoverage':'53 finite cases including input/line/frame/record/depth/node limits and malformed decoder/correlation/clock inputs; not exhaustive','notRun':['Exhaustive native hostile-input combinations','API/storage/current IAM','Browser/accessibility','Actual OS network capture','Full DEV-088 acceptance']};(out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print('Native offline trace qualification: '+str((out/'report.json').relative_to(ROOT)),flush=True)

if __name__=='__main__':unittest.main(verbosity=2)
