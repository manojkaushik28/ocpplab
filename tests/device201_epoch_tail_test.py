"""Controlled actor/SQL/auth hardening checks; not native, PG or real IAM."""
from pathlib import Path
import os
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
class EpochTailTests(unittest.TestCase):
    def group(self,entry,count,controlled):
        with tempfile.TemporaryDirectory(prefix='evlab-device201-epoch-tail-') as directory:
            bundle=Path(directory)/'tests.cjs'
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_epoch_tail/build.mjs'),str(ROOT),entry,str(bundle),controlled],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,env=dict(os.environ,LAB_AUTH_MODE='development'),capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            self.assertRegex(result.stdout,rf'(?m)^# tests {count}$')
            self.assertRegex(result.stdout,rf'(?m)^# pass {count}$')
            self.assertRegex(result.stdout,r'(?m)^# fail 0$')
    def test_owned_epoch_controlled_boundaries(self):self.group('tests.ts',15,'yes')
    def test_compiled_default_still_denies(self):self.group('default_tests.ts',1,'no')
if __name__=='__main__':unittest.main()
