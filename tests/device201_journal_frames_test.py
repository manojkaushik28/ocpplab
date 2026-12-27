"""Closed public frame composition; no PG, source proof, authority or mounting."""
from pathlib import Path
import hashlib,json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
class JournalFrameBoundary(unittest.TestCase):
 def test_closed_metadata_payload_composition(self):
  names=['apps/api/device201/results/journal-frames.ts','apps/api/device201/results/journal-payload.ts','packages/contracts/ocpp201_device_journal_payload.ts','apps/api/device201/types.ts','apps/api/device201/source/types.ts','tests/fixtures/device201_journal_frames/tests.ts']
  before={str(ROOT/n):sha(ROOT/n)for n in names}
  with tempfile.TemporaryDirectory(prefix='device201-journal-frames-')as directory:
   bundle=Path(directory)/'tests.cjs';meta=Path(directory)/'meta.json'
   built=subprocess.run(['node',str(ROOT/'node_modules/esbuild/bin/esbuild'),'tests/fixtures/device201_journal_frames/tests.ts','--bundle','--platform=node','--format=cjs','--log-level=error','--outfile='+str(bundle),'--metafile='+str(meta)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr);self.assertEqual(built.stderr,'')
   self.assertEqual({str((ROOT/p).resolve())for p in json.loads(meta.read_text())['inputs']},set(before))
   result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
   self.assertRegex(result.stdout,r'(?m)^# tests 84$');self.assertRegex(result.stdout,r'(?m)^# pass 84$');self.assertRegex(result.stdout,r'(?m)^# fail 0$');self.assertRegex(result.stdout,r'(?m)^# skipped 0$')
   for p,h in before.items():self.assertEqual(sha(Path(p)),h)
   print('\n'.join(line for line in result.stdout.splitlines()if line.startswith('# tests ')or line.startswith('# pass ')),flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
