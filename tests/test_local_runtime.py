"""Actual private-file/lock and unrelated-process refusal boundaries."""
import json,os,subprocess,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import local_runtime as runtime

class LocalRuntimeBoundaries(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory(prefix='evlab-runtime-');self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name)
 def test_symlink_runtime_directory_refuses_without_following(self):
  (self.root/'.local').mkdir();outside=self.root/'outside';outside.mkdir();(self.root/'.local/runtime').symlink_to(outside,target_is_directory=True)
  with self.assertRaisesRegex(RuntimeError,'Runtime directory'):runtime.status(self.root)
  self.assertEqual(list(outside.iterdir()),[])
 def test_symlink_and_public_journal_refuse(self):
  directory=runtime.directory(self.root);outside=self.root/'outside.json';outside.write_text('{}');path=directory/'state.json';path.symlink_to(outside)
  with self.assertRaises(OSError):runtime.read(self.root)
  path.unlink();path.write_text('{}');path.chmod(0o644)
  with self.assertRaisesRegex(RuntimeError,'Unsafe runtime file'):runtime.read(self.root)
 def test_second_process_cannot_take_checkout_lock(self):
  code="import sys;from pathlib import Path;sys.path.insert(0,"+repr(str(ROOT/'scripts'))+");import local_runtime\nwith local_runtime.exclusive(Path("+repr(str(self.root))+")):pass\n"
  with runtime.exclusive(self.root):
   result=subprocess.run([sys.executable,'-c',code],capture_output=True,text=True,timeout=5)
   self.assertNotEqual(result.returncode,0);self.assertIn('active local coordinator',result.stderr)
  result=subprocess.run([sys.executable,'-c',code],capture_output=True,text=True,timeout=5);self.assertEqual(result.returncode,0,result.stderr)
 def test_real_unrelated_process_cannot_be_terminated_as_api(self):
  child=subprocess.Popen([sys.executable,'-c','import time;time.sleep(20)'],cwd=self.root)
  try:
   value=runtime.identity(child.pid);self.assertIsNotNone(value)
   with self.assertRaisesRegex(RuntimeError,'identity changed'):runtime.terminate(value,'api',self.root)
   self.assertIsNone(child.poll())
  finally:child.terminate();child.wait(timeout=5)
 def test_missing_journal_does_not_adopt_current_process(self):
  self.assertEqual(runtime.status(self.root)['state'],'not-recorded')
  with self.assertRaisesRegex(RuntimeError,'No managed runtime journal'):runtime.stop(self.root,True)

if __name__=='__main__':unittest.main()
