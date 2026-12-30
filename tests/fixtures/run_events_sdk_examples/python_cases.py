"""Checked-in examples through the actual SDK, controlled HTTP only."""
from pathlib import Path
import copy
import importlib.util
import json
import sys
import unittest
from urllib.parse import urlsplit, parse_qsl

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('evcharginglab', ROOT / 'packages/clients/python/evcharginglab/__init__.py', submodule_search_locations=[str(ROOT / 'packages/clients/python/evcharginglab')])
sdk = importlib.util.module_from_spec(spec); sys.modules[spec.name] = sdk; spec.loader.exec_module(sdk)
spec = importlib.util.spec_from_file_location('event_example', ROOT / 'packages/clients/examples/run_events.py')
example = importlib.util.module_from_spec(spec); spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class EventExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []; owner = self
        class Opener:
            def open(self, request, timeout): owner.calls.append(request); return reply(request)
        lab.opener = Opener(); return lab
    def read(self, lab, **kw): return example.read_run_events(lab, V['scope'], V['runId'], **kw)
    def invalid(self, value):
        lab = self.client(lambda _: Response(value))
        with self.assertRaises(sdk.LabError) as raised: self.read(lab)
        self.assertEqual(raised.exception.code, 'INVALID_RESPONSE'); self.assertEqual(len(self.calls), 1)

    def test_exact_scoped_get_and_lossless_global_identity_gaps(self):
        lab = self.client(lambda _: Response(V['normal']))
        result = self.read(lab, limit=2)
        self.assertEqual(result['page'], V['normal']); self.assertEqual(result['lastEventId'], V['normal']['items'][-1]['eventId'])
        r = self.calls[0]; self.assertEqual(r.method, 'GET'); self.assertIsNone(r.data)
        self.assertEqual(urlsplit(r.full_url).path, '/v1/workspaces/owned/environments/local/runs/original-run/events')
        self.assertEqual(parse_qsl(urlsplit(r.full_url).query), [('after', '0'), ('limit', '2')]); self.assertEqual(len(self.calls), 1)

    def test_explicit_continuation_uses_original_scope_limit_and_cursor(self):
        lab = self.client(lambda _: Response(V['normal'] if len(self.calls) == 1 else V['terminal']))
        first = self.read(lab, limit=2); result = example.resume_run_events(lab, first)
        self.assertEqual(result['lastRunSequence'], '4'); self.assertEqual(first['page'], V['normal'])
        self.assertEqual(parse_qsl(urlsplit(self.calls[1].full_url).query), [('cursor', V['tokens'][0]), ('limit', '2')]); self.assertEqual(len(self.calls), 2)

    def test_first_cause_and_uncertain_cleanup_preserved_not_reduced(self):
        result = self.read(self.client(lambda _: Response(V['terminal'])))
        self.assertEqual(result['page'], V['terminal']); payload = result['page']['items'][-1]['payload']
        self.assertEqual(payload['terminationState'], 'Failed'); self.assertEqual(payload['terminationReason'], 'ORIGINAL_FAILURE')
        self.assertTrue(payload['cancelRequested']); self.assertEqual(payload['cleanup'], 'Uncertain'); self.assertNotIn('state', result)

    def test_retention_gap_does_not_trigger_hidden_snapshot_or_reconstruct(self):
        lab = self.client(lambda _: Response(V['normal'] if len(self.calls) == 1 else V['gap']))
        result = example.resume_run_events(lab, self.read(lab))
        self.assertTrue(result['page']['gap']); self.assertTrue(result['page']['snapshotRequired']); self.assertEqual(result['lastRunSequence'], '7')
        self.assertEqual(result['page']['items'][0]['payload']['state'], 'Passed'); self.assertEqual(result['page']['items'][0]['payload']['gate'], 'Blocked'); self.assertEqual(len(self.calls), 2)

    def test_empty_continuation_preserves_observed_frontier_no_polling(self):
        lab = self.client(lambda _: Response(V['normal'] if len(self.calls) == 1 else V['empty']))
        result = example.resume_run_events(lab, self.read(lab))
        self.assertEqual(result['lastRunSequence'], '2'); self.assertEqual(result['page']['items'], [])
        self.assertEqual(result['page']['nextCursor'], V['tokens'][1]); self.assertEqual(len(self.calls), 2)

    def test_now_bootstrap_requires_snapshot_not_current_state(self):
        result = self.read(self.client(lambda _: Response(V['bootstrap'])), start='now')
        self.assertIsNone(result['lastRunSequence']); self.assertTrue(result['page']['snapshotRequired'])
        self.assertIn(('after', 'now'), parse_qsl(urlsplit(self.calls[0].full_url).query))
        bad = copy.deepcopy(V['bootstrap']); bad['items'] = V['normal']['items']
        with self.assertRaises(sdk.LabError): self.read(self.client(lambda _: Response(bad)), start='now')

    def test_original_metadata_and_nullable_references(self):
        result = self.read(self.client(lambda _: Response(V['metadata'])))
        self.assertEqual(result['page'], V['metadata']); self.assertIsNone(result['page']['items'][1]['payload']['frameSequence'])
        self.assertFalse(result['page']['items'][0]['payload']['schemaValid'])

    def test_foreign_scope_run_payload_links_aliases_and_null_rows(self):
        for field in ['workspaceId', 'environmentId', 'runId', 'resourceId']:
            bad = copy.deepcopy(V['normal']); bad['items'][0][field] = 'foreign'; self.invalid(bad)
        for mutate in [lambda p: p['items'][0]['payload'].update(runId='foreign'), lambda p: p.update(snapshotUrl='https://example.invalid/run'),
                       lambda p: p['items'][0].update(data={}), lambda p: p['items'].__setitem__(0, None), lambda p: p['items'][0].update(kind='run.finished')]:
            bad = copy.deepcopy(V['normal']); mutate(bad); self.invalid(bad)

    def test_sequence_duplicate_overflow_unreported_gap_and_invalid_time(self):
        for mutate in [lambda p: p['items'].reverse(), lambda p: p['items'].__setitem__(1, p['items'][0]),
                       lambda p: p['items'][1].update(runSequence='4'), lambda p: p['items'][0].update(runSequence='9223372036854775808'),
                       lambda p: p['items'][0].update(sequence='1'), lambda p: p['items'][0].update(capturedAt='2026-02-30T00:00:00Z')]:
            bad = copy.deepcopy(V['normal']); mutate(bad); self.invalid(bad)

    def test_200_bound_requested_bound_flags_and_reused_cursor(self):
        lab = self.client(lambda _: Response(V['bound']))
        self.assertEqual(len(self.read(lab, limit=200)['page']['items']), 200)
        with self.assertRaises(sdk.LabError): self.read(lab, limit=199)
        for key, value in [('nextAfter', V['tokens'][1]), ('snapshotRequired', True), ('historical', False), ('retentionDays', 8)]:
            bad = copy.deepcopy(V['normal']); bad[key] = value; self.invalid(bad)
        lab = self.client(lambda _: Response(V['normal']))
        with self.assertRaises(sdk.LabError): example.resume_run_events(lab, self.read(lab))

    def test_invalid_input_before_token_transport_and_scope_copied(self):
        tokens = []
        lab = self.client(lambda _: Response(V['normal']), token=lambda: tokens.append('called') or 'controlled')
        for options in [dict(limit=0), dict(limit=201), dict(limit=1.5), dict(limit=True), dict(start='42')]:
            with self.assertRaises(sdk.LabError) as raised: self.read(lab, **options)
            self.assertEqual(raised.exception.code, 'VALIDATION_FAILED')
        with self.assertRaises(sdk.LabError): example.read_run_events(lab, V['scope'], '../foreign')
        self.assertEqual(tokens, []); self.assertEqual(self.calls, [])
        selected = dict(V['scope'])
        lab = self.client(lambda _: Response(V['normal']), token=lambda: selected.update(workspaceId='foreign') or 'controlled')
        self.assertEqual(example.read_run_events(lab, selected, V['runId'])['selectedScope'], V['scope'])

    def test_denial_and_transport_errors_propagate_once_no_restart(self):
        for status, code in [(400, 'INVALID_CURSOR'), (410, 'EVENT_CURSOR_REQUIRED'), (401, 'UNAUTHENTICATED'), (403, 'FORBIDDEN'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'message': 'Controlled denial', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as raised: self.read(lab)
            self.assertEqual((raised.exception.code, raised.exception.status), (code, status)); self.assertEqual(len(self.calls), 1)
        original = OSError('controlled unavailable transport')
        def unavailable(_): raise original
        lab = self.client(unavailable)
        with self.assertRaises(OSError) as raised: self.read(lab)
        self.assertIs(raised.exception, original); self.assertEqual(len(self.calls), 1)
        lab = self.client(lambda _: Response(V['normal']) if len(self.calls) == 1 else Response({'error': {'code': 'FORBIDDEN', 'message': 'Controlled revoke', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, 403))
        first = self.read(lab)
        with self.assertRaises(sdk.LabError) as raised: example.resume_run_events(lab, first)
        self.assertEqual((raised.exception.code, raised.exception.status), ('FORBIDDEN', 403)); self.assertEqual(len(self.calls), 2)


if __name__ == '__main__': unittest.main(verbosity=2)
