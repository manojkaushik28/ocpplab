"""Actual SDK measurement exports; controlled urllib, no server or credentials."""
from pathlib import Path
import importlib.util
import json
import sys
import unittest

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('measurement_sdk', ROOT / 'packages/clients/python/evcharginglab/__init__.py', submodule_search_locations=[str(ROOT / 'packages/clients/python/evcharginglab')])
sdk = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = sdk
spec.loader.exec_module(sdk)
ID = '00000000-0000-4000-8000-000000000001.1'
SELECTED = {'from': '2026-12-28T00:00:00Z', 'to': '2026-12-28T00:01:00.1Z'}


def detail():
    return {
        'revision': 'local-session-history@1', 'id': ID,
        'scope': {'workspaceId': 'owned', 'environmentId': 'local'},
        'source': 'Simulated', 'physicalSessions': False,
        'summary': {'id': ID, 'source': 'Simulated', 'runState': 'Failed', 'state': 'Start unconfirmed', 'energyWh': None},
        'measurements': {'revision': 'local-session-measurements@1', 'points': [{'powerW': None, 'energyRegisterWh': None, 'energyStatus': 'Gap'}], 'units': {'energy': 'Wh', 'power': 'W'}, 'truncated': True},
        'range': {'from': '2026-12-28T00:00:00.000Z', 'to': '2026-12-28T00:01:00.100Z', 'returnedPoints': 1, 'availablePoints': 2048},
    }


def encode(value):
    return json.dumps(value, ensure_ascii=False).encode()


class Response:
    def __init__(self, body, status=200):
        self.body, self.status, self.closed, self.reads = body, status, False, []

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.closed = True

    def read(self, maximum):
        self.reads.append(maximum)
        return self.body[:maximum]


