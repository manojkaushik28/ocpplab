"""Actual fixed cleanup/repository code; explicit controlled SQL/owned witness. No PG/IAM/retained runtime claim."""
from pathlib import Path
import json,os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class TerminalBridgeTests(unittest.TestCase):
 def test_controlled_retained_cleanup_lifecycle(self):
  private=Path(os.environ.get('EVLAB_ROOT',str(ROOT)))
  with tempfile.TemporaryDirectory(prefix='terminal-bridge-',dir=ROOT/'.local') as d:
   out=Path(d)/'test.cjs';env=dict(os.environ,EVLAB_ROOT=str(private))
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_terminal_bridge/build.mjs'),str(ROOT),str(out),str(private)],env=env,cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   metadata=json.loads(Path(str(out)+'.meta.json').read_text());boundary=json.loads(Path(str(out)+'.boundary.json').read_text());inputs=list(metadata['inputs'])
   self.assertFalse(any(p.endswith('/apps/api/auth.ts') or p=='apps/api/auth.ts' for p in inputs))
   self.assertEqual(boundary['format'],'controlled-terminal-boundary@1');self.assertIs(boundary['realAuthInput'],False)
   self.assertEqual(boundary['commonDatabaseEdges'],[{'importer':'apps/api/run_termination.ts','specifier':'./store'}])
   self.assertEqual(sum(p.endswith('/device201_terminal_bridge/common_database.ts') for p in inputs),1)
   self.assertEqual(sum(p.endswith('/device201_terminal_bridge/tests.ts') for p in inputs),1)
   r=subprocess.run(['node','--test',str(out)],env=env,cwd=private,capture_output=True,text=True,timeout=15)
   self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for key,value in [('tests',38),('pass',38),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
