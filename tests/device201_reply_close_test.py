"""Real loopback WS and selected validators; receipt/current-policy ports are volatile."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT = Path(__file__).resolve().parents[1]
class Device201ReplyCloseTests(unittest.TestCase):
    def test_existing_reply_capture_during_graceful_close_and_original_deadline(self):
        if not (ROOT / '.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Selected private original validator artifacts unavailable; no substitute.')
        with tempfile.TemporaryDirectory(prefix='device201-reply-close-', dir=ROOT / '.local') as directory:
            bundle = Path(directory) / 'fixture.cjs'
            subprocess.run([str(ROOT / 'node_modules/.bin/esbuild'), str(ROOT / 'tests/fixtures/device201_transport_reply_close/tests.ts'), '--bundle', '--platform=node', '--format=cjs', '--external:ws', '--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js', '--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js', '--outfile=' + str(bundle)], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT, capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            for line in ['# tests 17', '# pass 17', '# fail 0']:
                self.assertIn(line, result.stdout.splitlines())
if __name__ == '__main__': unittest.main(verbosity=2)
