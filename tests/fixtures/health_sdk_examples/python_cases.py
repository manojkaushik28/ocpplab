"""Actual SDK with controlled HTTP only; no probes, provider or notifications."""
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
spec = importlib.util.spec_from_file_location('health_example', ROOT / 'packages/clients/examples/health.py')
example = importlib.util.module_from_spec(spec)
spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class HealthExamples(unittest.TestCase):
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

    def test_one_scoped_get_returns_unchanged_health_and_separate_client_context_references(self):
        lab = self.client(lambda _: Response(V['normal']))
        value = example.read_health(lab, V['scope'])
        self.assertEqual(value['observation'], V['normal'])
        self.assertEqual(value['selectedScope'], V['scope'])
        self.assertNotIn('scope', value['observation'])
        self.assertIsNone(value['references']['protocolFrameHref'])
        self.assertEqual(value['references']['stations'][0]['stationHref'], V['base'] + '/stations/station-1')
        self.assertTrue(self.calls[0].full_url.endswith('/v1/workspaces/owned/environments/local/health'))
        self.assertEqual(self.calls[0].method, 'GET')
        self.assertIsNone(self.calls[0].data)
        self.assertEqual(len(self.calls), 1)

    def test_missing_stale_disabled_worker_independent_protocol_database(self):
        stale = copy.deepcopy(V['retained']); stale['runner'].update(status='Stale', observedStatus='Healthy', observedAt='2026-12-28T00:00:00Z')
        disabled = copy.deepcopy(V['normal']); disabled['runner'].update(enabled=False, status='Unavailable', observedStatus='Unavailable')
        for value in [V['normal'], stale, disabled]:
            lab = self.client(lambda _: Response(value))
            observed = example.read_health(lab, V['scope'])['observation']
            self.assertEqual(observed['runner'], value['runner'])
            self.assertEqual(observed['database']['status'], 'Healthy')
            self.assertEqual(observed['protocol']['status'], value['protocol']['status'])

    def test_degraded_reply_and_stale_prior_degraded_preserve_envelope_validity_and_source_time(self):
        degraded = copy.deepcopy(V['retained']); degraded['protocol'].update(status='Degraded', observedStatus='Degraded', responseKind='CALLERROR', schemaValid=True)
        stale = copy.deepcopy(degraded); stale['protocol'].update(status='Stale', observedAt='2026-12-28T00:00:00Z')
        for value in [degraded, stale]:
            lab = self.client(lambda _: Response(value))
            read = example.read_health(lab, V['scope'])
            self.assertEqual(read['observation']['protocol'], value['protocol'])
            self.assertTrue(read['observation']['protocol']['schemaValid'])
            self.assertEqual(read['references']['protocolFrameHref'], V['base'] + '/runs/original-run?health=1#frame-9007199254740993')

    def test_pending_unknown_exchange_historical_ready_accepted_boot_never_become_current_ready(self):
        value = copy.deepcopy(V['retained']); value['protocol'].update(status='Unknown', observedStatus='Unknown')
        value['stations'][0].update(recordedConnectionState='Ready', currentConnectionState='Unknown', registrationStatus='Accepted', ownerLive=False, runId='original-run', epoch='original-epoch', lastBootAt='2026-12-27T00:00:00Z')
        lab = self.client(lambda _: Response(value))
        observed = example.read_health(lab, V['scope'])['observation']
        self.assertEqual(observed['protocol']['status'], 'Unknown')
        self.assertEqual(observed['stations'][0]['recordedConnectionState'], 'Ready')
        self.assertEqual(observed['stations'][0]['status'], 'Unknown')
        self.assertFalse(observed['stations'][0]['ownerLive'])

    def test_expired_unverified_capture_withholds_frame_link_and_cannot_be_green(self):
        value = copy.deepcopy(V['normal']); value['protocol'].update(evidenceState='Unavailable or unverified', runId='original-run', runState='Passed', observedAt='2026-12-27T00:00:00Z')
        lab = self.client(lambda _: Response(value))
        read = example.read_health(lab, V['scope'])
        self.assertIsNone(read['references']['protocolFrameHref'])
        self.assertEqual(read['references']['protocolRunHref'], V['base'] + '/runs/original-run?health=1')
        self.assertEqual(read['observation']['protocol']['observedAt'], value['protocol']['observedAt'])
        for change in [{'status': 'Healthy'}, {'frameSequence': '1'}]:
            bad = copy.deepcopy(value); bad['protocol'].update(change)
            lab = self.client(lambda _: Response(bad))
            with self.assertRaises(sdk.LabError): example.read_health(lab, V['scope'])

    def test_current_ready_requires_original_owner_fields_but_follows_no_actions(self):
        value = copy.deepcopy(V['retained'])
        value['stations'][0].update(currentConnectionState='Ready', recordedConnectionState='Ready', status='Healthy', ownerLive=True, registrationStatus='Accepted', runId='original-run', epoch='original-epoch', observedAt=value['observedAt'], freshUntil='2026-12-28T01:02:00Z', heartbeatIntervalSeconds=60, staleAfterSeconds=150)
        lab = self.client(lambda _: Response(value))
        self.assertEqual(example.read_health(lab, V['scope'])['references']['stations'][0]['runHref'], V['base'] + '/runs/original-run?health=1')
        self.assertEqual(len(self.calls), 1)
        for owner in [False, None]:
            bad = copy.deepcopy(value); bad['stations'][0]['ownerLive'] = owner
            lab = self.client(lambda _: Response(bad))
            with self.assertRaises(sdk.LabError): example.read_health(lab, V['scope'])

    def test_bound_fifty_stations_twenty_problems_dedup_and_zero_delivery_never_send(self):
        value = copy.deepcopy(V['normal'])
        value['stations'] = [{**value['stations'][0], 'id': 'station-' + str(i), 'identity': 'LAB-' + str(i)} for i in range(50)]
        alerts = []
        for i in range(20):
            run = 'problem-run-' + str(i)
            alerts.append({**value['alerts'][0], 'id': run, 'runId': run, 'dedupKey': 'owned/local/' + run + '/run-problem'})
        value.update(alerts=alerts, stationsTruncated=True, alertsTruncated=True)
        lab = self.client(lambda _: Response(value))
        first, second = example.read_health(lab, V['scope']), example.read_health(lab, V['scope'])
        self.assertEqual(first['references'], second['references'])
        self.assertEqual(first['observation']['delivery']['attempts'], 0)
        self.assertEqual(first['observation']['alerts'][0]['terminationReason'], 'ORIGINAL_CAPTURE_UNCONFIRMED')
        self.assertEqual(first['observation']['alerts'][0]['cleanupReason'], 'OWNED_CLOSE_UNCONFIRMED')
        self.assertEqual(len(self.calls), 2)
        value['stations'].append(value['stations'][0])
        lab = self.client(lambda _: Response(value))
        with self.assertRaises(sdk.LabError): example.read_health(lab, V['scope'])

    def test_capacity_workspace_reservations_and_environment_usage_keep_distinct_meanings(self):
        lab = self.client(lambda _: Response(V['normal']))
        observed = example.read_health(lab, V['scope'])['observation']
        self.assertEqual(observed['capacity']['workspaceReservations']['online'], 3)
        self.assertEqual(observed['workloads']['running'], 0)
        self.assertEqual(observed['capacity']['environmentUsage']['uncertainRecords'], 1)
        self.assertEqual(observed['capacity']['environmentUsage']['executingSeconds'], 5.25)
        self.assertEqual(observed['capacity']['limits'], {'executing': 2, 'online': 10})

    def test_foreign_dedup_unsafe_ids_duplicates_and_configured_or_attempted_delivery_refused(self):
        cases = []
        for kind in ['dedup', 'id', 'url', 'attempt', 'delivered', 'duplicate']:
            v = copy.deepcopy(V['normal'])
            if kind == 'dedup': v['alerts'][0]['dedupKey'] = 'foreign/local/problem-run-1/run-problem'
            if kind == 'id': v['stations'][0]['id'] = '../foreign'
            if kind == 'url': v['protocol']['runId'] = 'https://external.invalid/run'
            if kind == 'attempt': v['alerts'][0]['delivery']['attempts'] = 1
            if kind == 'delivered': v['delivery']['state'] = 'Delivered'
            if kind == 'duplicate': v['alerts'].append(v['alerts'][0])
            cases.append(v)
        for value in cases:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.read_health(lab, V['scope'])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_missing_times_false_healthy_worker_invalid_sequences_and_invented_scope_refused(self):
        normal, retained = V['normal'], V['retained']
        cases = [None, {**normal, 'scope': {'workspaceId': 'foreign'}}, {**normal, 'runner': {**normal['runner'], 'status': 'Healthy'}},
                 {**retained, 'protocol': {**retained['protocol'], 'frameSequence': '0'}},
                 {**retained, 'protocol': {**retained['protocol'], 'frameSequence': '9223372036854775808'}}]
        absent = copy.deepcopy(normal); del absent['protocol']['observedAt']; cases.append(absent)
        for value in cases:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.read_health(lab, V['scope'])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_unavailable_metrics_errors_do_not_create_target_failure_or_stale_success(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as caught: example.read_health(lab, V['scope'])
            self.assertEqual((caught.exception.status, caught.exception.code, caught.exception.request_id), (status, code, 'controlled'))
            self.assertEqual(len(self.calls), 1)
        failure = OSError('Controlled metrics outage')
        def reply(_):
            if len(self.calls) == 1: return Response(V['normal'])
            raise failure
        lab = self.client(reply)
        old = example.read_health(lab, V['scope'])
        with self.assertRaises(OSError) as caught: example.read_health(lab, V['scope'])
        self.assertIs(caught.exception, failure)
        self.assertEqual(old['observation']['controlApi']['status'], 'Healthy')
        self.assertEqual(len(self.calls), 2)

    def test_invalid_scope_no_token_or_transport_and_delayed_mutation_no_reference_retarget(self):
        tokens = []
        lab = self.client(lambda _: self.fail('NO_TRANSPORT'), lambda: tokens.append(True) or 'unused')
        with self.assertRaises(sdk.LabError) as caught: example.read_health(lab, {**V['scope'], 'workspaceId': '../foreign'})
        self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        self.assertEqual(tokens, [])
        self.assertEqual(self.calls, [])
        selected = dict(V['scope'])
        def token(): selected['workspaceId'] = 'foreign'; return 'controlled'
        lab = self.client(lambda _: Response(V['normal']), token)
        read = example.read_health(lab, selected)
        self.assertEqual(read['selectedScope'], V['scope'])
        self.assertEqual(read['references']['alerts'][0]['runHref'], V['base'] + '/runs/problem-run-1?health=1')


if __name__ == '__main__': unittest.main(verbosity=2)
