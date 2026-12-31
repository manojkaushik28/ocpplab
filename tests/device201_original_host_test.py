"""Actual host imports with controlled SQL/registry; no actor startup or services."""
from pathlib import Path
import hashlib,importlib.util,json,os,re,shutil,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class OriginalHostTests(unittest.TestCase):
 def test_current_host_and_closed_guards(self):
  if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
   self.skipTest('Selected private artifacts unavailable; no substitute validator.')
  node=shutil.which('node');self.assertIsNotNone(node)
  spec=importlib.util.spec_from_file_location('bounded_original_host',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py')
  bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  env={key:os.environ[key] for key in ['HOME','TMPDIR','LANG','LC_ALL'] if key in os.environ}
  env.update(PATH='/usr/bin:/bin:/usr/sbin:/sbin',EVLAB_ORIGINAL_HOST_PURE_BUILD='root-slot-approved')
  with tempfile.TemporaryDirectory(prefix='device201-host-',dir=ROOT/'.local') as directory:
   output=Path(directory)/'tests.cjs'
   build=bounded.run([node,str(ROOT/'tests/fixtures/device201_original_host/build.mjs'),str(ROOT),str(output)],ROOT,env,15)
   self.assertEqual(build['returncode'],0,build['stdout']+build['stderr']);self.assertTrue(build['ownedProcessGroupGone']);self.assertEqual(build['stderrBytes'],0)
   boundary=json.loads(Path(str(output)+'.boundary.json').read_text());self.assertEqual(boundary['bundleSha256'],hashlib.sha256(output.read_bytes()).hexdigest())
   self.assertEqual(boundary['metadataSha256'],hashlib.sha256(Path(str(output)+'.meta.json').read_bytes()).hexdigest())
   self.assertEqual({k:len(v) for k,v in boundary['edges'].items()},{'auth':5,'policy':1,'ws':5})
   private={'.local/ocpp201-runtime/runtime/private-validations.js','.local/ocpp201-runtime/runtime/pinned_build.js'}
   self.assertFalse(any(n.startswith('.local/') and n not in private for n in boundary['inputs']))
   for n,h in boundary['inputs'].items():self.assertEqual(hashlib.sha256((ROOT/n).read_bytes()).hexdigest(),h)
   env.pop('EVLAB_ORIGINAL_HOST_PURE_BUILD')
   result=bounded.run([node,'--test','--test-concurrency=1',str(output)],ROOT,env,15)
   self.assertTrue(result['ownedProcessGroupGone']);self.assertEqual(result['returncode'],0,result['stdout']+result['stderr']);self.assertEqual(result['stderrBytes'],0)
   for name,count in [('tests',20),('pass',20),('fail',0),('skipped',0)]:self.assertRegex(result['stdout'],rf'(?m)^# {name} {count}$')
if __name__=='__main__':unittest.main(verbosity=2)
