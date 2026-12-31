"""Actual TypeScript SDK UTF8 request boundaries; controlled fetch only."""
from pathlib import Path
import importlib.util,json,os,shutil,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class ValidatedTraceTypeScriptTransport(unittest.TestCase):
 def test_serialized_utf8_exact_request_boundaries(self):
  s=importlib.util.spec_from_file_location('ts_transport_bound',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');h=importlib.util.module_from_spec(s);s.loader.exec_module(h);node=Path(shutil.which('node')).resolve();env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
  with tempfile.TemporaryDirectory(prefix='validated-ts-transport-',dir=ROOT/'.local/qualification')as own:
   own=Path(own);entry=ROOT/'tests/fixtures/validated_trace_typescript_transport/runtime.ts';bundle=own/'runtime.cjs';meta=own/'runtime.meta.json'
   def run(args):
    v=h.run(list(map(str,args)),ROOT,env,90);self.assertEqual(v['returncode'],0,v['stdout']+v['stderr']);self.assertEqual(v['stderr'],'');self.assertTrue(v['ownedProcessGroupGone']);return v['stdout']
   run([node,ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',entry]);run([ROOT/'node_modules/.bin/esbuild',entry,'--bundle','--platform=node','--format=cjs','--outfile='+str(bundle),'--metafile='+str(meta),'--log-level=silent']);self.assertEqual(set(json.loads(meta.read_text())['inputs']),{'tests/fixtures/validated_trace_typescript_transport/runtime.ts','packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts','packages/clients/typescript/src/operation_limits.ts'});result=json.loads(run([node,bundle]));self.assertEqual(result,{'status':'Passed','checks':10,'fetches':12,'HTTP':False,'transport':'MockedFetchActualSDK','newRequestBytes':33554944,'timeoutMs':5000})
if __name__=='__main__':unittest.main(verbosity=2)
