"""Actual receipt/service-tail controls; no actual PG/current IAM/native claim."""
from pathlib import Path
import importlib.util,json,os,shutil,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class TraceCredentialExpiry(unittest.TestCase):
 def test_private_receipt_and_existing_service_tails(self):
  s=importlib.util.spec_from_file_location('expiry_bound',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');b=importlib.util.module_from_spec(s);s.loader.exec_module(b);node=Path(shutil.which('node')).resolve();env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
  with tempfile.TemporaryDirectory(prefix='trace-expiry-',dir=ROOT/'.local')as own:
   own=Path(own);out=own/'tests.cjs';entry=ROOT/'tests/fixtures/trace_credential_expiry/runtime.ts'
   def run(args,seconds):
    v=b.run(list(map(str,args)),ROOT,env,seconds);self.assertEqual(v['returncode'],0,v['stdout']+v['stderr']);self.assertEqual(v['stderrBytes'],0);self.assertTrue(v['ownedProcessGroupGone']);return v
   run([node,ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',entry,ROOT/'apps/api/ocpp201-private.d.ts'],90);run([node,ROOT/'tests/fixtures/trace_credential_expiry/build.mjs',out],15);review=json.loads(Path(str(out)+'.review.json').read_text());self.assertEqual(len(review['edges']),4);self.assertTrue(review['testSuffixInverse']);v=run([node,'--test',out],15)
   for name,count in [('tests',11),('pass',11),('fail',0),('skipped',0)]:self.assertRegex(v['stdout'],rf'(?m)^# {name} {count}$')
if __name__=='__main__':unittest.main(verbosity=2)
