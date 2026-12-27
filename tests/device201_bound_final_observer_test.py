"""Controlled original identity final-hook completion; no PG/native/IAM qualification."""
from pathlib import Path
import subprocess,tempfile,unittest,os
ROOT=Path(__file__).resolve().parents[1]
class BoundFinalObserverTests(unittest.TestCase):
 def test_actual_class_original_final_hook_controlled(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-bound-final-',dir=ROOT/'.local') as directory:
   bundle=Path(directory)/'tests.cjs';private=Path(os.environ.get('EVLAB_ROOT',str(ROOT))).resolve()
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_bound_final_observer/build.mjs'),str(ROOT),str(bundle),'tests.ts',str(private)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test','--test-concurrency=1',str(bundle)],cwd=private,capture_output=True,text=True,timeout=40)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',25),('pass',25),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
