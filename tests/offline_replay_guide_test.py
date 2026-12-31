"""Check public replay links and run the published samples with local fixtures."""
import io
import hashlib
import tempfile
import json
from pathlib import Path
import subprocess
import sys
import unittest
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
sys.path.insert(0, str(ROOT / 'packages/clients/python'))
from evcharginglab import Client, LabError
from guide_search_test import GuideDirectory
from session_history_guide_test import Guide, public_pages


def retained_record(bundle_text, import_id, workspace, environment):
    bundle = json.loads(bundle_text)
    return dict(format='local-offline-trace-record@1', id=import_id, workspaceId=workspace, environmentId=environment,
                revision=2, state='Reviewed', evidenceState='Available', protocol=bundle['protocol'],
                createdBy='guide-fixture', createdAt='2026-01-01T12:00:00.000Z', expiresAt='2026-01-08T12:00:00.000Z',
                reviewedBy='guide-fixture', reviewedAt='2026-01-01T12:01:00.000Z', deletedAt=None, expiredAt=None,
                digest=hashlib.sha256(bundle_text.encode()).hexdigest(), byteLength=len(bundle_text.encode()),
                eventCount=len(bundle['events']), connections=bundle['connections'], rpcAliases=bundle['rpcAliases'],
                timestampRegressions=bundle['timestampRegressions'], coverage='EnvelopeAndCorrelationOnly',
                payloadPolicy='AllBodiesOmitted', validation='WireSchemaNotValidated', clock='DeclaredUnverifiedUTC',
                deviceEffect='NotEvaluated', testAcceptance='NotEvaluated')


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
        retained = [card['route'] for card in directory.cards
                    if all(term in (card['h3'] + ' ' + card['p']).lower()
                           for term in ('retained', 'sdk'))]
        self.assertEqual(retained, [self.url])
        self.assertIn('retained-envelope SDK reads', self.pages['/developers/sdk'][2])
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
                                           'Acknowledge omissions and review', 'Export sanitized envelopes',
                                           'Compare two replays', 'Download replay comparison',
                                           'Verify a saved comparison manifest'],
            'trace_payload_details.ts': ['Load safe fields and schema report',
                                         'Review selected payload limitations', 'Export safe fields and report'],
        }.items():
            source = (ROOT / 'apps/console' / name).read_text()
            for label in labels:
                self.assertIn(label, source)
                self.assertIn(label, self.content)
        consent = (ROOT / 'packages/ui/trace_payload_validation.ts').read_text()
        for label in ['Optional local server validation', 'Validate on local server']:
            self.assertIn(label, consent)
            self.assertIn(label, self.content)
        self.assertIn('Evidence → Offline trace replay', self.content)
        self.assertIn('explicitly consent to transient processing', self.content)
        self.assertIn('requires both reviews', self.content)
        operations = json.loads((ROOT / 'packages/clients/operations.json').read_text())
        current = {op['id']: op for op in operations['operations']}
        for name, capability in [('traceImports.list','read'),('traceImports.get','read'),('traceImports.export','export')]:
            self.assertEqual((current[name]['method'], current[name]['capability']), ('GET', capability))
        self.assertFalse(current['traceImports.list'].get('paginated'))
        self.assertIn(operations['revision'], self.content)
        for text in ['up to 200 records', 'There is no cursor continuation', 'separate current export entitlement',
                     'not a current export revision receipt', 'older installation with the same version label',
                     'fails closed when unavailable', 'not a new live-account']:
            self.assertIn(text, self.content)

    def test_published_sdk_sources_are_exact_and_privacy_bound(self):
        for block, name in [('replay-python','retained_traces.py'), ('replay-typescript','retained_traces.ts')]:
            self.assertEqual(self.guide.examples[block], (ROOT/'packages/clients/examples'/name).read_text())
            self.assertNotIn('traceImports.create', self.guide.examples[block])
            self.assertNotIn('traceImports.review', self.guide.examples[block])
        for text in ['docs/implementation/', 'docs/planning/', 'node_modules/', '.local/identity/', 'tools/ocpp201-validator/']:
            self.assertNotIn(text, self.content)
        self.assertIn('Raw payload-validation/projection', self.content)
        self.assertIn('does not upload raw input or dispatch', self.content)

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
        record = retained_record(result.stdout, import_id, 'example', 'sandbox')

        class Fixture:
            def open(self, request, timeout):
                self.request = request
                response = io.BytesIO(json.dumps({'record': record, 'bundle': result.stdout}).encode())
                response.status = 200
                return response

        lab.opener = Fixture()
        from collections import Counter
        detail = inspect(lab, import_id)
        self.assertEqual(Counter(event['correlation'] for event in json.loads(detail['bundle'])['events']),
                         {'Call': 2, 'Matched': 1, 'Duplicate': 1, 'Orphan': 1})
        request = lab.opener.request
        self.assertEqual(request.get_method(), 'GET')
        self.assertIsNone(request.data)
        self.assertEqual(urlsplit(request.full_url).path,
                         '/v1/workspaces/example/environments/sandbox/trace-imports/' + import_id)
        for name, value in [('workspaceId', 'other'), ('environmentId', 'other'),
                            ('id', 'other'), ('digest', '0'*64),
                            ('evidenceState', 'Expired'), ('evidenceState', 'Deleted')]:
            with self.subTest(field=name, value=value):
                original = record[name]
                record[name] = value
                with self.assertRaises(LabError):
                    inspect(lab, import_id)
                record[name] = original
        record['state'] = 'Quarantined'
        self.assertEqual(inspect(lab, import_id)['record']['state'], 'Quarantined')
        record['state'] = 'Reviewed'
        self.run_published_typescript(record, result.stdout)

    def run_published_typescript(self, record, bundle):
        base = ROOT/'.local/qualification'
        base.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='retained-guide-', dir=base) as directory:
            output = Path(directory)
            source = output/'guide.ts'
            source.write_text(self.guide.examples['replay-typescript'])
            config = output/'tsconfig.json'
            config.write_text(json.dumps({'extends':str(ROOT/'tsconfig.json'), 'compilerOptions':{'noEmit':True},
                                          'files':[str(source)], 'include':[]}))
            subprocess.run(['node','node_modules/typescript/bin/tsc','-p',str(config)],cwd=ROOT,check=True,timeout=15)
            payload = output/'input.json'
            payload.write_text(json.dumps({'source':self.guide.examples['replay-typescript'],'record':record,'bundle':bundle}))
            result = subprocess.run(['node','tests/fixtures/retained_trace_guide/runtime.mjs',str(payload),str(output/'sdk.cjs')],
                                    cwd=ROOT,check=True,capture_output=True,text=True,timeout=15)
            self.assertEqual(json.loads(result.stdout), {'status':'Passed','checks':6,'network':False,'currentIAM':False})
        self.assertFalse(output.exists())

    def test_python_public_export_refusal_stops_without_hidden_read_or_write(self):
        namespace = {}
        exec(self.guide.examples['replay-python'], namespace)
        # Metadata is a selection, never a fabricated successful permission.
        bundle = (ROOT/'tests/fixtures/sdk_trace_reads/sanitized.json').read_text().rstrip('\n')
        record = retained_record(bundle, '00000000-0000-4000-8000-000000000001', 'owned', 'local')
        for status, code in [(403,'ACCESS_DENIED'),(410,'EVIDENCE_EXPIRED'),(409,'TRACE_REVIEW_REQUIRED')]:
            calls = []
            lab = Client(base_url='http://127.0.0.1:1',token='synthetic-guide-only',workspace_id='owned',environment_id='local')
            class Fixture:
                def open(self,request,timeout):
                    calls.append(request)
                    response=io.BytesIO(json.dumps({'error':{'code':code,'requestId':'guide-request'}}).encode())
                    response.status=status
                    return response
            lab.opener=Fixture()
            with self.assertRaises(LabError) as caught:
                namespace['export_selected_trace'](lab,record)
            self.assertEqual((caught.exception.status,caught.exception.code,caught.exception.request_id),(status,code,'guide-request'))
            self.assertEqual(len(calls),1)
            self.assertEqual(calls[0].get_method(),'GET')
            self.assertTrue(urlsplit(calls[0].full_url).path.endswith('/'+record['id']+'/export'))


if __name__ == '__main__':
    unittest.main(verbosity=2)
