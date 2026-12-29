"""Actual settings handlers under controlled HTTP, DOM and authority notifications."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import shutil
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / 'tests/fixtures/retention_recovery'


class RetentionSettings(unittest.TestCase):
    def test_recovery_controls(self):
        helper = ROOT / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec = importlib.util.spec_from_file_location('retention_bounds', helper)
        bounded = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bounded)
        node = shutil.which('node')
        self.assertIsNotNone(node)
        env = {k: os.environ[k] for k in ('HOME', 'TMPDIR', 'LANG') if k in os.environ}
        env['PATH'] = str(Path(node).parent) + ':/usr/bin:/bin'
        out = ROOT / '.local/qualification' / ('dev013-ui-' + uuid.uuid4().hex[:12])
        out.mkdir(mode=0o700, parents=True)
        target = out / 'controls.cjs'
        def sha(p):
            return hashlib.sha256(p.read_bytes()).hexdigest()
        inputs = [FIXTURE / 'tests.ts', FIXTURE / 'build.mjs', helper, ROOT / 'apps/console/operations.ts', helper.with_name('owned-group-v2.py'), Path(__file__)]
        pins = {str(p.relative_to(ROOT)): sha(p) for p in inputs}
        stages = []
        passed = False
        try:
            for name, args in [
                ('strict', [node, ROOT/'node_modules/typescript/bin/tsc', '--noEmit', '--strict',
                            '--target', 'ES2022', '--module', 'ES2022', '--moduleResolution', 'Bundler',
                            '--skipLibCheck', FIXTURE / 'tests.ts']),
                ('bundle', [node, FIXTURE / 'build.mjs', target]),
                ('controls', [node, '--test', target])
            ]:
                result = bounded.run(list(map(str, args)), ROOT, env, 15)
                for stream in ['stdout', 'stderr']:
                    (out / (name + '.' + stream)).write_text(result.pop(stream))
                stages.append({'name': name, **result})
                self.assertEqual(result['returncode'], 0, str(out))
                self.assertTrue(result['ownedProcessGroupGone'])
                self.assertEqual(result['stderrBytes'], 0, str(out))
                if name == 'bundle':
                    pins.update(json.loads((out / 'controls.cjs.review.json').read_text())['sourcePins'])
            output = (out / 'controls.stdout').read_text().splitlines()
            for expected in ['# tests 25', '# pass 25', '# fail 0', '# skipped 0']:
                self.assertIn(expected, output)
            passed = True
        finally:
            stable = all(sha(ROOT / p) == h for p, h in pins.items())
            (out / 'report.json').write_text(json.dumps({
                'format': 'dev013-retention-recovery-ui@1', 'passed': passed and stable,
                'sourcePins': pins, 'sourceUnchanged': stable, 'stages': stages,
                'classification': 'ActualSettingsHandlers_ControlledDOMAuthAndHTTP_NoServices',
                'notRun': ['Browser', 'NativeBackend', 'RealAccountAccess', 'FullAccessibility']
            }, indent=2) + '\n')
            self.assertTrue(stable)
            print('Settings proof:', out.relative_to(ROOT))


if __name__ == '__main__':
    unittest.main()
