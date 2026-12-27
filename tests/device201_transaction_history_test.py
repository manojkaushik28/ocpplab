"""Controlled historical transaction class coupling. No actual PG/actor/IAM/native claim."""
from pathlib import Path
import json,os,subprocess,tempfile,unittest
SOURCE_ROOT=Path(__file__).resolve().parents[1]
PROJECT=Path(os.environ.get('EVLAB_TRANSACTION_HISTORY_PROJECT_ROOT',str(SOURCE_ROOT))).resolve()
TOOLS=Path(os.environ.get('EVLAB_TRANSACTION_HISTORY_TOOL_ROOT',str(PROJECT))).resolve()
class Device201TransactionHistory(unittest.TestCase):
 def test_original_transaction_facts_and_default_equivalence(self):
  if not (TOOLS/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no substitute or download.')
  with tempfile.TemporaryDirectory(prefix='device201-transaction-history-')as directory:
   out=Path(directory)/'tests.cjs';builder=PROJECT/'tests/fixtures/device201_transaction_history/build.mjs'
   build=subprocess.run(['node',str(builder),str(PROJECT),str(TOOLS),str(out)],cwd=PROJECT,capture_output=True,text=True,timeout=30)
   self.assertEqual(build.returncode,0,build.stdout+build.stderr);self.assertEqual(build.stderr,'')
   boundary=json.loads(Path(str(out)+'.boundary.json').read_text());meta=json.loads(Path(str(out)+'.meta.json').read_text())
   self.assertEqual(boundary['format'],'normalized-evidence-controlled-boundary@1');self.assertIs(boundary['realAuth'],False);self.assertIs(boundary['actorSocket'],False);self.assertIs(boundary['privatePathsFirst'],True);self.assertEqual(boundary['rootEqualsProject'],PROJECT==TOOLS)
   self.assertFalse(any(p.endswith('/apps/api/auth.ts')or p.endswith('/apps/api/device201/runtime.ts')or p.endswith('/apps/api/device201/owned-pair.ts')for p in meta['inputs']))
   for suffix in ['apps/api/device201/results/transaction-history.ts','apps/api/device201/results/state-originals.ts','apps/api/device201/results/normalized-evidence.ts','apps/api/device201/results/semantic-result.ts']:
    self.assertEqual(sum((PROJECT/Path(p)).resolve()==PROJECT/suffix for p in meta['inputs']),1)
   # All closed import/metadata gates above run BEFORE the actual controlled test bundle.
   result=subprocess.run(['node','--test',str(out)],cwd=TOOLS,env={**os.environ,'NODE_ENV':'development','LAB_AUTH_MODE':'development'},capture_output=True,text=True,timeout=45)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
   for key,value in [('tests',64),('pass',64),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
   print('CONTROLLED_TRANSACTION_HISTORY 64 passed; actual historical classes/selected validator with controlled SQL/source/authority, no actualPG/actor/IAM/native',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
