"""Executable retained station investigation examples through actual SDKs, controlled HTTP only."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import shutil
import sys
import time
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[1]
NODE_SHA = '18e387c90ab8a8400183e8bdd396376e1e875b91b4c874b894dcade7b35bf572'


def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()


class StationInvestigationExamples(unittest.TestCase):
    def test_read_only_source_separated_investigation(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free, 1073741824)
        helper = ROOT / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec = importlib.util.spec_from_file_location('investigation_examples_bounded', helper)
        bounded = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bounded)
        node = Path.home() / '.local/share/fnm/node-versions/v22.23.2/installation/bin/node'
        self.assertEqual(sha(node), NODE_SHA)
        out = ROOT / '.local/qualification' / ('dev051-sdk-examples-' + uuid.uuid4().hex[:12])
        out.mkdir(parents=True)
        names = [
            'packages/clients/examples/station_investigation.py', 'packages/clients/examples/station_investigation.ts',
            'packages/clients/python/evcharginglab/__init__.py', 'packages/clients/python/evcharginglab/operations.py',
            'packages/clients/typescript/src/index.ts', 'packages/clients/typescript/src/operations.ts',
            'packages/clients/typescript/src/operation_limits.ts', 'packages/contracts/model_catalog.ts', 'packages/contracts/fleet_inventory.ts',
            'packages/contracts/local.ts', 'tsconfig.json',
            'docs/quickstarts/station-investigation.md', 'docs/quickstarts/local-sdk.md',
            str(helper.relative_to(ROOT)), str(Path(__file__).relative_to(ROOT)),
        ] + [str(p.relative_to(ROOT)) for p in sorted((ROOT / 'tests/fixtures/station_investigation_examples').glob('*')) if p.is_file()]
        library = (ROOT / 'node_modules/jsonschema').resolve()
        names += [os.path.relpath(library / name, ROOT) for name in ['package.json', 'lib/index.d.ts', 'lib/index.js', 'lib/validator.js', 'lib/attribute.js', 'lib/helpers.js', 'lib/scan.js']]
        pins = {name: sha(ROOT / name) for name in names}
        env = {key: os.environ[key] for key in ['HOME', 'TMPDIR', 'LANG', 'LC_ALL'] if key in os.environ}
        env['PATH'] = str(node.parent) + ':/usr/bin:/bin:/usr/sbin:/sbin'
        env['EVLAB_INVESTIGATION_VECTORS_OUT'] = str(out / 'source-vectors.json')
        commands = [
            ('strict', [str(node), 'node_modules/typescript/bin/tsc', '-p', 'tests/fixtures/station_investigation_examples/tsconfig.json']),
            ('build', [str(node), 'tests/fixtures/station_investigation_examples/build.mjs', str(out / 'tests.cjs')]),
            ('typescript-controls', [str(node), '--test', str(out / 'tests.cjs')]),
            ('python-controls', [sys.executable, '-I', '-B', 'tests/fixtures/station_investigation_examples/python_cases.py', str(out / 'source-vectors.json')]),
        ]
        stages, passed, start = [], False, time.monotonic()
        try:
            for name, command in commands:
                self.assertGreaterEqual(shutil.disk_usage(ROOT).free, 1073741824)
                result = bounded.run(command, ROOT, env, 15)
                for stream in ['stdout', 'stderr']:
                    (out / (name + '.' + stream)).write_text(result.pop(stream))
                stages.append({'name': name, **result})
                self.assertEqual(result['returncode'], 0, 'INVESTIGATION_EXAMPLE_STAGE_FAILED:' + name)
                self.assertTrue(result['ownedProcessGroupGone'])
            self.assertIn('Ran 13 tests', (out / 'python-controls.stderr').read_text())
            for label, count in [('tests', 13), ('pass', 13), ('fail', 0), ('skipped', 0)]:
                self.assertRegex((out / 'typescript-controls.stdout').read_text(), rf'(?m)^# {label} {count}$')
            passed = True
        finally:
            stable = all(sha(ROOT / name) == value for name, value in pins.items())
            report = {'format': 'dev051-sdk-examples@1', 'passed': passed and stable,
                      'seconds': round(time.monotonic() - start, 3),
                      'classification': 'ActualSDKAndCheckedInExamples_ReleasedResponseSchemaAndLocalContracts_ControlledHTTP_NoServer',
                      'sourcePins': pins, 'sourceUnchanged': stable, 'stages': stages,
                      'tools': {'node': {'path': str(node), 'sha256': sha(node)},
                                'python': {'path': str(Path(sys.executable).resolve()), 'sha256': sha(Path(sys.executable).resolve())}},
                      'notRun': ['CurrentIAMAndDatabaseRetentionReadiness', 'PostgreSQLPersistenceOrDispatch',
                                 'NativeBrowserOrInstalledPackages', 'ActualSocketReadinessPhysicalTelemetryAndDeviceCommands']}
            (out / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
            self.assertTrue(stable)


if __name__ == '__main__': unittest.main(verbosity=2)
