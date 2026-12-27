"""Canonical63 controlled account-policy/descriptor/lifetime; no PG/native/IAM."""
from pathlib import Path
import hashlib,json,os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
FIXTURE=ROOT/'tests/fixtures/device201_current_account'
def permitted(name):
 p=Path(name);p=p if p.is_absolute() else ROOT/p
 try:n=p.resolve().relative_to(ROOT.resolve()).as_posix()
 except ValueError:return False
 if n=='apps/api/auth.ts' or n.endswith('/apps/api/auth.ts') or n=='app.json' or n.endswith('/app.json') or n.startswith('.local/') or '/.local/' in n:return False
 return n.startswith(('apps/','packages/','tests/fixtures/device201_current_account/'))
class CurrentAccountTests(unittest.TestCase):
 def test_canonical_closed63_and_zero_body_gate(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-current-account-',dir=ROOT/'.local') as directory:
   bundle=Path(directory)/'controlled.cjs';env=dict(os.environ,LAB_AUTH_MODE='development')
   built=subprocess.run(['node',str(FIXTURE/'build.mjs'),str(ROOT),str(bundle)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30);self.assertEqual(built.returncode,0,built.stdout+built.stderr);self.assertEqual(built.stderr,'')
   meta=json.loads(Path(str(bundle)+'.meta.json').read_text());inputs=list(meta['inputs']);self.assertTrue(all(permitted(n) for n in inputs),'Noncanonical/auth/config input rejected before execution')
   for n in ['apps/api/device201/prepared_select.ts','apps/api/device201/authority/policy.ts','apps/api/device201/authority/lifetime.ts','apps/api/device201/authority/authority.ts','tests/fixtures/device201_current_account/policy_baseline.ts','tests/fixtures/device201_current_account/prepared_baseline.ts']:self.assertIn(n,inputs)
   denied=subprocess.run(['node',str(bundle)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=10);self.assertEqual(denied.returncode,64);self.assertEqual(denied.stderr,'');self.assertEqual(json.loads(denied.stdout),{'status':'Denied','code':'OWNED_CONTROLLED_INPUT_REQUIRED','executedCases':0})
   result=subprocess.run(['node',str(bundle),'controlled-current-account-v1'],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30);self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'');observed=json.loads(result.stdout);self.assertEqual(observed['status'],'Passed');self.assertEqual(observed['classification'],'ControlledFixture');self.assertEqual(observed['completedCases'],63);self.assertEqual(len(observed['names']),63);self.assertFalse(observed['realDatabase']);self.assertFalse(observed['realIAM']);self.assertFalse(observed['native'])
 def test_closed_input_path_forms(self):
  for n in ['apps/api/auth.ts',str(ROOT/'apps/api/auth.ts'),'.local/identity/app.json',str(ROOT/'.local/identity/providers.json'),'.local/dev046-current-account/source/apps/api/device201/prepared_select.ts','app.json',str(ROOT/'app.json'),'../external.ts']:
   self.assertFalse(permitted(n),n)
  for n in ['apps/api/device201/authority/authority.ts','packages/contracts/local.ts','tests/fixtures/device201_current_account/controlled.ts']:self.assertTrue(permitted(n))
 def test_independent_minimal_baselines(self):
  self.assertEqual(hashlib.sha256((FIXTURE/'prepared_baseline.ts').read_bytes()).hexdigest(),'e36d3a175ace8d063b0ae29c8b121560dcc08b928e950aab759412a707405f3d')
  self.assertEqual(hashlib.sha256((FIXTURE/'policy_baseline.ts').read_bytes()).hexdigest(),'1da6b3228ac0c648c8487e2cf6a84efe57d24c7df82d8bfcbedbe738e363e014')
if __name__=='__main__':unittest.main(verbosity=2)
