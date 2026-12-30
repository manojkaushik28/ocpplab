"""Actual SDK and checked-in example, no server, frame reads or actions."""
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
spec = importlib.util.spec_from_file_location('investigation_example', ROOT / 'packages/clients/examples/station_investigation.py')
example = importlib.util.module_from_spec(spec)
spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class InvestigationExamples(unittest.TestCase):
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

    def test_original_station_scope_and_declared_configuration_use_one_get_only(self):
        lab = self.client(lambda _: Response(V['normal']))
        self.assertEqual(example.inspect_station(lab, V['scope'], V['stationId']), V['normal'])
        request = self.calls[0]
        self.assertTrue(request.full_url.endswith('/v1/workspaces/owned/environments/local/stations/' + V['stationId'] + '/investigation'))
        self.assertEqual(request.method, 'GET')
        self.assertIsNone(request.data)
        self.assertIsNone(request.get_header('Idempotency-key'))
        self.assertEqual(len(self.calls), 1)

    def test_historical_ready_accepted_boot_does_not_replace_current_state_or_uptime(self):
        lab = self.client(lambda _: Response(V['normal']))
        value = example.inspect_station(lab, V['scope'], V['stationId'])
        self.assertEqual((value['network']['state'], value['network']['recordedState']), ('Disconnected', 'Ready'))
        self.assertEqual(value['network']['registrationStatus'], 'Accepted')
        self.assertIsNone(value['network']['uptimeSeconds'])
        ready = copy.deepcopy(V['normal'])
        ready['network'].update(state='Ready', freshUntil='2026-12-28T00:02:00.000Z')
        lab = self.client(lambda _: Response(ready))
        self.assertEqual(example.inspect_station(lab, V['scope'], V['stationId'])['network']['state'], 'Ready')

    def test_missing_telemetry_firmware_and_empty_history_have_no_synthetic_defaults(self):
        missing = copy.deepcopy(V['empty'])
        missing['configuration']['firmwareVersion'] = None
        missing['network'].update(state='NeverConnected', recordedState='NeverConnected')
        for key in ['registrationStatus', 'epoch', 'runId', 'lastBootAt', 'lastHeartbeatAt', 'freshUntil', 'heartbeatIntervalSeconds', 'observedAt']:
            missing['network'][key] = None
        lab = self.client(lambda _: Response(missing))
        value = example.inspect_station(lab, V['scope'], V['stationId'])
        self.assertIsNone(value['network']['lastBootAt'])
        self.assertIsNone(value['network']['heartbeatIntervalSeconds'])
        self.assertIsNone(value['configuration']['firmwareVersion'])
        self.assertEqual((value['history']['matchedCount'], value['history']['items']), (0, []))

    def test_unavailable_configuration_is_not_replaced_with_generic_or_another_protocol(self):
        missing = copy.deepcopy(V['normal'])
        missing['configuration'].update(state='Unavailable', modelRevisionId='unavailable-original@1')
        for key in ['normalization', 'protocol', 'kind', 'name', 'firmwareVersion', 'evses']: missing['configuration'][key] = None
        lab = self.client(lambda _: Response(missing))
        value = example.inspect_station(lab, V['scope'], V['stationId'])
        self.assertIsNone(value['configuration']['protocol'])
        self.assertIsNone(value['configuration']['evses'])
        missing['configuration']['protocol'] = 'OCPP 1.6J'
        lab = self.client(lambda _: Response(missing))
        with self.assertRaises(sdk.LabError): example.inspect_station(lab, V['scope'], V['stationId'])

    def test_exact_count_newest_ten_bound_and_microsecond_order_no_paging(self):
        lab = self.client(lambda _: Response(V['bounded']))
        history = example.inspect_station(lab, V['scope'], V['stationId'])['history']
        self.assertEqual((history['matchedCount'], history['returnedCount'], history['limit'], history['truncated']), (12, 10, 10, True))
        self.assertEqual((history['items'][0]['id'], history['items'][9]['id']), ('original-run-12', 'original-run-3'))
        self.assertEqual(len(self.calls), 1)
        offset = copy.deepcopy(V['bounded'])
        offset['history'].update(matchedCount=2, returnedCount=2, truncated=False, items=offset['history']['items'][:2])
        offset['history']['items'][0]['createdAt'] = '2026-12-28T00:00:00.000002Z'
        offset['history']['items'][1]['createdAt'] = '2026-12-28T05:30:00.000001+05:30'
        lab = self.client(lambda _: Response(offset))
        self.assertEqual(example.inspect_station(lab, V['scope'], V['stationId'])['history']['items'], offset['history']['items'])

    def test_expired_metadata_keeps_execution_original_gate_and_run_link_but_blocks_logs(self):
        expired = copy.deepcopy(V['normal'])
        expired['history']['items'][0].update(evidenceState='Expired', gate='Blocked', logsHref=None)
        lab = self.client(lambda _: Response(expired))
        row = example.inspect_station(lab, V['scope'], V['stationId'])['history']['items'][0]
        self.assertEqual((row['state'], row['recordedGate'], row['gate'], row['evidenceState']), ('Passed', 'Passed', 'Blocked', 'Expired'))
        self.assertIsNone(row['logsHref'])
        self.assertEqual(row['runHref'], V['base'] + '/runs/original-run-1')
        for change in [{'gate': 'Passed'}, {'logsHref': V['normal']['history']['items'][0]['logsHref']}]:
            bad = copy.deepcopy(expired)
            bad['history']['items'][0].update(change)
            lab = self.client(lambda _: Response(bad))
            with self.assertRaises(sdk.LabError): example.inspect_station(lab, V['scope'], V['stationId'])

    def test_current_scoped_links_are_returned_only_never_followed_or_treated_as_permission(self):
        value = copy.deepcopy(V['normal'])
        value['commands']['runAdmissionHref'] = V['base'] + '/runs?station=' + V['stationId']
        lab = self.client(lambda _: Response(value))
        result = example.inspect_station(lab, V['scope'], V['stationId'])
        self.assertEqual(result['commands']['state'], 'NotImplemented')
        self.assertEqual(result['commands']['actionIds'], [])
        self.assertEqual(result['sessions']['href'], V['base'] + '/sessions?stationId=' + V['stationId'])
        self.assertEqual(len(self.calls), 1)

    def test_foreign_scope_station_and_inconsistent_relative_or_external_links_refused(self):
        cases = [{**V['normal'], 'scope': {**V['scope'], 'workspaceId': 'foreign'}},
                 {**V['normal'], 'station': {**V['normal']['station'], 'id': 'other'}}]
        for section, field, bad in [('sessions', 'href', 'https://external.invalid/sessions'),
                                    ('run', 'runHref', '/w/foreign/e/local/runs/original-run-1'),
                                    ('run', 'logsHref', V['base'] + '/traces?runId=other&stationId=' + V['stationId']),
                                    ('run', 'logsHref', V['base'] + '/traces?runId=original-run-1&stationId=other'),
                                    ('commands', 'runAdmissionHref', V['base'] + '/runs?station=other')]:
            value = copy.deepcopy(V['normal'])
            target = value['history']['items'][0] if section == 'run' else value[section]
            target[field] = bad
            cases.append(value)
        for value in cases:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.inspect_station(lab, V['scope'], V['stationId'])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_inconsistent_counts_duplicate_order_extra_rows_or_invented_telemetry_reject(self):
        cases = []
        for field, val in [('returnedCount', 9), ('truncated', False)]:
            bad = copy.deepcopy(V['bounded']); bad['history'][field] = val; cases.append(bad)
        uptime = copy.deepcopy(V['normal']); uptime['network']['uptimeSeconds'] = 10; cases.append(uptime)
        cases.append({**V['normal'], 'targetConfiguration': {'url': 'must-not-return'}})
        duplicate = copy.deepcopy(V['bounded']); duplicate['history']['items'][1] = duplicate['history']['items'][0]; cases.append(duplicate)
        unsorted = copy.deepcopy(V['bounded']); unsorted['history']['items'].reverse(); cases.append(unsorted)
        extra = copy.deepcopy(V['bounded']); extra['history']['items'].append(extra['history']['items'][0]); extra['history']['returnedCount'] = 11; cases.append(extra)
        for value in cases:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: example.inspect_station(lab, V['scope'], V['stationId'])
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_archived_station_keeps_observations_but_no_eligible_admission_link(self):
        value = copy.deepcopy(V['normal'])
        value['station']['archivedAt'] = '2026-12-28T00:00:00.123456+00:00'
        lab = self.client(lambda _: Response(value))
        self.assertEqual(example.inspect_station(lab, V['scope'], V['stationId'])['station']['archivedAt'], value['station']['archivedAt'])
        value['commands']['runAdmissionHref'] = V['base'] + '/runs?station=' + V['stationId']
        lab = self.client(lambda _: Response(value))
        with self.assertRaises(sdk.LabError): example.inspect_station(lab, V['scope'], V['stationId'])

    def test_invalid_station_and_scope_refuse_before_token_and_transport(self):
        tokens = []
        lab = self.client(lambda _: self.fail('NO_TRANSPORT'), lambda: tokens.append(True) or 'unused')
        for station in ['', V['stationId'] + '\n', '../other']:
            with self.assertRaises(sdk.LabError) as caught: example.inspect_station(lab, V['scope'], station)
            self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        with self.assertRaises(sdk.LabError): example.inspect_station(lab, {'workspaceId': 'owned'}, V['stationId'])
        self.assertEqual(tokens, [])
        self.assertEqual(self.calls, [])

    def test_access_absence_storage_and_transport_errors_no_retries_or_stale_success(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as caught: example.inspect_station(lab, V['scope'], V['stationId'])
            self.assertEqual((caught.exception.status, caught.exception.code, caught.exception.request_id), (status, code, 'controlled'))
            self.assertEqual(len(self.calls), 1)
        failure = OSError('Controlled read loss')
        def reply(_):
            if len(self.calls) == 1: return Response(V['normal'])
            raise failure
        lab = self.client(reply)
        old = example.inspect_station(lab, V['scope'], V['stationId'])
        with self.assertRaises(OSError) as caught: example.inspect_station(lab, V['scope'], V['stationId'])
        self.assertIs(caught.exception, failure)
        self.assertEqual(old['station']['id'], V['stationId'])
        self.assertEqual(len(self.calls), 2)

    def test_scope_snapshot_survives_credential_callback_mutation_without_authority_cache(self):
        selected = dict(V['scope'])
        def token(): selected['workspaceId'] = 'other'; return 'controlled'
        lab = self.client(lambda _: Response(V['normal']), token)
        self.assertEqual(example.inspect_station(lab, selected, V['stationId'])['scope'], V['scope'])
        self.assertEqual(selected['workspaceId'], 'other')


if __name__ == '__main__': unittest.main(verbosity=2)
