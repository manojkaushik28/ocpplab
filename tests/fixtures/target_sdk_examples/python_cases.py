"""Actual SDK plus separate internal target examples, controlled HTTP only."""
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
spec = importlib.util.spec_from_file_location('target_example', ROOT / 'packages/clients/examples/internal_targets.py')
example = importlib.util.module_from_spec(spec); spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value, ensure_ascii=False).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class TargetExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []; owner = self
        class Opener:
            def open(self, request, timeout): owner.calls.append(request); return reply(request)
        lab.opener = Opener(); return lab
    def read(self, lab): return example.read_internal_targets(lab, V['scope'])
    def captured(self): return {'selectedScope': dict(V['scope']), 'protocol': 'OCPP 1.6J', 'observation': copy.deepcopy(V['normal'])}
    def invalid(self, value, version201=False):
        lab = self.client(lambda _: Response(value))
        with self.assertRaises(sdk.LabError) as raised:
            if version201: example.read_internal_targets201(lab, V['scope'])
            else: self.read(lab)
        self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')

    def test_exact_scoped_legacy_list_and_selected_original_get(self):
        lab = self.client(lambda _: Response(V['normal'] if len(self.calls) == 1 else V['normal']['items'][0]))
        read = self.read(lab); detail = example.inspect_internal_target(lab, read, 'internal-reference@1')
        self.assertEqual(detail['target'], V['normal']['items'][0]); self.assertEqual(detail['selectedScope'], V['scope'])
        for r, path in zip(self.calls, ['/v1/workspaces/owned/environments/local/targets', '/v1/workspaces/owned/environments/local/targets/internal-reference@1']):
            self.assertEqual(urlsplit(r.full_url).path, path); self.assertEqual(urlsplit(r.full_url).query, ''); self.assertEqual(r.method, 'GET'); self.assertIsNone(r.data)
        self.assertEqual(len(self.calls), 2)

    def test_independent_201_list_and_pure_exact_selection_no_detail_request(self):
        lab = self.client(lambda _: Response(V['approved201']))
        read = example.read_internal_targets201(lab, V['scope']); selected = example.select_internal_target201(read, 'ocpp201-internal@1')
        self.assertEqual(selected['target'], V['approved201']['items'][0]); self.assertEqual(selected['protocol'], 'OCPP 2.0.1')
        self.assertEqual(urlsplit(self.calls[0].full_url).path, '/v1/workspaces/owned/environments/local/ocpp201/targets'); self.assertEqual(len(self.calls), 1)

    def test_scope_identity_name_utf8_and_definition_key_order_match_original_digests(self):
        value = copy.deepcopy(V['normal']); value['items'][0]['definition'] = dict(reversed(list(value['items'][0]['definition'].items())))
        self.assertEqual(self.read(self.client(lambda _: Response(value)))['observation'], value)
        value = copy.deepcopy(V['approved201']); row = value['items'][0]; row['name'] = 'Intérnal 201 🔌'
        row['definition'] = dict(reversed(list(row['definition'].items())))
        row['fingerprint'] = example.hashlib.sha256(example._json(['owned', 'local', row['revisionId'], row['name'], 'internal', row['definition']], canonical=True).encode()).hexdigest()
        self.assertEqual(example.read_internal_targets201(self.client(lambda _: Response(value)), V['scope'])['observation'], value)

    def test_empty_protocol_inventories_no_inferred_ready_or_pass(self):
        self.assertEqual(self.read(self.client(lambda _: Response(V['empty'])))['observation'], V['empty'])
        result = example.read_internal_targets201(self.client(lambda _: Response(V['empty201'])), V['scope'])
        self.assertEqual(result['observation'], V['empty201']); self.assertNotIn('ready', result); self.assertNotIn('gate', result)

    def test_no_invented_legacy_row_cap_vs_201_counts_truncation_and_unselected_refusal(self):
        self.assertEqual(len(self.read(self.client(lambda _: Response(V['legacyOver200'])))['observation']['items']), 201)
        lab = self.client(lambda _: Response(V['bound201'])); read = example.read_internal_targets201(lab, V['scope'])
        self.assertEqual((read['observation']['returnedCount'], read['observation']['matchedCount'], read['observation']['truncated']), (200, 201, True))
        self.assertNotIn('nextCursor', read['observation'])
        with self.assertRaises(sdk.LabError) as raised: example.select_internal_target201(read, 'outside-returned-window@1')
        self.assertEqual(raised.exception.code, 'VALIDATION_FAILED'); self.assertEqual(len(self.calls), 1)

    def test_exact_detail_no_new_revision_rename_or_changed_fingerprint_adoption(self):
        for key, value in [('revisionId', 'internal-reference@2'), ('name', 'Different original name'), ('fingerprint', 'f' * 64)]:
            row = copy.deepcopy(V['normal']['items'][0]); row[key] = value
            if key != 'fingerprint':
                d = row['definition']; raw = ['owned', 'local', row['revisionId'], row['name'], 'internal'] + [d[k] for k in ['runtime', 'protocol', 'implementation', 'policy']]
                row['fingerprint'] = example.hashlib.sha256(example._json(raw).encode()).hexdigest()
            with self.assertRaises(sdk.LabError) as raised: example.inspect_internal_target(self.client(lambda _: Response(row)), self.captured(), 'internal-reference@1')
            self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')

    def test_external_endpoint_policy_implementation_unsafe_identity_and_duplicates_reject(self):
        for mutate in [lambda p: p['items'][0].update(kind='external'), lambda p: p['items'][0]['definition'].update(endpoint='ws://127.0.0.1:1'),
                       lambda p: p['items'][0]['definition'].update(runtime='external'), lambda p: p['items'][0]['definition'].update(implementation='external-reference@1'),
                       lambda p: p['items'][0]['definition'].update(policy='other@1'), lambda p: p['items'][0].update(revisionId='../unsafe'),
                       lambda p: p['items'].__setitem__(1, p['items'][0]), lambda p: p['items'].__setitem__(0, None), lambda p: p.update(nextCursor='invented')]:
            value = copy.deepcopy(V['normal']); mutate(value); self.invalid(value)

    def test_protocols_not_mixed_or_substituted_before_any_detail_request(self):
        self.invalid({'items': [V['approved201']['items'][0]], 'nextCursor': None})
        value = copy.deepcopy(V['approved201']); value['items'] = [V['normal']['items'][0]]; self.invalid(value, True)
        lab = self.client(lambda _: Response(V['normal']['items'][0]))
        with self.assertRaises(sdk.LabError) as raised: example.inspect_internal_target(lab, {'selectedScope': V['scope'], 'protocol': 'OCPP 2.0.1', 'observation': V['approved201']}, 'ocpp201-internal@1')
        self.assertEqual(raised.exception.code, 'VALIDATION_FAILED')
        with self.assertRaises(sdk.LabError): example.select_internal_target201(self.captured(), 'internal-reference@1')
        self.assertEqual(self.calls, [])

    def test_foreign_scope_digest_201_context_counts_and_size_contradictions(self):
        value = copy.deepcopy(V['normal']); row = value['items'][0]; d = row['definition']
        row['fingerprint'] = example.hashlib.sha256(example._json(['foreign', 'local', row['revisionId'], row['name'], 'internal'] + [d[k] for k in ['runtime', 'protocol', 'implementation', 'policy']]).encode()).hexdigest(); self.invalid(value)
        for mutate in [lambda p: p.update(baselineId='foreign'), lambda p: p['items'][0].update(profile='other'),
                       lambda p: p['items'][0]['definition'].update(policy='internal-r0@1'), lambda p: p.update(returnedCount=0),
                       lambda p: p.update(matchedCount=0), lambda p: p.update(matchedCount=True), lambda p: p.update(truncated=True),
                       lambda p: p['items'][0].update(fingerprint='f' * 64)]:
            value = copy.deepcopy(V['approved201']); mutate(value); self.invalid(value, True)
        value = copy.deepcopy(V['bound201']); value['items'].append(value['items'][0]); value.update(returnedCount=201, matchedCount=201, truncated=False); self.invalid(value, True)

    def test_original_capture_and_scope_survive_token_callback_mutation(self):
        captured = self.captured()
        def token():
            captured['observation']['items'][0]['name'] = 'changed'; captured['selectedScope']['workspaceId'] = 'foreign'; return 'controlled'
        result = example.inspect_internal_target(self.client(lambda _: Response(V['normal']['items'][0]), token=token), captured, 'internal-reference@1')
        self.assertEqual(result['target'], V['normal']['items'][0]); self.assertEqual(result['selectedScope'], V['scope'])
        selected = dict(V['scope']); lab = self.client(lambda _: Response(V['normal']), token=lambda: selected.update(workspaceId='foreign') or 'controlled')
        self.assertEqual(example.read_internal_targets(lab, selected)['selectedScope'], V['scope'])

    def test_invalid_or_unselected_revision_scope_before_token_transport(self):
        tokens = []; lab = self.client(lambda _: Response(V['normal']), token=lambda: tokens.append('called') or 'controlled')
        for original in ['not-selected@1', '../bad']:
            with self.assertRaises(sdk.LabError) as raised: example.inspect_internal_target(lab, self.captured(), original)
            self.assertEqual(raised.exception.code, 'VALIDATION_FAILED')
        with self.assertRaises(sdk.LabError): example.read_internal_targets(lab, {'workspaceId': '../bad', 'environmentId': 'local'})
        self.assertEqual(tokens, []); self.assertEqual(self.calls, [])

    def test_current_denial_target_not_approved_missing_storage_transport_no_fallback(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'TARGET_NOT_APPROVED'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'message': 'Controlled denial', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as raised: example.read_internal_targets201(lab, V['scope'])
            self.assertEqual((raised.exception.code, raised.exception.status), (code, status)); self.assertEqual(len(self.calls), 1)
        for status, code in [(403, 'TARGET_NOT_APPROVED'), (404, 'NOT_FOUND')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'message': 'Controlled exact revision denial', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as raised: example.inspect_internal_target(lab, self.captured(), 'internal-reference@1')
            self.assertEqual((raised.exception.code, raised.exception.status), (code, status)); self.assertEqual(len(self.calls), 1)
        original = OSError('controlled unavailable transport')
        def unavailable(_): raise original
        lab = self.client(unavailable)
        with self.assertRaises(OSError) as raised: self.read(lab)
        self.assertIs(raised.exception, original); self.assertEqual(len(self.calls), 1)


if __name__ == '__main__': unittest.main(verbosity=2)
