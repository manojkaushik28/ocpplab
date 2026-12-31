"""Actual read-only trace SDK/examples; controlled HTTP and existing decoder."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
NODE_SHA='18e387c90ab8a8400183e8bdd396376e1e875b91b4c874b894dcade7b35bf572'
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
class SDKTraceReads(unittest.TestCase):
    def test_controlled_readonly_workflow_and_existing_client_regressions(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
        helper=ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec=importlib.util.spec_from_file_location('trace_reads_bounded',helper);bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
        node=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node';self.assertEqual(sha(node),NODE_SHA)
        out=ROOT/'.local/qualification'/('dev088-sdk-reads-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True)
        names=['packages/clients/python/evcharginglab/__init__.py','packages/clients/python/evcharginglab/operations.py','packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts','packages/clients/typescript/src/operation_limits.ts','packages/clients/examples/retained_traces.py','packages/clients/examples/retained_traces.ts','packages/contracts/imported_trace.ts','packages/contracts/trace_import_records.ts',str(helper.relative_to(ROOT)),str(Path(__file__).relative_to(ROOT))]+[str(p.relative_to(ROOT))for fixture in ['sdk_trace_reads','sdk_typed_sessions']for p in sorted((ROOT/'tests/fixtures'/fixture).glob('*'))if p.is_file()]
        pins={name:sha(ROOT/name)for name in names};env={key:os.environ[key]for key in ['HOME','TMPDIR','LANG','LC_ALL']if key in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
        commands=[('strict',[str(node),'node_modules/typescript/bin/tsc','-p','tests/fixtures/sdk_trace_reads/tsconfig.json']),('package-strict',[str(node),'node_modules/typescript/bin/tsc','-p','packages/clients/typescript/tsconfig.json','--noEmit'])]
        for fixture in ['sdk_trace_reads','sdk_typed_sessions']:
            commands += [(fixture+'-python',[sys.executable,'-I','-B','tests/fixtures/'+fixture+'/python_cases.py']),(fixture+'-build',[str(node),'tests/fixtures/'+fixture+'/build.mjs',str(out/(fixture+'.cjs'))]),(fixture+'-typescript',[str(node),'--test',str(out/(fixture+'.cjs'))])]
        stages=[];passed=False;start=time.monotonic()
        try:
            for name,command in commands:
                self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
                r=bounded.run(command,ROOT,env,15)
                for stream in ['stdout','stderr']:(out/(name+'.'+stream)).write_text(r.pop(stream))
                stages.append({'name':name,**r});self.assertEqual(r['returncode'],0,'TRACE_READ_STAGE_FAILED:'+name);self.assertTrue(r['ownedProcessGroupGone'])
            for fixture,py,ts in [('sdk_trace_reads',9,10),('sdk_typed_sessions',12,12)]:
                self.assertIn('Ran '+str(py)+' tests',(out/(fixture+'-python.stderr')).read_text())
                for label,count in [('tests',ts),('pass',ts),('fail',0),('skipped',0)]:self.assertRegex((out/(fixture+'-typescript.stdout')).read_text(),rf'(?m)^# {label} {count}$')
            passed=True
        finally:
            stable=all(sha(ROOT/name)==value for name,value in pins.items())
            report={'format':'dev088-sdk-reads@1','passed':passed and stable,'seconds':round(time.monotonic()-start,3),'classification':'ActualReadOnlySDKExamplesAndExistingSanitizedDecoder_ControlledHTTP_NoNetworkOrCredentials','sourcePins':pins,'sourceUnchanged':stable,'stages':stages,'tools':{'node':{'path':str(node),'sha256':sha(node)},'python':{'path':str(Path(sys.executable).resolve()),'sha256':sha(Path(sys.executable).resolve())}},'notRun':['ActualHTTPCurrentIAMAndEntitlement','ServerPersistenceRetention','InstalledPackageOSMatrix','WirePayloadSchemaOrFullCorrelationValidation']}
            (out/'report.json').write_text(json.dumps(report,indent=2)+'\n');self.assertTrue(stable)
if __name__=='__main__':unittest.main(verbosity=2)
