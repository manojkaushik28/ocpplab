"""Controlled independent device actors; not native/wire/durable qualification."""
from pathlib import Path
import re
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class DeviceCoreTests(unittest.TestCase):
    def test_independent_device_model_controller_and_concurrency_boundaries(self):
        with tempfile.TemporaryDirectory(prefix='evlab-device201-core-') as directory:
            bundle = Path(directory) / 'device-core.cjs'
            subprocess.run([
                str(ROOT / 'node_modules/.bin/esbuild'),
                str(ROOT / 'tests/fixtures/device201/tests.ts'),
                '--bundle', '--platform=node', '--format=cjs', '--outfile=' + str(bundle),
            ], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT,
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertRegex(result.stdout, r'(?m)^# tests 67$')
            self.assertRegex(result.stdout, r'(?m)^# pass 67$')
            self.assertRegex(result.stdout, r'(?m)^# fail 0$')


if __name__ == '__main__':
    unittest.main()
