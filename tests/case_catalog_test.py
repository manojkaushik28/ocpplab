"""Original catalog binding, latest/history and automatic qualification in an owned native lab."""
import copy,json,subprocess,sys,time,unittest,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
class CaseCatalog(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def item(self,id):return next(row for row in self.call('GET',self.base+'/cases')['items'] if row['id']==id)
 def save(self,body):return self.call('POST',self.base+'/suites',body,201)
 def station(self):return self.call('POST',self.base+'/stations',{'identity':'CASE-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
 def admit(self,item,body=None,**extra):
  suite=self.save(body or item['definition']);return self.call('POST',self.base+'/runs',{'stationId':self.station()['id'],'suiteRevisionId':suite['revisionId'],'seed':43,'catalogCase':{'catalogRevision':'evlab-original-regressions@1','caseId':item['id']},**extra},202)
 def finish(self,run):
  end=time.monotonic()+12
  while time.monotonic()<end:
   value=self.call('GET',self.base+'/runs/'+run['id'])
   if value['state'] not in ('Queued','Running'):return value
   time.sleep(.03)
  self.fail('Owned catalog run did not finish.')
 def test_01_catalog_is_original_readonly_bounded_and_scoped(self):
  before=self.lab.sql('SELECT count(*) FROM evlab.runs;');catalog=self.call('GET',self.base+'/cases',identity='viewer');self.assertEqual(catalog['revision'],'evlab-original-regressions@1');self.assertEqual(len(catalog['items']),3);self.assertEqual(catalog['source']['kind'],'project-original');self.assertEqual(len(catalog['modules']),3)
  for item in catalog['items']:self.assertEqual(item['kind'],'automated');self.assertTrue(item['required']);self.assertEqual(item['source'],catalog['source']);self.assertEqual(item['definition']['formatRevision'],'local-suite@3')
  self.call('GET','/v1/workspaces/foreign/environments/local/cases',status=404);self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.runs;'),before)
 def test_02_original_auto_cases_keep_exact_provenance_and_pass(self):
  for id in ['registration-heartbeat','authorization-rejection']:
   with self.subTest(case=id):
    item=self.item(id);run=self.finish(self.admit(item));self.assertEqual((run['state'],run['gate'],run['verification']['gate']),('Passed','Passed','Passed'));self.assertEqual(run['catalogEvidence']['status'],'Qualified');self.assertEqual(run['snapshot']['suiteExecution']['revision'],'local-suite-execution@3');self.assertEqual(run['snapshot']['suiteExecution']['catalogSelection']['caseId'],id);self.assertEqual(run['snapshot']['catalogSelection'],run['catalogEvidence']['selection'])
 def test_03_required_manual_review_blocks_charge_without_changing_execution(self):
  run=self.finish(self.admit(self.item('internal-charge')));self.assertEqual((run['state'],run['recordedGate'],run['gate'],run['verification']['gate']),('Passed','Passed','Blocked','Blocked'));self.assertEqual(run['catalogEvidence']['status'],'NeedsReview');self.assertEqual(run['catalogEvidence']['current'][0]['state'],'NotReviewed');self.assertIn('CATALOG_REQUIRED_REVIEW',run['verification']['blockers']);summary=next(row for row in self.call('GET',self.base+'/runs')['items'] if row['id']==run['id']);self.assertEqual(summary['gate'],'Blocked')
  report=self.call('GET',self.base+'/runs/'+run['id']+'/report?format=json',identity='admin');self.assertEqual(report['gate'],'Blocked');self.assertEqual(report['run']['catalogEvidence']['status'],'NeedsReview')
 def test_04_changed_definition_unknown_revision_or_case_cannot_admit(self):
  item=self.item('registration-heartbeat');body=copy.deepcopy(item['definition']);body['name']='Owned changed definition';suite=self.save(body);station=self.station();base={'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':43};before=self.lab.sql('SELECT count(*) FROM evlab.runs;')
  self.call('POST',self.base+'/runs',{**base,'catalogCase':{'catalogRevision':'evlab-original-regressions@1','caseId':item['id']}},409)
  for selected in [{'catalogRevision':'foreign@1','caseId':item['id']},{'catalogRevision':'evlab-original-regressions@1','caseId':'unlicensed-external'},{'catalogRevision':'evlab-original-regressions@1','caseId':item['id'],'source':'unreviewed'}]:self.call('POST',self.base+'/runs',{**base,'catalogCase':selected},400)
  self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.runs;'),before)
 def test_05_latest_skipped_does_not_borrow_historical_passing_case(self):
  item=self.item('registration-heartbeat');passed=self.finish(self.admit(item));skipped=self.finish(self.admit(item,caseSelection='none'));self.assertEqual((skipped['state'],skipped['gate'],skipped['catalogEvidence']['status']),('Skipped','Blocked','NotSelected'));history=self.call('GET',self.base+'/cases/'+item['id']+'/results');self.assertEqual(history['latestRun']['id'],skipped['id']);self.assertEqual(history['latestRun']['gate'],'Blocked');self.assertIn(passed['id'],[row['id'] for row in history['historicalRuns']]);self.call('GET',self.base+'/cases/foreign/results',status=404)
 def test_06_fixture_identity_cannot_create_a_human_review(self):
  run=self.finish(self.admit(self.item('internal-charge')));self.call('POST',self.base+'/runs/'+run['id']+'/case-review',{'checkId':'capture-continuity','expectedRevision':0,'decision':'Confirmed','reason':'Owned fixture reason','evidenceSequences':[]},403,identity='admin');self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.case_review_events;'),'0')
 def test_07_queued_case_is_pending_and_tampered_binding_sends_no_frames(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:
   run=self.admit(self.item('internal-charge'));pending=self.call('GET',self.base+'/runs/'+run['id']);self.assertEqual((pending['state'],pending['catalogEvidence']['status'],pending['verification']['gate']),('Queued','Pending','Blocked'));self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items'],[])
   self.lab.sql("UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{catalogSelection,caseId}','\"authorization-rejection\"') WHERE id='"+run['id']+"';")
   self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api();result=self.finish(run);self.assertEqual((result['state'],result['gate'],result['catalogEvidence']['status']),('InfrastructureError','Blocked','Invalid'));self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items'],[])
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def assert_summary_blocked(self,run):
  current=self.call('GET',self.base+'/runs/'+run['id']);self.assertEqual((current['gate'],current['catalogEvidence']['status']),('Blocked','Invalid'));summary=next(row for row in self.call('GET',self.base+'/runs')['items'] if row['id']==run['id']);self.assertEqual(summary['gate'],'Blocked');return current
 def test_08_changed_original_metadata_blocks_detail_lists_and_case_history(self):
  run=self.finish(self.admit(self.item('registration-heartbeat')));self.lab.sql("UPDATE evlab.runs SET snapshot=jsonb_set(jsonb_set(snapshot,'{suiteExecution,catalogSelection,title}','\"Owned changed original title\"'),'{catalogSelection,title}','\"Owned changed original title\"') WHERE id='"+run['id']+"';");self.assert_summary_blocked(run);history=self.call('GET',self.base+'/cases/registration-heartbeat/results');self.assertEqual(history['latestRun']['gate'],'Blocked')
 def test_09_changed_original_definition_blocks_detail_and_list(self):
  run=self.finish(self.admit(self.item('registration-heartbeat')));self.lab.sql("UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{suite,definition,name}','\"Owned changed original definition\"') WHERE id='"+run['id']+"';");self.assert_summary_blocked(run);self.lab.sql("UPDATE evlab.runs SET snapshot=snapshot #- '{suite,definition}' WHERE id='"+run['id']+"';");self.assert_summary_blocked(run)
 def test_10_lost_catalog_binding_cannot_turn_catalog_execution_into_custom_pass(self):
  run=self.finish(self.admit(self.item('registration-heartbeat')));self.lab.sql("UPDATE evlab.runs SET snapshot=(snapshot-'catalogSelection') #- '{suiteExecution,catalogSelection}' WHERE id='"+run['id']+"';");self.assert_summary_blocked(run)
if __name__=='__main__':unittest.main(verbosity=2)
