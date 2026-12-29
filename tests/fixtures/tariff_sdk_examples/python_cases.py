"""Actual urllib SDK and exact published functions, all transport controlled."""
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
spec = importlib.util.spec_from_file_location('tariff_example', ROOT / 'packages/clients/examples/test_tariffs.py')
example = importlib.util.module_from_spec(spec)
spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())  # Produced by the unchanged pure contract in TS controls.


class Response:
    def __init__(self, value, status=200):
        self.body = json.dumps(value).encode()
        self.status = status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class TariffExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []
        owner = self
        class Opener:
            def open(self, request, timeout):
                owner.calls.append(request)
                return reply(request)
        lab.opener = Opener()
        return lab

    def test_bounded_list_and_exact_historical_revision_read(self):
        lab = self.client(lambda r: Response(V['window'] if '/test-tariffs?' in r.full_url else V['resource']))
        listed = example.list_local_tariffs(lab, V['scope'])
        self.assertTrue(listed['truncated'])
        self.assertEqual(listed['matchedCount'], 201)
        observed = example.inspect_tariff(lab, V['scope'], listed['items'][0]['revisionId'])
        self.assertEqual(observed['availability']['state'], 'Retired')
        self.assertFalse(observed['currentHead'])
        self.assertEqual([r.method for r in self.calls], ['GET', 'GET'])
        self.assertIn('store=StationTest&q=', self.calls[0].full_url)
        self.assertTrue(self.calls[1].full_url.endswith('/' + V['id']))

    def test_exact_authored_request_and_normalized_response(self):
        lab = self.client(lambda _: Response(V['known']))
        observed = example.preview_authored_tariff(lab, V['definition'], V['quantities'])
        self.assertEqual(example.definitive_total(observed), '18.00')
        self.assertEqual(observed['definition']['components'][0]['rate'], '8.5')
        self.assertFalse(observed['persisted'])
        self.assertFalse(observed['dispatched'])
        self.assertEqual(len(self.calls), 1)
        request = self.calls[0]
        self.assertEqual(request.method, 'POST')
        self.assertTrue(request.full_url.endswith('/test-tariffs/preview'))
        self.assertIsNone(request.get_header('Idempotency-key'))
        self.assertEqual(json.loads(request.data), {'definition': V['definition'], 'quantities': V['quantities']})

    def test_source_contract_half_up_known_zero_and_large_decimal_strings(self):
        for definition, quantities, name, expected in [
            (V['tieDefinition'], {'energyWh': '100'}, 'tie', '0.02'),
            (V['actualZeroDefinition'], {'energyWh': '0'}, 'actualZero', '0.00'),
            (V['largeDefinition'], {'energyWh': '9007199254740991'}, 'large', V['large']['breakdown']['total']),
        ]:
            lab = self.client(lambda _: Response(V[name]))
            self.assertEqual(example.definitive_total(example.preview_authored_tariff(lab, definition, quantities)), expected)
            self.assertEqual(len(self.calls), 1)
        self.assertGreater(len(V['large']['breakdown']['totalMinor']), 16)
        self.assertTrue(V['tie']['breakdown']['components'][0]['tie'])
        self.assertTrue(V['tie']['breakdown']['components'][1]['tie'])

    def test_explicit_null_selection_keeps_unknown_not_zero(self):
        lab = self.client(lambda _: Response(V['unknown']))
        value = example.preview_session_cost(lab, V['scope'], V['session'])
        self.assertIsNone(example.definitive_total(value))
        self.assertEqual(value['reasonCodes'], ['NO_ASSOCIATION'])
        self.assertEqual(value['components'][0]['state'], 'NotConfigured')
        self.assertEqual(json.loads(self.calls[0].data), {'associationRevisionId': None})
        self.assertTrue(self.calls[0].full_url.endswith('/' + V['session'] + '/cost-preview'))
        self.assertEqual(len(self.calls), 1)

    def test_partial_known_line_is_not_a_total(self):
        value = copy.deepcopy(V['unknown'])
        value.update(reasonCodes=['ENERGY_UNAVAILABLE'], association=V['association'], tariff=V['resource'])
        value['components'][0].update(state='Unknown', rate='8.5', reasonCodes=['ENERGY_UNAVAILABLE'])
        value['components'][2].update(state='Known', rate='1', amount='1.00', amountMinor='100', line=V['known']['breakdown']['components'][2])
        lab = self.client(lambda _: Response(value))
        observed = example.preview_session_cost(lab, V['scope'], V['session'], V['id'])
        self.assertEqual(observed['components'][2]['amount'], '1.00')
        self.assertIsNone(example.definitive_total(observed))
        self.assertEqual(observed['reasonCodes'], ['ENERGY_UNAVAILABLE'])
        self.assertEqual(json.loads(self.calls[0].data), {'associationRevisionId': V['id']})

    def test_foreign_revision_scope_original_session_and_count_rejected(self):
        resource = copy.deepcopy(V['resource'])
        resource['revisionId'] = V['id'].replace('@1', '@2')
        foreign = copy.deepcopy(V['resource'])
        foreign['partyContext']['workspaceId'] = 'foreign'
        session = copy.deepcopy(V['unknown'])
        session['basis']['sessionId'] = V['session'].replace('.3', '.4')
        for response, action in [
            (resource, lambda lab: example.inspect_tariff(lab, V['scope'], V['id'])),
            (foreign, lambda lab: example.inspect_tariff(lab, V['scope'], V['id'])),
            ({**V['window'], 'returnedCount': 2}, lambda lab: example.list_local_tariffs(lab, V['scope'])),
            (session, lambda lab: example.preview_session_cost(lab, V['scope'], V['session'])),
        ]:
            lab = self.client(lambda _: Response(response))
            with self.assertRaises(sdk.LabError) as caught: action(lab)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
            self.assertEqual(len(self.calls), 1)

    def test_bad_numeric_exponent_and_newline_input_never_reads_token(self):
        tokens = []
        lab = self.client(lambda _: self.fail('NO_TRANSPORT'), token=lambda: tokens.append(True) or 'unused')
        for rate in [8.5, '1e2', '1.0\n']:
            definition = {**V['definition'], 'components': [{'kind': 'Flat', 'rate': rate}]}
            with self.assertRaises(sdk.LabError) as caught: example.preview_authored_tariff(lab, definition, {})
            self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        for energy in [0, '1e2', '01', '1\n']:
            with self.assertRaises(sdk.LabError): example.preview_authored_tariff(lab, V['definition'], {'energyWh': energy})
        self.assertEqual(tokens, [])
        self.assertEqual(self.calls, [])

    def test_missing_quantity_is_not_inserted_and_api_validation_propagates(self):
        lab = self.client(lambda _: Response({'error': {'code': 'VALIDATION_FAILED'}}, 400))
        with self.assertRaises(sdk.LabError) as caught: example.preview_authored_tariff(lab, V['definition'], {})
        self.assertEqual((caught.exception.code, caught.exception.status), ('VALIDATION_FAILED', 400))
        self.assertEqual(json.loads(self.calls[0].data)['quantities'], {})
        self.assertEqual(len(self.calls), 1)

    def test_authority_expiry_storage_and_uncertainty_never_fall_back(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (410, 'EVIDENCE_EXPIRED'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as caught: example.preview_session_cost(lab, V['scope'], V['session'])
            self.assertEqual((caught.exception.code, caught.exception.status, caught.exception.request_id), (code, status, 'controlled'))
            self.assertEqual(len(self.calls), 1)
        failure = OSError('Controlled transport loss')
        def failed(_): raise failure
        lab = self.client(failed)
        with self.assertRaises(OSError) as caught: example.preview_authored_tariff(lab, V['definition'], V['quantities'])
        self.assertIs(caught.exception, failure)
        self.assertEqual(len(self.calls), 1)

    def test_malformed_exact_totals_and_false_no_write_witnesses_reject(self):
        cases = [{**V['known'], 'persisted': True}, {**V['known'], 'dispatched': True},
                 {**V['known'], 'breakdown': {**V['known']['breakdown'], 'currency': 'USD'}},
                 {**V['known'], 'breakdown': {**V['known']['breakdown'], 'totalMinor': 1800}},
                 {**V['known'], 'breakdown': {**V['known']['breakdown'], 'total': '18.01'}},
                 {**V['known'], 'breakdown': {**V['known']['breakdown'], 'tax': '2.75'}}]
        for value in cases:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.preview_authored_tariff(lab, V['definition'], V['quantities'])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
        with self.assertRaises(sdk.LabError): example.definitive_total({**V['unknown'], 'breakdown': V['known']['breakdown']})
        with self.assertRaises(sdk.LabError): example.definitive_total({'state': 'Unknown'})

    def test_original_input_snapshot_survives_credential_callback_mutation(self):
        definition, quantities = copy.deepcopy(V['definition']), dict(V['quantities'])
        selected = dict(V['scope'])
        def token():
            definition['components'][0]['rate'] = '999'
            quantities['energyWh'] = '0'
            selected['workspaceId'] = 'foreign'
            return 'controlled'
        lab = self.client(lambda _: Response(V['known']), token)
        example.preview_authored_tariff(lab, definition, quantities)
        self.assertEqual(json.loads(self.calls[0].data), {'definition': V['definition'], 'quantities': V['quantities']})
        selected['workspaceId'] = 'owned'
        lab = self.client(lambda _: Response(V['unknown']), token)
        self.assertEqual(example.preview_session_cost(lab, selected, V['session'])['basis']['scope']['workspaceId'], 'owned')
        self.assertEqual(selected['workspaceId'], 'foreign')


if __name__ == '__main__': unittest.main(verbosity=2)
