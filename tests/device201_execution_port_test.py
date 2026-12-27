"""Controlled checks: actual initial claim/actor binding, separate doubled CAS transaction/intent boundaries. No PG/socket/retained proof."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class ExecutionPortTests(unittest.TestCase):
 def test_controlled_initial_claim_and_slot(self):
  with tempfile.TemporaryDirectory(prefix='execution-port-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'test.cjs';private=Path(os.environ.get('EVLAB_ROOT',str(ROOT)));env=dict(os.environ,LAB_AUTH_MODE='development',EVLAB_ROOT=str(private))
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_execution_port/build.mjs'),str(ROOT),str(output),str(private)],env=env,cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   r=subprocess.run(['node','--test',str(output)],env=env,cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for key,value in [('tests',21),('pass',21),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {key} {value}$')
 def test_controlled_transition_cas_with_actual_source_readers(self):
  with tempfile.TemporaryDirectory(prefix='execution-cas-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'test.cjs';private=Path(os.environ.get('EVLAB_ROOT',str(ROOT)));env=dict(os.environ,LAB_AUTH_MODE='development',EVLAB_ROOT=str(private))
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_execution_port/build.mjs'),str(ROOT),str(output),str(private),'cas_tests.ts'],env=env,cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   # Shared original fixture resolves pinned private artifacts from the actual repository.
   r=subprocess.run(['node','--test',str(output)],env=env,cwd=private,capture_output=True,text=True,timeout=30)
   self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for key,value in [('tests',20),('pass',20),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
