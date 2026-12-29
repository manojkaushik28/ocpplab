"""Controlled batched source reads; no PG/runtime/native/IAM claim."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class SourceBatchTests(unittest.TestCase):
 def test_controlled_batched_original_and_final_reads(self):
  with tempfile.TemporaryDirectory(prefix='source-batch-') as d:
   output=Path(d)/'test.cjs'
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_source_batch/build.mjs'),str(ROOT),str(output)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   r=subprocess.run(['node','--test',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=15)
   self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for key,value in [('tests',30),('pass',30),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
