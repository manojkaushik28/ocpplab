"""Actual SDK and private inspection example, controlled coherent DTOs only."""
from pathlib import Path
import copy
import importlib.util
import json
import sys
import unittest

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('evcharginglab', ROOT / 'packages/clients/python/evcharginglab/__init__.py', submodule_search_locations=[str(ROOT / 'packages/clients/python/evcharginglab')])
sdk = importlib.util.module_from_spec(spec); sys.modules[spec.name] = sdk; spec.loader.exec_module(sdk)
spec = importlib.util.spec_from_file_location('inspection_example', ROOT / 'packages/clients/examples/run_inspection.py')
example = importlib.util.module_from_spec(spec); spec.loader.exec_module(example)
V = json.loads(Path(sys.argv.pop(1)).read_text())


def blocked(value, incomplete=True):
    value['gate'] = 'Blocked'
    value['verification'] = {'policyRevision': 'local-result-verification@1', 'terminal': value['state'] not in ('Queued', 'Running'), 'gate': 'Blocked', 'blockers': ['REPORT_EVIDENCE_INCOMPLETE'] if incomplete else ['CURRENT_GATE_NOT_PASSED']}
    value['evidenceManifest'].update(gate='Blocked', evidenceComplete=not incomplete, verification=copy.deepcopy(value['verification']))
    return value


class Response:
    def __init__(self, value, status=200): self.body, self.status = json.dumps(value).encode(), status
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def read(self, n): return self.body[:n]


