"""Actual owned Node loopback/private witness with volatile fixture ports; not native/retained/IAM proof."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class DeviceDisposalTests(unittest.TestCase):
    def test_private_actual_disposal_witness(self):
        if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no download or substitute validation.')
        with tempfile.TemporaryDirectory(prefix='device201-disposal-',dir=ROOT/'.local') as output:
            bundle=Path(output)/'disposal.cjs';env=dict(os.environ,LAB_AUTH_MODE='development')
            subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_disposal/tests.ts'),'--bundle','--platform=node','--format=cjs','--external:ws','--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js','--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js','--outfile='+str(bundle)],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',5),('pass',5),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
