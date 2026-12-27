"""Controlled original authority/tail/default-release checks; not native/IAM."""
from pathlib import Path
import os
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class DeviceAuthorityTests(unittest.TestCase):
    def run_group(self, entry, count):
        with tempfile.TemporaryDirectory(prefix='evlab-device201-authority-') as directory:
            bundle = Path(directory) / 'authority.cjs'
            subprocess.run([
                str(ROOT / 'node_modules/.bin/esbuild'),
                str(ROOT / 'tests/fixtures/device201_authority' / entry),
                '--bundle', '--platform=node', '--format=cjs',
                '--external:@evlab/ocpp201-private-validator',
                '--external:@evlab/ocpp201-private-build',
                '--outfile=' + str(bundle),
            ], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT,
                                    env=dict(os.environ, LAB_AUTH_MODE='development'),
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertRegex(result.stdout, rf'(?m)^# tests {count}$')
            self.assertRegex(result.stdout, rf'(?m)^# pass {count}$')
            self.assertRegex(result.stdout, r'(?m)^# fail 0$')

    def test_original_authority_and_account_policy(self):
        self.run_group('tests.ts', 38)

    def test_final_transaction_fence_and_freshness_tail(self):
        self.run_group('atomic_tests.ts', 14)

    def test_unreleased_capture_and_dispatch_fail_closed(self):
        self.run_group('capture_tests.ts', 4)


if __name__ == '__main__':
    unittest.main()
