"""Canonical queue policy/read/write SQL doubles; not PostgreSQL, current IAM or worker proof."""
from pathlib import Path
import subprocess,tempfile,unittest,json
ROOT=Path(__file__).resolve().parents[1]
class DeviceQueuedMaintenanceControlledTests(unittest.TestCase):
 def test_all_79_controlled_source_transaction_boundaries(self):
  private=ROOT/'.local';private.mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-queue-controlled-',dir=private) as directory:
   bundle=Path(directory)/'tests.cjs'
   built=subprocess.run(['node',str(ROOT/'tests/fixtures/device201_queue_maintenance/build.mjs'),str(ROOT),str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=60)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr)
   boundary=json.loads(Path(str(bundle)+'.boundaries.json').read_text());self.assertFalse(boundary['realAuthInput']);self.assertFalse(boundary['actorOrValidatorInput']);self.assertEqual(boundary['authEdges'],[{'importer':'apps/api/device201/authority/postgres.ts','specifier':'./established_ports'}])
   result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   self.assertRegex(result.stdout,r'(?m)^# tests 79$');self.assertRegex(result.stdout,r'(?m)^# pass 79$');self.assertRegex(result.stdout,r'(?m)^# fail 0$')
if __name__=='__main__':unittest.main()
