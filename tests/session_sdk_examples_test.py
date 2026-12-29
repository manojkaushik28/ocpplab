"""Executable typed session examples; controlled transports, never credentials/network."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
class SessionSDKExamples(unittest.TestCase):
 def test_controlled_clients_and_isolated_packages(self):
  spec=importlib.util.spec_from_file_location('session_examples_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  node=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node';self.assertTrue(node.is_file());out=ROOT/'.local/qualification'/('dev081-session-examples-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True)
  names=['packages/clients/examples/session_history.py','packages/clients/examples/session_history.ts','scripts/website_content.py','scripts/pages.py','scripts/developer_reference.py','tests/session_history_guide_test.py','docs/quickstarts/local-sdk.md','packages/clients/python/evcharginglab/__init__.py','packages/clients/python/evcharginglab/operations.py','packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts','packages/clients/typescript/src/operation_limits.ts',*[str(p.relative_to(ROOT))for p in sorted((ROOT/'tests/fixtures/session_examples').glob('*'))if p.is_file()]];sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest();pins={p:sha(ROOT/p)for p in names};tools={'node':{'path':str(node),'sha256':sha(node)},'python':{'path':str(Path(sys.executable).resolve()),'sha256':sha(Path(sys.executable).resolve())}};self.assertEqual(tools['node']['sha256'],'18e387c90ab8a8400183e8bdd396376e1e875b91b4c874b894dcade7b35bf572');env={k:os.environ[k]for k in['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin';stages=[];passed=False;started=time.monotonic()
  try:
   commands=[('example-strict',[str(node),str(ROOT/'node_modules/typescript/bin/tsc'),'-p',str(ROOT/'tests/fixtures/session_examples/tsconfig.json')]),('python-controls',[sys.executable,'-I','-B',str(ROOT/'tests/fixtures/session_examples/python_cases.py')]),('typescript-build',[str(node),str(ROOT/'tests/fixtures/session_examples/build.mjs'),str(out/'tests.cjs')]),('typescript-controls',[str(node),'--test',str(out/'tests.cjs')]),('public-guide',[sys.executable,'-I','-B',str(ROOT/'tests/session_history_guide_test.py')]),('typescript-package',[str(node),str(ROOT/'node_modules/typescript/bin/tsc'),'-p',str(ROOT/'packages/clients/typescript/tsconfig.json'),'--outDir',str(out/'typescript')])]
   for name,command in commands:
    r=bounded.run(command,ROOT,env,15)
    for key in['stdout','stderr']:(out/(name+'.'+key)).write_text(r.pop(key))
    stages.append({'name':name,**r});self.assertEqual(r['returncode'],0,'SDK_EXAMPLE_STAGE_FAILED');self.assertTrue(r['ownedProcessGroupGone']);
    if name not in('python-controls','public-guide'):self.assertEqual(r['stderrBytes'],0)
   text=(out/'typescript-controls.stdout').read_text()
   for label,count in[('tests',12),('pass',12),('fail',0),('skipped',0)]:self.assertRegex(text,rf'(?m)^# {label} {count}$')
   self.assertIn('Ran 12 tests',(out/'python-controls.stderr').read_text());self.assertTrue((out/'python-controls.stderr').read_text().rstrip().endswith('OK'))
   self.assertIn('Ran 4 tests',(out/'public-guide.stderr').read_text());self.assertTrue((out/'public-guide.stderr').read_text().rstrip().endswith('OK'))
   # Import the copied Python package and emitted TypeScript package in owned
   # child processes. No installed package fallback, dependencies or network.
   copy=out/'python/evcharginglab';copy.mkdir(parents=True)
   for name in['__init__.py','operations.py']:shutil.copyfile(ROOT/'packages/clients/python/evcharginglab'/name,copy/name)
   script="import importlib.util,sys;from pathlib import Path;p=Path(sys.argv[1]);s=importlib.util.spec_from_file_location('isolated_sdk',p/'__init__.py',submodule_search_locations=[str(p)]);m=importlib.util.module_from_spec(s);sys.modules[s.name]=m;s.loader.exec_module(m);assert Path(m.__file__).resolve()==(p/'__init__.py').resolve();assert hasattr(m,'SessionHistory');print('IsolatedPythonPackageImported')"
   (out/'typescript/package.json').write_text('{"type":"module"}\n')
   package_commands=[('python-package-import',[sys.executable,'-I','-B','-c',script,str(copy)]),('typescript-package-import',[str(node),'--input-type=module','-e',"const m=await import(process.argv[1]);if(typeof m.Client.prototype.sessionHistoryList!=='function')throw Error('SDK_PACKAGE_REQUIRED');console.log('IsolatedTypeScriptPackageImported')",(out/'typescript/index.js').as_uri()])]
   for name,command in package_commands:
    r=bounded.run(command,ROOT,env,15)
    for key in['stdout','stderr']:(out/(name+'.'+key)).write_text(r.pop(key))
    stages.append({'name':name,**r});self.assertEqual(r['returncode'],0,'SDK_PACKAGE_IMPORT_FAILED');self.assertEqual(r['stderrBytes'],0);self.assertTrue(r['ownedProcessGroupGone'])
   passed=True
  finally:
   stable=all(sha(ROOT/p)==h for p,h in pins.items());(out/'report.json').write_text(json.dumps({'format':'dev081-session-examples@1','passed':passed and stable,'seconds':round(time.monotonic()-started,3),'stages':stages,'sourcePins':pins,'tools':tools,'sourceUnchanged':stable,'classification':'ActualPublishedSessionExamplesAndSDKs_ControlledHTTP_NoNetworkOrCredentials','notRun':['ActualHTTPCurrentIAM','PublishedWheelOrNpmInstall','AllSupportedRuntimeOSCombinations']},indent=2)+'\n');self.assertTrue(stable)
if __name__=='__main__':unittest.main(verbosity=2)
