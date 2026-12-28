"""Explicit isolated unapplied candidate; no canonical product mutation/services."""
from pathlib import Path
import importlib.util,json,os,shutil,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class StartupBoundaryProposal(unittest.TestCase):
 def test_unapplied_error_boundaries_and_actual_controlled_actor(self):
  candidate=ROOT/'.local/device-start-boundary-proposal'
  mode='canonical'if(ROOT/'apps/api/device201/startup-boundary.ts').is_file()else str(candidate)
  if mode!='canonical'and not(candidate/'canonical-base.json').is_file():self.skipTest('Neither canonical boundary module nor unapplied candidate is present.')
  s=importlib.util.spec_from_file_location('boundary_owned_child',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');b=importlib.util.module_from_spec(s);s.loader.exec_module(b);node=Path(shutil.which('node')).resolve();env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
  with tempfile.TemporaryDirectory(prefix='device-start-boundary-',dir=ROOT/'.local')as own:
   own=Path(own);out=own/'tests.cjs';v=b.run([str(node),str(ROOT/'tests/fixtures/device_start_boundary/build.mjs'),mode,str(out)],ROOT,env,90);self.assertEqual(v['returncode'],0,v['stdout']+v['stderr']);self.assertTrue(v['ownedProcessGroupGone']);review=json.loads(Path(str(out)+'.review.json').read_text());self.assertTrue(review['strict']);self.assertFalse(review['realPair']);self.assertFalse(review['realAuth']);self.assertTrue(review['actualActorClass']);v=b.run([str(node),'--require',str(ROOT/'tests/fixtures/device201_new_work/network-denied.cjs'),'--test',str(out)],ROOT,env,15);self.assertEqual(v['returncode'],0,v['stdout']+v['stderr']);self.assertEqual(v['stderrBytes'],0);self.assertTrue(v['ownedProcessGroupGone'])
   for name,count in [('tests',16),('pass',16),('fail',0),('skipped',0)]:self.assertRegex(v['stdout'],rf'(?m)^# {name} {count}$')
if __name__=='__main__':unittest.main(verbosity=2)
