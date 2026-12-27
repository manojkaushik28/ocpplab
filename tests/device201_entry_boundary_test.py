"""Actual retained row modules with controlled SQL; no PG/native/IAM qualification."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class EntryBoundaryTests(unittest.TestCase):
 def test_independent_payload_boundary(self):
  with tempfile.TemporaryDirectory(prefix='entry-boundary-') as directory:
   output=Path(directory)/'test.cjs'
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_entry_boundary/build.mjs'),str(ROOT),str(output)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=20)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',29),('pass',29),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
