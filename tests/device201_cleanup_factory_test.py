"""Actual cleanup factory + selected validator. SQL/registry/owned ports controlled; not real PG/IAM/retained workflow."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
PRIVATE_ROOT=Path(os.environ.get('EVLAB_ROOT',str(ROOT)))
class Device201CleanupFactoryTests(unittest.TestCase):
    def group(self,entry,count,controlled):
        with tempfile.TemporaryDirectory(prefix='cleanup-factory-',dir=ROOT/'.local') as directory:
            output=Path(directory)/'factory.cjs'
            env=dict(os.environ,LAB_AUTH_MODE='development',EVLAB_ROOT=str(PRIVATE_ROOT))
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_cleanup_factory/build.mjs'),str(ROOT),entry,str(output),'yes' if controlled else 'no',str(PRIVATE_ROOT)],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(output)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=60)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',count),('pass',count),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
    def test_actual_transaction_controlled_registry_sql_and_owned_ports(self):self.group('tests.ts',48,True)
    def test_unaliased_actual_default_catalog_denial(self):self.group('default_tests.ts',1,False)
if __name__=='__main__':unittest.main(verbosity=2)
