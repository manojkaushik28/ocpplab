"""Actual SDK plus schedule read example, controlled source-shaped HTTP only."""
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
spec = importlib.util.spec_from_file_location('schedule_example', ROOT / 'packages/clients/examples/schedules.py')
example = importlib.util.module_from_spec(spec); spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class ScheduleExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []; owner = self
        class Opener:
            def open(self, request, timeout): owner.calls.append(request); return reply(request)
        lab.opener = Opener(); return lab
    def read(self, lab): return example.read_schedules(lab, V['scope'])
    def invalid(self, value):
        with self.assertRaises(sdk.LabError) as raised: self.read(self.client(lambda _: Response(value)))
        self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')

    def test_exact_scoped_get_no_query_body_action_or_followup(self):
        result = self.read(self.client(lambda _: Response(V['normal'])))
        self.assertEqual(result['observation'], V['normal']); self.assertEqual(result['selectedScope'], V['scope'])
        r = self.calls[0]; self.assertEqual(urlsplit(r.full_url).path, '/v1/workspaces/owned/environments/local/schedules')
        self.assertEqual(urlsplit(r.full_url).query, ''); self.assertEqual(r.method, 'GET'); self.assertIsNone(r.data); self.assertEqual(len(self.calls), 1)

    def test_successful_empty_inventory_not_an_unavailable_read(self):
        result = self.read(self.client(lambda _: Response(V['empty'])))
        self.assertEqual(result['observation'], V['empty']); self.assertEqual(result['tickReferences'], [])
        self.assertFalse(result['bounds']['scheduleBoundaryReached']); self.invalid({'items': []}); self.invalid(None)

    def test_pending_skipped_failed_keep_absent_links_reasons_no_outcome(self):
        for value in [V['normal'], V['failed']]:
            result = self.read(self.client(lambda _: Response(value)))
            self.assertEqual(result['observation'], value)
            for ref, tick in zip(result['tickReferences'], value['ticks']):
                if tick['runId'] is None: self.assertIsNone(ref['runHref']); self.assertIsNone(ref['runId'])
            self.assertNotIn('state', result); self.assertNotIn('gate', result)

    def test_disabled_recovered_admission_preserves_original_run_no_cancellation(self):
        result = self.read(self.client(lambda _: Response(V['normal'])))
        self.assertFalse(result['observation']['items'][1]['enabled'])
        tick = result['observation']['ticks'][3]
        self.assertEqual((tick['state'], tick['reason']), ('Admitted', 'DISPATCH_REVOKED'))
        self.assertEqual(result['tickReferences'][3]['runHref'], '/w/owned/e/local/runs/recovered-run'); self.assertNotIn('runState', tick)

    def test_independent_hundred_bounds_not_total_or_pagination(self):
        result = self.read(self.client(lambda _: Response(V['bound'])))
        self.assertEqual(len(result['observation']['items']), 100); self.assertEqual(len(result['observation']['ticks']), 100)
        self.assertTrue(result['bounds']['scheduleBoundaryReached']); self.assertTrue(result['bounds']['tickBoundaryReached'])
        for key in ['nextCursor', 'total', 'truncated']: self.assertNotIn(key, result['observation'])
        value = copy.deepcopy(V['bound']); value['items'].append(value['items'][0]); self.invalid(value)
        value = copy.deepcopy(V['bound']); value['ticks'].append(value['ticks'][0]); self.invalid(value)

    def test_unlisted_parent_and_identical_rendered_tick_times_not_deduplicated(self):
        result = self.read(self.client(lambda _: Response(V['outside'])))
        self.assertEqual(result['observation'], V['outside']); self.assertEqual(len(result['tickReferences']), 2)
        self.assertEqual(result['tickReferences'][0]['schedulePresence'], 'OutsideReturnedInventory')
        self.assertEqual(result['tickReferences'][1]['runHref'], '/w/owned/e/local/runs/outside-parent-run')
        self.assertEqual(len(result['observation']['items']), 100)

    def test_original_suite_credential_metadata_due_time_no_owner_or_dispatch_grant(self):
        value = copy.deepcopy(V['normal']); value['items'] = [value['items'][0]]; value['ticks'] = []
        value['items'][0].update(suiteRevisionId='saved-suite@7', nextAt='2026-12-28T04:00:00.000000+01:00', intervalSeconds=86400)
        result = self.read(self.client(lambda _: Response(value)))
        self.assertEqual(result['observation'], value)
        self.assertNotIn('ownerId', result['observation']['items'][0]); self.assertNotIn('seed', result['observation']['items'][0]); self.assertNotIn('dispatchAllowed', result)

    def test_duplicate_or_malformed_saved_schedule_and_bounds_reject(self):
        for mutate in [lambda v: v['items'].__setitem__(1, v['items'][0]), lambda v: v['items'].__setitem__(0, None),
                       lambda v: v['items'][0].update(id='../unsafe'), lambda v: v['items'][0].update(suiteRevisionId='../newest'),
                       lambda v: v['items'][0].update(intervalSeconds=59), lambda v: v['items'][0].update(intervalSeconds=86401),
                       lambda v: v['items'][0].update(revision=0), lambda v: v['items'][0].update(revision=True),
                       lambda v: v['items'][0].update(enabled='true'), lambda v: v['items'][0].update(lastState='Passed'), lambda v: v['items'][0].pop('lastReason')]:
            value = copy.deepcopy(V['normal']); mutate(value); self.invalid(value)

    def test_null_missing_unsafe_misordered_ticks_and_passed_state_reject(self):
        for mutate in [lambda v: v['ticks'].__setitem__(0, None), lambda v: v['ticks'][0].pop('runId'),
                       lambda v: v['ticks'][0].update(scheduleId='../unsafe'), lambda v: v['ticks'][0].update(runId='https://example.invalid/run'),
                       lambda v: v['ticks'].reverse(), lambda v: v['ticks'][0].update(tickAt='2026-02-30T00:00:00Z'),
                       lambda v: v['ticks'][0].update(state='Passed'), lambda v: v['ticks'][0].update(state='Admitted')]:
            value = copy.deepcopy(V['normal']); mutate(value); self.invalid(value)

    def test_released_item_schema_does_not_mask_missing_ticks_changed_source_policy(self):
        for mutate in [lambda v: v.pop('ticks'), lambda v: v.update(ticks={}), lambda v: v.update(misfirePolicy='Catch up every missed tick'), lambda v: v.update(overlapPolicy='Dispatch concurrently')]:
            value = copy.deepcopy(V['normal']); mutate(value); self.invalid(value)

    def test_scope_capture_and_invalid_input_before_token_or_transport(self):
        selected = dict(V['scope'])
        lab = self.client(lambda _: Response(V['normal']), token=lambda: selected.update(workspaceId='foreign') or 'controlled')
        result = example.read_schedules(lab, selected)
        self.assertEqual(result['selectedScope'], V['scope']); self.assertEqual(result['tickReferences'][2]['runHref'], '/w/owned/e/local/runs/original-run')
        tokens = []; lab = self.client(lambda _: Response(V['normal']), token=lambda: tokens.append('called') or 'controlled')
        with self.assertRaises(sdk.LabError) as raised: example.read_schedules(lab, {'workspaceId': '../unsafe', 'environmentId': 'local'})
        self.assertEqual(raised.exception.code, 'VALIDATION_FAILED'); self.assertEqual(self.calls, []); self.assertEqual(tokens, [])

    def test_current_denials_storage_transport_propagate_once_never_empty(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'FORBIDDEN'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'message': 'Controlled denial', 'fieldErrors': {}, 'retryable': False, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as raised: self.read(lab)
            self.assertEqual((raised.exception.code, raised.exception.status), (code, status)); self.assertEqual(len(self.calls), 1)
        original = OSError('controlled unavailable transport')
        def unavailable(_): raise original
        lab = self.client(unavailable)
        with self.assertRaises(OSError) as raised: self.read(lab)
        self.assertIs(raised.exception, original); self.assertEqual(len(self.calls), 1)


if __name__ == '__main__': unittest.main(verbosity=2)
