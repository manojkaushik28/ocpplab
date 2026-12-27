"""Pure public journal contract. No PG/native/actor/current permission proof."""
from pathlib import Path
import hashlib,json,subprocess,tempfile,re,unittest
ROOT=Path(__file__).resolve().parents[1]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
class DeviceJournalContract(unittest.TestCase):
 def test_closed_shared_payload_parser_and_composer(self):
  fixture=ROOT/'tests/fixtures/device201_journal_contract'
  products=['packages/contracts/ocpp201_device_results.ts','packages/contracts/ocpp201_device_journal_payload.ts','packages/contracts/ocpp201_device_journal.ts','apps/api/device201/results/journal-compose.ts','apps/api/device201/results/journal-frames.ts']
  initial=[ROOT/p for p in products]+list(fixture.glob('*'))+[ROOT/'tests/fixtures/device201_journal_payload/tests.ts',ROOT/'tests/fixtures/device201_journal_frames/tests.ts']
  self.assertTrue(all(p.is_file()and not p.is_symlink()for p in initial));before={str(p):sha(p)for p in initial}
  with tempfile.TemporaryDirectory(prefix='device201-journal-contract-')as directory:
   out=Path(directory);built=subprocess.run(['node',str(fixture/'build.mjs'),str(ROOT),str(ROOT),str(out)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr);self.assertEqual(built.stderr,'')
   boundary=json.loads((out/'boundary.json').read_text());self.assertEqual(boundary['format'],'device201-journal-contract-pure-boundary@1')
   for key in ['actor','auth','sql','selectedValidator','sourceProof','currentPermissionProof']:self.assertIs(boundary[key],False)
   meta=[]
   for info in boundary['builds'].values():meta.extend(ROOT/p for p in info['inputs'])
   self.assertTrue(all(p.is_file()and not p.is_symlink()and p.resolve().is_relative_to(ROOT)for p in meta));pins={str(p):sha(p)for p in meta}
   outputs={str(p):sha(p)for p in out.iterdir()if p.is_file()}
   for name,count in [('original71',71),('shared71',71),('differential71',71),('payloadextra',3),('frame84',84),('journal',129)]:
    result=subprocess.run(['node','--test',str(out/(name+'.cjs'))],cwd=ROOT,capture_output=True,text=True,timeout=60)
    self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
    for field,n in [('tests',count),('pass',count),('fail',0),('skipped',0),('cancelled',0),('todo',0)]:self.assertRegex(result.stdout,rf'(?m)^# {field} {n}$')
    for p,h in {**before,**pins,**outputs}.items():self.assertEqual(sha(Path(p)),h)
   print('Original/shared/differential71; UTF8extra3; frame84; journal129; exact browser3 inputs',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
