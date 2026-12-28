"""Actual selected private schema leaf; no service/native/conformance inference."""
from pathlib import Path
import json,os,signal,shutil,subprocess,tempfile,time,unittest

ROOT=Path(__file__).resolve().parents[1]

class LocalTracePayloadValidation(unittest.TestCase):
 def test_actual_selected_schema_adapter(self):self.run_fixture('runtime')
 def test_aggregate_201(self):self.run_fixture('aggregate')
 def run_fixture(self,mode):
  self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1024**3,'At least 1 GiB free is required before private-validator preparation.')
  entry=ROOT/('tests/fixtures/trace_payload_validation/'+mode+'.ts')
  env={k:v for k,v in os.environ.items() if k in {'PATH','HOME','TMPDIR','LANG','LC_ALL','SYSTEMROOT'}}
  def run(args,timeout=90,extra=None):
   child=subprocess.Popen([str(v)for v in args],cwd=ROOT,env={**env,**(extra or {})},stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
   try:
    out,err=child.communicate(timeout=timeout)
   finally:
    # Only this Popen's independently created process group may be signalled.
    def present():
     try:os.killpg(child.pid,0);return True
     except ProcessLookupError:return False
     except PermissionError:return True
    if present():
     self.assertNotEqual(child.pid,os.getpgrp())
     try:os.killpg(child.pid,signal.SIGTERM)
     except ProcessLookupError:pass
    try:child.communicate(timeout=2)
    except subprocess.TimeoutExpired:
     try:os.killpg(child.pid,signal.SIGKILL)
     except ProcessLookupError:pass
     child.communicate(timeout=2)
    until=time.monotonic()+2
    while present() and time.monotonic()<until:time.sleep(.02)
    if present():
     try:os.killpg(child.pid,signal.SIGKILL)
     except ProcessLookupError:pass
     until=time.monotonic()+2
     while present() and time.monotonic()<until:time.sleep(.02)
    self.assertFalse(present(),'Owned preparation child group remains present.')
   if child.returncode:
    try:
     diagnostic=json.loads(out)
     if set(diagnostic)=={'status','stage','failedCheck','completedChecks','code'} and diagnostic['status']=='Failed' and diagnostic['stage']=='ControlledCase' and type(diagnostic['failedCheck']) is int and type(diagnostic['completedChecks']) is int and diagnostic['code'] in {'CONTROLLED_ASSERTION_FAILED','TRACE_PRIVATE_VALIDATOR_UNAVAILABLE','TRACE_VALIDATION_BINDING_INVALID','TRACE_VALIDATION_PAYLOAD_NOT_JSON'}:self.fail('Selected-schema controlled case '+str(diagnostic['failedCheck'])+' failed after '+str(diagnostic['completedChecks'])+' checks: '+diagnostic['code'])
    except (ValueError,TypeError):pass
   self.assertEqual(child.returncode,0,'Selected-schema fixture failed; private payload output is not reproduced.')
   self.assertEqual(err,'','Selected-schema fixture wrote stderr; private payload output is not reproduced.')
   return out
  run(['node',ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',ROOT/'apps/api/ocpp201-private.d.ts',entry])
  parent=ROOT/'.local/qualification';parent.mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='trace-payload-validation-',dir=parent) as own:
   own=Path(own);output=own/'runtime.cjs';audit=own/'audit.json'
   run(['node',ROOT/'tests/fixtures/trace_payload_validation/build.mjs',output,mode])
   meta=json.loads(Path(str(output)+'.meta.json').read_text())
   sources=set(meta['inputs'])
   self.assertIn('.local/ocpp201-runtime/runtime/private-validations.js',sources)
   self.assertIn('.local/ocpp201-runtime/runtime/pinned_build.js',sources)
   self.assertIn('apps/api/ocpp16.ts',sources)
   self.assertIn('apps/api/ocpp16-schema-context.ts',sources)
   self.assertIn('apps/api/device201/profile.ts',sources)
   result=json.loads(run(['node','--require',ROOT/'tests/fixtures/trace_payload_validation/no_transport.cjs',output],extra={'EVLAB_TRACE_VALIDATION_AUDIT':str(audit)}))
   expected={'status':'Passed','checks':20,'actualPrivateValidators':True,'transport':False,'storage':False,'native':False}
   expected.update({'selectedSchemas':32,'wireProtocolConformance':False} if mode=='runtime' else {'protocol':'OCPP2.0.1','authorization':False})
   self.assertEqual(result,expected)
   self.assertEqual(json.loads(audit.read_text())['attempts'],0)

if __name__=='__main__':unittest.main()
