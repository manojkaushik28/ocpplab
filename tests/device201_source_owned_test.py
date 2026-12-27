"""Owned source binding policy with explicitly controlled actor/execution observations."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201SourceOwnedTests(unittest.TestCase):
    def test_owned_source_boundaries(self):
        with tempfile.TemporaryDirectory(prefix='device201-source-owned-') as directory:
            output=Path(directory)/'tests.cjs'
            build="require('esbuild').buildSync({entryPoints:[process.argv[1]],bundle:true,platform:'node',format:'cjs',outfile:process.argv[2]})"
            subprocess.run(['node','-e',build,str(ROOT/'tests/fixtures/device201_source_owned/tests.ts'),str(output)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',20),('pass',20),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
