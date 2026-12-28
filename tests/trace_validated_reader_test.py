"""Dedicated local raw reader against controlled events, not HTTP/IAM/schema proof."""
from pathlib import Path
import json,os,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class TraceValidatedReader(unittest.TestCase):
 def test_local_socket_bounds_utf8_interruptions_and_private_errors(self):
  with tempfile.TemporaryDirectory(prefix='evlab-transient-reader-') as name:
   out=Path(name).resolve();out.chmod(0o700)
   strict=subprocess.run(['node','node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','ES2022','--moduleResolution','bundler','--skipLibCheck','--esModuleInterop','apps/api/offline_trace/validated_reader.ts','tests/fixtures/trace_validated_reader/runtime.ts'],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(strict.returncode,0,strict.stdout+strict.stderr)
   built=subprocess.run(['node','tests/fixtures/trace_validated_reader/build.mjs',str(out)],cwd=ROOT,capture_output=True,text=True,timeout=15)
   self.assertEqual(built.returncode,0,built.stdout+built.stderr)
   audit=out/'tripwires.json';body=subprocess.run(['node','--require',str(ROOT/'tests/fixtures/offline_trace/no_transport.cjs'),str(out/'runtime.cjs')],cwd=ROOT,env={**os.environ,'EVLAB_TRACE_IMPORT_AUDIT_OUTPUT':str(audit)},capture_output=True,text=True,timeout=20)
   self.assertEqual(body.returncode,0,body.stdout+body.stderr);self.assertEqual(body.stderr,'')
   report=json.loads(body.stdout);self.assertEqual(report['status'],'Passed');self.assertGreaterEqual(report['checks'],50)
   self.assertEqual(json.loads(audit.read_text())['attempts'],0)
   for field in ['HTTP','authentication','schemaValidation','rawPersistence']:self.assertFalse(report[field])
if __name__=='__main__':unittest.main(verbosity=2)
