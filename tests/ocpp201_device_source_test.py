"""Controlled safe-source invariants; not native/SQL/wire/IAM qualification."""
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class DeviceSourceTests(unittest.TestCase):
    def test_closed_private_source_and_safe_retained_projection_boundaries(self):
        with tempfile.TemporaryDirectory(prefix='evlab-device201-source-') as directory:
            bundle = Path(directory) / 'source.cjs'
            subprocess.run([
                str(ROOT / 'node_modules/.bin/esbuild'),
                str(ROOT / 'tests/fixtures/device201_source/tests.ts'),
                '--bundle', '--platform=node', '--format=cjs', '--outfile=' + str(bundle),
            ], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT,
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertRegex(result.stdout, r'(?m)^# tests 73$')
            self.assertRegex(result.stdout, r'(?m)^# pass 73$')
            self.assertRegex(result.stdout, r'(?m)^# fail 0$')


if __name__ == '__main__':
    unittest.main()
