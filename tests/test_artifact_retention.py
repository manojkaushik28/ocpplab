"""Private local-tool artifacts; temporary files belong exclusively to each test."""
import json
from pathlib import Path
import os
import sys
import tempfile
import unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import artifact_retention as artifacts

class ArtifactRetention(unittest.TestCase):
    def setUp(self):
        self.temporary=tempfile.TemporaryDirectory(prefix='evlab-owned-rollback-');self.addCleanup(self.temporary.cleanup)
        self.root=Path(self.temporary.name);self.directory=self.root/'.local/rollback';self.directory.mkdir(parents=True,mode=0o700)
        self.path=self.directory/('before-026-'+'a'*32+'.dump');self.path.write_bytes(b'Owned private rollback fixture');self.path.chmod(0o600)
        self.now=2_000_000_000
    def register(self,deadline=None):return artifacts.register(self.path,'ev_charging_lab',deadline or self.now+100,self.root,self.now)
    def test_private_registration_and_exact_expiry(self):
        manifest=self.register();self.assertEqual(manifest.stat().st_mode & 0o777,0o600)
        self.assertEqual(artifacts.sweep(self.root,self.now+99)['removed'],0);self.assertTrue(self.path.exists())
        self.assertEqual(artifacts.restore_source(manifest,self.root,self.now+99),self.path)
        with self.assertRaises(RuntimeError):artifacts.restore_source(manifest,self.root,self.now+100)
        self.assertEqual(artifacts.sweep(self.root,self.now+100)['removed'],1);self.assertFalse(self.path.exists())
        self.assertEqual(json.loads(manifest.read_text())['state'],'purged')
        self.assertEqual(artifacts.sweep(self.root,self.now+101)['removed'],0)
    def test_deadline_never_extends_seven_days(self):
        manifest=self.register(self.now+30*artifacts.DAY)
        self.assertEqual(json.loads(manifest.read_text())['expiresAt'],self.now+7*artifacts.DAY)
    def test_interruption_after_unlink_recovers_same_tombstone(self):
        manifest=self.register()
        with patch.object(artifacts,'write_manifest',side_effect=OSError('Owned interruption')):
            with self.assertRaises(OSError):artifacts.sweep(self.root,self.now+100)
        self.assertFalse(self.path.exists());self.assertEqual(json.loads(manifest.read_text())['state'],'retained')
        self.assertEqual(artifacts.sweep(self.root,self.now+101)['recovered'],1)
        self.assertEqual(json.loads(manifest.read_text())['state'],'purged')
    def test_symlink_and_changed_content_are_never_deleted(self):
        self.register();other=self.directory/'owned-target.txt';other.write_text('Owned untouched data');other.chmod(0o600)
        self.path.unlink();self.path.symlink_to(other)
        with self.assertRaises(OSError):artifacts.sweep(self.root,self.now+100)
        self.assertEqual(other.read_text(),'Owned untouched data');self.path.unlink();self.path.write_text('Changed private data');self.path.chmod(0o600)
        with self.assertRaises(RuntimeError):artifacts.sweep(self.root,self.now+100)
        self.assertTrue(self.path.exists())
    def test_unmanaged_files_and_unsafe_directory_are_preserved(self):
        self.assertEqual(artifacts.sweep(self.root,self.now)['unmanaged'],1);self.assertTrue(self.path.exists())
        self.directory.chmod(0o755)
        with self.assertRaises(RuntimeError):artifacts.sweep(self.root,self.now+1000)
        self.assertTrue(self.path.exists())
    def test_invalid_manifest_cannot_escape_directory(self):
        manifest=self.register();value=json.loads(manifest.read_text());value['file']='../../outside.dump';manifest.write_text(json.dumps(value))
        with self.assertRaises(RuntimeError):artifacts.sweep(self.root,self.now+100)
        self.assertTrue(self.path.exists())
    def test_tombstones_expire_after_ninety_days_and_block_resurrection(self):
        manifest=self.register();artifacts.sweep(self.root,self.now+100)
        self.path.write_bytes(b'Reappeared private artifact');self.path.chmod(0o600)
        with self.assertRaises(RuntimeError):artifacts.sweep(self.root,self.now+101)
        self.path.unlink();self.assertEqual(artifacts.sweep(self.root,self.now+100+90*artifacts.DAY)['tombstonesRemoved'],1)
        self.assertFalse(manifest.exists())
    def test_interrupted_dump_creation_is_journaled_before_private_bytes(self):
        self.path.unlink()
        with artifacts.lock(self.root):
            artifacts.begin(self.path,'ev_charging_lab',self.now+100,self.root,self.now)
            self.path.write_bytes(b'Incomplete owned private dump');self.path.chmod(0o600)
        self.assertEqual(artifacts.sweep(self.root,self.now+1)['removed'],1)
        self.assertEqual(json.loads(self.path.with_suffix('.json').read_text())['state'],'purged')
    def test_bounded_cursor_reaches_expired_artifacts_after_a_full_live_batch(self):
        self.path.unlink()
        for i in range(101):
            path=self.directory/('before-026-'+f'{i:032x}'+'.dump');path.write_bytes(b'Owned backup batch');path.chmod(0o600)
            artifacts.register(path,'ev_charging_lab',self.now+(1 if i==100 else 1000),self.root,self.now)
        self.assertEqual(artifacts.sweep(self.root,self.now+2)['removed'],0)
        self.assertEqual(artifacts.sweep(self.root,self.now+2)['removed'],1)

if __name__=='__main__':unittest.main(verbosity=2)
