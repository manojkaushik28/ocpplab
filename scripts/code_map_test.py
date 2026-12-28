#!/usr/bin/env python3
"""Focused policy and artifact checks; no app imports or services."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('code_map', Path(__file__).with_name('code_map.py'))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class CodeMapTests(unittest.TestCase):
    def test_source_allowlist(self):
        for p in ['apps/api/main.ts', 'packages/contracts/run.ts', 'scripts/local_db.py', 'tests/fixtures/demo/probe.ts', 'tools/helper.mjs']:
            self.assertIsNone(m.selection_reason(p), p)

    def test_private_dependencies_build_and_config_excluded(self):
        for p in ['.local/private/probe.ts', 'apps/api/node_modules/x.ts', 'apps/api/dist/main.js',
                  'docs/standards/private.ts', 'apps/api/.env', 'apps/api/secrets/key.ts',
                  'apps/api/private-validations.js', 'apps/api/ocpp201-private.d.ts',
                  'apps/api/generated/schema.ts', 'apps/api/config.json', 'app.json',
                  'scripts/private_standards/schema.py', 'apps/api/server.key']:
            self.assertIsNotNone(m.selection_reason(p), p)

    def test_only_git_tracked_bytes(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)
            subprocess.run(['git', 'init', '-q', tmp], check=True)
            (p / 'apps').mkdir()
            (p / 'apps/a.ts').write_text('export const tracked = 1;')
            (p / 'apps/untracked.ts').write_text('SECRET_UNTRACKED')
            subprocess.run(['git', 'add', 'apps/a.ts'], cwd=p, check=True)
            _, selected, _, contents = m.tracked_sources(p)
            self.assertEqual([x['path'] for x in selected], ['apps/a.ts'])
            self.assertNotIn('apps/untracked.ts', contents)

    def test_tracked_symlink_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)
            subprocess.run(['git', 'init', '-q', tmp], check=True)
            (p / 'apps').mkdir()
            (p / 'apps/a.ts').symlink_to('/etc/hosts')
            subprocess.run(['git', 'add', 'apps/a.ts'], cwd=p, check=True)
            with self.assertRaisesRegex(RuntimeError, 'regular tracked file'):
                m.tracked_sources(p)

    def test_structural_projection_drops_source_payloads(self):
        raw = {'nodes': [{'id': 'a', 'label': 'a', 'source_file': 'apps/a.ts', 'body': 'private', 'rationale': 'private'}],
               'edges': [{'source': 'a', 'target': 'missing', 'relation': 'calls', 'confidence': 'INFERRED', 'context': 'private'}]}
        g = m.project_graph(raw, {'apps/a.ts'})
        self.assertNotIn('private', m.encode(g))
        self.assertEqual(g['links'][0]['confidence'], 'INFERRED')
        self.assertEqual(m.inventory(g)['unresolvedEndpoints'], 1)
        self.assertEqual(len(g['nodes']), 1)  # no fabricated missing node

    def test_parallel_edges_preserved(self):
        raw = {'nodes': [{'id': 'a'}, {'id': 'b'}], 'edges': [
            {'source': 'a', 'target': 'b', 'relation': 'calls'},
            {'source': 'a', 'target': 'b', 'relation': 'imports'}]}
        self.assertEqual(len(m.project_graph(raw, {})['links']), 2)

    def test_stable_order(self):
        raw = {'nodes': [{'id': 'b'}, {'id': 'a'}], 'edges': [{'source': 'b', 'target': 'a'}, {'source': 'a', 'target': 'b'}]}
        first = m.project_graph(raw, {})
        raw['nodes'].reverse(); raw['edges'].reverse()
        self.assertEqual(first, m.project_graph(raw, {}))

    def test_html_payload_cannot_close_script(self):
        g = {'nodes': [{'id': '</script><img src=x>'}], 'links': []}
        value = m.html(g, {})
        self.assertNotIn('</script><img', value)
        self.assertIn('\\u003c/script>', value)
        self.assertIn("connect-src 'none'", value)

    def test_parse_audit_blocks_network_and_child_process(self):
        program = '''import runpy,sys,socket,subprocess
m=runpy.run_path(sys.argv[1]);sys.addaudithook(m['deny_external_activity'])
blocked=0
for f in [lambda:socket.socket(),lambda:subprocess.run([sys.executable,'-V'])]:
 try:f()
 except RuntimeError:blocked+=1
assert blocked==2
'''
        subprocess.run([sys.executable, '-c', program, str(Path(m.__file__))], check=True)

    def test_manifest_detects_source_change(self):
        selected = [{'path': 'apps/a.ts', 'sha256': 'changed'}]
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)
            (p/'manifest.json').write_text(json.dumps({'sources': []}))
            (p/'graph.json').write_text('{"nodes": [], "links": []}')
            with self.assertRaisesRegex(AssertionError, 'Source bytes changed'):
                m.check(p, p, selected)


if __name__ == '__main__':
    unittest.main()
