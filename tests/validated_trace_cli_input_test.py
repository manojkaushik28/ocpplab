"""Permanent actual CLI input/prepareCall regression, with owned bounded children."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class ValidatedTraceCLIInput(unittest.TestCase):
 def test_real_input_and_prepare_call(self):
  spec=importlib.util.spec_from_file_location('cli_input_bound',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper)
  node=Path(shutil.which('node')).resolve();env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
  with tempfile.TemporaryDirectory(prefix='validated-cli-input-',dir=ROOT/'.local/qualification')as own:
   own=Path(own);entry=ROOT/'tests/fixtures/validated_trace_cli_input/runtime.ts';bundle=own/'runtime.cjs';meta=own/'runtime.meta.json'
   def run(args):
    v=helper.run(list(map(str,args)),ROOT,env,90);self.assertEqual(v['returncode'],0,v['stderr']);self.assertEqual(v['stderr'],'');self.assertTrue(v['ownedProcessGroupGone']);return v['stdout']
   run([node,ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',entry]);run([ROOT/'node_modules/.bin/esbuild',entry,'--bundle','--platform=node','--format=cjs','--outfile='+str(bundle),'--metafile='+str(meta),'--log-level=silent']);inputs=json.loads(meta.read_text())['inputs'];self.assertIn('apps/cli/input.ts',inputs);self.assertIn('apps/cli/call.ts',inputs);self.assertFalse(any(p.startswith('apps/api/')for p in inputs));report=json.loads(run([node,bundle,own]));self.assertEqual(report,{'status':'Passed','checks':11,'HTTP':False,'credentials':False,'privatePayloadValidation':False})
if __name__=='__main__':unittest.main(verbosity=2)
