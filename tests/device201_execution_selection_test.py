"""Actual guard/readers with controlled SQL/registry/epoch doubles; no PG/IAM/native proof."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201ExecutionSelectionTests(unittest.TestCase):
    def test_same_pass_selection_preserves_independent_original_authority(self):
        with tempfile.TemporaryDirectory(prefix='device201-selection-') as directory:
            output=Path(directory)/'selection.cjs'
            env=dict(os.environ,LAB_AUTH_MODE='development')
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_execution_selection/build.mjs'),str(ROOT),'tests.ts',str(output)],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(output)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',40),('pass',40),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
