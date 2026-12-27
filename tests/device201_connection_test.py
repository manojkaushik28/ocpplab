"""Finite actual owned-loopback connection checks; volatile source ports, not native/SQL/IAM qualification."""
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Device201ConnectionTests(unittest.TestCase):
    def test_state_preserving_connection_and_unplug_source_authority(self):
        if not (ROOT / '.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Selected private artifacts unavailable; no download or substitute validator.')
        (ROOT / '.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-connection-', dir=ROOT / '.local') as directory:
            bundle = Path(directory) / 'connection.cjs'
            subprocess.run([
                str(ROOT / 'node_modules/.bin/esbuild'),
                str(ROOT / 'tests/fixtures/device201_connection/tests.ts'),
                '--bundle', '--platform=node', '--format=cjs', '--external:ws',
                '--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js',
                '--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js',
                '--outfile=' + str(bundle),
            ], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT,
                                    capture_output=True, text=True, timeout=75)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertRegex(result.stdout, r'(?m)^# tests 21$')
            self.assertRegex(result.stdout, r'(?m)^# pass 21$')
            self.assertRegex(result.stdout, r'(?m)^# fail 0$')
            self.assertRegex(result.stdout, r'(?m)^# skipped 0$')


if __name__ == '__main__':
    unittest.main(verbosity=2)
