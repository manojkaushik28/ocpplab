"""Finite controlled request/core compatibility; no native/API activation claim."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
class DeviceRequestsTests(unittest.TestCase):
 def test_closed_requests_and_existing_core_compatibility(self):
  with tempfile.TemporaryDirectory(prefix='device201-requests-') as directory:
   bundle=Path(directory)/'requests.cjs'
   subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_requests/tests.ts'),'--bundle','--platform=node','--format=cjs','--outfile='+str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   self.assertRegex(result.stdout,r'(?m)^# tests 16$');self.assertRegex(result.stdout,r'(?m)^# pass 16$');self.assertRegex(result.stdout,r'(?m)^# fail 0$')
if __name__=='__main__':unittest.main()
