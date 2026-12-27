"""Controlled DOM and closed browser imports for unmounted device journal UI."""
from pathlib import Path
import hashlib,json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
class DeviceJournalUI(unittest.TestCase):
 def test_scope_lifecycle_states_and_local_paging(self):
  ui=ROOT/'apps/console/ocpp201_device_journal.ts';contracts=[ROOT/'packages/contracts'/p for p in ['ocpp201_device_journal.ts','ocpp201_device_results.ts','ocpp201_device_journal_payload.ts']];fixture=ROOT/'tests/fixtures/ocpp201_device_journal_ui';sources=[ui,*contracts,*[fixture/p for p in ['tests.ts','examples.ts','dom.ts']]];before={str(p):sha(p)for p in sources}
  self.assertTrue(all(p.is_file()and not p.is_symlink()for p in sources))
  with tempfile.TemporaryDirectory(prefix='evlab-device-journal-ui-')as own:
   out=Path(own)
   script='const fs=require("node:fs");const r=require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:process.argv[4],format:process.argv[4]==="node"?"cjs":"esm",metafile:true,logLevel:"silent"});fs.writeFileSync(process.argv[3],JSON.stringify(r.metafile));'
   outputs={}
   for name,entry,platform,expected in [('tests',fixture/'tests.ts','node',set(sources)),('browser',ui,'browser',{ui,*contracts})]:
    target=out/(name+('.cjs'if platform=='node'else'.mjs'));meta=Path(str(target)+'.meta.json');build=subprocess.run(['node','-e',script,str(entry),str(target),str(meta),platform],cwd=ROOT,capture_output=True,text=True,timeout=20);self.assertEqual(build.returncode,0,build.stdout+build.stderr);self.assertEqual(build.stderr,'');data=json.loads(meta.read_text());self.assertEqual({(ROOT/p).resolve()for p in data['inputs']},{p.resolve()for p in expected});outputs[str(target)]=sha(target);outputs[str(meta)]=sha(meta)
    if platform=='browser':
     self.assertTrue(all(not o['imports']for o in data['outputs'].values()));self.assertNotRegex(target.read_text(),r'\bBuffer\b|node:|require\(')
   for p,h in before.items():self.assertEqual(sha(Path(p)),h)
   run=subprocess.run(['node','--test',str(out/'tests.cjs')],cwd=ROOT,capture_output=True,text=True,timeout=20);self.assertEqual(run.returncode,0,run.stdout+run.stderr);self.assertEqual(run.stderr,'')
   for key,count in [('tests',56),('pass',56),('fail',0),('skipped',0),('cancelled',0),('todo',0)]:self.assertRegex(run.stdout,rf'(?m)^# {key} {count}$')
   for p,h in {**before,**outputs}.items():self.assertEqual(sha(Path(p)),h)
   print('Controlled DOM56; Node7/browser4 exact inputs; no actual browser/HTTP/currentIAM proof',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
