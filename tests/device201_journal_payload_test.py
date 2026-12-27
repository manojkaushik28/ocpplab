"""Pure inactive payload privacy boundary, no socket/PG/current authority proof."""
from pathlib import Path
import hashlib,json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
class JournalPayloadBoundary(unittest.TestCase):
 def test_closed_payload_privacy_and_limits(self):
  paths=[ROOT/p for p in ['apps/api/device201/results/journal-payload.ts','packages/contracts/ocpp201_device_journal_payload.ts','tests/fixtures/device201_journal_payload/tests.ts']]
  before={str(p):sha(p)for p in paths}
  with tempfile.TemporaryDirectory(prefix='device201-journal-payload-')as directory:
   bundle=Path(directory)/'tests.cjs';meta=Path(directory)/'meta.json'
   built=subprocess.run(['node',str(ROOT/'node_modules/esbuild/bin/esbuild'),'tests/fixtures/device201_journal_payload/tests.ts','--bundle','--platform=node','--format=cjs','--log-level=error','--outfile='+str(bundle),'--metafile='+str(meta)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr);self.assertEqual(built.stderr,'')
   inputs=json.loads(meta.read_text())['inputs'];self.assertEqual({str((ROOT/p).resolve())for p in inputs},set(before))
   for path,digest in before.items():self.assertEqual(sha(Path(path)),digest)
   result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
   self.assertRegex(result.stdout,r'(?m)^# tests 71$');self.assertRegex(result.stdout,r'(?m)^# pass 71$')
   self.assertRegex(result.stdout,r'(?m)^# fail 0$');self.assertRegex(result.stdout,r'(?m)^# skipped 0$')
   for path,digest in before.items():self.assertEqual(sha(Path(path)),digest)
   print('\n'.join(line for line in result.stdout.splitlines()if line.startswith('# tests ')or line.startswith('# pass ')),flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
