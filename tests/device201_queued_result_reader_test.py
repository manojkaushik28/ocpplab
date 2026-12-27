"""Portable140 controlled SQL/access/parser cases; no PostgreSQL/IAM/actor proof."""
from pathlib import Path
import json,os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class DeviceQueuedResultReaderTests(unittest.TestCase):
 def test_all140_controlled_original_namespace_ledger_boundaries(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-queued-reader-',dir=ROOT/'.local') as directory:
   out=Path(directory)/'tests.cjs';built=subprocess.run(['node',str(ROOT/'tests/fixtures/device201_queued_results/build.mjs'),str(ROOT),str(out)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr)
   boundary=json.loads(Path(str(out)+'.boundaries.json').read_text());meta=json.loads(Path(str(out)+'.meta.json').read_text());resolved=[(Path(p) if Path(p).is_absolute() else ROOT/p).resolve() for p in meta['inputs']];inputs=[str(p.relative_to(ROOT)) if p.is_relative_to(ROOT) else str(p) for p in resolved]
   self.assertFalse(boundary['realAuthInput']);self.assertFalse(boundary['actorInput']);self.assertFalse(boundary['draftInput']);self.assertTrue(boundary['namespaceBodyMatches']);self.assertEqual(len(boundary['authEdges']),4)
   expected={'apps/api/device201/results/resource-access.ts':'../../auth','apps/api/run_store.ts':'./auth','apps/api/operation_authority.ts':'./auth','apps/api/device201/authority/postgres.ts':'./established_ports'}
   self.assertEqual({e['importer']:e['specifier'] for e in boundary['authEdges']},expected)
   for required in ['apps/api/device201/results/service.ts','apps/api/device201/results/queued-original.ts','apps/api/device201/results/queued-namespace.ts']:self.assertEqual(inputs.count(required),1)
   self.assertFalse(any(p=='apps/api/auth.ts' or p in ['apps/api/device201/runtime.ts','apps/api/device201/owned-runtime.ts','apps/api/device201/retained-runtime.ts','apps/api/device201/results/assessed-factory.ts'] or p.startswith('.local/') for p in inputs))
   result=subprocess.run(['node','--test','--test-concurrency=1',str(out)],cwd=ROOT,env=dict(os.environ,LAB_AUTH_MODE='development'),capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',140),('pass',140),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
if __name__=='__main__':unittest.main(verbosity=2)
