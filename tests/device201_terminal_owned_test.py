"""Actual owned sockets/selected schema with explicit Volatile persistence/authority; no retained runtime claim."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class TerminalOwnedTests(unittest.TestCase):
 def test_actual_owned_close_frontier(self):
  private=Path(os.environ.get('EVLAB_ROOT',str(ROOT)))
  with tempfile.TemporaryDirectory(prefix='terminal-owned-',dir=ROOT/'.local') as d:
   out=Path(d)/'test.cjs';env=dict(os.environ,EVLAB_ROOT=str(private))
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_terminal_owned/build.mjs'),str(ROOT),str(out),str(private)],env=env,cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   r=subprocess.run(['node','--test',str(out)],env=env,cwd=private,capture_output=True,text=True,timeout=20)
   self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for key,value in [('tests',12),('pass',12),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
