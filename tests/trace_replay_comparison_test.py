"""Closed local comparison and controlled workspace checks with transport tripwires."""
from pathlib import Path
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class TraceReplayComparison(unittest.TestCase):
    def test_offline_folds_and_guarded_saved_export(self):
        node = shutil.which('node')
        self.assertIsNotNone(node)
        entry = 'tests/fixtures/trace_replay_comparison/checks.ts'
        tripwire = 'tests/fixtures/offline_trace/no_transport.cjs'
        expected = {entry, 'tests/fixtures/ocpp201_device_journal_ui/dom.ts'}
        expected.update('apps/console/' + name + '.ts' for name in (
            'offline_trace_workspace', 'offline_trace_client', 'offline_trace_expiry',
            'offline_trace', 'trace_payload_create', 'trace_payload_client', 'trace_payload_details'))
        expected.update('packages/contracts/' + name + '.ts' for name in (
            'imported_trace', 'trace_import_records', 'trace_payload_projection',
            'trace_payload_records', 'trace_replay_comparison'))
        expected.add('packages/ui/trace_payload_validation.ts')
        def pins():
            return {name: hashlib.sha256((ROOT / name).read_bytes()).hexdigest()
                    for name in sorted(expected | {tripwire})}
        before = pins()
        env = {name: os.environ[name] for name in ('HOME', 'LANG', 'TMPDIR') if name in os.environ}
        env['PATH'] = str(Path(node).parent) + ':/usr/bin:/bin'
        def run(args):
            result = subprocess.run([node, *args], cwd=ROOT, env=env, timeout=30,
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertEqual(result.stderr, '')
            return result.stdout
        run(['node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--target', 'ES2022',
             '--module', 'commonjs', '--moduleResolution', 'node', '--esModuleInterop', '--skipLibCheck', entry])
        with tempfile.TemporaryDirectory(prefix='evlab-trace-comparison-') as own:
            out = Path(own).resolve()
            target = out / 'controlled.cjs'
            script = """const esbuild=require('esbuild');
const built=esbuild.buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:'node',format:'cjs',metafile:true,logLevel:'silent'});
console.log(JSON.stringify(built.metafile));"""
            graph = json.loads(run(['-e', script, entry, target]))
            self.assertEqual(set(graph['inputs']), expected)
            for output in graph['outputs'].values():
                for edge in output['imports']:
                    self.assertIn(edge['path'], {'node:assert/strict', 'node:test', 'node:events', 'node:crypto'})
            audit = out / 'attempts.json'
            env['EVLAB_TRACE_IMPORT_AUDIT_OUTPUT'] = str(audit)
            report = run(['--require', ROOT / tripwire, target])
            for line in ['# tests 17', '# pass 17', '# fail 0', '# skipped 0']:
                self.assertIn(line, report.splitlines())
            self.assertEqual(json.loads(audit.read_text())['attempts'], 0)
        self.assertEqual(pins(), before)


if __name__ == '__main__':
    unittest.main()
