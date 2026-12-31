"""Actual SDK plus original case examples, controlled HTTP only."""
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
spec = importlib.util.spec_from_file_location('case_example', ROOT / 'packages/clients/examples/cases.py')
example = importlib.util.module_from_spec(spec); spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class CaseExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []; owner = self
        class Opener:
            def open(self, request, timeout): owner.calls.append(request); return reply(request)
        lab.opener = Opener(); return lab
    def captured(self): return {'selectedScope': dict(V['scope']), 'catalog': copy.deepcopy(V['catalog'])}
    def read(self, lab): return example.read_case_results(lab, self.captured(), V['caseId'])
    def invalid(self, value):
        with self.assertRaises(sdk.LabError) as raised: self.read(self.client(lambda _: Response(value)))
        self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')

    def test_exact_scoped_catalog_and_results_get_no_writes(self):
        lab = self.client(lambda _: Response(V['catalog'] if len(self.calls) == 1 else V['normal']))
        catalog = example.read_case_catalog(lab, V['scope']); result = example.read_case_results(lab, catalog, V['caseId'])
        self.assertEqual(catalog['catalog'], V['catalog']); self.assertEqual(result['results'], V['normal'])
        self.assertEqual(result['references']['latest']['runHref'], '/w/owned/e/local/runs/latest-run')
        for r, path in zip(self.calls, ['/v1/workspaces/owned/environments/local/cases', '/v1/workspaces/owned/environments/local/cases/registration-heartbeat/results']):
            self.assertEqual(urlsplit(r.full_url).path, path); self.assertEqual(urlsplit(r.full_url).query, ''); self.assertEqual(r.method, 'GET'); self.assertIsNone(r.data)
        self.assertEqual(len(self.calls), 2)

    def test_project_original_catalog_manual_requirement_not_external_certification(self):
        catalog = example.read_case_catalog(self.client(lambda _: Response(V['catalog'])), V['scope'])['catalog']
        self.assertEqual(len(catalog['items']), 3); charge = next(x for x in catalog['items'] if x['id'] == 'internal-charge')
        self.assertTrue(charge['manualChecks'][0]['independent']); self.assertEqual(charge['source']['kind'], 'project-original')
        self.assertEqual(charge['definition']['templateId'], 'charging@1'); self.assertEqual(catalog['source'], example._ORIGINALS['catalog']['source'])

    def test_latest_skipped_pending_or_absent_never_borrows_historical_pass(self):
        for value in [V['normal'], V['pending'], V['empty']]:
            result = self.read(self.client(lambda _: Response(value)))
            self.assertEqual(result['results'], value); self.assertNotIn('gate', result)
            self.assertEqual(result['references']['latest'] is None, value['latestRun'] is None)
            self.assertEqual(len(result['references']['history']), len(value['historicalRuns']))

    def test_expired_and_failed_uncertain_first_cause_remain_retained_metadata(self):
        for value in [V['expired'], V['firstCause']]:
            result = self.read(self.client(lambda _: Response(value)))
            self.assertEqual(result['results'], value); self.assertEqual(result['references']['latest']['runId'], value['latestRun']['id'])
        self.assertEqual(V['expired']['latestRun']['recordedGate'], 'Passed')
        self.assertEqual(V['firstCause']['latestRun']['terminationState'], 'Failed'); self.assertTrue(V['firstCause']['latestRun']['cancelRequested'])

    def test_bad_selection_metadata_visible_but_independently_labelled(self):
        for field in ['title', 'definitionSha256']:
            value = copy.deepcopy(V['inconsistent'])
            if field == 'definitionSha256':
                value['latestRun']['catalogSelection'] = copy.deepcopy(V['normal']['latestRun']['catalogSelection'])
                value['latestRun']['catalogSelection']['definitionSha256'] = 'f' * 64
            result = self.read(self.client(lambda _: Response(value)))
            self.assertEqual(result['results'], value)
            self.assertEqual(result['references']['latest']['selectionConsistency'], 'UnavailableOrInconsistent')
            self.assertEqual(result['references']['history'][0]['selectionConsistency'], 'MatchesOriginalSelectionMetadata')

    def test_charge_automated_pass_manual_requirement_current_blocked_independent(self):
        result = example.read_case_results(self.client(lambda _: Response(V['charge'])), self.captured(), 'internal-charge')
        run = result['results']['latestRun']; self.assertEqual((run['state'], run['recordedGate'], run['gate']), ('Passed', 'Passed', 'Blocked'))
        self.assertEqual(len(run['catalogSelection']['manualChecks']), 1)
        self.assertEqual(result['references']['latest']['selectionConsistency'], 'MatchesOriginalSelectionMetadata')

    def test_twenty_bound_truncation_and_displayed_timestamp_ties_no_cursor_total(self):
        tied = copy.deepcopy(V['normal']); tied['historicalRuns'][0]['createdAt'] = tied['latestRun']['createdAt']; tied['latestRun']['id'] = 'a-newest'; tied['historicalRuns'][0]['id'] = 'z-history'
        single = copy.deepcopy(V['normal']); single['historicalRuns'] = []
        for value in [V['bound'], {**V['bound'], 'truncated': False}, tied, single]:
            result = self.read(self.client(lambda _: Response(value)))
            self.assertEqual(result['results'], value); self.assertNotIn('nextCursor', result['results'])

    def test_changed_catalog_source_definition_manual_check_refuses_before_results(self):
        for mutate in [lambda c: c.update(revision='foreign@1'), lambda c: c['source'].update(kind='third-party'),
                       lambda c: c['items'][0]['definition']['steps'].append({'kind': 'heartbeat'}), lambda c: c['items'][1].update(manualChecks=[]),
                       lambda c: c['items'].append(c['items'][0]), lambda c: c['items'][0].update(revision=True)]:
            value = copy.deepcopy(V['catalog']); mutate(value)
            with self.assertRaises(sdk.LabError) as raised: example.read_case_catalog(self.client(lambda _: Response(value)), V['scope'])
            self.assertEqual(raised.exception.code, 'INVALID_RESPONSE')
            lab = self.client(lambda _: Response(V['normal']))
            with self.assertRaises(sdk.LabError): example.read_case_results(lab, {'selectedScope': V['scope'], 'catalog': value}, V['caseId'])
            self.assertEqual(self.calls, [])

    def test_foreign_result_case_selection_duplicate_null_or_reversed_history_reject(self):
        for mutate in [lambda v: v.update(caseId='internal-charge'), lambda v: v.update(catalogRevision='foreign@1'),
                       lambda v: v['latestRun']['catalogSelection'].update(caseId='internal-charge'), lambda v: v['latestRun']['catalogSelection'].update(catalogRevision='foreign@1'),
                       lambda v: v['historicalRuns'].__setitem__(0, v['latestRun']), lambda v: v['historicalRuns'].__setitem__(0, None),
                       lambda v: v['historicalRuns'][0].update(createdAt='2026-12-29T00:00:00Z'), lambda v: v['latestRun'].update(id='../unsafe'),
                       lambda v: v['latestRun'].update(evidenceState='Expired', gate='Passed')]:
            value = copy.deepcopy(V['normal']); mutate(value); self.invalid(value)

    def test_missing_fields_overbound_or_inconsistent_empty_truncated_shape(self):
        for mutate in [lambda v: v.pop('latestRun'), lambda v: v.update(historicalRuns=[V['normal']['historicalRuns'][0]] * 20),
                       lambda v: v.update(truncated=True), lambda v: v.update(latestRun=None), lambda v: v['latestRun'].pop('expectedFrameCount'),
                       lambda v: v['latestRun'].update(createdAt='2026-02-30T00:00:00Z'), lambda v: v.update(historyLimit=21), lambda v: v['latestRun'].update(expectedFrameCount=True)]:
            value = copy.deepcopy(V['normal']); mutate(value); self.invalid(value)

    def test_original_catalog_scope_captured_before_token_and_unknown_case_no_request(self):
        captured = self.captured()
        def token():
            captured['catalog']['items'][0]['title'] = 'changed'; captured['selectedScope']['workspaceId'] = 'foreign'; return 'controlled'
        result = example.read_case_results(self.client(lambda _: Response(V['normal']), token=token), captured, V['caseId'])
        self.assertEqual(result['selectedScope'], V['scope'])
        tokens = []; lab = self.client(lambda _: Response(V['normal']), token=lambda: tokens.append('called') or 'controlled')
        with self.assertRaises(sdk.LabError) as raised: example.read_case_results(lab, self.captured(), 'unknown-case')
        self.assertEqual(raised.exception.code, 'VALIDATION_FAILED'); self.assertEqual(self.calls, []); self.assertEqual(tokens, [])

    def test_current_denials_missing_case_storage_and_transport_no_fallback(self):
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
