"""29 controlled subset/default-semantic/frame composition cases. No PG/actor/IAM/native proof."""
from pathlib import Path
import json,os,subprocess,tempfile,unittest
SOURCE_ROOT=Path(__file__).resolve().parents[1]
PROJECT=Path(os.environ.get('EVLAB_NORMALIZED_PROJECT_ROOT',str(SOURCE_ROOT))).resolve()
TOOLS=Path(os.environ.get('EVLAB_NORMALIZED_TOOL_ROOT',str(PROJECT))).resolve()
class Device201NormalizedEvidence(unittest.TestCase):
 def test_private_original_subset_and_default_equivalence(self):
  if not (TOOLS/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no substitute or download.')
  with tempfile.TemporaryDirectory(prefix='device201-normalized-evidence-') as directory:
   out=Path(directory)/'tests.cjs';builder=PROJECT/'tests/fixtures/device201_normalized_evidence/build.mjs'
   build=subprocess.run(['node',str(builder),str(PROJECT),str(TOOLS),str(out)],cwd=PROJECT,capture_output=True,text=True,timeout=30)
   self.assertEqual(build.returncode,0,build.stdout+build.stderr)
   boundary=json.loads(Path(str(out)+'.boundary.json').read_text());meta=json.loads(Path(str(out)+'.meta.json').read_text())
   self.assertEqual(boundary['format'],'normalized-evidence-controlled-boundary@1');self.assertIs(boundary['realAuth'],False);self.assertIs(boundary['actorSocket'],False);self.assertIs(boundary['privatePathsFirst'],True);self.assertEqual(boundary['rootEqualsProject'],PROJECT==TOOLS)
   self.assertFalse(any(p.endswith('/apps/api/auth.ts') or p.endswith('/apps/api/device201/runtime.ts') or p.endswith('/apps/api/device201/owned-pair.ts') for p in meta['inputs']))
   result=subprocess.run(['node','--test',str(out)],cwd=TOOLS,env={**os.environ,'NODE_ENV':'development','LAB_AUTH_MODE':'development'},capture_output=True,text=True,timeout=45)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
   for key,value in [('tests',29),('pass',29),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
   print('CONTROLLED_NORMALIZED_EVIDENCE 29 passed; no PG/actor/IAM/native claim',flush=True)
 def test_midread_access_and_public_whitelist(self):
  with tempfile.TemporaryDirectory(prefix='device201-normalized-service-') as directory:
   out=Path(directory)/'service.cjs';builder=PROJECT/'tests/fixtures/device201_normalized_evidence/build-service.mjs'
   build=subprocess.run(['node',str(builder),str(PROJECT),str(TOOLS),str(out)],cwd=PROJECT,capture_output=True,text=True,timeout=30)
   self.assertEqual(build.returncode,0,build.stdout+build.stderr)
   boundary=json.loads(Path(str(out)+'.boundary.json').read_text());self.assertEqual(boundary['format'],'normalized-service-controlled-boundary@1');self.assertIs(boundary['realAuth'],False);self.assertIs(boundary['actorSocket'],False);self.assertIs(boundary['privatePathsFirst'],True);self.assertEqual(boundary['privateReader'],'ControlledFixtureOnly');self.assertEqual(boundary['rootEqualsProject'],PROJECT==TOOLS)
   result=subprocess.run(['node','--test',str(out)],cwd=TOOLS,env={**os.environ,'NODE_ENV':'development','LAB_AUTH_MODE':'development'},capture_output=True,text=True,timeout=45)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
   for key,value in [('tests',56),('pass',56),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
   print('CONTROLLED_NORMALIZED_SERVICE 56 passed; controlled originals/SQL/opaque registry',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
