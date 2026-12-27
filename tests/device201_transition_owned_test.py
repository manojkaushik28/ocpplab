"""Finite actual transition-branch observations; volatile storage/authority, not real SQL/IAM proof."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201TransitionOwnedTests(unittest.TestCase):
    def test_actual_transition_intents(self):
        if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no substitute.')
        with tempfile.TemporaryDirectory(prefix='device201-transition-',dir=ROOT/'.local') as directory:
            output=Path(directory)/'private-tests.cjs'
            subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_transition_owned/tests.ts'),'--bundle','--platform=node','--format=cjs','--external:ws','--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js','--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js','--outfile='+str(output)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=60)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',6),('pass',6),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
