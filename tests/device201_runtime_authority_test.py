"""Canonical resource/SQL code with explicit controlled SQL/auth/actor fixtures only."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
class RuntimeAuthorityTests(unittest.TestCase):
    def test_original_resource_bridges_controlled_boundaries(self):
        with tempfile.TemporaryDirectory(prefix='device201-runtime-authority-',dir=ROOT/'.local') as directory:
            bundle=Path(directory)/'tests.cjs'
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_runtime_authority/build.mjs'),str(ROOT),str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            self.assertRegex(result.stdout,r'(?m)^# tests 27$')
            self.assertRegex(result.stdout,r'(?m)^# pass 27$')
            self.assertRegex(result.stdout,r'(?m)^# fail 0$')
if __name__=='__main__':unittest.main()
