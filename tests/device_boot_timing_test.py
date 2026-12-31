"""Pure diagnostic-copy recovery and controlled original-method mechanics only."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import shutil
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[1]


class BootTimingTests(unittest.TestCase):
    def test_closed_observer_and_original_method_equivalence(self):
        helper = ROOT / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec = importlib.util.spec_from_file_location('boot_mechanics_bounds', helper)
        bounded = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bounded)
        node = shutil.which('node')
        self.assertIsNotNone(node)
        env = {k: os.environ[k] for k in ['HOME', 'LANG', 'LC_ALL', 'TMPDIR'] if k in os.environ}
        env['PATH'] = '/usr/bin:/bin:/usr/sbin:/sbin'
        base = ROOT / '.local'
        base.mkdir(exist_ok=True)
        out = base / ('device-boot-timing-' + uuid.uuid4().hex[:12])
        out.mkdir(mode=0o700)
        source = ROOT / 'apps/api/device201/runtime.ts'
        before = hashlib.sha256(source.read_bytes()).hexdigest()
        results = []
        passed = False
        commands = [
            ('build', [node, str(ROOT / 'tests/fixtures/device_boot_timing/build.mjs'), str(ROOT), str(out / 'tests.cjs')]),
            ('body', [node, '--test', str(out / 'tests.cjs')]),
            ('fixture-strict', [node, str(ROOT / 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
                                '--target', 'ES2022', '--module', 'ES2022', '--moduleResolution', 'Bundler', '--skipLibCheck',
                                str(ROOT / 'tests/fixtures/device_boot_timing/observer.ts'),
                                str(ROOT / 'tests/fixtures/device_boot_timing/tests.ts'),
                                str(ROOT / 'tests/fixtures/device_boot_timing/modules.d.ts')]),
        ]
        try:
            for name, command in commands:
                value = bounded.run(command, ROOT, env, 90)
                stdout, stderr = value.pop('stdout'), value.pop('stderr')
                (out / (name + '.stdout')).write_text(stdout)
                (out / (name + '.stderr')).write_text(stderr)
                value['name'] = name
                results.append(value)
                self.assertTrue(value['ownedProcessGroupGone'])
                self.assertEqual(value['returncode'], 0, 'CONTROLLED_' + name.upper() + '_FAILED; retained ' + str(out))
                self.assertEqual(value['stderrBytes'], 0)
                if name == 'body':
                    for key, count in [('tests', 17), ('pass', 17), ('fail', 0), ('skipped', 0)]:
                        self.assertRegex(stdout, rf'(?m)^# {key} {count}$')
            audit = json.loads((out / 'audit.json').read_text())
            self.assertTrue(audit['byteInverse'] and audit['bindingsEqual'] and audit['normalRuntimeUnchanged'])
            self.assertEqual(audit['original'], audit['observed'])
            self.assertEqual(audit['unicodeRecoveryCases'], 2)
            self.assertEqual(audit['negativeSelectors'], 4)
            passed = True
        finally:
            unchanged = hashlib.sha256(source.read_bytes()).hexdigest() == before
            report = {'status': 'Passed' if passed and len(results) == 3 and all(v['returncode'] == 0 and v['ownedProcessGroupGone'] for v in results) and unchanged else 'Failed',
                      'stages': results, 'originalRuntimeSha256': before, 'originalRuntimeUnchanged': unchanged,
                      'controlledCases': 17, 'normalObserverImported': False,
                      'native': 'NotRun', 'actualMain_SQL_Transport': 'NotRun', 'elapsed': 'Unavailable_NoClockAdded'}
            (out / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
            print('Controlled Boot diagnostic receipt: ' + str(out.relative_to(ROOT)) + '/report.json')
        self.assertTrue(unchanged)


if __name__ == '__main__':
    unittest.main(verbosity=2)
