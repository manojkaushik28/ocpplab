"""Exercise managed skill lifecycle and preservation of user files in the native CLI."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
class SkillGeneration(unittest.TestCase):
 def call(self,path,*flags):
  return subprocess.run([str(ROOT/'.local/native/lab'),'generate-skills','--out',str(path),*flags],cwd=ROOT,capture_output=True,text=True,timeout=10)
 def test_managed_lifecycle_and_unrelated_files(self):
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp).resolve()/'pack'
   self.assertEqual(self.call(root,'--dry-run').returncode,0);self.assertFalse(root.exists())
   result=self.call(root);self.assertEqual(result.returncode,0,result.stderr)
   self.assertTrue((root/'drive-test/SKILL.md').exists())
   (root/'personal-notes.txt').write_text('Keep this user file.')
   self.assertEqual(self.call(root).returncode,2)
   self.assertEqual(self.call(root,'--update').returncode,0)
   skill=root/'drive-test/SKILL.md';original=skill.read_text();skill.write_text(original+'\nUser edits.\n')
   self.assertEqual(self.call(root,'--update').returncode,2)
   self.assertEqual(self.call(root,'--remove').returncode,2)
   skill.write_text(original)
   self.assertEqual(self.call(root,'--remove').returncode,0)
   self.assertEqual((root/'personal-notes.txt').read_text(),'Keep this user file.')
   self.assertFalse((root/'evlab-skill-manifest.json').exists())
 def test_unowned_file_is_preserved(self):
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp).resolve();(root/'drive-test').mkdir();file=root/'drive-test/SKILL.md';file.write_text('Unrelated file')
   self.assertEqual(self.call(root).returncode,2);self.assertEqual(file.read_text(),'Unrelated file')
 def test_symlink_destination_is_rejected(self):
  with tempfile.TemporaryDirectory() as temp:
   root=Path(temp).resolve();(root/'actual').mkdir();(root/'linked').symlink_to(root/'actual',target_is_directory=True)
   self.assertEqual(self.call(root/'linked').returncode,2);self.assertEqual(list((root/'actual').iterdir()),[])
if __name__=='__main__':unittest.main()
