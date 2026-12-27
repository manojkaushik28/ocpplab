"""Actual isolated native201 transport/counterpart; build explicitly before use."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import unittest

ROOT=Path(__file__).resolve().parents[1]
PRIVATE=ROOT/'.local/dev045-transport201'
BINARY=PRIVATE/'transport-qualification'
ARTIFACTS=ROOT/'.local/ocpp201-runtime/artifacts'
SOURCES=['apps/api/ocpp201_clock.ts','apps/api/ocpp201_transport.ts','apps/api/reference_csms201.ts','apps/api/ocpp201-transport-qualification.ts','packages/contracts/ocpp201_runtime.ts','apps/api/ocpp201_validation.ts']

class Ocpp201TransportCases(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not BINARY.is_file():raise RuntimeError('Build the isolated native transport fixture before qualification; do not overwrite the normal API.')
        cls.pins={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in SOURCES}
        cls.binary_hash=hashlib.sha256(BINARY.read_bytes()).hexdigest()
        cls.results=[]

    def run_case(self,mode):
        env=dict(os.environ,LAB_MODE='local')
        done=subprocess.run([str(BINARY),mode,str(ARTIFACTS)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=20)
        lines=[line for line in done.stdout.splitlines() if line.startswith('{')]
        self.assertTrue(lines,'Native fixture produced no result')
        result=json.loads(lines[-1])
        self.assertEqual(done.returncode,0,result)
        self.assertTrue(result.get('ok'),result)
        self.assertTrue(result.get('closed'),result)
        self.assertFalse(result['platformIntegrated'])
        self.assertGreater(result['checks'],0)
        self.results.append(result)
        self.assertEqual(hashlib.sha256(BINARY.read_bytes()).hexdigest(),self.binary_hash)
        for name,sha in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),sha,name+' changed during qualification')
        (PRIVATE/'transport-test-results.json').write_text(json.dumps({'scope':'isolated native transport and independent counterpart; no product admission','binarySha256':self.binary_hash,'sourceHashes':self.pins,'cases':self.results},indent=2)+'\n')

    def test_01_native_clock(self):self.run_case('clock')
    def test_02_five_action_workflow_wh(self):self.run_case('workflow')
    def test_03_five_action_workflow_exact_kwh(self):self.run_case('workflow-kwh')
    def test_04_no_compression(self):self.run_case('no-compression')
    def test_05_pending_retry_and_gate(self):self.run_case('pending')
    def test_06_rejected_retry_and_gate(self):self.run_case('rejected')
    def test_07_zero_interval_negative_context(self):self.run_case('zero-interval')
    def test_08_typed_business_authorization(self):self.run_case('identities')
    def test_09_actual_busy_concurrent_negative(self):self.run_case('concurrent')
    def test_10_schema_valid_semantic_event_negative(self):self.run_case('semantic-event')
    def test_11_duplicate_event_core(self):self.run_case('duplicate-events')
    def test_12_same_direction_serialization_and_ceiling(self):self.run_case('serialization')
    def test_13_real_timeout_logical_acceleration(self):self.run_case('timeout')
    def test_14_waiting_does_not_refresh_deadline(self):self.run_case('queued-deadline')
    def test_15_dispatch_authority_loss(self):self.run_case('authority')
    def test_16_validator_source_failure(self):self.run_case('source-failure')
    def test_17_recording_failure(self):self.run_case('recording-failure')
    def test_18_same_owned_reconnect(self):self.run_case('reconnect')
    def test_19_wrong_context(self):self.run_case('wrong-context')
    def test_20_known_unselected_and_unknown_action(self):self.run_case('unknown-actions')
    def test_21_unknown_type_ignored_whole(self):self.run_case('unknown-type')
    def test_22_real_wire_schema_error_classes(self):self.run_case('schema-errors')
    def test_23_compressed_fragmented_text(self):self.run_case('fragmentation')
    def test_24_decoded_64k_boundary(self):self.run_case('boundary')
    def test_25_decoded_70k_refusal(self):self.run_case('oversize')
    def test_26_invalid_utf8_refusal(self):self.run_case('invalid-utf8')
    def test_27_malformed_json_refusal(self):self.run_case('malformed')
    def test_28_binary_refusal(self):self.run_case('binary')
    def test_29_reply_correlation_direction(self):self.run_case('duplicate-reply')
    def test_30_known_actions_match_pinned_metadata(self):
        self.run_case('inventory')
        candidate=json.loads((ROOT/'docs/standards/ocpp201-baseline-candidate.json').read_text())
        expected={Path(row['path']).name.removesuffix('Request.json') for row in candidate['schemas'] if row['path'].endswith('Request.json')}
        source=(ROOT/'apps/api/ocpp201_transport.ts').read_text()
        match=re.search(r'OCPP201_KNOWN_ACTION_NAMES=\[([^\]]+)\]',source)
        self.assertIsNotNone(match)
        self.assertEqual(set(re.findall(r"'([^']+)'",match[1])),expected)
        self.assertEqual(hashlib.sha256((ROOT/'docs/standards/ocpp201-baseline-candidate.json').read_bytes()).hexdigest(),'d990a144dfc340b3cea0426b9a71d416afd2aa39d0e1abe585286fbf0afd9c94')
    def test_31_actual_written_capture_proof_precedes_reply(self):self.run_case('written-proof')
    def test_32_written_journal_failure_is_unconfirmed(self):self.run_case('written-failure')
    def test_33_fragment_count_ceiling(self):self.run_case('fragment-limit')
    def test_34_opposite_direction_crossing_call(self):self.run_case('crossing-call')
    def test_35_late_reply_cannot_satisfy_new_call(self):self.run_case('late-reply')
    def test_36_invalid_normal_response_rejected(self):self.run_case('invalid-response')
    def test_37_global_ceiling_includes_inbound_crossing(self):self.run_case('global-crossing-limit')
    def test_38_admitted_boot_schedule_64_executes_65_refused(self):self.run_case('boot-plan-boundary')
    def test_39_original_receive_time_survives_delayed_capture(self):self.run_case('received-proof-time')

if __name__=='__main__':unittest.main(verbosity=2)
