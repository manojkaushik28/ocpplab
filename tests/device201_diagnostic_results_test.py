"""45 controlled diagnostic-reader cases. No PostgreSQL/actor/IAM/native qualification."""
from pathlib import Path
import json,os,re,subprocess,tempfile,unittest
SOURCE_ROOT=Path(__file__).resolve().parents[1]
PROJECT=Path(os.environ.get('EVLAB_DEVICE_DIAGNOSTIC_PROJECT_ROOT',str(SOURCE_ROOT))).resolve()
TOOLS=Path(os.environ.get('EVLAB_DEVICE_DIAGNOSTIC_TOOL_ROOT',str(PROJECT))).resolve()
class Device201DiagnosticReader(unittest.TestCase):
 def test_original_diagnostic_classification(self):
  if not (TOOLS/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no substitute or download.')
  with tempfile.TemporaryDirectory(prefix='device201-diagnostic-reader-') as directory:
   out=Path(directory)/'tests.cjs';builder=PROJECT/'tests/fixtures/device201_diagnostic_results/build.mjs'
   build=subprocess.run(['node',str(builder),str(PROJECT),str(TOOLS),str(out)],cwd=PROJECT,capture_output=True,text=True,timeout=30)
   self.assertEqual(build.returncode,0,build.stdout+build.stderr)
   boundary=json.loads(Path(str(out)+'.boundary.json').read_text());meta=json.loads(Path(str(out)+'.meta.json').read_text())
   self.assertEqual(boundary['format'],'diagnostic-reader-controlled-boundary@1');self.assertIs(boundary['realAuth'],False);self.assertIs(boundary['privatePathsFirst'],True);self.assertEqual(len(boundary['authEdges']),2)
   self.assertEqual(boundary['rootEqualsProject'],TOOLS==PROJECT)
   self.assertFalse(any(p.endswith('/apps/api/auth.ts') for p in meta['inputs']))
   result=subprocess.run(['node','--test',str(out)],cwd=TOOLS,env={**os.environ,'NODE_ENV':'development','LAB_AUTH_MODE':'development'},capture_output=True,text=True,timeout=45)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
   for key,value in [('tests',45),('pass',45),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
   print('CONTROLLED_DIAGNOSTIC_READER 45 passed; no PG/actor/IAM/native claim',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
