"""Pure safe-field minimization; no actual HTTP, identity, schema validation or IO adapter."""
from pathlib import Path
import json,os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]

class TracePayloadProjection(unittest.TestCase):
 def test_closed_browser_and_privacy_vectors(self):
  with tempfile.TemporaryDirectory(prefix='evlab-trace-projection-') as name:
   output=Path(name).resolve();output.chmod(0o700)
   strict=subprocess.run(['node','node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','ES2022','--moduleResolution','bundler','--skipLibCheck','--esModuleInterop','packages/contracts/trace_payload_projection.ts','tests/fixtures/trace_payload_projection/runtime.ts'],cwd=ROOT,capture_output=True,text=True,timeout=45)
   self.assertEqual(strict.returncode,0,strict.stdout+strict.stderr)
   built=subprocess.run(['node','tests/fixtures/trace_payload_projection/build.mjs',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=20)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr)
   audit=output/'tripwires.json';env={**os.environ,'EVLAB_TRACE_IMPORT_AUDIT_OUTPUT':str(audit)}
   body=subprocess.run(['node','--require',str(ROOT/'tests/fixtures/offline_trace/no_transport.cjs'),str(output/'runtime.cjs')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=40)
   self.assertEqual(body.returncode,0,body.stdout+body.stderr);self.assertEqual(body.stderr,'')
   report=json.loads(body.stdout);self.assertEqual(report['status'],'Passed');self.assertEqual(report['checks'],69)
   self.assertEqual(json.loads(audit.read_text()),{'attempts':0,'classification':'ModuleAndGlobalTripwires;NotOSNetworkCapture'})
   self.assertEqual(report['wireSchemaValidation'],'NotRun');self.assertEqual(report['sourceAuthenticity'],'NotProven')

if __name__=='__main__':unittest.main(verbosity=2)
