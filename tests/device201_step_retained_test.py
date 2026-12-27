"""Step writer/original readers on controlled SQL/auth/actor; socket3 is volatile. No PG/native/IAM claim."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
class RetainedStepCandidateTests(unittest.TestCase):
    def group(self,entry,count):
        if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Actual selected private artifacts unavailable; no substitute or download.')
        with tempfile.TemporaryDirectory(prefix='device201-step-retained-',dir=ROOT/'.local') as directory:
            bundle=Path(directory)/'tests.cjs'
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_step_retained/build.mjs'),str(ROOT),entry,str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test','--test-concurrency=1',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=45)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            self.assertRegex(result.stdout,rf'(?m)^# tests {count}$')
            self.assertRegex(result.stdout,rf'(?m)^# pass {count}$')
            self.assertRegex(result.stdout,r'(?m)^# fail 0$')
    def test_writer_controlled_sql_and_transaction_boundaries(self):self.group('store-tests.ts',21)
    def test_original_reader_controlled_rows(self):self.group('reader-tests.ts',16)
    def test_actual_owned_append_return_sources_volatile_storage(self):self.group('attempt-runtime-tests.ts',6)
if __name__=='__main__':unittest.main()
