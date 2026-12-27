"""Failure-boundary tests for local artifacts and service namespace ownership."""
import contextlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_artifacts import artifact_lock, recover_site, seal_site, verify_native, verify_site, sha
import identity
from local_config import port, identity_project


class LocalTooling(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='evlab-tooling-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def site(self, directory):
        directory.mkdir(parents=True)
        (directory / 'assets').mkdir()
        (directory / 'assets/site.css').write_text('body { color: green }')
        for name in ('routes.json', 'private-routes.json'):
            (directory / name).write_text('{}')
        seal_site(directory)

    def test_missing_changed_and_extra_browser_files_are_rejected(self):
        site = self.root / 'dist'
        self.site(site)
        verify_site(site)
        asset = site / 'assets/site.css'
        asset.write_text('tampered')
        with self.assertRaisesRegex(RuntimeError, 'npm run build'):
            verify_site(site)
        asset.write_text('body { color: green }')
        (site / 'stale.js').write_text('old code')
        with self.assertRaises(RuntimeError):
            verify_site(site)
        (site / 'stale.js').unlink()
        (site / 'assets/site-manifest.json').write_text('{}')
        with self.assertRaises(RuntimeError):
            verify_site(site)
        (site / 'assets/site-manifest.json').unlink()
        asset.unlink()
        with self.assertRaises(RuntimeError):
            verify_site(site)

    def test_interrupted_publication_restores_verified_previous_site(self):
        previous = self.root / '.local/site-previous'
        self.site(previous)
        self.assertTrue(recover_site(self.root))
        verify_site(self.root / 'dist')
        self.assertFalse(recover_site(self.root))

    def test_corrupt_previous_site_is_not_published(self):
        previous = self.root / '.local/site-previous'
        self.site(previous)
        (previous / 'assets/site.css').write_text('bad')
        with self.assertRaises(RuntimeError):
            recover_site(self.root)
        self.assertFalse((self.root / 'dist').exists())

    def test_interrupted_native_metadata_pair_is_rejected(self):
        binary = self.root / 'control-api'
        binary.write_bytes(b'original');binary.chmod(0o700)
        binary.with_suffix('.build.json').write_text(json.dumps({'binary_sha256':sha(binary)}))
        verify_native(binary)
        binary.write_bytes(b'new generation before manifest commit')
        with self.assertRaisesRegex(RuntimeError, 'api:build'):
            verify_native(binary)

    def test_second_publisher_waits_for_the_owned_build_lock(self):
        marker=self.root/'publisher-entered'
        code="import pathlib,sys\nsys.path.insert(0,"+repr(str(ROOT/'scripts'))+")\nfrom build_artifacts import artifact_lock\nwith artifact_lock(pathlib.Path("+repr(str(self.root))+"),'web-build'):\n pathlib.Path("+repr(str(marker))+").touch()\n"
        process=None
        try:
            with artifact_lock(self.root,'web-build'):
                process=subprocess.Popen([sys.executable,'-c',code])
                time.sleep(.2)
                self.assertFalse(marker.exists())
            self.assertEqual(process.wait(timeout=5),0)
            self.assertTrue(marker.exists())
        finally:
            if process and process.poll() is None:process.terminate();process.wait(timeout=5)

    def test_foreign_identity_compose_project_is_refused_before_settings(self):
        with patch.object(identity.subprocess, 'run', return_value=subprocess.CompletedProcess([],0,'foreign-id\n','')), \
             patch.object(identity.subprocess, 'check_output', return_value=json.dumps({'com.docker.compose.project.config_files':'/another/checkout/compose.yaml'})), \
             patch.object(identity, 'settings') as settings:
            with self.assertRaisesRegex(RuntimeError, 'another checkout'):
                identity.compose(['stop'])
            settings.assert_not_called()

    def test_owned_identity_project_is_recognized(self):
        with patch.object(identity.subprocess, 'run', return_value=subprocess.CompletedProcess([],0,'owned\n','')), \
             patch.object(identity.subprocess, 'check_output', return_value=json.dumps({'com.docker.compose.project.config_files':str(ROOT/'infra/identity/compose.yaml')})):
            self.assertEqual(identity.assert_project_owner(), ['owned'])

    def test_invalid_service_configuration_is_refused(self):
        for value in ('0', '543', '65536', '-1', 'remote:55439', ''):
            with self.subTest(value=value), patch.dict(os.environ, LAB_DB_PORT=value):
                with self.assertRaises(RuntimeError):port('LAB_DB_PORT',55439)
        with patch.dict(os.environ, LAB_IDENTITY_PROJECT='somebody-elses-service'):
            with self.assertRaises(RuntimeError):identity_project()

    def test_before_install_doctor_does_not_inspect_packages_or_start_services(self):
        import doctor
        with patch.object(doctor, 'command_version', side_effect=lambda command:'v20.19.0' if command[0]=='node' else '10.8.2'), \
             patch.object(doctor.platform, 'system', return_value='Darwin'), \
             patch.object(doctor.platform, 'machine', return_value='arm64'), \
             patch.object(doctor.platform, 'platform', return_value='Test macOS ARM64'), \
             patch.object(doctor.subprocess, 'Popen') as spawn:
            result=doctor.inspect('preview', before_install=True)
            self.assertTrue(result['passed'])
            self.assertEqual({c['name'] for c in result['checks']},{'supported-host','node','npm'})
            spawn.assert_not_called()


if __name__ == '__main__':
    unittest.main()
