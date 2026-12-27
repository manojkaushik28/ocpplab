"""Actual source/authority readers with controlled SQL/auth ports; not native/PG/OAuth proof."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class DeviceSessionSourceTests(unittest.TestCase):
    def group(self,entry,count,controlled):
        with tempfile.TemporaryDirectory(prefix='device201-session-source-') as directory:
            bundle=Path(directory)/'session-source.cjs'
            env=dict(os.environ,LAB_AUTH_MODE='development')
            subprocess.run(['node',str(ROOT/'tests/fixtures/device201_session_source/build.mjs'),str(ROOT),entry,str(bundle),'yes' if controlled else 'no'],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for key,value in [('tests',count),('pass',count),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
    def test_original_session_request_and_explicit_budget(self):self.group('tests.ts',14,False)
    def test_active_source_tail_with_explicit_controlled_auth(self):self.group('active_tests.ts',10,True)
if __name__=='__main__':unittest.main(verbosity=2)
