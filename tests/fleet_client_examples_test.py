"""Actual SDK/executable fleet examples with controlled HTTP, no server/dispatch."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
NODE_SHA='18e387c90ab8a8400183e8bdd396376e1e875b91b4c874b894dcade7b35bf572'
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
class FleetClientExamples(unittest.TestCase):
    def test_explicit_bounded_sdk_steps(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
        helper=ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py';spec=importlib.util.spec_from_file_location('fleet_examples_bounded',helper);bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
        node=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node';self.assertEqual(sha(node),NODE_SHA)
        out=ROOT/'.local/qualification'/('dev091-client-examples-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True)
        names=['packages/clients/examples/fleet_deployment.py','packages/clients/examples/fleet_deployment.ts','packages/clients/python/evcharginglab/__init__.py','packages/clients/python/evcharginglab/operations.py','packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts','packages/clients/typescript/src/operation_limits.ts','packages/contracts/fleet_deployment.ts','packages/contracts/local.ts',str(helper.relative_to(ROOT)),str(Path(__file__).relative_to(ROOT))]+[str(p.relative_to(ROOT))for p in sorted((ROOT/'tests/fixtures/fleet_client_examples').glob('*'))if p.is_file()]
        pins={name:sha(ROOT/name)for name in names};env={key:os.environ[key]for key in ['HOME','TMPDIR','LANG','LC_ALL']if key in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
        commands=[('strict',[str(node),'node_modules/typescript/bin/tsc','-p','tests/fixtures/fleet_client_examples/tsconfig.json']),('python-controls',[sys.executable,'-I','-B','tests/fixtures/fleet_client_examples/python_cases.py']),('build',[str(node),'tests/fixtures/fleet_client_examples/build.mjs',str(out/'tests.cjs')]),('typescript-controls',[str(node),'--test',str(out/'tests.cjs')])]
        stages=[];passed=False;start=time.monotonic()
        try:
            for name,command in commands:
                self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
                r=bounded.run(command,ROOT,env,15)
                for stream in ['stdout','stderr']:(out/(name+'.'+stream)).write_text(r.pop(stream))
                stages.append({'name':name,**r});self.assertEqual(r['returncode'],0,'FLEET_EXAMPLE_STAGE_FAILED:'+name);self.assertTrue(r['ownedProcessGroupGone'])
            self.assertIn('Ran 8 tests',(out/'python-controls.stderr').read_text())
            for label,count in [('tests',9),('pass',9),('fail',0),('skipped',0)]:self.assertRegex((out/'typescript-controls.stdout').read_text(),rf'(?m)^# {label} {count}$')
            passed=True
        finally:
            stable=all(sha(ROOT/name)==value for name,value in pins.items())
            report={'format':'dev091-client-examples@1','passed':passed and stable,'seconds':round(time.monotonic()-start,3),'classification':'ActualSDKAndPublishedExamples_PurePlanContract_ControlledHTTP_NoServerOrDispatch','sourcePins':pins,'sourceUnchanged':stable,'stages':stages,'tools':{'node':{'path':str(node),'sha256':sha(node)},'python':{'path':str(Path(sys.executable).resolve()),'sha256':sha(Path(sys.executable).resolve())}},'notRun':['CurrentHumanMFAAndOriginalSessionAuthority','ServerIdempotencyAndWorkerExecution','BrowserNativeOrInstalledSDK']}
            (out/'report.json').write_text(json.dumps(report,indent=2)+'\n');self.assertTrue(stable)
if __name__=='__main__':unittest.main(verbosity=2)
