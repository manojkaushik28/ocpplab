"""Actual SDK controlled HTTP; no account, grants, server or protocol execution."""
from pathlib import Path
import copy
import importlib.util
import json
import sys
import unittest

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('evcharginglab', ROOT / 'packages/clients/python/evcharginglab/__init__.py', submodule_search_locations=[str(ROOT / 'packages/clients/python/evcharginglab')])
sdk = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = sdk
spec.loader.exec_module(sdk)
spec = importlib.util.spec_from_file_location('catalog_example', ROOT / 'packages/clients/examples/authorization_catalog.py')
example = importlib.util.module_from_spec(spec)
spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200):
        self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class CatalogExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []
        owner = self
        class Opener:
            def open(self, request, timeout):
                owner.calls.append(request)
                return reply(request)
        lab.opener = Opener()
        return lab

    def test_scoped_list_and_exact_original_revision_are_only_gets(self):
        listed = copy.deepcopy(V['window'])
        listed['query']['q'] = 'Original'
        lab = self.client(lambda r: Response(listed if '?' in r.full_url else V['resource']))
        self.assertEqual(len(example.list_station_catalogs(lab, ' Original ')['items']), 2)
        self.assertEqual(example.inspect_station_catalog(lab, V['id'])['revisionId'], V['id'])
        self.assertEqual([r.method for r in self.calls], ['GET', 'GET'])
        self.assertTrue(all('/v1/workspaces/owned/environments/local/authorization-catalogs' in r.full_url for r in self.calls))
        self.assertIn('store=StationTest&q=Original', self.calls[0].full_url)
        self.assertTrue(self.calls[1].full_url.endswith('/' + V['id']))
        for request in self.calls:
            self.assertIsNone(request.data)
            self.assertIsNone(request.get_header('Idempotency-key'))

    def test_canonical_aliases_and_past_expiry_are_definitions_not_live_statuses(self):
        lab = self.client(lambda _: Response(V['resource']))
        value = example.inspect_station_catalog(lab, V['id'])
        self.assertEqual(value['definition'], V['definition'])
        self.assertEqual([e['alias'] for e in value['definition']['entries']], ['LAB_ACCEPTED', 'LAB_BLOCKED', 'LAB_INVALID'])
        self.assertEqual(value['definition']['entries'][0]['status'], 'Accepted')
        self.assertEqual(value['definition']['entries'][0]['expiresAt'], '2020-01-01T00:00:00.000Z')
        self.assertFalse(value['definition']['cacheEnabled'])
        self.assertNotIn('scope', value)
        self.assertNotIn('wireIdentifier', value)

    def test_empty_available_and_truncated_windows_keep_exact_counts_without_paging(self):
        for key, count in [('empty', 0), ('truncated', 201)]:
            lab = self.client(lambda _: Response(V[key]))
            value = example.list_station_catalogs(lab)
            self.assertEqual(value['matchedCount'], count)
            self.assertEqual(len(value['items']), min(200, count))
            self.assertEqual(value['truncated'], count > 200)
            self.assertEqual(len(self.calls), 1)

    def test_exact_first_revision_never_adopts_a_newer_family_or_parent(self):
        lab = self.client(lambda _: Response(V['first']))
        self.assertIsNone(example.inspect_station_catalog(lab, V['family'] + '@1')['parentRevisionId'])
        bad = [{**V['resource'], 'revisionId': V['family'] + '@3', 'revision': 3, 'parentRevisionId': V['id']},
               {**V['resource'], 'familyId': V['family'][:-1] + '2'},
               {**V['resource'], 'parentRevisionId': V['family'] + '@9'}, None]
        for value in bad:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.inspect_station_catalog(lab, V['id'])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
            self.assertEqual(len(self.calls), 1)

    def test_unavailable_search_count_duplicate_or_invented_cursor_rejected(self):
        w = V['window']
        bad = [{**w, 'source': {**w['source'], 'status': 'NotImplemented'}, 'matchedCount': None},
               {**w, 'query': {'store': 'ProxyTest', 'q': ''}}, {**w, 'query': {'store': 'StationTest', 'q': 'foreign'}},
               {**w, 'returnedCount': 1}, {**w, 'truncated': True}, {**w, 'items': [V['resource'], V['resource']]},
               {**w, 'nextCursor': 'invented'}]
        for value in bad:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.list_station_catalogs(lab)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
            self.assertEqual(len(self.calls), 1)

    def test_invalid_alias_status_expiry_extra_raw_fields_and_bounds_rejected(self):
        d, accepted = V['definition'], V['definition']['entries'][0]
        bad = [{**d, 'entries': [{'alias': 'REAL_CARD', 'status': 'Accepted', 'concurrency': 'single-active'}]},
               {**d, 'entries': [accepted, accepted]}, {**d, 'entries': [{**accepted, 'alias': 'lab_accepted'}]},
               {**d, 'entries': [{**accepted, 'status': 'Expired'}]}, {**d, 'entries': [{**accepted, 'status': 'Blocked'}]},
               {**d, 'entries': [{**accepted, 'expiresAt': '2026-02-30T00:00:00.000Z'}]},
               {**d, 'entries': [{**accepted, 'alias': 'LAB_ACCEPTED\n'}]},
               {**d, 'entries': [{**accepted, 'wireIdentifier': 'must-not-return'}]},
               {**d, 'entries': [{'alias': 'LAB_' + str(i).zfill(3), 'status': 'Accepted', 'concurrency': 'single-active'} for i in range(65)]},
               {**d, 'entries': []}, {**d, 'realCredential': 'must-not-return'}]
        for definition in bad:
            lab = self.client(lambda _: Response({**V['resource'], 'definition': definition}))
            with self.assertRaises(sdk.LabError) as caught: example.inspect_station_catalog(lab, V['id'])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_max64_and_cache_enabled_are_metadata_without_other_calls(self):
        d = {**V['definition'], 'cacheEnabled': True, 'entries': [
            {'alias': 'LAB_' + str(i).zfill(3), 'status': 'Accepted', 'concurrency': 'single-active'} for i in range(64)]}
        lab = self.client(lambda _: Response({**V['resource'], 'definition': d}))
        value = example.inspect_station_catalog(lab, V['id'])
        self.assertEqual(len(value['definition']['entries']), 64)
        self.assertTrue(value['definition']['cacheEnabled'])
        self.assertEqual(len(self.calls), 1)

    def test_invalid_inputs_refuse_before_token_or_transport(self):
        tokens = []
        lab = self.client(lambda _: self.fail('NO_TRANSPORT'), lambda: tokens.append(True) or 'unused')
        for query in ['x' * 101, 'x\n', '😀' * 51]:
            with self.assertRaises(sdk.LabError) as caught: example.list_station_catalogs(lab, query)
            self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        for selected in ['latest', V['family'] + '@0', V['family'] + '@10001', V['id'] + '\n']:
            with self.assertRaises(sdk.LabError) as caught: example.inspect_station_catalog(lab, selected)
            self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        self.assertEqual(tokens, [])
        self.assertEqual(self.calls, [])

    def test_original_access_storage_and_absence_errors_never_fall_back(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            for read in [lambda lab: example.list_station_catalogs(lab), lambda lab: example.inspect_station_catalog(lab, V['id'])]:
                lab = self.client(lambda _: Response({'error': {'code': code, 'requestId': 'controlled'}}, status))
                with self.assertRaises(sdk.LabError) as caught: read(lab)
                self.assertEqual((caught.exception.status, caught.exception.code, caught.exception.request_id), (status, code, 'controlled'))
                self.assertEqual(len(self.calls), 1)

    def test_transport_loss_never_substitutes_a_previous_observation(self):
        failure = OSError('Controlled read loss')
        def reply(_):
            if len(self.calls) == 1: return Response(V['resource'])
            raise failure
        lab = self.client(reply)
        old = example.inspect_station_catalog(lab, V['id'])
        with self.assertRaises(OSError) as caught: example.inspect_station_catalog(lab, V['id'])
        self.assertIs(caught.exception, failure)
        self.assertEqual(old['revisionId'], V['id'])
        self.assertEqual(len(self.calls), 2)

    def test_original_query_and_revision_survive_credential_callback_selection_change(self):
        selected = {'query': 'Original', 'revision': V['id']}
        def token():
            selected.update(query='changed', revision=V['family'] + '@3')
            return 'controlled'
        listed = copy.deepcopy(V['window'])
        listed['query']['q'] = 'Original'
        lab = self.client(lambda r: Response(listed if '?' in r.full_url else V['resource']), token)
        example.list_station_catalogs(lab, selected['query'])
        selected['revision'] = V['id']
        example.inspect_station_catalog(lab, selected['revision'])
        self.assertIn('q=Original', self.calls[0].full_url)
        self.assertTrue(self.calls[1].full_url.endswith('/' + V['id']))


if __name__ == '__main__': unittest.main(verbosity=2)
