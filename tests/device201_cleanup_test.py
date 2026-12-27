"""Controlled SQL/producer doubles with actual selected private schema validation; no PG/native/IAM proof."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201CleanupTests(unittest.TestCase):
    def test_cleanup_boundaries_with_actual_selected_validation(self):
        if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Selected private artifacts unavailable; no download or substitute validator.')
        with tempfile.TemporaryDirectory(prefix='device201-cleanup-',dir=ROOT/'.local') as output:
            bundle=Path(output)/'cleanup.cjs'
            subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_cleanup/tests.ts'),'--bundle','--platform=node','--format=cjs','--external:ws','--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js','--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js','--outfile='+str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',39),('pass',39),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
