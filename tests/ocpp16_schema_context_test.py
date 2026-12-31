"""Actual installed jsonschema and pinned normative schema compatibility, no services."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Ocpp16SchemaContext(unittest.TestCase):
 def test_original_schema_context_and_diagnostics(self):
  if not (ROOT/'.local/standards/OCPP_1.6_documentation/schemas/json/HeartbeatResponse.json').is_file():self.skipTest('Approved private OCPP1.6 schema bundle unavailable; no substitute.')
  spec=importlib.util.spec_from_file_location('schema_context_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded);node=shutil.which('node');self.assertIsNotNone(node)
  env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin'
  with tempfile.TemporaryDirectory(prefix='ocpp16-context-',dir=ROOT/'.local')as tmp:
   out=Path(tmp)/'tests.cjs';meta=Path(tmp)/'meta.json';build=bounded.run([node,str(ROOT/'node_modules/esbuild/bin/esbuild'),str(ROOT/'tests/fixtures/ocpp16_schema_context/tests.ts'),'--bundle','--platform=node','--outfile='+str(out),'--metafile='+str(meta)],ROOT,env,15);self.assertEqual(build['returncode'],0);self.assertTrue(build['ownedProcessGroupGone']);inputs=set(json.loads(meta.read_text())['inputs'])
   for p in ['apps/api/ocpp16.ts','apps/api/ocpp16-schema-context.ts','node_modules/jsonschema/lib/helpers.js','node_modules/jsonschema/lib/validator.js']:self.assertIn(p,inputs)
   self.assertFalse(any(p.endswith('/auth.ts')or'/device201/runtime' in p or p.endswith('/main.ts')for p in inputs));pins={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest()for p in inputs}
   result=bounded.run([node,'--test','--test-concurrency=1',str(out)],ROOT,env,15);self.assertTrue(result['ownedProcessGroupGone']);self.assertEqual(result['returncode'],0,result['stdout']+result['stderr']);self.assertEqual(result['stderrBytes'],0)
   for name,count in [('tests',10),('pass',10),('fail',0),('skipped',0)]:self.assertRegex(result['stdout'],rf'(?m)^# {name} {count}$')
   for p,h in pins.items():self.assertEqual(hashlib.sha256((ROOT/p).read_bytes()).hexdigest(),h)
if __name__=='__main__':unittest.main(verbosity=2)
