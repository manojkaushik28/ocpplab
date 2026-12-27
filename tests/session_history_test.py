"""Actual native retained-attempt pages, provenance, export and owned source faults."""
import json,os,select,subprocess,sys,unittest,uuid
from pathlib import Path
from urllib.parse import urlencode
import charging_lifecycle_test as support
ROOT=Path(__file__).resolve().parents[1]
class SessionHistory(unittest.TestCase):
 for name in ['setUpClass','call','body','suite','station','admit','wait','finished','frames','fault']:locals()[name]=support.ChargingLifecycle.__dict__[name]
 def page(self,run,extra=''):return self.call('GET',self.base+'/session-history?runId='+run['id']+('&'+extra if extra else ''))
 def completed(self):run=self.admit(self.suite(self.body(base=1000,register=1010)));self.finished(run);return run
 def detail(self,row,extra='',identity='engineer',status=200,exporting=False):return self.call('GET',self.base+'/session-history/'+row['id']+('/export' if exporting else '')+('?' +extra if extra else ''),identity=identity,status=status)
 def test_01_actual_session_summary_detail_export_and_original_frame_links_agree(self):
  run=self.completed();page=self.page(run);self.assertEqual((page['matchedCount'],page['returnedCount']),(1,1));row=page['items'][0];detail=self.detail(row);export=self.detail(row,exporting=True);self.assertEqual(detail['summary'],row);self.assertEqual(detail['measurements'],export['measurements']);self.assertEqual(detail['range'],export['range']);points=detail['measurements']['points'];self.assertEqual([p['deliveredEnergyWh'] for p in points],[0,10,10]);frames={str(frame['sequence']):frame for frame in self.frames(run)}
  for point in points:self.assertEqual(frames[point['requestSequence']]['epoch'],point['epoch']);self.assertEqual(frames[point['responseSequence']]['wire'][0],3)
  self.assertTrue(all(p['powerW'] is None for p in points));self.assertIsNone(detail['measurements']['pricing']['cost']);self.assertEqual(row['captureIntegrity'],'Complete')
 def test_02_actual_native_power_capture_multiple_attempts_and_active_to_completed_transition(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api();process=None;run=None;marker=self.lab.output/'session-history-continue'
  try:
   run=self.admit();fence=str(uuid.uuid4());self.lab.sql("UPDATE evlab.runs SET state='Running',started_at=clock_timestamp(),fence='"+fence+"',lease_until=clock_timestamp()+INTERVAL '60 seconds' WHERE id='"+run['id']+"';")
   env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE='pilot',LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=run['id'],LAB_JOB_FENCE=fence)
   process=subprocess.Popen([str(ROOT/'.local/dev049/session-history-native')],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);self.assertTrue(select.select([process.stdout],[],[],10)[0],'Native measurement readiness not observed.');self.assertEqual(json.loads(process.stdout.readline())['phase'],'first-active');active=self.page(run)['items'][0];first=self.detail(active);self.assertTrue(first['summary']['startAcknowledged']);self.assertFalse(first['summary']['stopAcknowledged']);self.assertEqual(first['summary']['energyWh'],.1);self.assertEqual(first['measurements']['points'][1]['powerW'],3700)
   marker.write_text('continue owned history\n');output,error=process.communicate(timeout=10);self.assertEqual(process.returncode,0,'Native history fixture failed.');self.assertEqual(json.loads(output)['phase'],'two-completed');page=self.page(run,'limit=1');self.assertEqual((page['matchedCount'],page['returnedCount']),(2,1));second=page['items'][0];last=self.page(run,'limit=1&cursor='+page['nextCursor']);self.assertEqual(last['items'][0]['id'],active['id']);self.assertEqual(len({second['id'],last['items'][0]['id']}),2);self.assertTrue(self.detail(active)['summary']['stopAcknowledged']);self.assertEqual(self.detail(active)['summary']['energyWh'],1);self.assertEqual(self.detail(second)['measurements']['points'][1]['powerW'],0);self.assertEqual(self.detail(second)['summary']['energyWh'],5)
  finally:
   marker.write_text('continue owned history\n')
   if process:
    if process.poll() is None:
     try:process.communicate(timeout=8)
     except subprocess.TimeoutExpired:process.kill();process.communicate(timeout=3)
    for stream in [process.stdout,process.stderr]:
     if stream:stream.close()
   if run:self.lab.sql("UPDATE evlab.runs SET state='InfrastructureError',cleanup='Complete',gate='Blocked',reason='OWNED_HISTORY_CAPTURE_FIXTURE',finished_at=clock_timestamp(),lease_until=NULL,fence=NULL,expected_frame_count=(SELECT count(*) FROM evlab.frames WHERE run_id='"+run['id']+"'),expected_check_count=0 WHERE id='"+run['id']+"';")
   marker.unlink(missing_ok=True);self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def test_03_tied_capture_times_page_every_attempt_without_duplicates_and_reject_changed_context(self):
  station=self.station();runs=[self.admit(station=station)];self.finished(runs[0])
  for _ in range(3):run=self.admit(station=station);self.finished(run);runs.append(run)
  ids="','".join(run['id'] for run in runs);self.lab.sql("UPDATE evlab.frames SET captured_at=(SELECT min(captured_at) FROM evlab.frames WHERE run_id IN ('"+ids+"')) WHERE action='StartTransaction' AND direction='out' AND run_id IN ('"+ids+"');")
  path=self.base+'/session-history?stationId='+station['id']+'&limit=2';page=self.call('GET',path);cursor=page['nextCursor'];seen=[]
  while True:
   seen.extend(row['id'] for row in page['items'])
   if not page['nextCursor']:break
   page=self.call('GET',path+'&cursor='+page['nextCursor'])
  self.assertEqual(len(seen),4);self.assertEqual(len(set(seen)),4);self.call('GET',path.replace('limit=2','limit=3')+'&cursor='+cursor,status=400);self.call('GET',path+'&cursor='+cursor,status=400,identity='viewer');self.lab.stop_api();self.lab.start_api();self.call('GET',path+'&cursor='+cursor,status=400)
 def test_04_selected_capture_range_keeps_summary_separate_and_json_has_identical_projection(self):
  run=self.completed();row=self.page(run)['items'][0];all_points=self.detail(row)['measurements']['points'];at=all_points[1]['capturedAt'];query=urlencode({'from':at,'to':at});detail=self.detail(row,query);export=self.detail(row,query,exporting=True);self.assertEqual(detail['measurements'],export['measurements']);self.assertEqual(detail['range']['availablePoints'],3);self.assertGreaterEqual(detail['range']['returnedPoints'],1);self.assertTrue(all(p['capturedAt']==at for p in detail['measurements']['points']));self.assertEqual(detail['summary']['energyWh'],10)
 def test_05_expired_detail_export_and_foreign_scope_do_not_reveal_evidence(self):
  run=self.completed();row=self.page(run)['items'][0];self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE id='"+run['id']+"';");self.assertEqual(self.page(run)['items'],[]);self.detail(row,status=410);self.detail(row,status=410,exporting=True);self.call('GET','/v1/workspaces/foreign/environments/local/session-history/'+row['id'],status=404)
 def test_06_actual_missing_stop_capture_stays_a_gap_without_false_completion(self):
  run=self.admit(self.suite(self.body(wait=800)));self.wait(lambda:self.frames(run),lambda rows:any(f['action']=='MeterValues' and f['direction']=='in' for f in rows));self.fault('frames',"NEW.run_id='"+run['id']+"' AND NEW.action='StopTransaction' AND NEW.direction='in'");self.finished(run);detail=self.detail(self.page(run)['items'][0]);last=detail['measurements']['points'][-1];self.assertEqual((last['kind'],last['energyStatus'],last['responseSequence']),('Stop','Gap',None));self.assertFalse(detail['summary']['stopAcknowledged']);self.assertEqual(detail['summary']['energyWh'],123);self.assertEqual(detail['summary']['captureIntegrity'],'Incomplete')
 def test_07_native_source_failure_returns_dependency_error_then_recovers_original_records(self):
  run=self.completed();before=self.page(run)['items'];self.lab.sql('ALTER TABLE evlab.frames RENAME TO owned_history_frames_unavailable;')
  try:self.call('GET',self.base+'/session-history',status=503)
  finally:self.lab.sql('ALTER TABLE evlab.owned_history_frames_unavailable RENAME TO frames;')
  self.assertEqual(self.page(run)['items'],before)
 def test_08_viewer_can_read_but_export_requires_current_entitlement(self):
  run=self.completed();row=self.page(run)['items'][0];self.assertEqual(self.detail(row,identity='viewer')['id'],row['id']);self.detail(row,identity='viewer',status=403,exporting=True);self.lab.sql("UPDATE evlab.export_grants SET active=false WHERE identity='engineer' AND workspace_id='pilot';")
  try:self.detail(row,status=403,exporting=True);self.assertEqual(self.detail(row)['id'],row['id'])
  finally:self.lab.sql("UPDATE evlab.export_grants SET active=true WHERE identity='engineer' AND workspace_id='pilot';")
 def test_09_strict_query_and_identity_bounds_fail_without_export_audits(self):
  run=self.completed();row=self.page(run)['items'][0];before=self.lab.sql("SELECT count(*) FROM evlab.audit WHERE action='session.measurements.exported';")
  for query in ['limit=0','limit=201','limit=01','limit=1&limit=2','source=Physical','from=bad','from=2026-02-30T00%3A00%3A00Z','from=2026-12-25T01%3A00%3A00Z&to=2026-12-25T00%3A00%3A00Z','cursor=unknown'] :self.call('GET',self.base+'/session-history?'+query,status=400)
  for id in ['not-an-attempt',run['id']+'.9223372036854775808',run['id']+'.0']:self.detail({'id':id},status=400)
  self.detail(row,'stationId='+row['stationId'],status=400);self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.audit WHERE action='session.measurements.exported';"),before)
if __name__=='__main__':unittest.main(verbosity=2)
