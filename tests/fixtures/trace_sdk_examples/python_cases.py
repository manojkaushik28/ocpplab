"""Actual SDK and checked-in trace workflow; controlled HTTP, no evidence source."""
from pathlib import Path
import copy
import importlib.util
import json
import sys
import unittest
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('evcharginglab', ROOT / 'packages/clients/python/evcharginglab/__init__.py', submodule_search_locations=[str(ROOT / 'packages/clients/python/evcharginglab')])
sdk = importlib.util.module_from_spec(spec); sys.modules[spec.name] = sdk; spec.loader.exec_module(sdk)
spec = importlib.util.spec_from_file_location('trace_example', ROOT / 'packages/clients/examples/traces.py')
example = importlib.util.module_from_spec(spec); spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class TraceExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []; owner = self
        class Opener:
            def open(self, request, timeout): owner.calls.append(request); return reply(request)
        lab.opener = Opener(); return lab
    def initial(self, lab): return example.search_traces(lab, V['scope'], V['filters'])

    def test_initial_scoped_get_preserves_exact_filter_times_and_no_other_calls(self):
        lab = self.client(lambda _: Response(V['first']))
        read = self.initial(lab)
        self.assertEqual(read['page'], V['first']); self.assertEqual(read['query'], V['query']); self.assertEqual(read['selectedScope'], V['scope'])
        request = self.calls[0]; url = urlsplit(request.full_url); query = parse_qs(url.query, keep_blank_values=True)
        self.assertEqual(url.path, '/v1/workspaces/owned/environments/local/traces')
        self.assertEqual(query['from'], [V['filters']['from']]); self.assertEqual(query['to'], [V['filters']['to']])
        self.assertNotIn('cursor', query); self.assertEqual(request.method, 'GET'); self.assertIsNone(request.data); self.assertEqual(len(self.calls), 1)
        filtered = copy.deepcopy(V['first']); filtered['items'] = filtered['items'][:1]; filtered['nextCursor'] = None; filtered['querySnapshot']['selectedCount'] = 1
        lab = self.client(lambda _: Response(filtered))
        f = {**V['filters'], 'action': 'Heartbeat', 'direction': 'in', 'messageId': 'safe-alias-a', 'epoch': 'original-epoch', 'schemaValid': True}
        self.assertEqual(example.search_traces(lab, V['scope'], f)['query']['schemaValid'], 'true')
        self.assertIn('schemaValid=true', self.calls[0].full_url)

    def test_explicit_first_previous_next_current_bind_original_query_tokens_and_inventory(self):
        def reply(request):
            q = parse_qs(urlsplit(request.full_url).query, keep_blank_values=True)
            for key, val in V['query'].items(): self.assertEqual(q[key], [str(val)])
            c = q.get('cursor', [None])[0]
            return Response(V['second'] if c == V['cursors'][1] else V['last'] if c == V['cursors'][2] else V['first'])
        lab = self.client(reply); first = self.initial(lab); second = example.navigate_traces(lab, first, 'next')
        self.assertEqual(example.navigate_traces(lab, second, 'previous')['page']['pageCursor'], first['page']['pageCursor'])
        self.assertEqual(example.navigate_traces(lab, second, 'first')['page']['querySnapshot']['pageOffset'], 0)
        self.assertEqual(example.navigate_traces(lab, second, 'current')['page']['querySnapshot']['pageOffset'], 2)
        last = example.navigate_traces(lab, second, 'next')
        self.assertIsNone(example.navigate_traces(lab, last, 'next')); self.assertIsNone(example.navigate_traces(lab, first, 'previous'))
        self.assertEqual(len(self.calls), 6)

    def test_retention_gap_changes_available_rows_not_original_denominator_or_positions(self):
        gap = copy.deepcopy(V['first']); gap['items'] = []; gap['querySnapshot'].update(missingOnPage=2, gap=True)
        lab = self.client(lambda _: Response(V['first'] if len(self.calls) == 1 else gap))
        changed = example.navigate_traces(lab, self.initial(lab), 'current')
        self.assertEqual(changed['page']['querySnapshot']['selectedCount'], 5); self.assertTrue(changed['page']['querySnapshot']['gap'])
        self.assertEqual(changed['page']['items'], []); self.assertEqual(changed['references'], []); self.assertEqual(changed['page']['nextCursor'], V['cursors'][1])
        self.assertEqual(len(self.calls), 2)

    def test_unavailable_cursor_requires_separate_explicit_same_query_search_and_capacity_stays_error(self):
        def reply(_): return Response({'error': {'code': 'TRACE_CURSOR_UNAVAILABLE'}}, 400) if len(self.calls) == 2 else Response(V['first'])
        lab = self.client(reply); first = self.initial(lab)
        with self.assertRaises(sdk.LabError) as caught: example.navigate_traces(lab, first, 'next')
        self.assertEqual((caught.exception.code, caught.exception.status), ('TRACE_CURSOR_UNAVAILABLE', 400)); self.assertEqual(len(self.calls), 2)
        self.assertEqual(example.search_traces(lab, first['selectedScope'], first['query'])['query'], first['query'])
        self.assertNotIn('cursor=', self.calls[2].full_url)
        lab = self.client(lambda _: Response({'error': {'code': 'TRACE_QUERY_CAPACITY', 'retryable': True}}, 429))
        with self.assertRaises(sdk.LabError) as caught: self.initial(lab)
        self.assertEqual((caught.exception.code, caught.exception.status, caught.exception.retryable), ('TRACE_QUERY_CAPACITY', 429, True))

    def test_navigation_cannot_accept_replaced_snapshot_or_wrong_cursor_metadata(self):
        for field, change in [('firstCursor', V['cursors'][2]), ('createdAt', '2026-12-28T00:02:00Z'), ('selectedCount', 6), ('pageCursor', V['cursors'][2])]:
            bad = copy.deepcopy(V['second'])
            (bad if field in ('firstCursor', 'pageCursor') else bad['querySnapshot'])[field] = change
            lab = self.client(lambda _: Response(V['first'] if len(self.calls) == 1 else bad)); first = self.initial(lab)
            with self.assertRaises(sdk.LabError) as caught: example.navigate_traces(lab, first, 'next')
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE'); self.assertEqual(len(self.calls), 2)

    def test_exact_same_run_frame_request_and_return_context_keep_original_times_and_decimal_latency(self):
        lab = self.client(lambda _: Response(V['first'])); read = self.initial(lab); link = urlsplit(read['references'][0]['frameHref'])
        self.assertEqual(link.path, V['base'] + '/runs/original-run'); self.assertEqual(link.fragment, 'frame-9007199254740999')
        back = parse_qs(parse_qs(link.query)['trace'][0][1:], keep_blank_values=True)
        self.assertEqual(back['cursor'], [V['cursors'][0]]); self.assertEqual(back['from'], [V['filters']['from']]); self.assertEqual(back['mode'], ['paused'])
        self.assertTrue(read['references'][0]['requestHref'].endswith('#frame-9007199254740998'))
        self.assertEqual(read['page']['items'][0]['latencyMs'], '0.500000')
        self.assertNotEqual(read['page']['items'][0]['capturedAt'], read['page']['items'][0]['sourceTimestamp'])

    def test_ambiguous_legacy_missing_request_and_clock_regression_do_not_invent_latency(self):
        for state in ['Ambiguous request', 'Unverified correlation', 'No retained request']:
            p = copy.deepcopy(V['first']); p['items'][0].update(requestSequence=None, latencyMs=None, correlationState=state)
            if state == 'Unverified correlation': p['items'][0].update(captureOrdinal=None, validationReference=None, provenanceState='LegacyUnavailable')
            lab = self.client(lambda _: Response(p)); read = self.initial(lab)
            self.assertIsNone(read['references'][0]['requestHref']); self.assertIsNone(read['page']['items'][0]['latencyMs'])
        p = copy.deepcopy(V['first']); p['items'][0]['latencyMs'] = None
        lab = self.client(lambda _: Response(p)); self.assertIsNone(self.initial(lab)['page']['items'][0]['latencyMs'])

    def test_error_envelope_and_invalid_original_verdict_do_not_become_acknowledged_effects(self):
        def reply(request):
            c = parse_qs(urlsplit(request.full_url).query).get('cursor', [None])[0]
            return Response(V['second'] if c == V['cursors'][1] else V['last'] if c == V['cursors'][2] else V['first'])
        lab = self.client(reply); second = example.navigate_traces(lab, self.initial(lab), 'next')
        self.assertEqual(second['page']['items'][0]['wire'][0], 4); self.assertTrue(second['page']['items'][0]['schemaValid'])
        self.assertEqual(second['page']['items'][0]['wire'][3], '[REDACTED ERROR DESCRIPTION]')
        last = example.navigate_traces(lab, second, 'next'); self.assertFalse(last['page']['items'][0]['schemaValid'])
        self.assertEqual(last['page']['items'][0]['sourceTimestamp'], 'unverified source text'); self.assertIsNone(last['references'][0]['requestHref'])

    def test_empty_snapshot_and4096_truncation_are_not_guessed_pagination_or_complete_inventory(self):
        empty = copy.deepcopy(V['first']); empty.update(items=[], nextCursor=None); empty['querySnapshot']['selectedCount'] = 0
        lab = self.client(lambda _: Response(empty)); read = self.initial(lab)
        self.assertIsNone(example.navigate_traces(lab, read, 'next')); self.assertFalse(read['page']['querySnapshot']['gap'])
        bound = copy.deepcopy(V['first']); bound['querySnapshot'].update(selectedCount=4096, truncated=True)
        lab = self.client(lambda _: Response(bound)); self.assertTrue(self.initial(lab)['page']['querySnapshot']['truncated'])

    def test_foreign_rows_gap_arithmetic_order_and_unverified_request_links_reject(self):
        for kind in ['station', 'run', 'request', 'ambiguous', 'gap', 'order', 'verdict']:
            p = copy.deepcopy(V['first'])
            if kind == 'station': p['items'][0]['stationId'] = 'foreign'
            if kind == 'run': p['items'][0]['runId'] = 'foreign'
            if kind == 'request': p['items'][0]['requestSequence'] = p['items'][0]['sequence']
            if kind == 'ambiguous': p['items'][0]['correlationState'] = 'Ambiguous request'
            if kind == 'gap': p['querySnapshot']['gap'] = True
            if kind == 'order': p['items'].reverse()
            if kind == 'verdict': p['items'][0]['schemaVerdictSource'] = 'redacted-body'
            lab = self.client(lambda _: Response(p))
            with self.assertRaises(sdk.LabError) as caught: self.initial(lab)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_invalid_filters_scope_and_range_do_not_read_token_or_transport(self):
        tokens = []; lab = self.client(lambda _: self.fail('NO_TRANSPORT'), lambda: tokens.append(True) or 'unused')
        for f in [{'limit': 201}, {'cursor': V['cursors'][0]}, {'direction': 'sideways'}, {'messageId': 'x\n'}, {'from': '2026-02-31T00:00:00Z'}, {'from': '2026-12-28T00:00:00+00:00'}, {'from': '2026-12-29T00:00:00Z', 'to': '2026-12-28T00:00:00Z'}]:
            with self.assertRaises(sdk.LabError) as caught: example.search_traces(lab, V['scope'], f)
            self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        with self.assertRaises(sdk.LabError): example.search_traces(lab, {'workspaceId': '../foreign', 'environmentId': 'local'})
        self.assertEqual(tokens, []); self.assertEqual(self.calls, [])

    def test_errors_and_delayed_caller_changes_do_not_retry_widen_or_fabricate_fresh_success(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as caught: self.initial(lab)
            self.assertEqual((caught.exception.code, caught.exception.status, caught.exception.request_id), (code, status, 'controlled')); self.assertEqual(len(self.calls), 1)
        failure = OSError('Controlled trace read loss')
        def reply(_):
            if len(self.calls) == 1: return Response(V['first'])
            raise failure
        lab = self.client(reply); first = self.initial(lab)
        with self.assertRaises(OSError) as caught: example.navigate_traces(lab, first, 'next')
        self.assertIs(caught.exception, failure); self.assertEqual(len(self.calls), 2)
        saved = copy.deepcopy(first)
        def token(): saved['query']['action'] = 'Changed'; saved['selectedScope']['workspaceId'] = 'foreign'; saved['page']['nextCursor'] = V['cursors'][2]; return 'controlled'
        lab = self.client(lambda _: Response(V['second']), token)
        self.assertEqual(example.navigate_traces(lab, saved, 'next')['selectedScope'], V['scope'])
        q = parse_qs(urlsplit(self.calls[0].full_url).query, keep_blank_values=True)
        self.assertEqual(q['action'], ['']); self.assertEqual(q['cursor'], [V['cursors'][1]])


if __name__ == '__main__': unittest.main(verbosity=2)
