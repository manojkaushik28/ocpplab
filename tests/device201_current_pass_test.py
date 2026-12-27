"""Controlled same-client current pass + selected-validator owned WS with VolatileFixture ports. No PG/native/IAM qualification."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class CurrentPassTests(unittest.TestCase):
 def group(self,entry,count):
  private=Path(os.environ.get('EVLAB_ROOT',str(ROOT)))
  if entry=='runtime_tests.ts' and not (private/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no fetch or substitute validator.')
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-current-pass-',dir=ROOT/'.local') as directory:
   bundle=Path(directory)/'tests.cjs'
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_current_pass/build.mjs'),str(ROOT),str(bundle),entry,str(private)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test','--test-concurrency=1',str(bundle)],cwd=private,capture_output=True,text=True,timeout=45)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',count),('pass',count),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
 def test_controlled_same_client_current_pass(self):self.group('tests.ts',34)
 def test_actual_owned_ws_original_step_identity_volatile(self):self.group('runtime_tests.ts',4)
if __name__=='__main__':unittest.main(verbosity=2)
