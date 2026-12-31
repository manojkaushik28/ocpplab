"""Actual Python SDK and executable site functions; all HTTP controlled."""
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
spec = importlib.util.spec_from_file_location('site_example', ROOT / 'packages/clients/examples/sites.py')
example = importlib.util.module_from_spec(spec)
spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class SiteExamples(unittest.TestCase):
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

    def test_partial_filtered_page_uses_scoped_get_and_supplied_zero_without_geocoding(self):
        lab = self.client(lambda _: Response(V['first']))
        value = example.read_site_page(lab, V['scope'], {**V['query'], 'countryCode': 'in'})
        self.assertIsNone(value['matchedCount'])
        self.assertEqual(value['sources'][0]['matchedCount'], 2)
        self.assertIsNone(value['sources'][1]['matchedCount'])
        self.assertEqual((value['items'][0]['latitude'], value['items'][0]['longitude']), (0, 0))
        self.assertIsNone(value['items'][0]['favorite'])
        request = self.calls[0]
        self.assertEqual(request.method, 'GET')
        self.assertIsNone(request.data)
        self.assertIn('/v1/workspaces/owned/environments/local/sites?', request.full_url)
        self.assertIn('source=All', request.full_url)
        self.assertIn('countryCode=IN', request.full_url)
        self.assertNotIn('hasCoordinates=', request.full_url)
        self.assertNotIn('cursor=', request.full_url)
        self.assertEqual(len(self.calls), 1)

    def test_explicit_next_page_preserves_query_scope_and_later_missing_coordinate_observation(self):
        lab = self.client(lambda _: Response(V['second']))
        value = example.next_site_page(lab, V['first'])
        self.assertEqual(value['query'], V['query'])
        self.assertNotEqual(value['evaluatedAt'], V['first']['evaluatedAt'])
        self.assertIsNone(value['items'][0]['latitude'])
        self.assertIsNone(value['items'][0]['longitude'])
        self.assertIsNone(example.next_site_page(lab, value))
        self.assertEqual(len(self.calls), 1)
        for field in ['cursor=opaque-first', 'q=North', 'sort=name-asc', 'limit=1']:
            self.assertIn(field, self.calls[0].full_url)

    def test_cursor_rejection_never_auto_restarts_but_explicit_same_query_first_page_can(self):
        def reply(_):
            if len(self.calls) == 1: return Response({'error': {'code': 'VALIDATION_FAILED', 'fieldErrors': {'cursor': 'Apply first page'}, 'requestId': 'controlled'}}, 400)
            return Response(V['first'])
        lab = self.client(reply)
        original = copy.deepcopy(V['first'])
        with self.assertRaises(sdk.LabError) as caught: example.next_site_page(lab, original)
        self.assertEqual((caught.exception.status, caught.exception.code), (400, 'VALIDATION_FAILED'))
        self.assertIn('cursor', caught.exception.field_errors)
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(original['nextCursor'], 'opaque-first')
        self.assertEqual(example.read_site_page(lab, original['scope'], original['query'])['query'], V['query'])
        self.assertNotIn('cursor=', self.calls[1].full_url)
        self.assertEqual(len(self.calls), 2)

    def test_managed_unknown_total_is_not_complete_simulated_zero(self):
        complete = copy.deepcopy(V['second'])
        complete['query']['source'] = 'Simulated'
        complete.update(items=[], completeness='Complete', matchedCount=0, sources=[{**complete['sources'][0], 'matchedCount': 0}])
        for value in [V['managed'], complete]:
            lab = self.client(lambda _: Response(value))
            observed = example.read_site_page(lab, V['scope'], value['query'])
            self.assertEqual(observed['items'], [])
            self.assertEqual(observed['matchedCount'], None if value['query']['source'] == 'Managed' else 0)

    def test_human_favorites_are_not_inherited_by_machine_and_no_favorite_write_occurs(self):
        lab = self.client(lambda _: Response({'error': {'code': 'HUMAN_PREFERENCE_REQUIRED'}}, 403))
        with self.assertRaises(sdk.LabError) as caught: example.read_site_page(lab, V['scope'], {'favoritesOnly': True})
        self.assertEqual((caught.exception.status, caught.exception.code), (403, 'HUMAN_PREFERENCE_REQUIRED'))
        self.assertEqual(len(self.calls), 1)
        human = copy.deepcopy(V['first'])
        human['query']['favoritesOnly'] = True
        human['personalPreferences'] = 'Available'
        human['items'][0].update(favorite=True, favoriteRevision=4)
        lab = self.client(lambda _: Response(human))
        self.assertTrue(example.read_site_page(lab, V['scope'], human['query'])['items'][0]['favorite'])
        self.assertEqual([r.method for r in self.calls], ['GET'])

    def test_current_detail_exact_revision_guard_then_separate_explicit_current_read(self):
        lab = self.client(lambda _: Response({**V['detail'], 'revision': 4}))
        with self.assertRaises(sdk.LabError) as caught: example.inspect_site(lab, V['scope'], 'site-a', expected_revision=3)
        self.assertEqual((caught.exception.code, caught.exception.status), ('SITE_REVISION_CHANGED', 0))
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(example.inspect_site(lab, V['scope'], 'site-a')['revision'], 4)
        self.assertEqual([r.method for r in self.calls], ['GET', 'GET'])
        self.assertTrue(all(r.full_url.endswith('/sites/site-a') for r in self.calls))
        archived = {**V['detail'], 'archivedAt': '2026-12-28T00:00:00.123456+00:00'}
        lab = self.client(lambda _: Response(archived))
        self.assertEqual(example.inspect_site(lab, V['scope'], 'site-a', expected_revision=3)['archivedAt'], archived['archivedAt'])

    def test_scope_query_id_duplicate_rows_and_machine_preference_leak_refused(self):
        foreign = {**V['first'], 'scope': {**V['scope'], 'workspaceId': 'foreign'}}
        leaked = copy.deepcopy(V['first'])
        leaked['items'][0].update(favorite=False, favoriteRevision=0)
        duplicate = {**V['first'], 'query': {**V['query'], 'limit': 2}, 'items': [V['first']['items'][0]] * 2}
        for value in [foreign, {**V['first'], 'query': {**V['query'], 'q': 'different'}}, leaked, duplicate]:
            lab = self.client(lambda _: Response(value))
            filters = {**V['query'], 'limit': 2} if len(value['items']) == 2 else V['query']
            with self.assertRaises(sdk.LabError) as caught: example.read_site_page(lab, V['scope'], filters)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
        for value in [{**V['detail'], 'id': 'foreign'}, {**V['detail'], 'scope': {**V['scope'], 'environmentId': 'other'}}]:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError): example.inspect_site(lab, V['scope'], 'site-a')

    def test_coordinates_do_not_coerce_null_string_out_of_range_or_boolean_to_an_origin(self):
        for lat, lon in [(None, 0), ('0', 0), (91, 0), (0, -181), (True, 0), (float('nan'), 0)]:
            lab = self.client(lambda _: Response({**V['detail'], 'latitude': lat, 'longitude': lon}))
            with self.assertRaises(sdk.LabError): example.inspect_site(lab, V['scope'], 'site-a')
        for lat, lon in [(None, None), (90, -180), (0, 0)]:
            lab = self.client(lambda _: Response({**V['detail'], 'latitude': lat, 'longitude': lon}))
            value = example.inspect_site(lab, V['scope'], 'site-a')
            self.assertEqual((value['latitude'], value['longitude']), (lat, lon))

    def test_invalid_filters_cursor_revision_refuse_before_token_or_transport(self):
        tokens = []
        lab = self.client(lambda _: self.fail('NO_TRANSPORT'), lambda: tokens.append(True) or 'unused')
        for filters in [{'source': 'Physical'}, {'limit': 0}, {'limit': 201}, {'connection': 'Online'}, {'countryCode': 'IND'}, {'q': 'x\n'}, {'q': '😀' * 61}, {'hasCoordinates': 0}, {'cursor': 'wrong-place'}]:
            with self.assertRaises(sdk.LabError) as caught: example.read_site_page(lab, V['scope'], filters)
            self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        with self.assertRaises(sdk.LabError): example.read_site_page(lab, V['scope'], cursor='x\n')
        with self.assertRaises(sdk.LabError): example.inspect_site(lab, V['scope'], 'site-a', expected_revision=0)
        self.assertEqual(tokens, [])
        self.assertEqual(self.calls, [])

    def test_source_count_unknowns_connection_inventory_and_self_loop_are_not_weakened(self):
        missing = copy.deepcopy(V['first'])
        del missing['matchedCount']
        counts = copy.deepcopy(V['first'])
        counts['items'][0]['connectionCounts'] = {'Ready': 2}
        managed = copy.deepcopy(V['first'])
        managed['sources'][1]['matchedCount'] = 0
        for value in [missing, {**V['first'], 'completeness': 'Complete', 'matchedCount': 2}, counts, managed, {**V['first'], 'nextCursor': '  '}]:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.read_site_page(lab, V['scope'], V['query'])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
        false_zero = copy.deepcopy(V['second'])
        false_zero['query']['source'] = 'Simulated'
        false_zero.update(items=[], sources=[{**false_zero['sources'][0], 'matchedCount': 0}], completeness='Complete', matchedCount=False)
        lab = self.client(lambda _: Response(false_zero))
        with self.assertRaises(sdk.LabError): example.read_site_page(lab, V['scope'], false_zero['query'])
        lab = self.client(lambda _: Response(V['first']))
        with self.assertRaises(sdk.LabError): example.next_site_page(lab, V['first'])
        self.assertEqual(len(self.calls), 1)

    def test_access_absence_storage_and_transport_errors_no_restart_or_stale_success(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as caught: example.next_site_page(lab, V['first'])
            self.assertEqual((caught.exception.status, caught.exception.code, caught.exception.request_id), (status, code, 'controlled'))
            self.assertEqual(len(self.calls), 1)
        failure = OSError('Controlled read loss')
        def failed(_): raise failure
        lab = self.client(failed)
        with self.assertRaises(OSError) as caught: example.inspect_site(lab, V['scope'], 'site-a')
        self.assertIs(caught.exception, failure)
        self.assertEqual(len(self.calls), 1)

    def test_caller_mutation_during_credential_callback_does_not_change_query_scope_or_cursor(self):
        original = copy.deepcopy(V['first'])
        def token():
            original['query']['q'] = 'Changed'
            original['nextCursor'] = 'changed'
            original['scope']['workspaceId'] = 'other'
            return 'controlled'
        lab = self.client(lambda _: Response(V['second']), token)
        self.assertEqual(example.next_site_page(lab, original)['scope'], V['scope'])
        self.assertIn('q=North', self.calls[0].full_url)
        self.assertIn('cursor=opaque-first', self.calls[0].full_url)


if __name__ == '__main__': unittest.main(verbosity=2)
