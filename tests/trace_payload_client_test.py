"""Controlled browser-port client checks; no actual HTTP/current grant claim."""
from pathlib import Path
import json,os,signal,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class TracePayloadClient(unittest.TestCase):
 def test_closed_controlled_client(self):
  env={k:v for k,v in os.environ.items() if k in {'PATH','HOME','TMPDIR','LANG','LC_ALL'}}
  def run(args,extra=None):
   child=subprocess.Popen([str(a)for a in args],cwd=ROOT,env={**env,**(extra or {})},stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
   try:out,err=child.communicate(timeout=45)
   except subprocess.TimeoutExpired:
    os.killpg(child.pid,signal.SIGKILL);child.communicate(timeout=3);raise
   self.assertEqual(child.returncode,0,out+err);self.assertEqual(err,'');return out
  run(['node','node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','ES2022','--moduleResolution','bundler','--esModuleInterop','--skipLibCheck','apps/console/trace_payload_client.ts','tests/fixtures/trace_payload_client/runtime.ts'])
  with tempfile.TemporaryDirectory(prefix='trace-payload-client-',dir=ROOT/'.local/qualification') as own:
   own=Path(own);run(['node','tests/fixtures/trace_payload_client/build.mjs',own]);audit=own/'audit.json'
   result=json.loads(run(['node','--require',ROOT/'tests/fixtures/offline_trace/no_transport.cjs',own/'runtime.cjs'],{'EVLAB_TRACE_IMPORT_AUDIT_OUTPUT':str(audit)}));self.assertEqual(result['status'],'Passed');self.assertEqual(result['checks'],41);self.assertEqual(result['automaticRetries'],0);self.assertEqual(result['fetches'],0);self.assertFalse(result['HTTP']);self.assertFalse(result['serverAuthority']);self.assertFalse(result['privateSchemaValidation']);self.assertFalse(result['native']);self.assertFalse(result['storage']);self.assertEqual(json.loads(audit.read_text())['attempts'],0)
if __name__=='__main__':unittest.main(verbosity=2)
