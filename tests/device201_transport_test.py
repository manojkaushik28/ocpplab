"""Actual loopback Node faults; controlled handlers/authority and volatile receipts."""
from pathlib import Path
import importlib.util
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from standards_guard import assert_no_normative_assets


class Device201TransportTests(unittest.TestCase):
    def test_genuine_ws_send_ambiguity_late_capture_and_cleanup(self):
        if not (ROOT / '.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Actual selected private artifacts unavailable; no download or stub validation.')
        (ROOT / '.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-send-test-', dir=ROOT / '.local') as directory:
            bundle = Path(directory) / 'fixture.cjs'
            subprocess.run([
                str(ROOT / 'node_modules/.bin/esbuild'),
                str(ROOT / 'tests/fixtures/device201_transport/tests.ts'),
                '--bundle', '--platform=node', '--format=cjs', '--external:ws',
                '--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js',
                '--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js',
                '--outfile=' + str(bundle),
            ], cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT,
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertRegex(result.stdout, r'(?m)^# tests 26$')
            self.assertRegex(result.stdout, r'(?m)^# pass 26$')
            self.assertRegex(result.stdout, r'(?m)^# fail 0$')

    def test_component_import_closure_is_separate_from_active_api_and_browser(self):
        private = {str((ROOT / 'apps/api/device201' / name).resolve()) for name in
                   ['profile.ts', 'transport-types.ts', 'transport.ts', 'owned-pair.ts']}
        import_re = re.compile(r'(?:from\s*|import\s*\(\s*|import\s*)[\'\"](\.{1,2}/[^\'\"]+)[\'\"]')
        def closure(entries):
            seen = set()
            pending = list(entries)
            while pending:
                path = pending.pop().resolve()
                if path in seen or not path.is_file():
                    continue
                seen.add(path)
                for name in import_re.findall(path.read_text()):
                    candidate = path.parent / name
                    variants = [candidate, candidate.with_suffix('.ts'), candidate / 'index.ts']
                    for target in variants:
                        if target.is_file() and target.suffix == '.ts':
                            pending.append(target)
                            break
            return {str(p) for p in seen}
        self.assertFalse(private & closure([ROOT / 'apps/api/main.ts']))
        browser = list((ROOT / 'apps/console').glob('*.ts')) + list((ROOT / 'apps/website/src').glob('*.ts'))
        self.assertFalse(private & closure(browser))
        for name in ['profile.ts', 'transport-types.ts', 'transport.ts', 'owned-pair.ts']:
            self.assertNotIn('.local/', (ROOT / 'apps/api/device201' / name).read_text())

    def test_existing_public_assets_exclude_api_and_normative_code(self):
        if not (ROOT / 'dist/assets').is_dir():
            self.skipTest('No existing site asset tree; no site is built by this test.')
        self.assertFalse((ROOT / 'dist/assets/apps/api').exists())
        self.assertGreater(assert_no_normative_assets(ROOT / 'dist'), 0)


if __name__ == '__main__':
    unittest.main(verbosity=2)
