"""Original assessed-request/capture guards with controlled rows/account ports, no PG/native/OIDC claim."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class AssessedSessionTests(unittest.TestCase):
 def group(self,relative,count):
  with tempfile.TemporaryDirectory(prefix='device201-assessed-') as directory:
   bundle=Path(directory)/'tests.cjs';env=dict(os.environ,LAB_AUTH_MODE='development')
   subprocess.run(['node',str(ROOT/'node_modules/esbuild/bin/esbuild'),str(ROOT/relative),'--bundle','--platform=node','--format=cjs','--external:@evlab/ocpp201-private-validator','--external:@evlab/ocpp201-private-build','--outfile='+str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',count),('pass',count),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
 def test_assessed_original_request_and_plan(self):self.group('tests/fixtures/device201_session_source/assessed_tests.ts',22)
 def test_default_catalog_and_capture_safety(self):self.group('tests/fixtures/device201_authority/assessed_capture_tests.ts',8)
if __name__=='__main__':unittest.main(verbosity=2)
