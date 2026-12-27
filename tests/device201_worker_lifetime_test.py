"""Controlled SQL/clock/auth mechanics with real classes; no PostgreSQL, sockets or IAM proof."""
from pathlib import Path
import hashlib,json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
PROJECT=Path.cwd().resolve()
BUILDER=ROOT/'tests/fixtures/device201_worker_lifetime/build.mjs'
SELECTED_VALIDATORS={'.local/ocpp201-runtime/runtime/private-validations.js','.local/ocpp201-runtime/runtime/pinned_build.js'}
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
class DeviceWorkerLifetimeControlledTests(unittest.TestCase):
 def test_path_classification_fail_closed_when_roots_coincide(self):
  policy=BUILDER.with_name('input-policy.mjs').as_uri()
  script=r"""
const {classifyLifetimeInput:c}=await import(POLICY);let checks=0;
for(const source of ['/fixture/project','/fixture/project/.local/copy/graph']){
 const project='/fixture/project';
 for(const name of ['.local/ocpp201-runtime/runtime/private-validations.js','.local/ocpp201-runtime/runtime/pinned_build.js']){if(c(project+'/'+name,source,project).kind!=='SelectedValidator')throw Error('SELECTED_ALIAS_MISCLASSIFIED');checks++;}
 if(c(project+'/node_modules/pg/lib/client.js',source,project).kind!=='Dependency')throw Error('DEPENDENCY_MISCLASSIFIED');checks++;
 if(c(source+'/apps/api/device201/runtime.ts',source,project).kind!=='Source')throw Error('ACTUAL_SOURCE_MISCLASSIFIED');checks++;
 for(const input of [project+'/.local/identity/app.json',project+'/.local/assistant/config.json',project+'/.local/ignored/apps/api/runtime.ts',project+'/.local/ocpp201-runtime/runtime/other.js',source+'/.local/hidden.ts',source+'/apps/api/auth.ts',source+'/apps/api/run_termination.ts',source+'/apps/api/device201/authority/established_ports.ts','/foreign/apps/api/runtime.ts',project+'/../project/.local/identity/app.json']){let denied=false;try{c(input,source,project);}catch{denied=true;}if(!denied)throw Error('UNREVIEWED_INPUT_ACCEPTED');checks++;}
}
console.log(JSON.stringify({checks,passed:true,kind:'PurePathPolicy;NoSourceExecution'}));
""".replace('POLICY',json.dumps(policy))
  result=subprocess.run(['node','--input-type=module','-e',script],cwd=PROJECT,capture_output=True,text=True,timeout=10)
  self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'');self.assertEqual(json.loads(result.stdout),{'checks':28,'passed':True,'kind':'PurePathPolicy;NoSourceExecution'})
 def test_all_45_controlled_original_factory_cleanup_boundaries(self):
  self.assertTrue((PROJECT/'package.json').is_file());private=PROJECT/'.local';private.mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-worker-lifetime-controlled-',dir=private) as directory:
   bundle=Path(directory)/'tests.cjs'
   tools={p:sha(p) for p in [BUILDER,BUILDER.with_name('input-policy.mjs')]}
   built=subprocess.run(['node',str(BUILDER),str(ROOT),str(bundle)],cwd=PROJECT,capture_output=True,text=True,timeout=60)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr)
   boundary=json.loads(Path(str(bundle)+'.boundaries.json').read_text())
   self.assertEqual(boundary['format'],'device201-worker-lifetime-controlled-boundaries@1');self.assertEqual(boundary['classification'],'ControlledSQLAuthClock;ActualFactoryClasses;NoPGOrIAMProof');self.assertEqual(boundary['expectedTests'],45)
   for key in ['realAuthInput','globalCleanupInput']:self.assertIs(boundary[key],False)
   for key in ['actualFactoryClasses','singleSelectedValidator']:self.assertIs(boundary[key],True)
   self.assertEqual(len(boundary['authEdges']),3);self.assertEqual(len(boundary['controlledEdges']),9);self.assertEqual(len(boundary['policyEdges']),1)
   self.assertEqual(sha(bundle),boundary['bundleSha256']);self.assertEqual(sha(Path(str(bundle)+'.metadata.json')),boundary['metadataSha256'])
   self.assertEqual(set(boundary['selectedValidatorInputs']),SELECTED_VALIDATORS)
   self.assertEqual(set(n for n in boundary['projectPins'] if n.startswith('.local/')),SELECTED_VALIDATORS)
   self.assertTrue(all(n.startswith('node_modules/') or n in SELECTED_VALIDATORS or n in {'package.json','package-lock.json','tsconfig.json'} for n in boundary['projectPins']))
   for p,digest in tools.items():self.assertEqual(sha(p),digest)
   # Metadata and every original input are verified BEFORE Node can execute any test.
   for base,key in [(ROOT,'sourcePins'),(PROJECT,'projectPins')]:
    for name,digest in boundary[key].items():
     p=(base/name).resolve();self.assertTrue(p.is_relative_to(base.resolve()));self.assertEqual(sha(p),digest)
   self.assertFalse(any(n.endswith('/auth.ts')or n.endswith('/run_termination.ts')or n.endswith('/authority/established_ports.ts')for n in boundary['sourcePins']))
   self.assertFalse(any('.local/'in n for n in boundary['sourcePins']))
   result=subprocess.run(['node','--test',str(bundle)],cwd=PROJECT,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
   self.assertRegex(result.stdout,r'(?m)^# tests 45$');self.assertRegex(result.stdout,r'(?m)^# pass 45$');self.assertRegex(result.stdout,r'(?m)^# fail 0$')
if __name__=='__main__':unittest.main()
