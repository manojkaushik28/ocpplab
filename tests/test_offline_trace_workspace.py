"""Focused sanitized API-adapter and workspace checks; no service claims."""
from pathlib import Path
import json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class TraceWorkspace(unittest.TestCase):
 def test_adapter_and_workspace(self):
  entry=ROOT/'tests/fixtures/offline_trace/workspace.ts'
  def run(args):
   p=subprocess.run(args,cwd=ROOT,capture_output=True,text=True,timeout=45);self.assertEqual(p.returncode,0,p.stdout+'\n'+p.stderr);self.assertEqual(p.stderr,'');return p.stdout
  run(['node',ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',entry])
  with tempfile.TemporaryDirectory(prefix='trace-workspace-') as own:
   target=Path(own)/'test.cjs';meta=Path(own)/'meta.json'
   run(['node','-e','const fs=require("node:fs");const r=require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"cjs",metafile:true,logLevel:"silent"});fs.writeFileSync(process.argv[3],JSON.stringify(r.metafile));',entry,target,meta])
   expected={str(p)for p in [entry.relative_to(ROOT),Path('apps/console/offline_trace_workspace.ts'),Path('apps/console/offline_trace_client.ts'),Path('apps/console/offline_trace_expiry.ts'),Path('apps/console/offline_trace.ts'),Path('packages/contracts/imported_trace.ts'),Path('packages/contracts/trace_replay_comparison.ts'),Path('tests/fixtures/ocpp201_device_journal_ui/dom.ts'),Path('apps/console/trace_payload_create.ts'),Path('apps/console/trace_payload_client.ts'),Path('apps/console/trace_payload_details.ts'),Path('packages/ui/trace_payload_validation.ts'),Path('packages/contracts/trace_import_records.ts'),Path('packages/contracts/trace_payload_projection.ts'),Path('packages/contracts/trace_payload_records.ts')]}
   self.assertEqual(set(json.loads(meta.read_text())['inputs']),expected)
   observed=json.loads(run(['node',target]));self.assertEqual(observed['checks'],42);self.assertFalse(observed['HTTP']);self.assertFalse(observed['PG'])
 def test_dedicated_body_reader_utf8_bound_and_abort(self):
  with tempfile.TemporaryDirectory(prefix='trace-reader-') as own:
   target=Path(own)/'reader.cjs'
   for command in [['node',ROOT/'tests/fixtures/offline_trace/build_reader.mjs',target],['node',target]]:
    p=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(p.returncode,0,p.stdout+'\n'+p.stderr);self.assertEqual(p.stderr,'')
   observed=json.loads(p.stdout);self.assertEqual(observed['checks'],7);self.assertFalse(observed['authority'])
if __name__=='__main__':unittest.main()
