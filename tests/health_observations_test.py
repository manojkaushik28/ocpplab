"""DEV-025 native independent health sources and guarded failure/recovery."""
from pathlib import Path
from contextlib import contextmanager
import json,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));sys.path.insert(0,str(ROOT/'tests'))
import trace_investigation_test as trace_fixture
from job_recovery_test import Holder
class HealthObservations(unittest.TestCase):
 setUpClass=trace_fixture.TraceInvestigation.__dict__['setUpClass']
 setUp=trace_fixture.TraceInvestigation.setUp
 call=trace_fixture.TraceInvestigation.call
 admit=trace_fixture.TraceInvestigation.admit
 wait=trace_fixture.TraceInvestigation.wait
 finish=trace_fixture.TraceInvestigation.finish
 actual=trace_fixture.TraceInvestigation.actual
 def health(self,identity='engineer'):return self.call('GET',self.base+'/health',identity=identity)
 def suite(self,steps,rules=None):return self.call('POST',self.base+'/suites',{'name':'Owned health boundary','steps':steps,'reference':{'rules':rules or []}},201)['revisionId']
 def custom(self,suite):
  station=self.call('POST',self.base+'/stations',{'identity':'HEALTH-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
  return self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite,'seed':7},202)
 @contextmanager
 def active(self):
  run=self.custom(self.suite([{'kind':'connect'},{'kind':'wait','value':5000}]))
  self.wait(lambda:self.call('GET',self.base+'/stations/'+run['stationId']),lambda s:s['connectionState']=='Ready')
  # Ready follows boot, but the connect step still records its initial status reply.
  # Wait for that committed exchange before controlled freshness/lease aging.
  self.wait(lambda:self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items'],lambda frames:any(f['action']=='StatusNotification' and f['direction']=='in' for f in frames))
  try:yield run
  finally:
   self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{});self.finish(run)
 def test_01_no_retained_observation_is_unknown_and_external_delivery_is_disabled(self):
  d=self.health();self.assertEqual(d['revision'],'local-health-observation@1');self.assertEqual((d['protocol']['status'],d['protocol']['observedAt'],d['stations'],d['alerts']),('Unknown',None,[],[]));self.assertEqual((d['externalCsms']['status'],d['ocpi']['status']),('Not enabled','Not enabled'));self.assertEqual((d['delivery']['state'],d['delivery']['attempts']),('NotConfigured',0));self.assertEqual(d['uiStream'],'Manual refresh')
 def test_02_actual_closed_run_keeps_response_observation_separate_from_station_connection(self):
  run=self.actual();d=self.health();self.assertEqual((d['protocol']['status'],d['protocol']['runId'],d['protocol']['evidenceState']),('Healthy',run['id'],'Retained original capture'));self.assertEqual((d['stations'][0]['status'],d['stations'][0]['recordedConnectionState']),('Disconnected','Disconnected'));self.assertEqual(d['protocol']['staleAfterSeconds'],150);self.assertEqual(d['protocol']['heartbeatIntervalSeconds'],60);frames=self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items'];self.assertIn(str(d['protocol']['frameSequence']),[str(f['sequence']) for f in frames]);self.assertEqual(d['controlApi']['status'],'Healthy');self.assertEqual(d['database']['status'],'Healthy')
 def test_03_actual_live_registration_has_original_owner_epoch_and_negotiated_freshness(self):
  with self.active() as run:
   d=self.health();s=d['stations'][0];self.assertEqual((s['status'],s['currentConnectionState'],s['runId']),('Healthy','Ready',run['id']));self.assertTrue(s['epoch']);self.assertEqual((s['heartbeatIntervalSeconds'],s['staleAfterSeconds']),(60,150));self.assertTrue(s['freshUntil']);self.assertTrue(s['lastBootAt'])
 def age_response(self,seconds):
  self.lab.guard();self.lab.sql(f"WITH aged AS(UPDATE evlab.protocol_observations SET captured_at=statement_timestamp()-INTERVAL '{seconds} seconds' WHERE workspace_id='{self.w}' RETURNING sequence,captured_at) UPDATE evlab.frames f SET captured_at=a.captured_at FROM aged a WHERE f.sequence=a.sequence;")
 def test_04_original_sixty_second_interval_remains_fresh_at_130_seconds(self):
  self.actual();self.age_response(130);d=self.health();self.assertEqual((d['protocol']['status'],d['protocol']['staleAfterSeconds']),('Healthy',150))
 def test_05_expired_response_is_stale_with_last_seen_and_original_link(self):
  self.actual();self.age_response(151);d=self.health();self.assertEqual(d['protocol']['status'],'Stale');self.assertEqual(d['protocol']['observedStatus'],'Healthy');self.assertTrue(d['protocol']['observedAt']);self.assertTrue(d['protocol']['frameSequence']);self.assertEqual(d['database']['status'],'Healthy')
 def test_06_real_negative_rpc_response_is_degraded_despite_valid_error_envelope(self):
  run=self.custom(self.suite([{'kind':'connect'}],[{'action':'BootNotification','onCall':1,'errorCode':'InternalError'}]));self.assertEqual(self.finish(run)['state'],'InfrastructureError');d=self.health();self.assertEqual(d['protocol']['status'],'Degraded');frames=self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items'];f=next(f for f in frames if str(f['sequence'])==str(d['protocol']['frameSequence']));self.assertEqual((f['wire'][0],f['schemaValid']),(4,True));self.assertEqual((d['protocol']['observedStatus'],d['protocol']['responseKind'],d['protocol']['schemaValid']),('Degraded','CALLERROR',True));self.age_response(151);aged=self.health();self.assertEqual((aged['protocol']['status'],aged['protocol']['observedStatus']),('Stale','Degraded'))
 def test_07_missing_original_response_cannot_infer_a_healthy_exchange(self):
  self.actual();d=self.health();self.lab.sql(f"DELETE FROM evlab.frames WHERE sequence={int(d['protocol']['frameSequence'])};");d=self.health();self.assertEqual((d['protocol']['status'],d['protocol']['frameSequence']),('Unknown',None));self.assertTrue(d['protocol']['observedAt'])
 def test_08_expired_evidence_never_returns_a_frame_health_link(self):
  run=self.actual();self.lab.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '8 days' WHERE id='{run['id']}';");d=self.health();self.assertEqual((d['protocol']['status'],d['protocol']['frameSequence']),('Unknown',None));self.assertEqual(d['stations'][0]['status'],'Disconnected')
 def test_09_legacy_or_unverified_original_metadata_is_not_green(self):
  self.actual();d=self.health();self.lab.sql(f"UPDATE evlab.frames SET capture_ordinal=NULL,validation_reference=NULL,schema_fault_code=NULL WHERE sequence={int(d['protocol']['frameSequence'])};");d=self.health();self.assertEqual((d['protocol']['status'],d['protocol']['frameSequence']),('Unknown',None))
 def test_10_missing_related_request_withholds_qualified_response_health(self):
  self.actual();d=self.health();seq=d['protocol']['frameSequence'];self.lab.sql(f"DELETE FROM evlab.frames WHERE sequence=(SELECT q.sequence FROM evlab.frames f JOIN evlab.frames q ON(q.workspace_id,q.environment_id,q.run_id,q.epoch,q.action)=(f.workspace_id,f.environment_id,f.run_id,f.epoch,f.action) AND q.wire->>1=f.wire->>1 AND q.wire->>0='2' WHERE f.sequence={int(seq)} LIMIT 1);");d=self.health();self.assertEqual((d['protocol']['status'],d['protocol']['frameSequence']),('Unknown',None))
 def test_11_station_freshness_expiry_is_distinct_from_fresh_reference_response(self):
  with self.active() as run:
   self.lab.sql(f"UPDATE evlab.stations SET connection_fresh_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{run['stationId']}';");d=self.health();self.assertEqual((d['stations'][0]['status'],d['stations'][0]['currentConnectionState'],d['protocol']['status']),('Stale','Unknown','Healthy'))
 def test_12_stale_worker_observation_does_not_rewrite_protocol_health(self):
  self.actual()
  with self.hold_worker_observation():
   self.lab.sql("UPDATE evlab.worker_observations SET observed_at=clock_timestamp()-INTERVAL '30 seconds';");d=self.health();self.assertEqual((d['runner']['status'],d['protocol']['status'],d['database']['status']),('Stale','Healthy','Healthy'));self.assertEqual(d['runner']['observedStatus'],'Healthy')
  self.wait(self.health,lambda d:d['runner']['status']=='Healthy')
 def test_13_each_original_problem_is_deduplicated_with_zero_external_attempts(self):
  run=self.custom(self.suite([{'kind':'connect'}],[{'action':'BootNotification','onCall':1,'errorCode':'InternalError'}]));self.finish(run);first=self.health();second=self.health();self.assertEqual(first['alerts'],second['alerts']);self.assertEqual(len(first['alerts']),1);a=first['alerts'][0];self.assertEqual(a['runId'],run['id']);self.assertEqual(a['delivery'],{'state':'NotConfigured','attempts':0,'nextAttemptAt':None});self.assertIn(self.w,a['dedupKey']);self.assertTrue(a['observedAt'])
 def test_14_viewer_reads_are_allowed_and_revocation_foreign_scope_are_denied(self):
  self.actual();self.assertEqual(self.health('viewer')['revision'],'local-health-observation@1');self.call('GET','/v1/workspaces/foreign/environments/local/health',status=404);self.lab.sql(f"UPDATE evlab.members SET active=false,revision=revision+1 WHERE workspace_id='{self.w}' AND identity='engineer';");self.call('GET',self.base+'/health',status=404)
 def test_15_real_owned_metrics_source_failure_recovers_without_fabricated_status(self):
  self.actual();name='owned_health_'+uuid.uuid4().hex[:8];self.lab.guard();self.lab.sql(f'ALTER TABLE evlab.protocol_observations RENAME TO {name};')
  try:value=self.call('GET',self.base+'/health',status=503);self.assertNotIn('protocol',value);self.assertTrue(value['error']['retryable'])
  finally:self.lab.sql(f'ALTER TABLE evlab.{name} RENAME TO protocol_observations;')
  self.assertEqual(self.health()['protocol']['status'],'Healthy')
 def test_16_station_summary_is_bounded_and_truncation_is_explicit(self):
  for i in range(51):self.call('POST',self.base+'/stations',{'identity':'HEALTH-BOUND-'+str(i).zfill(2),'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
  d=self.health();self.assertEqual((len(d['stations']),d['stationsLimit'],d['stationsTruncated']),(50,50,True));self.assertTrue(all(s['status']=='Unknown' for s in d['stations']))
 @contextmanager
 def hold_worker_observation(self):
  self.lab.guard();name='owned_health_worker_'+uuid.uuid4().hex[:8];lock=uuid.uuid4().int%(2**62);hold=Holder(self.lab,f'SELECT pg_advisory_xact_lock({lock})')
  self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_advisory_xact_lock({lock});RETURN NEW;END $$;CREATE TRIGGER {name} BEFORE INSERT ON evlab.worker_observations FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
  try:yield
  finally:hold.release();self.lab.sql(f'DROP TRIGGER {name} ON evlab.worker_observations;DROP FUNCTION evlab.{name}();')
 def test_17_missing_actual_worker_observation_is_unknown_then_recovers(self):
  with self.hold_worker_observation():
   self.lab.sql('DELETE FROM evlab.worker_observations;');self.assertEqual(self.health()['runner']['status'],'Unknown')
  self.wait(self.health,lambda d:d['runner']['status']=='Healthy')
 def test_18_deliberately_disabled_runner_is_explicit_and_not_an_inferred_crash(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:d=self.health();self.assertEqual((d['runner']['enabled'],d['runner']['status']),(False,'Unavailable'));self.assertIn('deliberately',d['runner']['meaning'])
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def test_19_lost_run_owner_cannot_remain_station_ready(self):
  with self.active() as run:
   self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{run['id']}';");d=self.health();self.assertNotEqual(d['stations'][0]['status'],'Healthy');self.assertNotEqual(d['stations'][0]['currentConnectionState'],'Ready')
 def test_20_alert_preserves_first_termination_cause_and_separate_cleanup_reason(self):
  suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'local-stop'}],[{'action':'StopTransaction','onCall':1,'errorCode':'InternalError'},{'action':'StopTransaction','onCall':2,'errorCode':'InternalError'}]);run=self.custom(suite);result=self.finish(run);d=self.health();a=d['alerts'][0];self.assertEqual(a['cleanup'],'Uncertain');self.assertEqual(a['code'],result['terminationReason']);self.assertEqual(a['cleanupReason'],result['cleanupReason']);self.assertEqual(a['recoveryReason'],result['recoveryReason'])
 def test_21_expected_pending_and_rejected_boots_never_establish_ready_health(self):
  for status,expected in [('Pending','Unknown'),('Rejected','Degraded')]:
   with self.subTest(registration=status):
    suite=self.call('POST',self.base+'/suites',{'name':'Owned expected negative health','steps':[{'kind':'connect','expect':status}],'reference':{'bootStatus':status}},201)['revisionId'];run=self.custom(suite);self.assertEqual(self.finish(run)['state'],'Passed');d=self.health();self.assertEqual(d['protocol']['status'],expected);station=next(s for s in d['stations'] if s['runId']==run['id']);self.assertEqual(station['registrationStatus'],status);self.assertNotEqual(station['status'],'Healthy');self.assertTrue(d['protocol']['frameSequence'])
if __name__=='__main__':unittest.main(verbosity=2)
