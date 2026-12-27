"""Pure owned-observation guard with controlled facts; no real SQL/actor/authority claim."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201ConnectionOwnedGuardTests(unittest.TestCase):
    def test_purpose_specific_owned_epoch_boundaries(self):
        with tempfile.TemporaryDirectory(prefix='device201-connection-guard-') as directory:
            output=Path(directory)/'tests.cjs'
            subprocess.run(['node','-e',"require('esbuild').buildSync({entryPoints:[process.argv[1]],bundle:true,platform:'node',format:'cjs',outfile:process.argv[2]})",str(ROOT/'tests/fixtures/device201_connection_owned_guard/tests.ts'),str(output)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',12),('pass',12),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
