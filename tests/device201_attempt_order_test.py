"""Pure original-row ordering and structural OriginalEvidence coupling; no PG/actor/IAM."""
from pathlib import Path
import json, os, subprocess, tempfile, unittest
SOURCE_ROOT = Path(__file__).resolve().parents[1]
PROJECT = Path(os.environ.get('EVLAB_ATTEMPT_ORDER_PROJECT_ROOT', str(SOURCE_ROOT))).resolve()
TOOLS = Path(os.environ.get('EVLAB_ATTEMPT_ORDER_TOOL_ROOT', str(PROJECT))).resolve()
class OriginalAttemptOrder(unittest.TestCase):
 def test_original_sequence_selection_and_error_domains(self):
  if not (TOOLS/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
   self.skipTest('Selected private artifacts unavailable; no substitute or download.')
  with tempfile.TemporaryDirectory(prefix='device201-attempt-order-') as directory:
   out=Path(directory)/'tests.cjs'
   built=subprocess.run(['node',str(PROJECT/'tests/fixtures/device201_attempt_order/build.mjs'),str(PROJECT),str(TOOLS),str(out)],cwd=PROJECT,capture_output=True,text=True,timeout=30)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr); self.assertEqual(built.stderr,'')
   boundary=json.loads(Path(str(out)+'.boundary.json').read_text()); meta=json.loads(Path(str(out)+'.meta.json').read_text())
   self.assertEqual(boundary['format'],'attempt-order-controlled-boundary@1')
   for k in ['realAuth','actorSocket']: self.assertIs(boundary[k],False)
   self.assertIs(boundary['privatePathsFirst'],True); self.assertEqual(boundary['rootEqualsProject'],PROJECT==TOOLS)
   actual=[(PROJECT/Path(p)).resolve() for p in meta['inputs']]
   for suffix in ['apps/api/device201/results/attempt-delivery.ts','apps/api/device201/results/evidence.ts','tests/fixtures/device201_attempt_order/tests.ts']:
    self.assertEqual(actual.count(PROJECT/suffix),1)
   for suffix in ['apps/api/auth.ts','apps/api/device201/runtime.ts','apps/api/device201/owned-pair.ts']:
    self.assertNotIn(PROJECT/suffix,actual)
   for name in ['private-validations.js','pinned_build.js']:
    self.assertIn(TOOLS/'.local/ocpp201-runtime/runtime'/name,actual)
   # Closed import and metadata gates above precede any test execution.
   result=subprocess.run(['node','--test',str(out)],cwd=TOOLS,env={**os.environ,'NODE_ENV':'development','LAB_AUTH_MODE':'development'},capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr); self.assertEqual(result.stderr,'')
   for k,n in [('tests',72),('pass',72),('fail',0),('skipped',0)]: self.assertRegex(result.stdout,rf'(?m)^# {k} {n}$')
   print('CONTROLLED_ATTEMPT_ORDER 72 passed; original-row selector and actual structural OriginalEvidence, no PG/actor/currentIAM/native',flush=True)
if __name__=='__main__': unittest.main(verbosity=2)
