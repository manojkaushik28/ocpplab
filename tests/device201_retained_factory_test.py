"""Concrete factory construction/denial and shared factual producer; no retained PG/IAM qualification."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class RetainedFactoryTests(unittest.TestCase):
 def test_construction_and_current_catalog_denial(self):
  if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
   self.skipTest('Selected private artifacts unavailable; no download or stub validator.')
  with tempfile.TemporaryDirectory(prefix='device201-retained-factory-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'tests.cjs'
   subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_retained_factory/tests.ts'),'--bundle','--platform=node','--format=cjs','--external:ws','--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js','--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js','--outfile='+str(output)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test','--test-concurrency=1',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',9),('pass',9),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
