"""Actual transaction/reader code with explicitly controlled SQL/auth/actor ports; no native/PG/IAM claim."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201ExecutionScopeTests(unittest.TestCase):
    def group(self,entry,count,controlled):
        with tempfile.TemporaryDirectory(prefix='device201-execution-') as directory:
            output=Path(directory)/'execution.cjs'
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_execution_scope/build.mjs'),str(ROOT),entry,str(output),'yes' if controlled else 'no'],cwd=ROOT,env=dict(os.environ,LAB_AUTH_MODE='development'),capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(output)],cwd=ROOT,env=dict(os.environ,LAB_AUTH_MODE='development'),capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',count),('pass',count),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
    def test_actual_transaction_with_controlled_auth_and_owned_actor_ports(self):self.group('tests.ts',33,True)
    def test_actual_default_catalog_denial(self):self.group('default_tests.ts',1,False)
if __name__=='__main__':unittest.main(verbosity=2)
