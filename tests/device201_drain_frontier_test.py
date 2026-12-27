"""Compact frontier controlled SQL/actor/registry and pure bounds; no PG/current IAM/native proof."""
from pathlib import Path
import os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
PRIVATE_ROOT=Path(os.environ.get('EVLAB_ROOT',str(ROOT)))
class Device201DrainFrontierTests(unittest.TestCase):
 def test_guarded_actual_cleanup_facade_with_controlled_sql_registry_and_actor(self):
  if not (PRIVATE_ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no substitute or fetch.')
  with tempfile.TemporaryDirectory(prefix='device201-frontier-factory-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'factory.cjs';env=dict(os.environ,LAB_AUTH_MODE='development',EVLAB_ROOT=str(PRIVATE_ROOT))
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_cleanup_factory/build.mjs'),str(ROOT),'frontier_tests.ts',str(output),'yes',str(PRIVATE_ROOT)],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
   r=subprocess.run(['node','--test',str(output)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30);self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for k,v in [('tests',6),('pass',6),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {k} {v}$')
 def test_streaming_original_member_and_cap_bounds(self):
  with tempfile.TemporaryDirectory(prefix='device201-frontier-bounds-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'bounds.cjs';subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_drain_frontier/members_tests.ts'),'--bundle','--platform=node','--format=cjs','--outfile='+str(output)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
   r=subprocess.run(['node','--test',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for k,v in [('tests',5),('pass',5),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {k} {v}$')
if __name__=='__main__':unittest.main(verbosity=2)