class ManifestExamples(unittest.TestCase):
    def client(self, reply, token='controlled-not-account-authority'):
        lab = sdk.Client(base_url='http://127.0.0.1:1', workspace_id='owned', environment_id='local', token=token)
        self.calls = []; owner = self
        class Opener:
            def open(self, request, timeout): owner.calls.append(request); return reply(request)
        lab.opener = Opener(); return lab
    def inspect(self, lab): return example.inspect_run_evidence(lab, V['scope'], V['runId'])

    def test_one_exact_runs_get_include_evidence_read_not_export(self):
        lab = self.client(lambda _: Response(V['normal']))
        result = self.inspect(lab)
        self.assertEqual(result, V['normal']); self.assertEqual(result['evidenceManifest']['kind'], 'Inspection'); self.assertIsNone(result['evidenceManifest']['preparationId'])
        self.assertTrue(self.calls[0].full_url.endswith('/v1/workspaces/owned/environments/local/runs/original-run?includeEvidence=true'))
        self.assertEqual(self.calls[0].method, 'GET'); self.assertIsNone(self.calls[0].data); self.assertEqual(len(self.calls), 1)

    def test_complete_recorded_failed_comparison_remains_failed_blocked_not_promoted(self):
        value = blocked(copy.deepcopy(V['normal']), False)
        value.update(state='Failed', recordedGate='Blocked', captureIntegrity='Incomplete')
        value['checks'][0].update(passed=False, resultStatus='Failed', actual='different-controlled')
        value['assertionCoverage'].update(complete=False, status='Incomplete', nonPassing=1)
        value['assertionEvidence']['nonPassing'] = 1
        value['evidenceManifest']['execution'].update(state='Failed', recordedGate='Blocked')
        value['evidenceManifest']['inventory'].update(qualificationIntegrity='Incomplete', assertionCoverage='Incomplete')
        lab = self.client(lambda _: Response(value)); result = self.inspect(lab)
        self.assertTrue(result['evidenceManifest']['evidenceComplete']); self.assertEqual(result['evidenceManifest']['inventory']['wireIntegrity'], 'Complete')
        self.assertEqual(result['evidenceManifest']['gate'], 'Blocked'); self.assertFalse(result['checks'][0]['passed'])

    def test_recorded_passed_and_current_missing_frame_inventory_cannot_imply_completeness(self):
        lab = self.client(lambda _: Response(V['partial'])); result = self.inspect(lab)
        self.assertEqual((result['state'], result['recordedGate'], result['gate']), ('Passed', 'Passed', 'Blocked'))
        self.assertFalse(result['evidenceManifest']['evidenceComplete']); self.assertEqual(result['evidenceManifest']['inventory']['retainedFrames'], 1)
        self.assertNotIn(result['checks'][0]['frameSequence'], {frame['sequence'] for frame in result['evidenceFrames']})

    def test_qualified_capture_can_coexist_with_unrecorded_comparisons_and_blocked_gate(self):
        value = blocked(copy.deepcopy(V['normal'])); value['checks'] = []
        value['unrecordedChecks'] = [{'checkId': 'step-1', 'stepIndex': 1, 'title': 'Original planned comparison', 'required': True, 'resultStatus': 'NotRun', 'reason': 'No recorded comparison', 'source': 'Planned projection; no recorded comparison', 'frameSequence': None}]
        value['assertionEvidence'].update(complete=False, status='Incomplete', recordedCount=0)
        value['evidenceManifest']['inventory'].update(recordedChecks=0, unrecordedChecks=1, comparisonEvidence='Incomplete')
        lab = self.client(lambda _: Response(value)); result = self.inspect(lab)
        self.assertEqual(result['evidenceManifest']['source']['capture'], 'QualifiedOriginalInventory'); self.assertFalse(result['evidenceManifest']['evidenceComplete'])
        self.assertEqual(result['evidenceManifest']['inventory']['unrecordedChecks'], 1)

    def test_nonterminal_unproven_original_and_missing_legacy_versions_preserve_denials_unknowns(self):
        active = blocked(copy.deepcopy(V['normal'])); active.update(state='Running', gate='Pending', evidenceState='Pending'); active['verification']['terminal'] = False
        active['evidenceManifest']['execution'].update(state='Running', terminal=False); active['evidenceManifest']['verification']['terminal'] = False; active['evidenceManifest']['inventory']['evidenceState'] = 'Pending'
        unproven = blocked(copy.deepcopy(V['normal'])); unproven['wireEvidence']['originalProvenance'] = False; unproven['evidenceManifest']['source']['capture'] = 'UnavailableOrIncomplete'
        for frame in unproven['evidenceFrames']: frame.update(captureOrdinal=None, validationReference=None, provenanceState='LegacyUnavailable')
        legacy = blocked(copy.deepcopy(V['normal']), False)
        for key in ['policyRevision', 'transportRevision', 'station']: del legacy['snapshot'][key]
        legacy['evidenceManifest']['versions'].update(policy=None, transport=None, model=None, target=None)
        for value in [active, unproven, legacy]:
            lab = self.client(lambda _: Response(value)); self.assertEqual(self.inspect(lab), value)

    def test_4096_bound_retained_excess_stays_truncated_incomplete_without_larger_budget(self):
        value = blocked(copy.deepcopy(V['normal'])); first = value['evidenceFrames'][0]
        value['evidenceFrames'] = [{**first, 'sequence': str(9007199254740993 + i), 'captureOrdinal': str(i + 1)} for i in range(4096)]
        value['evidenceManifest']['inventory'].update(retainedFrames=4097, returnedFrames=4096, truncated=True)
        lab = self.client(lambda _: Response(value)); result = self.inspect(lab)
        self.assertEqual(len(result['evidenceFrames']), 4096); self.assertEqual(result['evidenceManifest']['inventory']['retainedFrames'], 4097); self.assertFalse(result['evidenceManifest']['evidenceComplete'])

    def test_run_manifest_scope_provenance_versions_kind_and_links_reject_substitution(self):
        for kind in ['run', 'manifest-run', 'scope', 'kind', 'source', 'version', 'run-link', 'frame-link']:
            value = copy.deepcopy(V['normal']); manifest = value['evidenceManifest']
            if kind == 'run': value['id'] = 'foreign'
            if kind == 'manifest-run': manifest['runId'] = 'foreign'
            if kind == 'scope': manifest['scope']['workspaceId'] = 'foreign'
            if kind == 'kind': manifest.update(kind='Export', preparationId='not-an-inspection')
            if kind == 'source': manifest['source']['station'] = 'Physical'
            if kind == 'version': manifest['versions']['model'] = 'different@1'
            if kind == 'run-link': manifest['links']['run'] = 'https://external.invalid/run'
            if kind == 'frame-link': manifest['links']['frames'] = '/w/foreign/e/local/runs/original-run#captured-evidence'
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: self.inspect(lab)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_count_gate_redaction_authority_and_frame_order_inconsistencies_never_fill_evidence(self):
        cases = []
        for kind in ['frames', 'checks', 'gate', 'redaction', 'order', 'revision', 'authority', 'missing-count', 'provenance', 'unverified-qualification']:
            value = copy.deepcopy(V['normal']); manifest = value['evidenceManifest']
            if kind == 'frames': manifest['inventory']['returnedFrames'] += 1
            if kind == 'checks': manifest['inventory']['recordedChecks'] += 1
            if kind == 'gate': manifest['verification']['gate'] = 'Blocked'
            if kind == 'redaction': manifest['redaction']['schemaVerdictSource'] = 'redacted-body'
            if kind == 'order': value['evidenceFrames'].reverse()
            if kind == 'revision': value['evidenceFrames'][0]['displayRedactionRevision'] = 'different'
            if kind == 'authority': value['snapshot']['authority'] = 'must-not-return'
            if kind == 'missing-count': del value['expectedFrameCount']; manifest['inventory']['expectedFrames'] = None
            if kind == 'provenance': value['evidenceFrames'][0]['provenanceState'] = 'LegacyUnavailable'
            if kind == 'unverified-qualification': value['captureIntegrity'] = 'Unverified'; manifest['inventory']['qualificationIntegrity'] = 'Unverified'
            cases.append(value)
        invented = copy.deepcopy(V['partial']); invented['evidenceManifest']['evidenceComplete'] = True; cases.append(invented)
        empty = copy.deepcopy(V['normal']); empty.update(evidenceFrames=[], checks=[]); empty['evidenceManifest']['inventory'].update(retainedFrames=0, returnedFrames=0, recordedChecks=0); cases.append(empty)
        for value in cases:
            lab = self.client(lambda _: Response(value))
            with self.assertRaises(sdk.LabError) as caught: self.inspect(lab)
            self.assertEqual(caught.exception.code, 'INVALID_RESPONSE')

    def test_expired_inclusion_propagates410_without_summary_report_or_frame_fallback(self):
        lab = self.client(lambda _: Response({'error': {'code': 'EVIDENCE_EXPIRED', 'requestId': 'controlled'}}, 410))
        with self.assertRaises(sdk.LabError) as caught: self.inspect(lab)
        self.assertEqual((caught.exception.code, caught.exception.status, caught.exception.request_id), ('EVIDENCE_EXPIRED', 410, 'controlled')); self.assertEqual(len(self.calls), 1)
        value = copy.deepcopy(V['partial']); value['evidenceState'] = 'Expired'; value['evidenceManifest']['inventory']['evidenceState'] = 'Expired'
        lab = self.client(lambda _: Response(value))
        with self.assertRaises(sdk.LabError): self.inspect(lab)

    def test_access_source_unavailability_or_uncertainty_is_not_synthesized_or_retried(self):
        for status, code in [(401, 'UNAUTHENTICATED'), (403, 'ACCESS_DENIED'), (404, 'NOT_FOUND'), (503, 'STORAGE_UNAVAILABLE')]:
            lab = self.client(lambda _: Response({'error': {'code': code, 'requestId': 'controlled'}}, status))
            with self.assertRaises(sdk.LabError) as caught: self.inspect(lab)
            self.assertEqual((caught.exception.code, caught.exception.status, caught.exception.request_id), (code, status, 'controlled')); self.assertEqual(len(self.calls), 1)
        failure = OSError('Controlled included evidence interruption')
        def failed(_): raise failure
        lab = self.client(failed)
        with self.assertRaises(OSError) as caught: self.inspect(lab)
        self.assertIs(caught.exception, failure); self.assertEqual(len(self.calls), 1)

    def test_same_scope_current_links_and_original_frame_identity_are_navigation_not_downloads(self):
        lab = self.client(lambda _: Response(V['normal'])); result = self.inspect(lab)
        self.assertEqual(result['evidenceManifest']['links'], {'run': V['path'], 'frames': V['path'] + '#captured-evidence'})
        self.assertEqual(result['evidenceManifest']['links']['run'] + '#frame-' + result['evidenceFrames'][0]['sequence'], V['path'] + '#frame-9007199254740993')
        self.assertIsNone(result['evidenceManifest']['preparationId']); self.assertEqual(len(self.calls), 1)

    def test_invalid_scope_identity_no_token_or_transport_and_callback_mutation_no_retarget(self):
        tokens = []; lab = self.client(lambda _: self.fail('NO_TRANSPORT'), lambda: tokens.append(True) or 'unused')
        with self.assertRaises(sdk.LabError) as caught: example.inspect_run_evidence(lab, V['scope'], '../foreign')
        self.assertEqual(caught.exception.code, 'VALIDATION_FAILED'); self.assertEqual(tokens, []); self.assertEqual(self.calls, [])
        selected = dict(V['scope'])
        def token(): selected['workspaceId'] = 'foreign'; return 'controlled'
        lab = self.client(lambda _: Response(V['normal']), token)
        self.assertEqual(example.inspect_run_evidence(lab, selected, V['runId'])['evidenceManifest']['scope'], V['scope'])


if __name__ == '__main__': unittest.main(verbosity=2)
