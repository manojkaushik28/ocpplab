"""Retained effect SQL-client/actor doubles; no PostgreSQL, native runtime or IAM claim."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201EffectsTests(unittest.TestCase):
    def test_original_effect_state_and_disposition_boundaries(self):
        with tempfile.TemporaryDirectory(prefix='device201-effects-') as directory:
            bundle=Path(directory)/'effects.cjs'
            subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_effects/tests.ts'),'--bundle','--platform=node','--format=cjs','--outfile='+str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',25),('pass',25),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
