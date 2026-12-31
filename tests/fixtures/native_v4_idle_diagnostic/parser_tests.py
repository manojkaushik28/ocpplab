"""Closed safe startup log projection only; no service launch."""
from pathlib import Path
import importlib.util,json,tempfile,unittest,re
ROOT=Path(__file__).resolve().parents[3]
s=importlib.util.spec_from_file_location('start_safe_log',ROOT/'tests/fixtures/native_v4_idle_diagnostic/safe_log.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Native117SafeStartupLogs(unittest.TestCase):
 def test_exact_two_scalar_marker(self):self.assertEqual(m.extract(m.PREFIX+'{"phase":"OriginalSourceRead","fault":"OriginalSessionUnavailable"}\n')['markers'],[{'phase':'OriginalSourceRead','fault':'OriginalSessionUnavailable'}])
 def test_raw_lines_never_return(self):self.assertNotIn('RAW_PRIVATE',json.dumps(m.extract('RAW_PRIVATE_STACK_AND_TOKEN\n')))
 def test_unknown_or_extra_field_marker_is_not_accepted(self):
  for value in [{'phase':'secret','fault':'StorageUnavailable'},{'phase':'AtomicQueuedClaim','fault':'secret'},{'phase':'AtomicQueuedClaim','fault':'StorageUnavailable','id':'private'}]:
   r=m.extract(m.PREFIX+json.dumps(value));self.assertEqual(r['markers'],[]);self.assertEqual(r['invalidMarkers'],1)
 def test_malformed_json_and_whole_array_refused(self):
  for value in ['{malformed','["private"]','null']:
   r=m.extract(m.PREFIX+value);self.assertEqual(r['markers'],[]);self.assertEqual(r['invalidMarkers'],1)
 def test_prefix_is_exact_not_arbitrary_substring(self):self.assertEqual(m.extract('untrusted '+m.PREFIX+'{"phase":"AtomicQueuedClaim","fault":"StorageUnavailable"}')['markers'],[])
 def test_large_input_and_excess_markers_unavailable_without_subset(self):
  self.assertEqual(m.extract('x'*1048577)['kind'],'Unavailable');line=m.PREFIX+'{"phase":"AtomicQueuedClaim","fault":"StorageUnavailable"}\n';self.assertEqual(m.extract(line*65)['markers'],[])
 def test_private_log_permission_required(self):
  with tempfile.TemporaryDirectory()as d:
   p=Path(d)/'log';p.write_text(m.PREFIX+'{"phase":"AtomicQueuedClaim","fault":"StorageUnavailable"}');p.chmod(0o644);self.assertEqual(m.read(p)['kind'],'Unavailable');p.chmod(0o600);self.assertEqual(m.read(p)['kind'],'ClosedMarkers')
 def test_exact_current_source_categories(self):
  source=(ROOT/'apps/api/device201/original-start-diagnostics.ts').read_text();groups=source.split('const groups=Object.freeze({',1)[1].split('} as const);',1)[0];names=set(re.findall(r'^ ([A-Za-z]+):',groups,re.M));self.assertEqual(m.FAULTS,names|{'Unavailable'})
 def test_new_source_families_remain_closed_scalars(self):
  for fault in ['RuntimeSourceUnavailable','RuntimeSourceMismatch','RuntimeClockUnavailable','RuntimeRegistrationUnavailable','UnclassifiedRuntime']:
   self.assertEqual(m.extract(m.PREFIX+json.dumps({'phase':'OriginalSupervisorStartup','fault':fault}))['markers'],[{'phase':'OriginalSupervisorStartup','fault':fault}])
 def test_seventeen_new_boundaries_are_individually_closed_scalars(self):
  self.assertEqual(len(m.BOUNDARIES),17)
  for phase in m.BOUNDARIES:self.assertEqual(m.extract(m.PREFIX+json.dumps({'phase':phase,'fault':'Unavailable'}))['markers'],[{'phase':phase,'fault':'Unavailable'}])
 def test_phase_roster_matches_exact_original_phases_plus_canonical_boundaries(self):
  source=(ROOT/'apps/api/device201/startup-boundary.ts').read_text();body=source.split('STARTUP_BOUNDARIES=Object.freeze([',1)[1].split('] as const)',1)[0];phases=tuple(re.findall(r"'([A-Za-z]+)'",body));self.assertEqual(m.BOUNDARIES,phases)
  original=(ROOT/'apps/api/device201/original-start-diagnostics.ts').read_text().split('ORIGINAL_START_PHASES=Object.freeze([',1)[1].split('] as const)',1)[0];self.assertEqual(m.PHASES,set(re.findall(r"'([A-Za-z]+)'",original))|set(phases)|{'Unavailable'})
 def test_partial_202_never_invents_ready_finish_or_journal(self):
  r=m.functional_observations({'checks':['Actual profile authored one-command plan and assessed admission202'],'httpObservations':[{'purpose':'ActualAssessedSession','status':202}]});self.assertEqual(r['admissionHTTPStatus'],202);self.assertTrue(r['queuedReceiptValidated']);self.assertFalse(r['originalReadyValidated']);self.assertIsNone(r['finishHTTPStatus']);self.assertIsNone(r['journalHTTPStatus']);self.assertFalse(r['journalTruthAndCleanupValidated'])
 def test_stored_success_or_diagnostics_cannot_promote_workflow(self):
  self.assertEqual(m.functional_outcome(None,{'status':'Passed'}),'Failed');self.assertEqual(m.functional_outcome({'status':'Failed'},None),'Failed');self.assertEqual(m.functional_outcome(None,None),'NotRun');self.assertEqual(m.functional_outcome({'status':'Passed'},None),'Passed')
 def test_actual_observations_remain_separate_from_validated_receipts(self):
  r=m.functional_observations({'checks':[],'httpObservations':[{'purpose':'ActualAssessedSession','status':202},{'purpose':'ActualSynchronousIdleFinish','status':200},{'purpose':'ActualRetainedJournal','status':200}]});self.assertEqual((r['admissionHTTPStatus'],r['finishHTTPStatus'],r['journalHTTPStatus']),(202,200,200));self.assertFalse(r['queuedReceiptValidated']or r['finishReceiptValidated']or r['journalTruthAndCleanupValidated'])
 def test_unknown_fields_and_arbitrary_payloads_do_not_reach_summary(self):
  raw='PRIVATE_PAYLOAD_SENTINEL';r=m.functional_observations({'message':raw,'httpObservations':[{'purpose':raw,'status':200},{'purpose':'ActualRetainedJournal','status':raw}],'checks':[raw]});self.assertNotIn(raw,json.dumps(r));self.assertIsNone(r['journalHTTPStatus'])
if __name__=='__main__':unittest.main(verbosity=2)
