"""Controlled published MCP result paging and actual CLI envelope preparation."""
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


class QuickstartPaging(unittest.TestCase):
    def test_controlled_paging_and_current_cli_envelopes(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free, 1073741824)
        helper = ROOT / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec = importlib.util.spec_from_file_location('quickstart_bounded', helper)
        bounded = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bounded)
        node = Path.home() / '.local/share/fnm/node-versions/v22.23.2/installation/bin/node'
        self.assertEqual(sha(node), NODE_SHA)
        names = [
            'packages/clients/examples/mcp_readonly.py', 'apps/cli/call.ts',
            'apps/cli/input.ts', 'packages/contracts/catalog.ts',
            'packages/contracts/operation_limits.ts', 'tests/mcp_discovery_example_test.py',
            'docs/quickstarts/local-cli.md', 'docs/quickstarts/local-mcp.md',
            str(helper.relative_to(ROOT)), str(Path(__file__).relative_to(ROOT)),
        ] + [str(path.relative_to(ROOT)) for path in sorted((ROOT / 'tests/fixtures/quickstart_paging').iterdir()) if path.is_file()]
        pins = {name: sha(ROOT / name) for name in names}
        output = ROOT / '.local/qualification' / ('dev081-quickstart-paging-' + uuid.uuid4().hex[:12])
        output.mkdir(parents=True)
        env = {key: os.environ[key] for key in ['HOME', 'TMPDIR', 'LANG', 'LC_ALL'] if key in os.environ}
        env['PATH'] = '/usr/bin:/bin:/usr/sbin:/sbin'
        commands = [
            ('strict', [str(node), 'node_modules/typescript/bin/tsc', '-p', 'tests/fixtures/quickstart_paging/tsconfig.json']),
            ('build', [str(node), 'tests/fixtures/quickstart_paging/build.mjs', str(output / 'cli.cjs')]),
            ('cli-controls', [str(node), str(output / 'cli.cjs'), str(output)]),
            ('mcp-controls', [sys.executable, '-I', '-B', 'tests/fixtures/quickstart_paging/mcp_cases.py']),
            ('existing-discovery', [sys.executable, '-I', '-B', 'tests/mcp_discovery_example_test.py']),
        ]
        stages = []
        passed = False
        started = time.monotonic()
        try:
            for name, command in commands:
                result = bounded.run(command, ROOT, env, 15)
                for stream in ['stdout', 'stderr']:
                    (output / (name + '.' + stream)).write_text(result.pop(stream))
                stages.append({'name': name, **result})
                self.assertEqual(result['returncode'], 0, 'QUICKSTART_STAGE_FAILED:' + name)
                self.assertTrue(result['ownedProcessGroupGone'])
            for label, count in [('tests', 3), ('pass', 3), ('fail', 0), ('skipped', 0)]:
                self.assertRegex((output / 'cli-controls.stdout').read_text(), rf'(?m)^# {label} {count}$')
            self.assertIn('Ran 9 tests', (output / 'mcp-controls.stderr').read_text())
            self.assertIn('Ran 5 tests', (output / 'existing-discovery.stderr').read_text())
            passed = True
        finally:
            stable = all(sha(ROOT / name) == value for name, value in pins.items())
            report = {
                'format': 'dev081-quickstart-paging@1', 'passed': passed and stable,
                'seconds': round(time.monotonic() - started, 3), 'sourcePins': pins,
                'sourceUnchanged': stable, 'stages': stages,
                'tools': {'node': {'path': str(node), 'sha256': sha(node)},
                          'python': {'path': str(Path(sys.executable).resolve()), 'sha256': sha(Path(sys.executable).resolve())}},
                'classification': 'ActualMCPExampleRPC_ControlledHTTP_ActualCLIPrepareCallAndCatalog_NoNetwork',
                'notRun': ['NativeCLIExecution', 'CurrentIAM', 'InstalledPackageOrOSMatrix', 'LiveMCPServer'],
            }
            (output / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
            self.assertTrue(stable)


if __name__ == '__main__':
    unittest.main(verbosity=2)
