"""33 exact-operation/transaction checks, controlled SQL and retained reader."""
from pathlib import Path
import hashlib,json,subprocess,tempfile,os,unittest
ROOT=Path(__file__).resolve().parents[1]
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
class DeviceJournalService(unittest.TestCase):
 def test_exact_current_read_and_atomic_projection(self):
  names=['apps/api/device201/results/service.ts','apps/api/device201/results/resource-access.ts','apps/api/device201/results/journal-compose.ts','apps/api/device201/results/journal-frames.ts','apps/api/device201/results/journal-payload.ts','packages/contracts/ocpp201_device_journal_payload.ts','packages/contracts/ocpp201_device_journal.ts','packages/contracts/ocpp201_device_results.ts','tests/fixtures/device201_journal_service/build.mjs','tests/fixtures/device201_journal_service/tests.ts','tests/fixtures/device201_journal_contract/examples.ts']
  before={str(ROOT/n):sha(ROOT/n)for n in names}
  with tempfile.TemporaryDirectory(prefix='device201-journal-service-')as directory:
   out=Path(directory);built=subprocess.run(['node',str(ROOT/'tests/fixtures/device201_journal_service/build.mjs'),str(ROOT),str(ROOT),str(out)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr);self.assertEqual(built.stderr,'')
   boundary=json.loads((out/'boundary.json').read_text());self.assertEqual(boundary['format'],'device201-journal-service-controlled@1');self.assertEqual(boundary['cases'],33)
   for key in ['auth','actor','postgres','sourceProof']:self.assertIs(boundary[key],False)
   self.assertEqual(boundary['retainedReader'],'ControlledFixture');self.assertEqual(len(boundary['edges']),3)
   inputs=json.loads((out/'metafile.json').read_text())['inputs'];pins={str((ROOT/p).resolve()):sha((ROOT/p).resolve())for p in inputs}
   outputs={str(p):sha(p)for p in out.iterdir()if p.is_file()}
   result=subprocess.run(['node','--test',str(out/'service.cjs')],cwd=ROOT,env={**os.environ,'NODE_ENV':'development','LAB_AUTH_MODE':'development'},capture_output=True,text=True,timeout=45)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
   for field,n in [('tests',33),('pass',33),('fail',0),('skipped',0),('cancelled',0),('todo',0)]:self.assertRegex(result.stdout,rf'(?m)^# {field} {n}$')
   for p,h in {**before,**pins,**outputs}.items():self.assertEqual(sha(Path(p)),h)
   print('CONTROLLED_JOURNAL_SERVICE 33 passed; actual canonical composer/parser; no PG/actor/IAM proof',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
