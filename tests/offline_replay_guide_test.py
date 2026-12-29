"""Check public replay links and run the published samples with local fixtures."""
import io
import json
from pathlib import Path
import subprocess
import sys
import unittest
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
sys.path.insert(0, str(ROOT / 'packages/clients/python'))
from evcharginglab import Client
from guide_search_test import GuideDirectory
from session_history_guide_test import Guide, public_pages


class OfflineReplayGuide(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = public_pages()
        cls.url = '/docs/offline-replay'
        cls.content = cls.pages[cls.url][2]
        cls.guide = Guide(cls.content)

    def test_navigation_and_search(self):
        for path in ('/docs', '/developers', '/developers/sdk', '/product/offline-playground'):
            self.assertIn(self.url, Guide(self.pages[path][2]).links)
        directory = GuideDirectory(self.pages['/docs'][2])
        matches = [card['route'] for card in directory.cards
                   if all(term in (card['h3'] + ' ' + card['p']).lower()
                          for term in ('offline', 'replay'))]
        self.assertEqual(matches, [self.url])
        self.assertEqual(len(self.guide.ids), len(set(self.guide.ids)))
        for link in self.guide.links:
            target = urlsplit(link)
            self.assertFalse(target.scheme or target.netloc)
            self.assertIn(target.path, self.pages)
            if target.fragment:
                self.assertIn(target.fragment, Guide(self.pages[target.path][2]).ids)

    def test_current_controls_and_read_grant(self):
        for name, labels in {
            'offline_trace.ts': ['Review locally', 'Raw NDJSON — omit bodies', 'Trace text',
                                 'Previous event', 'Next event', 'Reset playback', 'Clear trace'],
            'offline_trace_workspace.ts': ['Save sanitized review', 'Retry same sanitized upload',
                                           'Acknowledge omissions and review', 'Export sanitized envelopes'],
        }.items():
            source = (ROOT / 'apps/console' / name).read_text()
            for label in labels:
                self.assertIn(label, source)
                self.assertIn(label, self.content)
        operations = json.loads((ROOT / 'packages/clients/operations.json').read_text())
        operation = next(op for op in operations['operations'] if op['id'] == 'traceImports.get')
        self.assertEqual((operation['method'], operation['capability']), ('GET', 'read'))

    def test_replay_then_inspect_the_sanitized_result(self):
        script = """
        import {transformSync} from 'esbuild';
        import assert from 'node:assert/strict';
        import fs from 'node:fs';
        const ts = fs.readFileSync('packages/contracts/imported_trace.ts', 'utf8');
        const {code} = transformSync(ts, {loader:'ts', format:'esm'});
        const model = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
        const trace = model.importTraceEnvelopes(fs.readFileSync(0, 'utf8'));
        assert.equal(trace.events.length, 5);
        const counts = [0, 1, 2, 3, 4, 5].map(cursor => {
          const s = model.replayTraceEnvelopes(trace, cursor);
          assert.equal(s.network, 'NoTransportAdapter');
          assert.equal(s.deviceEffect, 'NotEvaluated');
          assert.equal(s.testGate, 'NotEvaluated');
          return [s.pending.length, s.completed, s.duplicates, s.orphans];
        });
        assert.deepEqual(counts, [[0,0,0,0], [1,0,0,0], [0,1,0,0],
                                  [0,1,1,0], [0,1,1,1], [1,1,1,1]]);
        assert.equal(trace.events[3].observedAt, null);
        const bundle = model.canonicalTraceEnvelopes(trace);
        assert.deepEqual(model.decodeTraceEnvelopes(bundle), trace);
        for (const id of ['sample', 'first', 'unknown', 'last']) {
          assert.ok(!bundle.includes(JSON.stringify(id)));
        }
        process.stdout.write(bundle);
        """
        result = subprocess.run(['node', '--input-type=module', '-e', script],
                                input=self.guide.examples['replay-input'], text=True,
                                cwd=ROOT, capture_output=True, check=True, timeout=15)
        namespace = {}
        exec(self.guide.examples['replay-python'], namespace)
        inspect = namespace['inspect_trace']
        lab = Client(base_url='http://127.0.0.1:8787', token='fixture',
                     workspace_id='example', environment_id='sandbox')
        import_id = '11111111-1111-4111-8111-111111111111'
        record = dict(id=import_id, workspaceId='example', environmentId='sandbox',
                      state='Reviewed', evidenceState='Available')

        class Fixture:
            def open(self, request, timeout):
                self.request = request
                response = io.BytesIO(json.dumps({'record': record, 'bundle': result.stdout}).encode())
                response.status = 200
                return response

        lab.opener = Fixture()
        self.assertEqual(inspect(lab, import_id), {'Call': 2, 'Matched': 1, 'Duplicate': 1, 'Orphan': 1})
        request = lab.opener.request
        self.assertEqual(request.get_method(), 'GET')
        self.assertIsNone(request.data)
        self.assertEqual(urlsplit(request.full_url).path,
                         '/v1/workspaces/example/environments/sandbox/trace-imports/' + import_id)
        for name, value in [('workspaceId', 'other'), ('environmentId', 'other'),
                            ('id', 'other'), ('state', 'Quarantined'),
                            ('evidenceState', 'Expired'), ('evidenceState', 'Deleted')]:
            with self.subTest(field=name, value=value):
                original = record[name]
                record[name] = value
                with self.assertRaises(ValueError):
                    inspect(lab, import_id)
                record[name] = original


if __name__ == '__main__':
    unittest.main(verbosity=2)
