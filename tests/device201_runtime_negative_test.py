"""8 actual owned-loopback installed-runtime callbacks with VolatileFixture ports.

Requires an explicit owned-socket slot. No PG/retained source/current IAM/native claim.
"""
from pathlib import Path
import errno,json,os,re,signal,subprocess,tempfile,time,unittest
SOURCE_ROOT=Path(__file__).resolve().parents[1]
PROJECT=Path(os.environ.get('EVLAB_DEVICE_DIAGNOSTIC_PROJECT_ROOT',str(SOURCE_ROOT))).resolve()
TOOLS=Path(os.environ.get('EVLAB_DEVICE_DIAGNOSTIC_TOOL_ROOT',str(PROJECT))).resolve()
def finish_owned_group(node):
 # Popen below creates ONLY this group with start_new_session=True. Never target a caller PID/group.
 if node is None:return {'started':False,'mainExited':True,'gone':True,'termSent':False,'killSent':False}
 pgid=node.pid
 if not isinstance(pgid,int) or pgid<=1 or pgid==os.getpgrp():raise RuntimeError('FOREIGN_PROCESS_GROUP_REFUSED')
 if node.poll() is None:
  try:actual_group=os.getpgid(node.pid)
  except ProcessLookupError:actual_group=None
  if actual_group is not None and actual_group!=pgid:raise RuntimeError('OWNED_NEW_SESSION_GROUP_REQUIRED')
 def exists():
  node.poll() # Reap the exact main child before checking whole-group disappearance.
  try:os.killpg(pgid,0);return True
  except ProcessLookupError:return False
  except PermissionError:return True # Not evidence of disappearance; keep bounded reaping/checking.
 def wait_gone(seconds):
  until=time.monotonic()+seconds
  while exists() and time.monotonic()<until:time.sleep(.02)
  return not exists()
 term=kill=False
 if exists():
  try:os.killpg(pgid,signal.SIGTERM);term=True
  except (ProcessLookupError,PermissionError):pass
  if not wait_gone(2):
   try:os.killpg(pgid,signal.SIGKILL);kill=True
   except (ProcessLookupError,PermissionError):pass
   wait_gone(2)
 return {'started':True,'mainExited':node.poll() is not None,'gone':not exists(),'termSent':term,'killSent':kill}
class Device201RuntimeNegative(unittest.TestCase):
 @unittest.skipUnless(os.environ.get('EVLAB_DEVICE_DIAGNOSTIC_OWNED_WS')=='root-slot-approved','Explicit owned-loopback slot required; runtime8 Not run.')
 def test_negative_observation_classification(self):
  if not (TOOLS/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():self.skipTest('Selected private artifacts unavailable; no substitute or download.')
  with tempfile.TemporaryDirectory(prefix='device201-runtime-negative-') as directory:
   out=Path(directory)/'tests.cjs';builder=PROJECT/'tests/fixtures/device201_runtime_negative/build.mjs';node=None
   build=subprocess.run(['node',str(builder),str(PROJECT),str(TOOLS),str(out)],cwd=PROJECT,capture_output=True,text=True,timeout=30)
   self.assertEqual(build.returncode,0,build.stdout+build.stderr)
   boundary=json.loads(Path(str(out)+'.boundary.json').read_text());meta=json.loads(Path(str(out)+'.meta.json').read_text())
   self.assertEqual(boundary['format'],'runtime-negative-volatile-boundary@1');self.assertIs(boundary['realAuth'],False);self.assertIs(boundary['privatePathsFirst'],True);self.assertEqual(boundary['sourceClass'],'VolatileFixture');self.assertIs(boundary['actualOwnedPair'],True);self.assertIs(boundary['actualInstalledCallback'],True);self.assertEqual(boundary['rootEqualsProject'],TOOLS==PROJECT)
   self.assertFalse(any(p.endswith('/apps/api/auth.ts') for p in meta['inputs']))
   try:
    node=subprocess.Popen(['node','--test',str(out)],cwd=TOOLS,env={**os.environ,'NODE_ENV':'development','LAB_AUTH_MODE':'development'},stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
    stdout,stderr=node.communicate(timeout=60)
    self.assertEqual(node.returncode,0,stdout+stderr);self.assertEqual(stderr,'')
    for key,value in [('tests',8),('pass',8),('fail',0),('skipped',0)]:self.assertRegex(stdout,rf'(?m)^# {key} {value}$')
   finally:
    group=finish_owned_group(node);self.assertTrue(group['gone'] and group['mainExited'],'Owned process group survived cleanup')
   print('OWNED_NODE_WS_DIAGNOSTIC 8 passed; volatile source/current ports only',flush=True)
if __name__=='__main__':unittest.main(verbosity=2)
