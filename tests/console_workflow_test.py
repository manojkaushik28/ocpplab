"""DEV-028 derive reviewed inputs from real native admissions and exercise shipped browser policy."""
from pathlib import Path
import copy,json,subprocess,sys,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));sys.path.insert(0,str(ROOT/'tests'))
import trace_investigation_test as fixture
class ConsoleWorkflow(unittest.TestCase):
 setUpClass=fixture.TraceInvestigation.__dict__['setUpClass']
 setUp=fixture.TraceInvestigation.setUp
 call=fixture.TraceInvestigation.call
 actual=fixture.TraceInvestigation.actual
 admit=fixture.TraceInvestigation.admit
 wait=fixture.TraceInvestigation.wait
 finish=fixture.TraceInvestigation.finish
 def js(self,operation,value):
  file=self.lab.output/('browser-workflow-'+uuid.uuid4().hex+'.json');file.write_text(json.dumps(value));script="import fs from 'node:fs';import * as policy from './.local/browser/packages/contracts/console_workflow.js';const [name,file]=process.argv.slice(1);const value=JSON.parse(fs.readFileSync(file,'utf8'));try{process.stdout.write(JSON.stringify({value:policy[name](...value)}));}catch(error){process.stdout.write(JSON.stringify({error:error.message}));}";p=subprocess.run(['node','--input-type=module','-e',script,operation,str(file)],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(p.returncode,0,p.stderr);return json.loads(p.stdout)
 def resources(self,run):return [self.call('GET',self.base+'/runs/'+run['id']),self.call('GET',self.base+'/stations/'+run['stationId']),self.call('GET',self.base+'/suites/'+run['suiteRevisionId'])]
 def prepared(self,run):
  value=self.js('repeatDraft',self.resources(run));self.assertNotIn('error',value);return value['value']
 def again(self,input):return self.call('POST',self.base+'/runs',input,202)
 def typed(self,**bindings):
  body={'name':'Owned repeat input set','formatRevision':'local-suite@2','parameters':{'base':{'unit':'Wh','minimum':0,'maximum':100,'default':0},'end':{'unit':'Wh','minimum':0,'maximum':1000,'default':42}},'cases':[{'id':'low','inputs':{'base':0,'end':7}}],'steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','value':{'parameter':'base'}},{'kind':'meter','value':{'parameter':'end'}},{'kind':'local-stop'}]};suite=self.call('POST',self.base+'/suites',body,201);station=self.call('POST',self.base+'/stations',{'identity':'REPEAT-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201);run=self.again({'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':83,**bindings});self.finish(run);return run
 def test_01_actual_default_repeat_has_new_run_and_epoch_with_original_inputs(self):
  first=self.actual();prepared=self.prepared(first);self.assertEqual(prepared['input'],{'stationId':first['stationId'],'suiteRevisionId':'local-charge@1','seed':7,'inputs':{}});second=self.again(prepared['input']);self.assertNotEqual(first['id'],second['id']);self.assertEqual(self.finish(second)['state'],'Passed');a=self.call('GET',self.base+'/runs/'+first['id']+'/frames')['items'];b=self.call('GET',self.base+'/runs/'+second['id']+'/frames')['items'];self.assertTrue(set(f['epoch'] for f in a).isdisjoint(f['epoch'] for f in b));self.assertEqual((len(a),len(b)),(20,20))
 def test_02_explicit_case_repeat_preserves_case_without_replacing_it_with_defaults(self):
  first=self.typed(caseId='low');draft=self.prepared(first)['input'];self.assertEqual(draft['caseId'],'low');self.assertNotIn('inputs',draft);second=self.again(draft);d=self.finish(second);self.assertEqual(d['state'],'Passed');self.assertEqual(d['snapshot']['suiteExecution']['inputs'],{'base':0,'end':7});self.assertEqual(d['snapshot']['suiteExecution']['caseId'],'low')
 def test_03_integer_override_repeat_preserves_resolved_original_values(self):
  first=self.typed(inputs={'base':2,'end':9});draft=self.prepared(first)['input'];self.assertEqual(draft['inputs'],{'base':2,'end':9});self.assertNotIn('caseId',draft);d=self.finish(self.again(draft));self.assertEqual((d['state'],d['snapshot']['suiteExecution']['inputs']),('Passed',{'base':2,'end':9}))
 def test_04_original_no_case_selection_stays_skipped_without_frames(self):
  first=self.typed(caseSelection='none');draft=self.prepared(first)['input'];self.assertEqual(draft['caseSelection'],'none');self.assertNotIn('inputs',draft);second=self.again(draft);d=self.finish(second);self.assertEqual((d['state'],d['gate']),('Skipped','Blocked'));self.assertEqual(self.call('GET',self.base+'/runs/'+second['id']+'/frames')['items'],[])
 def test_05_archived_station_refuses_preparation_and_actual_admission(self):
  first=self.actual();parts=self.resources(first);self.call('PATCH',self.base+'/stations/'+first['stationId'],{'revision':parts[1]['revision'],'archived':True});parts=self.resources(first);self.assertIn('error',self.js('repeatDraft',parts));self.call('POST',self.base+'/runs',{'stationId':first['stationId'],'suiteRevisionId':'local-charge@1','seed':7},404)
 def test_06_changed_current_model_cannot_silently_substitute_for_original(self):
  first=self.actual();model=self.call('POST',self.base+'/models',{'name':'Owned changed AC','kind':'AC','maxPowerKw':22,'connectorType':'Type2'},201);self.lab.guard();self.lab.sql(f"UPDATE evlab.stations SET model_revision_id='{model['revisionId']}' WHERE workspace_id='{self.w}' AND id='{first['stationId']}';");self.assertIn('error',self.js('repeatDraft',self.resources(first)))
 def test_07_missing_legacy_original_inputs_are_unavailable_without_inference(self):
  first=self.actual();self.lab.guard();self.lab.sql(f"UPDATE evlab.runs SET snapshot=snapshot-'suiteExecution' WHERE workspace_id='{self.w}' AND id='{first['id']}';");self.assertIn('error',self.js('repeatDraft',self.resources(first)))
 def test_08_expired_evidence_does_not_recreate_frames_when_preparing_new_work(self):
  first=self.actual();self.lab.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '8 days' WHERE id='{first['id']}';");parts=self.resources(first);self.assertEqual(parts[0]['evidenceState'],'Expired');self.assertNotIn('error',self.js('repeatDraft',parts));self.call('GET',self.base+'/runs/'+first['id']+'/frames',status=410)
 def test_09_exact_source_station_can_be_obtained_beyond_the_first_list_page(self):
  for i in range(50):self.call('POST',self.base+'/stations',{'identity':'FIRST-'+str(i).zfill(2),'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
  first=self.actual();page=self.call('GET',self.base+'/stations');self.assertEqual(len(page['items']),50);self.assertNotIn(first['stationId'],[s['id'] for s in page['items']]);self.assertEqual(self.prepared(first)['input']['stationId'],first['stationId'])
 def test_10_viewer_and_current_revoked_or_foreign_scope_do_not_gain_execution(self):
  first=self.actual();draft=self.prepared(first)['input'];self.call('POST',self.base+'/runs',draft,status=403,identity='viewer');self.call('GET','/v1/workspaces/foreign/environments/local/runs/'+first['id'],status=404);self.lab.sql(f"UPDATE evlab.members SET active=false,revision=revision+1 WHERE workspace_id='{self.w}' AND identity='engineer';");self.call('GET',self.base+'/runs/'+first['id'],status=404);self.call('POST',self.base+'/runs',draft,status=404)
 def test_11_safe_signin_returns_preserve_scoped_context_and_reject_unsafe_targets(self):
  path='/w/pilot/e/local/runs/run-123?health=1#frame-24';trace='/w/pilot/e/local/traces?action=MeterValues&cursor=opaque&limit=3';source='/w/pilot/e/local/runs?rerun=run-123&source='+__import__('urllib.parse',fromlist=['quote']).quote(path,safe='')
  for value in [path,trace,source,'/onboarding','/developer/authorize?request=00000000-0000-4000-8000-000000000001','/developer/authorize?request=00000000-0000-4000-8000-000000000001#main-content']:
   with self.subTest(valid=value):self.assertEqual(self.js('safeConsoleReturn',[value])['value'],value)
  for value in ['/developer/authorize?request=bad','/developer/authorize?request=00000000-0000-4000-8000-000000000001&next=/account','/developer/authorize?request=00000000-0000-4000-8000-000000000001#code','https://evil.invalid','//evil.invalid','/\\evil.invalid','/w/pilot/e/local/runs?send=1','/w/pilot/e/local/traces?cursor=a&cursor=b','/w/pilot/e/local/runs/run-123#script','/w/pilot/e/local/traces?action=%0a','/w/pilot/e/local/unknown','/w/pilot/e/local/overview?cursor=opaque','/w/pilot/e/local/playground#frame-2','/platform?next=https://evil.invalid','/w/pilot/e/local/runs?source=/account','/'+('x'*9000)]:
   with self.subTest(invalid=value):self.assertEqual(self.js('safeConsoleReturn',[value])['value'],'/platform')
 def test_trace_mode_survives_sign_in_and_frame_return(self):
  base='/w/pilot/e/local'
  from urllib.parse import urlencode
  for mode in ['paused','live']:
   filters='?runId=run-123&mode='+mode+'&limit=5'
   for value in [base+'/traces'+filters,base+'/runs/run-123?'+urlencode({'trace':filters})+'#frame-24']:
    with self.subTest(value=value):
     self.assertEqual(self.js('safeConsoleReturn',[value])['value'],value)
  for invalid in ['mode=unrecognized','mode=paused&mode=live','mode=paused&next=/account','mode=']:
   for value in [base+'/traces?'+invalid,base+'/runs/run-123?'+urlencode({'trace':'?'+invalid}),base+'/settings?'+invalid]:
    with self.subTest(value=value):
     self.assertEqual(self.js('safeConsoleReturn',[value])['value'],'/platform')
 def test_session_login_return_preserves_observed_filters_and_original_attempt(self):
  from urllib.parse import urlencode
  listing='/w/pilot/e/local/sessions'
  attempt=listing+'/00000000-0000-4000-8000-000000000001.12'
  query=listing+'?runState=Passed&transactionState=Stop+acknowledged&limit=25'
  for value in [listing,query,attempt,attempt+'?'+urlencode({'sessionReturn':query})]:
   with self.subTest(value=value):
    self.assertEqual(self.js('safeConsoleReturn',[value])['value'],value)
  invalid=[listing+'?transactionState=Other',listing+'?limit=2&limit=4',
           listing+'?redirect=/platform','//example.invalid/']
  nested=[attempt+'?'+urlencode({'sessionReturn':back}) for back in invalid+['/w/other/e/local/sessions']]
  for value in invalid+nested:
   with self.subTest(value=value):
    self.assertEqual(self.js('safeConsoleReturn',[value])['value'],'/platform')
 def test_12_preparation_query_is_separate_from_actual_api_pagination(self):
  first=self.actual();self.actual();page=self.call('GET',self.base+'/runs?limit=1');from urllib.parse import urlencode
  query='?'+urlencode({'rerun':first['id'],'cursor':page['nextCursor'],'limit':'1'});prepared=self.js('runPreparationQuery',[query])['value'];self.assertEqual(prepared['rerun'],first['id']);self.assertNotIn('rerun',prepared['list']);self.assertEqual(len(self.call('GET',self.base+'/runs'+prepared['list'])['items']),1);self.call('GET',self.base+'/runs'+query,status=400)
  for query in ['?rerun=a&rerun=b','?rerun=a&station=b','?rerun=%2f','?unknown=x']:
   self.assertIn('error',self.js('runPreparationQuery',[query]))
 def test_13_account_drafts_and_missing_or_redacted_input_metadata_do_not_cross_context(self):
  a=self.js('onboardingDraftKey',['account-a'])['value'];b=self.js('onboardingDraftKey',['account-b'])['value'];self.assertNotEqual(a,b);self.assertNotEqual(a,'evlab-onboarding-draft');self.assertIn('error',self.js('onboardingDraftKey',[None]));first=self.actual();parts=self.resources(first)
  for change in ['active','redacted','seed','target','case']:
   with self.subTest(change=change):
    v=copy.deepcopy(parts)
    if change=='active':v[0]['state']='Running'
    elif change=='redacted':v[0]['snapshot']['suiteExecution']['inputs']={'energy':'[REDACTED]'}
    elif change=='seed':v[0]['snapshot']['seed']=None
    elif change=='target':v[1]['targetRevisionId']='foreign-target@1'
    else:v[0]['snapshot']['suiteExecution']['caseId']='invalid case'
    self.assertIn('error',self.js('repeatDraft',v))
if __name__=='__main__':unittest.main(verbosity=2)
