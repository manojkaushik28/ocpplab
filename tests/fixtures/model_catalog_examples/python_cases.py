"""Actual SDK and checked-in functions with source-contract shaped responses."""
from pathlib import Path
import copy
import hashlib
import importlib.util
import json
import sys
import unittest

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('evcharginglab', ROOT / 'packages/clients/python/evcharginglab/__init__.py', submodule_search_locations=[str(ROOT / 'packages/clients/python/evcharginglab')])
sdk = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = sdk
spec.loader.exec_module(sdk)
spec = importlib.util.spec_from_file_location('model_example', ROOT / 'packages/clients/examples/model_catalog.py')
example = importlib.util.module_from_spec(spec)
spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


def canonical(value): return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def window(query):
    items = [item for item in V['items'] if
             (not query['q'] or query['q'].lower() in (item['title'] + ' ' + item['description'] + ' ' + item['definition']['name']).lower())
             and (not query['kind'] or item['definition']['kind'] == query['kind'])
             and (not query['connectorType'] or item['definition']['connectorType'] == query['connectorType'])
             and (not query['publisher'] or query['publisher'].lower() in item['source']['publisher'].lower())
             and (not query['protocol'] or item['protocol'] == query['protocol'])]
    return {**V['window'], 'query': query, 'items': items, 'total': len(items)}


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class ModelExamples(unittest.TestCase):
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

    def test_three_original_contract_definitions_and_exact_detail_use_only_scoped_gets(self):
        lab = self.client(lambda r: Response(V['window'] if '?' in r.full_url else V['items'][1]))
        listed = example.list_original_models(lab)
        self.assertEqual(listed['total'], 3)
        self.assertEqual(example.inspect_original_model(lab, listed['items'][1]), V['items'][1])
        self.assertEqual([r.method for r in self.calls], ['GET', 'GET'])
        self.assertTrue(all('/v1/workspaces/owned/environments/local/model-catalog' in r.full_url for r in self.calls))
        self.assertTrue(self.calls[1].full_url.endswith('/' + V['items'][1]['id']))
        self.assertNotIn('?', self.calls[1].full_url)
        for request in self.calls:
            self.assertIsNone(request.data)
            self.assertIsNone(request.get_header('Idempotency-key'))

    def test_five_finite_filters_match_current_fields_and_empty_chademo_is_not_missing_source(self):
        for filters in [{'q': ' DC '}, {'kind': 'AC'}, {'connectorType': 'CCS2'}, {'publisher': 'ev lab'}, {'protocol': 'OCPP 1.6J'}, {'connectorType': 'CHAdeMO'}, {'q': '  '}]:
            query = {**V['emptyQuery'], **{k: v.strip() for k, v in filters.items()}}
            lab = self.client(lambda _: Response(window(query)))
            result = example.list_original_models(lab, filters)
            self.assertEqual(result['query'], query)
            self.assertEqual(result['items'], window(query)['items'])
            if filters.get('connectorType') == 'CHAdeMO': self.assertEqual(result['total'], 0)
            self.assertEqual(len(self.calls), 1)

    def test_changed_catalog_revision_item_definition_or_source_cannot_replace_selection(self):
        changed = copy.deepcopy(V['items'][0])
        changed['definition']['name'] = 'Changed original'
        changed['definitionSha256'] = hashlib.sha256(canonical(changed['definition']).encode()).hexdigest()
        source = copy.deepcopy(V['items'][0])
        source['source']['attribution'] = 'Changed source wording'
        for value in [{**V['items'][0], 'catalogRevision': 'evlab-original-models@2'}, {**V['items'][0], 'revision': 2}, changed, source, V['items'][1]]:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.inspect_original_model(lab, V['items'][0])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
            self.assertEqual(len(self.calls), 1)

    def test_definition_hash_topology_protocol_source_and_qualification_tampering_rejected(self):
        item = V['items'][0]
        false_id = copy.deepcopy(item)
        false_id['definition']['evses'][0]['evseId'] = True
        false_id['definitionSha256'] = hashlib.sha256(canonical(false_id['definition']).encode()).hexdigest()
        bad = [false_id, {**item, 'definitionSha256': '0' * 64}, {**item, 'definition': {**item['definition'], 'evses': []}},
               {**item, 'source': {**item['source'], 'publisher': 'External OEM'}}, {**item, 'protocol': 'OCPP 2.0.1'},
               {**item, 'claims': {**item['claims'], 'physicalCapability': 'Qualified'}},
               {**item, 'definition': {**item['definition'], 'maxPowerKw': 500}},
               {**item, 'definition': {**item['definition'], 'remoteUrl': 'not-fetched'}}, None]
        for value in bad:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.inspect_original_model(lab, item)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_list_query_count_duplicates_foreign_filter_source_and_paging_rejected(self):
        w, item = V['window'], V['items'][0]
        bad = [{**w, 'query': {}}, {**w, 'total': 4}, {**w, 'items': [item, item], 'total': 2},
               {**w, 'nextCursor': 'invented'}, {**w, 'source': {**w['source'], 'kind': 'external'}},
               {**window({**V['emptyQuery'], 'kind': 'AC'}), 'items': [V['items'][1]], 'total': 1}]
        for value in bad:
            filters = {'kind': 'AC'} if value['query'].get('kind') == 'AC' else {}
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.list_original_models(lab, filters)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
            self.assertEqual(len(self.calls), 1)

    def test_invalid_filters_deny_before_token_or_transport(self):
        tokens = []
        lab = self.client(lambda _: self.fail('NO_TRANSPORT'), lambda: tokens.append(True) or 'unused')
        for filters in [{'cursor': 'bad'}, {'q': 'x' * 121}, {'q': 'x\n'}, {'q': '😀' * 61}, {'kind': 'Other'}, {'protocol': 'OCPP 2.0.1'}, {'connectorType': 'Other'}]:
            with self.assertRaises(sdk.LabError) as caught: example.list_original_models(lab, filters)
            self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        self.assertEqual(tokens, [])
        self.assertEqual(self.calls, [])

    def test_malformed_caller_selection_never_reads_or_creates(self):
        tokens = []
        lab = self.client(lambda _: self.fail('NO_TRANSPORT'), lambda: tokens.append(True) or 'unused')
        item = V['items'][0]
        for value in [None, {**item, 'id': 'external'}, {**item, 'definitionSha256': 'bad'}, {**item, 'definition': {**item['definition'], 'name': 'Unbound edit'}}]:
            with self.assertRaises(sdk.LabError) as caught: example.inspect_original_model(lab, value)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
        self.assertEqual(tokens, [])
        self.assertEqual(self.calls, [])

    def test_credential_callback_does_not_retarget_original_selection_or_filter(self):
        selected = copy.deepcopy(V['items'][0])
        filters = {'kind': 'AC'}
        def token():
            selected['definition']['name'] = 'Changed draft'
            filters['kind'] = 'DC'
            return 'controlled'
        lab = self.client(lambda _: Response(window({**V['emptyQuery'], 'kind': 'AC'})), token)
        example.list_original_models(lab, filters)
        self.assertIn('kind=AC', self.calls[0].full_url)
        selected = copy.deepcopy(V['items'][0])
        lab = self.client(lambda _: Response(V['items'][0]), token)
        self.assertEqual(example.inspect_original_model(lab, selected), V['items'][0])
        self.assertEqual(selected['definition']['name'], 'Changed draft')

    def test_access_absence_storage_errors_do_not_read_again_or_materialize(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            for read in [lambda lab: example.list_original_models(lab), lambda lab: example.inspect_original_model(lab, V['items'][0])]:
                lab = self.client(lambda _: Response({'error': {'code': code, 'requestId': 'controlled'}}, status))
                with self.assertRaises(sdk.LabError) as caught: read(lab)
                self.assertEqual((caught.exception.status, caught.exception.code, caught.exception.request_id), (status, code, 'controlled'))
                self.assertEqual(len(self.calls), 1)

    def test_transport_uncertainty_preserves_error_identity_and_prior_selection_only_as_history(self):
        failure = OSError('Controlled read loss')
        def reply(_):
            if len(self.calls) == 1: return Response(V['window'])
            raise failure
        lab = self.client(reply)
        original = example.list_original_models(lab)
        with self.assertRaises(OSError) as caught: example.inspect_original_model(lab, original['items'][0])
        self.assertIs(caught.exception, failure)
        self.assertEqual(original['total'], 3)
        self.assertEqual(len(self.calls), 2)

    def test_exact_original_ac_decimal_and_all_provenance_fields_survive_reads(self):
        for item in V['items']:
            lab = self.client(lambda _: Response(item))
            result = example.inspect_original_model(lab, item)
            self.assertEqual(canonical(result), canonical(item))
            self.assertEqual(result['source']['media']['kind'], 'project-diagram')
            self.assertEqual(result['claims']['vendorEndorsement'], 'Not claimed')
        self.assertEqual(V['items'][0]['definition']['maxPowerKw'], 7.4)


if __name__ == '__main__': unittest.main(verbosity=2)
