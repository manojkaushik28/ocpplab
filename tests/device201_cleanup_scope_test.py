"""Controlled cleanup transaction/authority/final-tail boundaries; no PostgreSQL/native/OAuth proof."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201CleanupScopeTests(unittest.TestCase):
    def test_required_cleanup_guards_and_same_transaction_boundaries(self):
        with tempfile.TemporaryDirectory(prefix='device201-cleanup-scope-') as output:
            bundle=Path(output)/'cleanup-scope.cjs'
            subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_cleanup_scope/tests.ts'),'--bundle','--platform=node','--format=cjs','--external:@evlab/ocpp201-private-validator','--external:@evlab/ocpp201-private-build','--outfile='+str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',21),('pass',21),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
