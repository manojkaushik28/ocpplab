"""Actual selected validator and controlled SQL/auth; no native, PG, IAM or actor claim."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
class RuntimeClaimTests(unittest.TestCase):
    def test_retained_ticket_claim_controlled_boundaries(self):
        if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Actual selected private artifacts unavailable; no stub validator or download.')
        with tempfile.TemporaryDirectory(prefix='device201-runtime-claim-',dir=ROOT/'.local') as directory:
            bundle=Path(directory)/'private-tests.cjs'
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_runtime_claim/build.mjs'),str(ROOT),'tests.ts',str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            self.assertRegex(result.stdout,r'(?m)^# tests 27$')
            self.assertRegex(result.stdout,r'(?m)^# pass 27$')
            self.assertRegex(result.stdout,r'(?m)^# fail 0$')
if __name__=='__main__':unittest.main()
