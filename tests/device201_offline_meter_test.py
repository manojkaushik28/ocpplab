"""Actual Node owned-WS with explicit VolatileFixture adapters and pure model cases; no retained PG/native/IAM claim."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class OfflineMeterTests(unittest.TestCase):
 def test_bounded_original_disconnected_measurement_and_replay(self):
  if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no fetch or substitute validator.')
  with tempfile.TemporaryDirectory(prefix='device201-offline-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'tests.cjs'
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_offline_meter/build.mjs'),str(ROOT),str(ROOT),str(output)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   r=subprocess.run(['node','--test','--test-concurrency=1',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for key,value in [('tests',15),('pass',15),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
