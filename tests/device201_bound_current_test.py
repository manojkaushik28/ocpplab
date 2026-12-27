"""Controlled same-client bound ensure + selected-validator owned WS/VolatileFixture. No PG/native/IAM."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class BoundCurrentTests(unittest.TestCase):
 def group(self,entry,count):
  private=Path(os.environ.get('EVLAB_ROOT',str(ROOT))).resolve()
  if entry=='runtime_tests.ts' and not(private/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no fetch/substitute.')
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-bound-current-',dir=ROOT/'.local') as directory:
   bundle=Path(directory)/'tests.cjs'
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_bound_current/build.mjs'),str(ROOT),str(bundle),entry,str(private)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test','--test-concurrency=1',str(bundle)],cwd=private,capture_output=True,text=True,timeout=45)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',count),('pass',count),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
 def test_controlled_same_client(self):self.group('tests.ts',44)
 def test_selected_owned_ws_volatile(self):self.group('runtime_tests.ts',5)
 def test_unaliased_default_catalog_denial(self):self.group('default_tests.ts',1)
if __name__=='__main__':unittest.main(verbosity=2)
