"""Finite Node owned-loopback runtime with volatile async adapters; not retained/IAM qualification."""
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Device201RuntimeTests(unittest.TestCase):
    def test_async_owned_runtime_with_explicit_volatile_ports(self):
        if not (ROOT / '.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Selected private artifacts unavailable; no download or substitute validation.')
        (ROOT / '.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-runtime-', dir=ROOT / '.local') as directory:
            bundle = Path(directory) / 'runtime.cjs'
            subprocess.run([
                str(ROOT / 'node_modules/.bin/esbuild'),
                str(ROOT / 'tests/fixtures/device201_runtime/tests.ts'),
                '--bundle', '--platform=node', '--format=cjs', '--external:ws',
                '--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js',
                '--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js',
                '--outfile=' + str(bundle),
            ], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT,
                                    capture_output=True, text=True, timeout=40)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertRegex(result.stdout, r'(?m)^# tests 34$')
            self.assertRegex(result.stdout, r'(?m)^# pass 34$')
            self.assertRegex(result.stdout, r'(?m)^# fail 0$')
            self.assertRegex(result.stdout, r'(?m)^# skipped 0$')


if __name__ == '__main__':
    unittest.main(verbosity=2)