class MeasurementDownloads(unittest.TestCase):
    def client(self, body, status=200, effect=None):
        client = sdk.Client(base_url='http://127.0.0.1:1', token='synthetic-only', workspace_id='owned', environment_id='local')
        self.calls, self.response = [], Response(body, status)
        owner = self

        class Opener:
            def open(self, request, timeout):
                owner.calls.append((request, timeout))
                if effect:
                    effect(client)
                return owner.response

        client.opener = Opener()
        return client

    def refused(self, value, code='INVALID_RESPONSE'):
        client = self.client(encode(value))
        with self.assertRaises(sdk.LabError) as caught:
            client.session_history.download_measurements(ID, SELECTED)
        self.assertEqual(caught.exception.code, code)
        self.assertEqual(len(self.calls), 1)
        self.assertTrue(self.response.closed)

    def test_exact_bytes_export_only_request_and_truthful_partial_null_metadata(self):
        text = b'  ' + encode({**detail(), 'label': 'é…'}) + b'\n'
        client = self.client(text)
        file = client.session_history.download_measurements(ID, SELECTED)
        self.assertEqual(file.data, text)
        self.assertEqual((file.session_id, file.workspace_id, file.environment_id), (ID, 'owned', 'local'))
        self.assertEqual(file.file_name, 'session-' + ID + '-measurements.json')
        self.assertEqual((file.media_type, file.returned_points, file.available_points, file.truncated), ('application/json', 1, 2048, True))
        self.assertEqual((file.from_capture, file.to_capture), ('2026-12-28T00:00:00.000Z', '2026-12-28T00:01:00.100Z'))
        self.assertIsNone(json.loads(file.data)['measurements']['points'][0]['powerW'])
        self.assertEqual(len(self.calls), 1)
        request, timeout = self.calls[0]
        self.assertIn('/owned/environments/local/session-history/' + ID + '/export?from=', request.full_url)
        self.assertEqual((request.method, request.data, timeout), ('GET', None, 10))
        self.assertEqual(self.response.reads, [5242881])
        self.assertTrue(self.response.closed)
        with self.assertRaises(AttributeError):
            file.truncated = False

    def test_wrong_original_identity_scope_source_or_range_never_returns_bytes(self):
        mutations = [lambda v: v.update(id='foreign'), lambda v: v['summary'].update(id='foreign'), lambda v: v['scope'].update(workspaceId='foreign'), lambda v: v['scope'].update(environmentId='foreign'), lambda v: v.update(source='Physical'), lambda v: v['summary'].update(source='Physical'), lambda v: v['range'].update(to=None)]
        for mutate in mutations:
            value = detail()
            mutate(value)
            self.refused(value)

    def test_measurement_revision_units_counts_and_truncation_are_bound(self):
        mutations = [lambda v: v['measurements'].update(revision='unknown'), lambda v: v['measurements'].update(units={'energy': 'kWh', 'power': 'W'}), lambda v: v['measurements'].update(truncated=None), lambda v: v['range'].update(returnedPoints=0), lambda v: v['range'].update(availablePoints=0), lambda v: v['range'].update(availablePoints=True), lambda v: v['range'].update(availablePoints=2049)]
        for mutate in mutations:
            value = detail()
            mutate(value)
            self.refused(value)

    def test_current_export_grant_entitlement_expiry_and_bounds_keep_exact_api_errors(self):
        for status, code in [(401, 'AUTHENTICATION_REQUIRED'), (403, 'ACCESS_DENIED'), (410, 'EVIDENCE_EXPIRED'), (503, 'EVIDENCE_LIMIT')]:
            client = self.client(encode({'error': {'code': code, 'message': 'Controlled refusal', 'requestId': 'original', 'retryable': True}}), status)
            with self.assertRaises(sdk.LabError) as caught:
                client.download_session_measurements(ID, SELECTED)
            self.assertEqual((caught.exception.status, caught.exception.code, caught.exception.request_id, caught.exception.retryable), (status, code, 'original', True))
            self.assertEqual(len(self.calls), 1)
            self.assertTrue(self.response.closed)

    def test_invalid_range_and_id_refuse_before_token_or_transport(self):
        client = self.client(b'{}')
        client.token = lambda: self.fail('NO_TOKEN_FOR_INVALID_INPUT')
        for selected in [{'from': None}, {'from': 'not-a-date'}, {'from': '2026-02-30T00:00:00Z'}, {'from': SELECTED['to'], 'to': SELECTED['from']}, {'runId': 'other'}, [], 'text']:
            with self.assertRaises(sdk.LabError) as caught:
                client.download_session_measurements(ID, selected)
            self.assertEqual(caught.exception.code, 'VALIDATION_FAILED')
        for identifier in ['bad/id', ID + '\n', None]:
            with self.assertRaises(sdk.LabError):
                client.download_session_measurements(identifier)
        self.assertEqual(self.calls, [])

    def test_scope_or_base_change_while_reading_denies_relabelled_artifact(self):
        for field in ['workspace_id', 'environment_id', 'base_url']:
            client = self.client(encode(detail()), effect=lambda c: setattr(c, field, 'foreign'))
            with self.assertRaises(sdk.LabError) as caught:
                client.download_session_measurements(ID, SELECTED)
            self.assertEqual(caught.exception.code, 'CLIENT_CONTEXT_CHANGED')
            self.assertTrue(self.response.closed)

    def test_response_cap_exact_and_plus_one_with_actual_bounded_read(self):
        base = encode({**detail(), 'label': 'é🔐'})
        client = self.client(base + b' ' * (5242880 - len(base)))
        self.assertEqual(len(client.download_session_measurements(ID, SELECTED).data), 5242880)
        client = self.client(base + b' ' * (5242881 - len(base)))
        with self.assertRaises(sdk.LabError) as caught:
            client.download_session_measurements(ID, SELECTED)
        self.assertEqual(caught.exception.code, 'RESULT_TOO_LARGE')
        self.assertEqual(self.response.reads, [5242881])
        self.assertTrue(self.response.closed)

    def test_utf8_json_and_foreign_run_report_are_not_measurement_downloads(self):
        for raw in [b'\xff', encode(detail()).decode().encode('utf-16'), b'null', b'<html>Unavailable</html>', b'{"manifest":{"kind":"Export"},"run":{"id":"other"}}']:
            client = self.client(raw)
            with self.assertRaises(sdk.LabError) as caught:
                client.download_session_measurements(ID, SELECTED)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')
            self.assertTrue(self.response.closed)

    def test_transport_uncertainty_is_not_retried_or_resolved_by_read_fallback(self):
        client = self.client(encode(detail()))
        failure = OSError('Controlled transport failure')
        class Opener:
            calls = 0
            def open(self, request, timeout):
                self.calls += 1
                raise failure
        opener = Opener()
        client.opener = opener
        with self.assertRaises(OSError) as caught:
            client.download_session_measurements(ID, SELECTED)
        self.assertIs(caught.exception, failure)
        self.assertEqual(opener.calls, 1)

    def test_omitted_range_keeps_null_bounds_without_extra_detail_read(self):
        value = detail()
        value['range'].update({'from': None, 'to': None})
        client = self.client(encode(value))
        file = client.download_session_measurements(ID)
        self.assertEqual((file.from_capture, file.to_capture), (None, None))
        self.assertEqual(len(self.calls), 1)
        self.assertTrue(self.calls[0][0].full_url.endswith('/export'))


if __name__ == '__main__':
    unittest.main(verbosity=2)
