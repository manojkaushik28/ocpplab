"""Negative metadata only; actual transaction code with controlled SQL/auth/actor, no native/PG proof."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201DiagnosticsTests(unittest.TestCase):
    def test_retained_negative_metadata_boundaries(self):
        with tempfile.TemporaryDirectory(prefix='device201-diagnostics-',dir=ROOT/'.local') as directory:
            output=Path(directory)/'tests.cjs'
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_diagnostics/build.mjs'),str(ROOT),str(output)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',13),('pass',13),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
