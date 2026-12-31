"""Actual SDK measurement downloads and affected report/detail regressions."""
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


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class SDKMeasurementDownloads(unittest.TestCase):
    def test_controlled_downloads_packages_and_affected_regressions(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free, 1073741824)
        helper = ROOT / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec = importlib.util.spec_from_file_location('measurements_bounded', helper)
        bounded = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bounded)
        node = Path.home() / '.local/share/fnm/node-versions/v22.23.2/installation/bin/node'
        self.assertEqual(sha(node), NODE_SHA)
        output = ROOT / '.local/qualification' / ('dev078-measurement-download-' + uuid.uuid4().hex[:12])
        output.mkdir(parents=True)
        fixtures = ['sdk_measurement_download', 'sdk_report_download', 'sdk_typed_sessions']
        names = [
            'packages/clients/python/evcharginglab/__init__.py',
            'packages/clients/python/evcharginglab/operations.py',
            'packages/clients/typescript/src/index.ts',
            'packages/clients/typescript/src/operations.ts',
            'packages/clients/typescript/src/operation_limits.ts',
            str(helper.relative_to(ROOT)), str(Path(__file__).relative_to(ROOT)),
        ] + [str(path.relative_to(ROOT)) for fixture in fixtures
             for path in sorted((ROOT / 'tests/fixtures' / fixture).glob('*')) if path.is_file()]
        pins = {name: sha(ROOT / name) for name in names}
        env = {key: os.environ[key] for key in ['HOME', 'TMPDIR', 'LANG', 'LC_ALL'] if key in os.environ}
        env['PATH'] = '/usr/bin:/bin:/usr/sbin:/sbin'
        commands = [('strict', [str(node), 'node_modules/typescript/bin/tsc', '-p', 'tests/fixtures/sdk_measurement_download/tsconfig.json'])]
        for fixture in fixtures:
            directory = 'tests/fixtures/' + fixture
            commands += [
                (fixture + '-python', [sys.executable, '-I', '-B', directory + '/python_cases.py']),
                (fixture + '-build', [str(node), directory + '/build.mjs', str(output / (fixture + '.cjs'))]),
                (fixture + '-typescript', [str(node), '--test', str(output / (fixture + '.cjs'))]),
            ]
        commands.append(('package-emit', [str(node), 'node_modules/typescript/bin/tsc', '-p', 'packages/clients/typescript/tsconfig.json', '--outDir', str(output / 'typescript')]))
        stages = []
        started = time.monotonic()
        passed = False
        try:
            for name, command in commands:
                result = bounded.run(command, ROOT, env, 15)
                for stream in ['stdout', 'stderr']:
                    (output / (name + '.' + stream)).write_text(result.pop(stream))
                stages.append({'name': name, **result})
                self.assertEqual(result['returncode'], 0, 'MEASUREMENT_DOWNLOAD_STAGE_FAILED:' + name)
                self.assertTrue(result['ownedProcessGroupGone'])
            for fixture, python_count, typescript_count in [('sdk_measurement_download', 10, 12), ('sdk_report_download', 11, 10), ('sdk_typed_sessions', 12, 12)]:
                self.assertIn('Ran ' + str(python_count) + ' tests', (output / (fixture + '-python.stderr')).read_text())
                for label, count in [('tests', typescript_count), ('pass', typescript_count), ('fail', 0), ('skipped', 0)]:
                    self.assertRegex((output / (fixture + '-typescript.stdout')).read_text(), rf'(?m)^# {label} {count}$')
            # Exercise the public helper in isolated package artifacts, without
            # installing a package, probing credentials or opening a network.
            copy = output / 'python/evcharginglab'
            copy.mkdir(parents=True)
            for name in ['__init__.py', 'operations.py']:
                shutil.copyfile(ROOT / 'packages/clients/python/evcharginglab' / name, copy / name)
            (output / 'typescript/package.json').write_text('{"type":"module"}\n')
            python_import = "import importlib.util,sys;from pathlib import Path;p=Path(sys.argv[1]);s=importlib.util.spec_from_file_location('isolated_sdk',p/'__init__.py',submodule_search_locations=[str(p)]);m=importlib.util.module_from_spec(s);sys.modules[s.name]=m;s.loader.exec_module(m);assert hasattr(m.Client,'download_session_measurements');assert hasattr(m.SessionHistory,'download_measurements')"
            package_checks = [
                ('python-import', [sys.executable, '-I', '-B', '-c', python_import, str(copy)]),
                ('typescript-import', [str(node), '--input-type=module', '-e', "const m=await import(process.argv[1]);if(typeof m.Client.prototype.downloadSessionMeasurements!=='function')throw Error('PACKAGE_HELPER_REQUIRED')", (output / 'typescript/index.js').as_uri()]),
            ]
            for name, command in package_checks:
                result = bounded.run(command, ROOT, env, 15)
                for stream in ['stdout', 'stderr']:
                    (output / (name + '.' + stream)).write_text(result.pop(stream))
                stages.append({'name': name, **result})
                self.assertEqual(result['returncode'], 0, 'PACKAGE_IMPORT_FAILED')
                self.assertTrue(result['ownedProcessGroupGone'])
            passed = True
        finally:
            stable = all(sha(ROOT / name) == value for name, value in pins.items())
            report = {
                'format': 'dev078-measurement-download@1', 'passed': passed and stable,
                'seconds': round(time.monotonic() - started, 3), 'sourcePins': pins,
                'sourceUnchanged': stable, 'stages': stages,
                'tools': {'node': {'path': str(node), 'sha256': sha(node)},
                          'python': {'path': str(Path(sys.executable).resolve()), 'sha256': sha(Path(sys.executable).resolve())}},
                'classification': 'ActualSDKSessionExportAndReportDetailRegressions_ControlledTransport_NoNetworkOrCredentials',
                'notRun': ['ActualHTTPCurrentIAMOrEntitlement', 'InstalledWheelOrNpm', 'AllRuntimeOSCombinations'],
            }
            (output / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
            self.assertTrue(stable)


if __name__ == '__main__':
    unittest.main(verbosity=2)
