"""Controlled DOM only; no browser/layout/AT, route or current-IAM proof."""
from pathlib import Path
import hashlib,json,os,shutil,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class OfflineTraceUI(unittest.TestCase):
 def test_local_review_clearing_playback_and_closed_graph(self):
  fixture=ROOT/'tests/fixtures/offline_trace';ui=ROOT/'apps/console/offline_trace.ts';contract=ROOT/'packages/contracts/imported_trace.ts';dom=ROOT/'tests/fixtures/ocpp201_device_journal_ui/dom.ts';sources=[ui,ROOT/'apps/console/offline_trace.css',contract,dom,fixture/'ui.ts',fixture/'no_transport.cjs'];sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();before={str(p):sha(p)for p in sources};node=Path(shutil.which('node')).resolve();env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
  def run(args):
   p=subprocess.run([str(node),*map(str,args)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30);self.assertEqual(p.returncode,0,p.stdout+'\n'+p.stderr);self.assertEqual(p.stderr,'');return p.stdout
  run([ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',ui,fixture/'ui.ts'])
  with tempfile.TemporaryDirectory(prefix='evlab-offline-trace-ui-')as own:
   out=Path(own).resolve();out.chmod(0o700)
   script='const fs=require("node:fs");const r=require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:process.argv[4],format:process.argv[4]==="node"?"cjs":"esm",metafile:true,logLevel:"silent"});fs.writeFileSync(process.argv[3],JSON.stringify(r.metafile));'
   for name,entry,platform,expected in [('controlled',fixture/'ui.ts','node',{ui,contract,dom,fixture/'ui.ts'}),('browser',ui,'browser',{ui,contract})]:
    target=out/(name+'.js');meta=out/(name+'.meta.json');run(['-e',script,entry,target,meta,platform]);m=json.loads(meta.read_text());self.assertEqual({(ROOT/p).resolve()for p in m['inputs']},expected)
    for value in m['outputs'].values():
     for edge in value['imports']:self.assertEqual(platform,'node');self.assertTrue(edge['external']);self.assertEqual(edge['path'],'node:assert/strict')
   env['EVLAB_TRACE_IMPORT_AUDIT_OUTPUT']=str(out/'attempts.json');observed=json.loads(run(['--require',fixture/'no_transport.cjs',out/'controlled.js']));self.assertEqual(observed['checks'],24);self.assertFalse(observed['browser']);self.assertEqual(json.loads((out/'attempts.json').read_text())['attempts'],0)
  self.assertEqual(before,{str(p):sha(p)for p in sources})
if __name__=='__main__':unittest.main()
