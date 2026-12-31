"""Focused actual client/CLI/MCP code with mocked streams; no API or IAM claim."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class DeviceOfflineTransport(unittest.TestCase):
 def test_scoped_catalog_and_wire_byte_boundaries(self):
  with tempfile.TemporaryDirectory(prefix='evlab-device-transport-')as own:
   target=Path(own)/'tests.cjs';build=subprocess.run(['node_modules/.bin/esbuild','tests/fixtures/device_offline_transport/tests.ts','--bundle','--platform=node','--format=cjs','--outfile='+str(target),'--log-level=silent'],cwd=ROOT,capture_output=True,text=True,timeout=20);self.assertEqual(build.returncode,0,build.stdout+build.stderr);self.assertEqual(build.stderr,'');run=subprocess.run(['node','--test',str(target)],cwd=ROOT,capture_output=True,text=True,timeout=40);self.assertEqual(run.returncode,0,run.stdout+run.stderr);self.assertEqual(run.stderr,'')
   for key,count in [('tests',12),('pass',12),('fail',0),('cancelled',0),('skipped',0),('todo',0)]:self.assertRegex(run.stdout,rf'(?m)^# {key} {count}$')
if __name__=='__main__':unittest.main(verbosity=2)
