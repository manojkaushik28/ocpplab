"""Actual SDK and retained estimate examples; controlled source-shaped DTOs only."""
from pathlib import Path
import copy
import importlib.util
import json
import sys
import unittest
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('evcharginglab', ROOT / 'packages/clients/python/evcharginglab/__init__.py', submodule_search_locations=[str(ROOT / 'packages/clients/python/evcharginglab')])
sdk = importlib.util.module_from_spec(spec); sys.modules[spec.name] = sdk; spec.loader.exec_module(sdk)
for name in ['test_tariffs', 'session_costs']:
    spec = importlib.util.spec_from_file_location(name, ROOT / ('packages/clients/examples/' + name + '.py'))
    module = importlib.util.module_from_spec(spec); sys.modules[spec.name] = module; spec.loader.exec_module(module)
example = sys.modules['session_costs']
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class CostReadExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []; owner = self
        class Opener:
            def open(self, request, timeout): owner.calls.append(request); return reply(request)
        lab.opener = Opener(); return lab
    def read(self, lab): return example.read_session_costs(lab, V['scope'], V['sessionId'])
    def captured(self, detail=None):
        detail = V['known'] if detail is None else detail
        metadata = {k: copy.deepcopy(v) for k, v in detail.items() if k != 'observation'}
        page = copy.deepcopy(V['normal']); page.update(items=[{**metadata, 'payloadState': 'Available'}], matchedCount=1, returnedCount=1, truncated=False)
        return {'selectedScope': dict(V['scope']), 'sessionId': V['sessionId'], 'observation': page}
    def inspect(self, lab, detail=None): return example.inspect_session_cost(lab, self.captured(detail), V['estimateId'])
    def invalid(self, value):
        with self.assertRaises(sdk.LabError) as raised: self.inspect(self.client(lambda _: Response(value)))
        self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')

    def test_exact_scoped_session_and_estimate_get_no_preview_save_export(self):
        lab = self.client(lambda _: Response(V['normal'] if len(self.calls) == 1 else V['known']))
        result = example.inspect_session_cost(lab, self.read(lab), V['estimateId'])
        self.assertEqual(result['estimate'], V['known']); self.assertEqual(result['testTotal'], '18.00')
        for r, path in zip(self.calls, ['/v1/workspaces/owned/environments/local/session-history/' + V['sessionId'] + '/cost-estimates', '/v1/workspaces/owned/environments/local/session-cost-estimates/' + V['estimateId']]):
            self.assertEqual(urlsplit(r.full_url).path, path); self.assertEqual(urlsplit(r.full_url).query, ''); self.assertEqual(r.method, 'GET'); self.assertIsNone(r.data)
        self.assertEqual(len(self.calls), 2)

    def test_zero_halfup_ties_large_minor_amounts_preserve_strings_no_float(self):
        for detail in [V['zero'], V['ties'], V['large']]:
            result = self.inspect(self.client(lambda _: Response(detail)), detail)
            self.assertEqual(result['testTotal'], detail['observation']['breakdown']['total']); self.assertIsInstance(result['testTotal'], str); self.assertEqual(result['estimate'], detail)
        self.assertEqual(V['zero']['observation']['breakdown']['total'], '0.00'); self.assertEqual(V['ties']['observation']['breakdown']['total'], '0.02')
        self.assertTrue(V['ties']['observation']['breakdown']['components'][0]['tie']); self.assertGreater(len(V['large']['observation']['breakdown']['totalMinor']), 16)

    def test_flat_known_keeps_unused_unknown_quantities_and_original_failed_gate(self):
        detail = V['flatOnly']; result = self.inspect(self.client(lambda _: Response(detail)), detail)
        self.assertEqual(result['testTotal'], '1.00'); self.assertEqual(result['estimate']['observation']['basis']['state'], 'Unknown')
        self.assertIsNone(result['estimate']['observation']['basis']['energyWh'])
        self.assertEqual((result['estimate']['observation']['basis']['runState'], result['estimate']['observation']['basis']['recordedGate']), ('Failed', 'Blocked')); self.assertNotIn('gate', result)

    def test_unavailable_metadata_explicit_get503_never_zero_or_reconstructed_preview(self):
        lab = self.client(lambda _: Response(V['normal']) if len(self.calls) == 1 else Response({'error': {'code': 'COST_EVIDENCE_UNAVAILABLE', 'message': 'Controlled payload unavailable', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, 503))
        read = self.read(lab); self.assertEqual(read['observation']['items'][1]['payloadState'], 'Unavailable')
        with self.assertRaises(sdk.LabError) as raised: example.inspect_session_cost(lab, read, V['unavailableId'])
        self.assertEqual((raised.exception.code, raised.exception.status), ('COST_EVIDENCE_UNAVAILABLE', 503)); self.assertEqual(len(self.calls), 2)

    def test_bounded_empty_and_truncated_metadata_window_no_cursor_or_price(self):
        for value in [V['bound'], V['empty'], {**V['bound'], 'matchedCount': 200, 'truncated': False}]:
            result = self.read(self.client(lambda _: Response(value)))
            self.assertEqual(result['observation'], value); self.assertNotIn('testTotal', result); self.assertNotIn('nextCursor', result['observation'])

    def test_metadata_before_token_callback_normalized_time_no_newer_association(self):
        captured = self.captured(); value = copy.deepcopy(V['known']); value['createdAt'] = '2026-12-28T01:00:00.000000+01:00'
        lab = self.client(lambda _: Response(value), token=lambda: captured['observation']['items'][0].update(associationRevisionId='changed@2') or 'controlled')
        result = example.inspect_session_cost(lab, captured, V['estimateId'])
        self.assertEqual(result['estimate'], value); self.assertEqual(result['estimate']['observation']['tariff']['revisionId'], V['known']['observation']['tariff']['revisionId'])

    def test_foreign_session_estimate_association_hash_creator_metadata_reject(self):
        for key, new in [('sessionId', V['sessionId'].replace('.9007199254740993', '.2')), ('id', 'other-estimate'), ('associationRevisionId', 'other@2'), ('evidenceFingerprint', 'f' * 64), ('createdBy', 'different'), ('createdAt', '2026-12-29T00:00:00Z')]:
            value = copy.deepcopy(V['known']); value[key] = new; self.invalid(value)

    def test_scope_original_attempt_tariff_unknown_missing_basis_no_definitive_total(self):
        for mutate in [lambda v: v['observation']['basis']['scope'].update(workspaceId='foreign'), lambda v: v['observation']['basis'].update(startRequestSequence='2'),
                       lambda v: v['observation']['basis'].update(runId='other-run'), lambda v: v['observation']['association'].update(revisionId='other@2'),
                       lambda v: v['observation']['tariff']['partyContext'].update(environmentId='foreign'), lambda v: v['observation']['association']['definition'].update(tariffRevisionId='other@2'),
                       lambda v: v['observation'].update(state='Unknown', breakdown=None), lambda v: v['observation']['basis']['originalBinding'].update(state='Unknown')]:
            value = copy.deepcopy(V['known']); mutate(value); self.invalid(value)

    def test_numeric_exponent_money_component_tax_total_inconsistency_no_repair(self):
        for mutate in [lambda v: v['observation']['breakdown'].update(total=18), lambda v: v['observation']['breakdown'].update(totalMinor='1e3'),
                       lambda v: v['observation']['breakdown'].update(total='18.0'), lambda v: v['observation']['breakdown'].update(total='19.00', totalMinor='1900'),
                       lambda v: v['observation']['components'][0].update(amount='99.00'), lambda v: v['observation']['tariff']['definition']['components'][0].update(rate=8.5),
                       lambda v: v['observation']['breakdown']['components'][0].update(quantity='0'), lambda v: v['observation']['breakdown']['tax'].update(basisPoints=0),
                       lambda v: v['observation']['tariff']['definition']['components'][0].update(kind={})]:
            value = copy.deepcopy(V['known']); mutate(value); self.invalid(value)

    def test_list_session_counts_state_duplicate_order_and_missing_metadata(self):
        for mutate in [lambda v: v.update(sessionId=V['sessionId'].replace('.9007199254740993', '.2')), lambda v: v.update(returnedCount=0),
                       lambda v: v.update(truncated=True), lambda v: v['items'][0].update(payloadState='Unknown'), lambda v: v['items'].__setitem__(1, v['items'][0]),
                       lambda v: v['items'].reverse(), lambda v: v['items'].__setitem__(0, None), lambda v: v['items'][0].pop('evidenceFingerprint')]:
            value = copy.deepcopy(V['normal']); mutate(value)
            with self.assertRaises(sdk.LabError) as raised: self.read(self.client(lambda _: Response(value)))
            self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')

    def test_invalid_unselected_identity_and_int64_overflow_before_token(self):
        tokens = []; lab = self.client(lambda _: Response(V['normal']), token=lambda: tokens.append('called') or 'controlled')
        run = V['sessionId'].split('.')[0]
        for session in [run + '.0', run + '.01', run + '.9223372036854775808', '../bad']:
            with self.assertRaises(sdk.LabError) as raised: example.read_session_costs(lab, V['scope'], session)
            self.assertEqual(raised.exception.code, 'VALIDATION_FAILED')
        with self.assertRaises(sdk.LabError) as raised: example.inspect_session_cost(lab, self.captured(), 'outside-selected-window')
        self.assertEqual(raised.exception.code, 'VALIDATION_FAILED'); self.assertEqual(self.calls, []); self.assertEqual(tokens, [])

    def test_current_denial_expiry_unavailable_storage_transport_preserve_no_fallback(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (410, 'EVIDENCE_EXPIRED'), (503, 'COST_EVIDENCE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'message': 'Controlled denial', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as raised: self.read(lab)
            self.assertEqual((raised.exception.code, raised.exception.status), (code, status)); self.assertEqual(len(self.calls), 1)
        for status, code in [(403, 'ACCESS_DENIED'), (410, 'EVIDENCE_EXPIRED'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'message': 'Controlled original detail denial', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as raised: self.inspect(lab)
            self.assertEqual((raised.exception.code, raised.exception.status), (code, status)); self.assertEqual(len(self.calls), 1)
        original = OSError('controlled unavailable transport')
        def unavailable(_): raise original
        lab = self.client(unavailable)
        with self.assertRaises(OSError) as raised: self.inspect(lab)
        self.assertIs(raised.exception, original); self.assertEqual(len(self.calls), 1)


if __name__ == '__main__': unittest.main(verbosity=2)
