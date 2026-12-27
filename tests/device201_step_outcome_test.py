"""Pure policy/registry plus actual owned Node sockets; persistence/auth/effects volatile."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
class StepOutcomeTests(unittest.TestCase):
    def group(self,entry,count):
        with tempfile.TemporaryDirectory(prefix='device201-step-outcome-',dir=ROOT/'.local') as directory:
            bundle=Path(directory)/'tests.cjs'
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_step_outcome/build.mjs'),str(ROOT),entry,str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test','--test-concurrency=1',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            self.assertRegex(result.stdout,rf'(?m)^# tests {count}$')
            self.assertRegex(result.stdout,rf'(?m)^# pass {count}$')
            self.assertRegex(result.stdout,r'(?m)^# fail 0$')
    def test_policy_and_scope_controlled_boundaries(self):self.group('tests.ts',73)
    def test_actual_owned_runtime_enter_and_original_capture(self):
        if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Actual selected private artifacts unavailable; no stub validator or download.')
        self.group('runtime_tests.ts',11)
if __name__=='__main__':unittest.main()
