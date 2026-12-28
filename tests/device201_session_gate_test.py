"""Actual released catalog and session gates; controlled deny-only noncatalog ports."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201SessionGateTests(unittest.TestCase):
 def test_actual_catalog_and_exact_stored_operation_gates(self):
  env={k:os.environ[k]for k in ['PATH','HOME','TMPDIR','LANG','LC_ALL']if k in os.environ}
  with tempfile.TemporaryDirectory(prefix='device201-session-gate-',dir=ROOT/'.local')as directory:
   output=Path(directory)/'gate.cjs';build=subprocess.run(['node',str(ROOT/'tests/fixtures/device201_session_gate/build.mjs'),str(ROOT),str(output)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30);self.assertEqual(build.returncode,0,build.stdout+build.stderr)
   result=subprocess.run(['node','--test',str(output)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30);self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',14),('pass',14),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main()
