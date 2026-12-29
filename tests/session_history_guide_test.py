"""Check the generated public session walkthrough and its copyable SDK examples."""
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from pages import public_pages


class Guide(HTMLParser):
    def __init__(self, content):
        super().__init__()
        self.links = []
        self.examples = {}
        self.ids = []
        self.active = None
        self.feed(content)

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if 'id' in values:
            self.ids.append(values['id'])
        if tag == 'a':
            self.links.append(values['href'])
        if tag == 'pre':
            self.active = values['id']
            self.examples[self.active] = ''

    def handle_data(self, data):
        if self.active:
            self.examples[self.active] += data

    def handle_endtag(self, tag):
        if tag == 'pre':
            self.active = None


class SessionHistoryGuide(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = public_pages()
        cls.url = '/docs/session-history'
        cls.content = cls.pages[cls.url][2]
        cls.guide = Guide(cls.content)

    def test_public_navigation_and_operation_anchors(self):
        for path in ('/docs', '/developers', '/developers/sdk', '/product/fleet-tools'):
            self.assertIn(self.url, Guide(self.pages[path][2]).links)
        self.assertEqual(len(self.guide.ids), len(set(self.guide.ids)))
        for link in self.guide.links:
            target = urlsplit(link)
            self.assertEqual(target.scheme, '')
            self.assertIn(target.path, self.pages)
            if target.fragment:
                self.assertIn(target.fragment, Guide(self.pages[target.path][2]).ids)
        self.assertIn('/platform', self.guide.links)
        self.assertNotIn('/w/pilot', self.content)

    def test_current_console_actions_and_catalog(self):
        source = (ROOT / 'apps/console/session_history.ts').read_text()
        for label in ('Exact run ID', 'Owning run state', 'Observed transaction state',
                      'Apply session query', 'Inspect session', 'Return to session query',
                      'Download current measurement JSON', 'Open original run'):
            self.assertIn(label, source)
            self.assertIn(label, self.content)
        catalog = json.loads((ROOT / 'packages/clients/operations.json').read_text())
        operations = {op['id']: op for op in catalog['operations']}
        for name, capability in [('sessionhistory.list', 'read'),
                                 ('sessionhistory.get', 'read'),
                                 ('sessionhistory.export', 'export'), ('runs.report', 'export')]:
            self.assertEqual(operations[name]['capability'], capability)
            self.assertIn('/docs/api/reference#operation-' + name.replace('.', '-'), self.guide.links)
        self.assertTrue({'runState','transactionState','runId','limit'} <= set(operations['sessionhistory.list']['query']))
        self.assertNotIn('runState', operations['sessionhistory.export']['query'])

    def test_python_example_resolves_only_matching_run(self):
        methods = {}
        sys.path.insert(0, str(ROOT / 'packages/clients/python'))
        self.addCleanup(sys.path.pop, 0)
        exec(self.guide.examples['session-python'], methods)
        class Client:
            def __init__(self, items):
                self.items = items
                self.runs = self
                self.session_history = self
                self.calls = []

            def pages(self, query):
                self.calls.append(('sessionhistory.list', query))
                yield {'items': self.items}

            def download_report(self, run_id):
                self.calls.append(('report', run_id))
                return b'example'

        for items in ([], [{'runId':'run-one'}]):
            lab = Client(items)
            result = methods['inspect_run'](lab, 'run-one')
            self.assertEqual(lab.calls[0], ('sessionhistory.list', {
                'runId':'run-one','runState':'Passed','transactionState':'Stop acknowledged','limit':25}))
            self.assertEqual(lab.calls[1:], [('report','run-one')] if items else [])
            self.assertEqual(result, b'example' if items else None)

    def test_typescript_example_resolves_only_matching_run(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as folder:
            src = Path(folder)/'guide.ts'
            src.write_text(self.guide.examples['session-typescript'])
            config = Path(folder)/'tsconfig.json'
            config.write_text(json.dumps({
                'extends':str(ROOT/'tsconfig.json'), 'compilerOptions':{'noEmit':True},
                'files':[str(src)], 'include':[]
            }))
            subprocess.run(['node','node_modules/typescript/bin/tsc','-p',str(config)],
                           cwd=ROOT,check=True,timeout=25)
        script = """
        import { transformSync } from 'esbuild';
        import assert from 'node:assert/strict';
        import fs from 'node:fs';
        const source = fs.readFileSync(0, 'utf8');
        const {code} = transformSync(source, {loader:'ts', format:'esm'});
        const {inspectRun} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
        for (const items of [[], [{runId:'run-one'}]]) {
          const calls = [];
          const lab = {
            sessionHistory: { async *pages(query) {
              calls.push(['sessionhistory.list', {query}]);
              yield {items};
            }},
            runs: { downloadReport: async id => { calls.push(['report', id]); return 'example'; } }
          };
          const result = await inspectRun(lab, 'run-one');
          assert.deepEqual(calls[0], ['sessionhistory.list', {query: {
            runId:'run-one', runState:'Passed', transactionState:'Stop acknowledged', limit:25
          }}]);
          assert.deepEqual(calls.slice(1), items.length ? [['report','run-one']] : []);
          assert.equal(result, items.length ? 'example' : null);
        }
        """
        subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT, text=True,
                       input=self.guide.examples['session-typescript'], check=True, timeout=15)


if __name__ == '__main__':
    unittest.main(verbosity=2)
