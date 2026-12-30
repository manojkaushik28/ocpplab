"""Owned pure qualification of the rendered retained-trace developer guide."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
NODE_SHA='18e387c90ab8a8400183e8bdd396376e1e875b91b4c874b894dcade7b35bf572'
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
class RetainedTraceDeveloperGuide(unittest.TestCase):
    def test_rendered_examples_navigation_and_controlled_sdk(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
        helper=ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py';spec=importlib.util.spec_from_file_location('retained_guide_bounded',helper);bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
        node=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node';self.assertEqual(sha(node),NODE_SHA)
        output=ROOT/'.local/qualification'/('dev106-retained-guide-'+uuid.uuid4().hex[:12]);output.mkdir(parents=True)
        names=['scripts/website_content.py','scripts/pages.py','scripts/developer_reference.py','tests/offline_replay_guide_test.py','tests/session_history_guide_test.py','tests/guide_search_test.py','tests/fixtures/retained_trace_guide/runtime.mjs','tests/fixtures/sdk_trace_reads/sanitized.json','packages/clients/examples/retained_traces.py','packages/clients/examples/retained_traces.ts','packages/clients/python/evcharginglab/__init__.py','packages/clients/python/evcharginglab/operations.py','packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts','packages/clients/typescript/src/operation_limits.ts','packages/contracts/imported_trace.ts','packages/clients/operations.json',str(helper.relative_to(ROOT)),str(Path(__file__).relative_to(ROOT))]
        names.extend(['apps/console/offline_trace.ts', 'apps/console/offline_trace_workspace.ts',
                      'apps/console/trace_payload_details.ts', 'packages/ui/trace_payload_validation.ts'])
        pins={name:sha(ROOT/name)for name in names};env={key:os.environ[key]for key in ['HOME','TMPDIR','LANG','LC_ALL']if key in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
        start=time.monotonic();result={};passed=False
        try:
            result=bounded.run([sys.executable,'-I','-B','tests/offline_replay_guide_test.py'],ROOT,env,15)
            for stream in ['stdout','stderr']:(output/('guide.'+stream)).write_text(result.pop(stream))
            self.assertEqual(result['returncode'],0,'RETAINED_GUIDE_CONTROL_FAILED');self.assertTrue(result['ownedProcessGroupGone']);self.assertIn('Ran 5 tests',(output/'guide.stderr').read_text());passed=True
        finally:
            stable=all(sha(ROOT/name)==value for name,value in pins.items())
            report={'format':'dev106-retained-guide@1','passed':passed and stable,'seconds':round(time.monotonic()-start,3),'classification':'RenderedPublicGuide_ExactReviewedExamples_ActualSDK_ControlledTransport_NoServer','sourcePins':pins,'sourceUnchanged':stable,'stage':result,'tools':{'node':{'path':str(node),'sha256':sha(node)},'python':{'path':str(Path(sys.executable).resolve()),'sha256':sha(Path(sys.executable).resolve())}},'notRun':['StaticSiteBuildOrBrowser','ActualHTTPCurrentIAMAndEntitlement','InstalledPackageOrOSMatrix']}
            (output/'report.json').write_text(json.dumps(report,indent=2)+'\n');self.assertTrue(stable)
if __name__=='__main__':unittest.main(verbosity=2)
