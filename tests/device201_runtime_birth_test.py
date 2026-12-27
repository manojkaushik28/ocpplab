"""Finite Node owned-WebSocket birth scopes with volatile source ports; no retained SQL/IAM proof."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT = Path(__file__).resolve().parents[1]
class Device201RuntimeBirthTests(unittest.TestCase):
    def test_original_call_scope_birth_with_volatile_ports(self):
        if not (ROOT / '.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Selected private artifacts unavailable; no download or substitute validation.')
        (ROOT / '.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-runtime-birth-', dir=ROOT / '.local') as directory:
            bundle = Path(directory) / 'birth.cjs'
            subprocess.run([
                str(ROOT / 'node_modules/.bin/esbuild'),
                str(ROOT / 'tests/fixtures/device201_runtime_birth/tests.ts'),
                '--bundle', '--platform=node', '--format=cjs', '--external:ws',
                '--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js',
                '--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js',
                '--outfile=' + str(bundle),
            ], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT,
                                    capture_output=True, text=True, timeout=45)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            for label, count in [('tests',8),('pass',8),('fail',0),('skipped',0)]:
                self.assertRegex(result.stdout, rf'(?m)^# {label} {count}$')
if __name__ == '__main__': unittest.main(verbosity=2)
