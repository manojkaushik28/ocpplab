"""Actual first-execution bootstrap with controlled SQL/auth ports; no PG/native/OAuth/runtime actor proof."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class DeviceBootstrapTests(unittest.TestCase):
    def group(self,entry,count,controlled):
        with tempfile.TemporaryDirectory(prefix='device201-bootstrap-') as directory:
            bundle=Path(directory)/'bootstrap.cjs';env=dict(os.environ,LAB_AUTH_MODE='development')
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_bootstrap/build.mjs'),str(ROOT),entry,str(bundle),'yes' if controlled else 'no'],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',count),('pass',count),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
    def test_original_first_execution_source_and_current_tails(self):self.group('tests.ts',16,True)
    def test_unreleased_bootstrap_default_catalog_denial(self):self.group('default_tests.ts',1,False)
if __name__=='__main__':unittest.main(verbosity=2)
