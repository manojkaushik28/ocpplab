"""Actual SDK plus checked-in suite read examples, controlled HTTP only."""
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
spec = importlib.util.spec_from_file_location('suite_example', ROOT / 'packages/clients/examples/suites.py')
example = importlib.util.module_from_spec(spec); spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class SuiteExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []; owner = self
        class Opener:
            def open(self, request, timeout): owner.calls.append(request); return reply(request)
        lab.opener = Opener(); return lab
    def read(self, lab, limit=2): return example.read_suite_page(lab, V['scope'], limit=limit)
    def captured(self, page=None): return {'selectedScope': dict(V['scope']), 'limit': 2, 'page': copy.deepcopy(V['normal'] if page is None else page)}
    def invalid(self, value):
        with self.assertRaises(sdk.LabError) as raised: self.read(self.client(lambda _: Response(value)))
        self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')

    def test_scoped_actual_get_list_without_writes(self):
        result = self.read(self.client(lambda _: Response(V['normal'])))
        self.assertEqual(result['page'], V['normal']); self.assertEqual(result['selectedScope'], V['scope'])
        r = self.calls[0]; self.assertEqual(r.method, 'GET'); self.assertIsNone(r.data)
        self.assertEqual(urlsplit(r.full_url).path, '/v1/workspaces/owned/environments/local/suites')
        self.assertEqual(parse_qsl(urlsplit(r.full_url).query), [('limit', '2')]); self.assertEqual(len(self.calls), 1)

    def test_explicit_next_page_and_null_end_no_request(self):
        lab = self.client(lambda _: Response(V['normal'] if len(self.calls) == 1 else V['last']))
        first = self.read(lab); result = example.next_suite_page(lab, first)
        self.assertEqual(result['page'], V['last']); self.assertIsNone(example.next_suite_page(lab, result)); self.assertEqual(first['page'], V['normal'])
        self.assertEqual(parse_qsl(urlsplit(self.calls[1].full_url).query), [('limit', '2'), ('cursor', V['token'])]); self.assertEqual(len(self.calls), 2)

    def test_exact_original_revision_and_normalized_timestamp_retains_lineage(self):
        reply = copy.deepcopy(V['detail']); reply['createdAt'] = '2026-12-28T01:00:00.000000+01:00'
        result = example.inspect_suite_revision(self.client(lambda _: Response(reply)), self.captured(), 'original-suite@1')
        self.assertEqual(result['suite'], reply); self.assertIsNone(result['suite']['parentRevisionId']); self.assertEqual(result['selectedScope'], V['scope'])
        r = self.calls[0]; self.assertEqual(urlsplit(r.full_url).path, '/v1/workspaces/owned/environments/local/suites/original-suite@1')
        self.assertEqual(r.method, 'GET'); self.assertIsNone(r.data); self.assertEqual(len(self.calls), 1)

    def test_typed_refs_cases_assertions_visual_and_cache_workflows_unresolved(self):
        for page in [V['typed'], V['visual']]: self.assertEqual(self.read(self.client(lambda _: Response(page)))['page'], page)
        self.assertEqual(V['typed']['items'][0]['definition']['steps'][1]['value'], {'parameter': 'pause'})
        self.assertEqual(len(V['typed']['items'][0]['definition']['cases']), 2)
        self.assertEqual(V['visual']['items'][1]['definition']['steps'][1]['kind'], 'test-cache-reset')

    def test_200_bound_empty_inventory_and_displayed_timestamp_ties(self):
        lab = self.client(lambda _: Response(V['bound']))
        self.assertEqual(len(self.read(lab, 200)['page']['items']), 200)
        with self.assertRaises(sdk.LabError): self.read(lab, 199)
        tied = copy.deepcopy(V['normal']); tied['items'][0]['revisionId'] = 'z-suite@1'; tied['items'][1]['revisionId'] = 'a-suite@1'; tied['items'][1]['createdAt'] = tied['items'][0]['createdAt']; tied['nextCursor'] = None
        self.assertEqual(self.read(self.client(lambda _: Response(tied)))['page'], tied)
        lab = self.client(lambda _: Response({'items': [], 'nextCursor': None})); result = self.read(lab)
        self.assertIsNone(example.next_suite_page(lab, result)); self.assertEqual(len(self.calls), 1)

    def test_duplicates_reversed_time_null_or_malformed_body_and_step_bounds(self):
        for mutate in [lambda p: p['items'].__setitem__(1, p['items'][0]), lambda p: p['items'].reverse(), lambda p: p['items'].__setitem__(0, None),
                       lambda p: p['items'][0]['definition'].update(name='different'), lambda p: p['items'][0]['definition'].update(steps=[]),
                       lambda p: p['items'][0]['definition'].update(steps=[{'kind': 'heartbeat'}] * 33),
                       lambda p: p['items'][0]['definition']['steps'][0].update(kind='outside-subset'), lambda p: p['items'][0].update(createdAt='2026-02-30T00:00:00Z')]:
            bad = copy.deepcopy(V['normal']); mutate(bad); self.invalid(bad)

    def test_continuation_rejects_repeated_original_backward_time_reused_cursor(self):
        old = copy.deepcopy(V['last']); old['items'][0]['createdAt'] = '2026-12-27T00:00:00Z'
        for page in [V['normal'], {'items': [V['normal']['items'][1]], 'nextCursor': None}, old]:
            with self.assertRaises(sdk.LabError) as raised: example.next_suite_page(self.client(lambda _: Response(page)), self.captured())
            self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')
        for page in [{'items': [], 'nextCursor': V['token']}, {'items': V['normal']['items'], 'nextCursor': '17'}, {'items': V['normal']['items']}, {**V['normal'], 'total': 2}]: self.invalid(page)

    def test_detail_does_not_adopt_latest_or_changed_body_name_time_or_lineage(self):
        for mutate in [lambda d: d.update(revisionId='original-suite@2'), lambda d: d['definition']['steps'].append({'kind': 'heartbeat'}),
                       lambda d: (d.update(name='different'), d['definition'].update(name='different')),
                       lambda d: d.update(createdAt='2026-12-29T00:00:00Z'), lambda d: d.pop('parentRevisionId'),
                       lambda d: d.update(parentRevisionId=d['revisionId']), lambda d: d.update(revision=0), lambda d: d.update(revision=True)]:
            bad = copy.deepcopy(V['detail']); mutate(bad)
            with self.assertRaises(sdk.LabError) as raised: example.inspect_suite_revision(self.client(lambda _: Response(bad)), self.captured(), 'original-suite@1')
            self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')

    def test_capture_original_page_and_scope_before_credential_callback(self):
        p = self.captured()
        lab = self.client(lambda _: Response(V['detail']), token=lambda: p['page']['items'][0]['definition']['steps'].append({'kind': 'heartbeat'}) or 'controlled')
        self.assertEqual(example.inspect_suite_revision(lab, p, 'original-suite@1')['suite'], V['detail'])
        selected = dict(V['scope']); lab = self.client(lambda _: Response(V['normal']), token=lambda: selected.update(workspaceId='foreign') or 'controlled')
        self.assertEqual(example.read_suite_page(lab, selected, limit=2)['selectedScope'], V['scope'])

    def test_invalid_limit_or_unselected_revision_before_token_and_transport(self):
        tokens = []; lab = self.client(lambda _: Response(V['normal']), token=lambda: tokens.append('called') or 'controlled')
        for limit in [0, 201, 1.5, True]:
            with self.assertRaises(sdk.LabError) as raised: self.read(lab, limit)
            self.assertEqual(raised.exception.code, 'VALIDATION_FAILED')
        for revision in ['not-on-page@1', '../bad']:
            with self.assertRaises(sdk.LabError) as raised: example.inspect_suite_revision(lab, self.captured(), revision)
            self.assertEqual(raised.exception.code, 'VALIDATION_FAILED')
        self.assertEqual(tokens, []); self.assertEqual(self.calls, [])

    def test_cursor_expiry_wrong_scope_and_revocation_denials_once_no_restart(self):
        for status, code in [(400, 'VALIDATION_FAILED'), (401, 'UNAUTHENTICATED'), (403, 'FORBIDDEN'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'message': 'Controlled denial', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as raised: example.next_suite_page(lab, self.captured())
            self.assertEqual((raised.exception.code, raised.exception.status), (code, status)); self.assertEqual(len(self.calls), 1)

    def test_detail_denial_and_transport_error_no_fallback_or_submission(self):
        lab = self.client(lambda _: Response({'error': {'code': 'NOT_FOUND', 'message': 'Controlled absence', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, 404))
        with self.assertRaises(sdk.LabError) as raised: example.inspect_suite_revision(lab, self.captured(), 'original-suite@1')
        self.assertEqual((raised.exception.code, raised.exception.status), ('NOT_FOUND', 404)); self.assertEqual(len(self.calls), 1)
        original = OSError('controlled transport unavailable')
        def unavailable(_): raise original
        lab = self.client(unavailable)
        with self.assertRaises(OSError) as raised: self.read(lab)
        self.assertIs(raised.exception, original); self.assertEqual(len(self.calls), 1)


if __name__ == '__main__': unittest.main(verbosity=2)
