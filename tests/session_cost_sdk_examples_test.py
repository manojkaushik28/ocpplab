"""Executable coherent evidence inspection examples through actual SDKs, controlled HTTP only."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import re
import shutil
import sys
import time
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[1]
NODE_SHA = '18e387c90ab8a8400183e8bdd396376e1e875b91b4c874b894dcade7b35bf572'


def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()


class SessionCostSdkExamples(unittest.TestCase):
    def test_original_retained_session_cost_reads(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free, 1073741824)
        helper = ROOT / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec = importlib.util.spec_from_file_location('cost_read_examples_bounded', helper)
        bounded = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bounded)
        node = Path.home() / '.local/share/fnm/node-versions/v22.23.2/installation/bin/node'
        self.assertEqual(sha(node), NODE_SHA)
        out = ROOT / '.local/qualification' / ('dev053-cost-reads-sdk-examples-' + uuid.uuid4().hex[:12])
        out.mkdir(parents=True)
        names = [
            'packages/clients/examples/session_costs.py', 'packages/clients/examples/session_costs.ts',
            'packages/clients/python/evcharginglab/__init__.py', 'packages/clients/python/evcharginglab/operations.py',
            'packages/clients/typescript/src/index.ts', 'packages/clients/typescript/src/operations.ts',
            'packages/clients/typescript/src/operation_limits.ts',
            'tsconfig.json', 'apps/api/test_session_cost.ts', 'apps/api/test_cost_basis.ts', 'packages/contracts/test_price_schemas.ts',
            'packages/clients/examples/test_tariffs.py', 'packages/clients/examples/test_tariffs.ts',
            *['packages/contracts/' + name + '.ts' for name in ['test_tariffs', 'test_tariff_math', 'local']],
            'docs/quickstarts/session-cost-reads.md', 'docs/quickstarts/local-sdk.md',
            str(helper.relative_to(ROOT)), str(Path(__file__).relative_to(ROOT)),
        ] + [str(p.relative_to(ROOT)) for p in sorted((ROOT / 'tests/fixtures/session_cost_sdk_examples').glob('*')) if p.is_file()]
        library = (ROOT / 'node_modules/jsonschema').resolve()
        names += [os.path.relpath(library / name, ROOT) for name in ['package.json', 'lib/index.d.ts', 'lib/index.js', 'lib/validator.js', 'lib/attribute.js', 'lib/helpers.js', 'lib/scan.js']]
        pins = {name: sha(ROOT / name) for name in names}
        env = {key: os.environ[key] for key in ['HOME', 'TMPDIR', 'LANG', 'LC_ALL'] if key in os.environ}
        env['PATH'] = str(node.parent) + ':/usr/bin:/bin:/usr/sbin:/sbin'
        env['EVLAB_COST_READ_VECTORS_OUT'] = str(out / 'source-vectors.json')
        commands = [
            ('strict', [str(node), 'node_modules/typescript/bin/tsc', '-p', 'tests/fixtures/session_cost_sdk_examples/tsconfig.json']),
            ('build', [str(node), 'tests/fixtures/session_cost_sdk_examples/build.mjs', str(out / 'tests.cjs')]),
            ('typescript-controls', [str(node), '--test', str(out / 'tests.cjs')]),
            ('python-controls', [sys.executable, '-I', '-B', 'tests/fixtures/session_cost_sdk_examples/python_cases.py', str(out / 'source-vectors.json')]),
        ]
        stages, passed, start = [], False, time.monotonic()
        try:
            for name, command in commands:
                self.assertGreaterEqual(shutil.disk_usage(ROOT).free, 1073741824)
                result = bounded.run(command, ROOT, env, 15)
                for stream in ['stdout', 'stderr']:
                    (out / (name + '.' + stream)).write_text(result.pop(stream))
                stages.append({'name': name, **result})
                self.assertEqual(result['returncode'], 0, 'COST_READ_EXAMPLE_STAGE_FAILED:' + name)
                self.assertTrue(result['ownedProcessGroupGone'])
            self.assertIn('Ran 12 tests', (out / 'python-controls.stderr').read_text())
            for label, count in [('tests', 12), ('pass', 12), ('fail', 0), ('skipped', 0)]:
                self.assertRegex((out / 'typescript-controls.stdout').read_text(), rf'(?m)^# {label} {count}$')
            guide = ROOT / 'docs/quickstarts/session-cost-reads.md'
            for target in re.findall(r'\[[^\]]+\]\(([^)]+)\)', guide.read_text()):
                self.assertTrue((guide.parent / target).resolve().is_file(), 'LOCAL_GUIDE_LINK_REQUIRED')
            self.assertIn('(session-cost-reads.md)', (ROOT / 'docs/quickstarts/local-sdk.md').read_text())
            passed = True
        finally:
            stable = all(sha(ROOT / name) == value for name, value in pins.items())
            report = {'format': 'dev053-cost-reads-sdk-examples@1', 'passed': passed and stable,
                      'seconds': round(time.monotonic() - start, 3),
                      'classification': 'ActualSDKAndCheckedInExamples_ReleasedResponseSchemaAndLocalContracts_ControlledHTTP_NoServer',
                      'sourcePins': pins, 'sourceUnchanged': stable, 'stages': stages,
                      'tools': {'node': {'path': str(node), 'sha256': sha(node)},
                                'python': {'path': str(Path(sys.executable).resolve()), 'sha256': sha(Path(sys.executable).resolve())}},
                      'notRun': ['CurrentIAMAndSQLRetainedSealsExpiryImmutability', 'PostgreSQLPersistenceOrDispatch',
                                 'NativeBrowserOrInstalledPackages', 'CapturedSourceEligibilityPreviewCreateExportProviderAndBilling']}
            (out / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
            self.assertTrue(stable)


if __name__ == '__main__': unittest.main(verbosity=2)
