"""Actual pure importer/replay. No browser/native/API/storage qualification."""
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
FIXTURE=ROOT/'tests/fixtures/offline_trace'

class OfflineTraceTests(unittest.TestCase):
 def test_actual_envelope_privacy_correlation_clock_and_offline_fold(self):
  node=Path(shutil.which('node')).resolve()
  inputs=[ROOT/'packages/contracts/imported_trace.ts',*(FIXTURE/n for n in ['runtime.ts','native.ts','build.mjs','no_transport.cjs'])]
  sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
  before={str(p):sha(p) for p in inputs}
  env={k:os.environ[k] for k in ['HOME','TMPDIR','LANG','LC_ALL'] if k in os.environ}
  env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
  def run(args):
   p=subprocess.run([str(node),*map(str,args)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=60)
   self.assertEqual(p.returncode,0,p.stdout+'\n'+p.stderr);self.assertEqual(p.stderr,'')
   return p.stdout
  run([ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',inputs[0],FIXTURE/'runtime.ts'])
  with tempfile.TemporaryDirectory(prefix='evlab-offline-trace-') as temporary:
   directory=Path(temporary).resolve();directory.chmod(0o700)
   run([FIXTURE/'build.mjs',directory])
   env['EVLAB_TRACE_IMPORT_AUDIT_OUTPUT']=str(directory/'transport-count.json')
   output=json.loads(run(['--require',FIXTURE/'no_transport.cjs',directory/'offline-trace-test.cjs']))
   self.assertEqual(output['checks'],87);self.assertEqual(output['coverage'],'EnvelopeAndCorrelationOnly')
   self.assertEqual(json.loads((directory/'transport-count.json').read_text())['attempts'],0)
  with tempfile.TemporaryDirectory(prefix='evlab-offline-native-fixture-') as temporary:
   directory=Path(temporary).resolve();directory.chmod(0o700)
   run([FIXTURE/'build.mjs',directory,'native-fixture'])
   env['EVLAB_TRACE_IMPORT_AUDIT_OUTPUT']=str(directory/'transport-count.json')
   lines=[json.loads(line)for line in run(['--require',FIXTURE/'no_transport.cjs',directory/'offline-trace-test.cjs','controlled-offline-envelopes-v1']).splitlines()]
   self.assertEqual(lines[:-1],[{'case':i,'stage':stage}for i in range(1,54)for stage in (['Start','InputPrepared','Passed']if i==23 else ['Start','Passed'])]);output=lines[-1]
   self.assertEqual(output['status'],'Passed');self.assertEqual(output['checks'],53)
   self.assertEqual(json.loads((directory/'transport-count.json').read_text())['attempts'],0)
  self.assertEqual(before,{str(p):sha(p) for p in inputs})

if __name__=='__main__':unittest.main()
