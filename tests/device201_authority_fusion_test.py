"""Controlled CURRENT read shape/semantics and closed prepared contract; no PG/IAM/actor claim."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class AuthorityFusionTests(unittest.TestCase):
 def test_original_and_fused_controlled_readers(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-authority-fusion-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'controlled.cjs';env=dict(os.environ,LAB_AUTH_MODE='development')
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_authority_fusion/build.mjs'),str(ROOT),str(output)],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
   result=subprocess.run(['node','--test',str(output)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for k,v in [('tests',11),('pass',11),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {k} {v}$')
if __name__=='__main__':unittest.main(verbosity=2)
