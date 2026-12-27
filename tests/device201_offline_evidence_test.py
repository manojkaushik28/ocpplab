"""Controlled SQL/owned source doubles with actual selected validator; no PG/native/current IAM claim."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class OfflineEvidenceTests(unittest.TestCase):
 def test_original_offline_sources_and_final_reread(self):
  if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no fetch or substitute validator.')
  with tempfile.TemporaryDirectory(prefix='device201-offline-evidence-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'tests.cjs'
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_offline_evidence/build.mjs'),str(ROOT),str(ROOT),str(output)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   r=subprocess.run(['node','--test','--test-concurrency=1',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for key,value in [('tests',13),('pass',13),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
