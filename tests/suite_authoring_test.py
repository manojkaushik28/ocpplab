"""Original typed suite cases against the actual native API/runner in a disposable DB."""
import copy,json,subprocess,sys,tempfile,time,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
class SuiteAuthoring(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def body(self,steps=None,**extra):return {'name':'Owned typed suite','formatRevision':'local-suite@2','steps':steps or [{'kind':'connect'},{'kind':'heartbeat'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'local-stop'}],**extra}
 def assertion(self,kind,**fields):return {'kind':'assert','assertion':{'type':kind,**fields}}
 def suite(self,body=None):return self.call('POST',self.base+'/suites',body or self.body(),201)
 def station(self):return self.call('POST',self.base+'/stations',{'identity':'AUTHOR-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
 def admit(self,suite,**extra):return self.call('POST',self.base+'/runs',{'stationId':self.station()['id'],'suiteRevisionId':suite['revisionId'],'seed':17,**extra},202)
 def finished(self,run):
  end=time.monotonic()+10
  while time.monotonic()<end:
   value=self.call('GET',self.base+'/runs/'+run['id'])
   if value['state'] not in ('Queued','Running'):return value
   time.sleep(.03)
  self.fail('Owned authored run did not finish.')
 def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
 def count(self,table):return self.lab.sql('SELECT count(*) FROM evlab.'+table+';')
 def test_01_validation_is_scoped_readonly_and_never_dispatches_or_persists(self):
  before={t:self.count(t) for t in ['suites','runs','frames','audit']}
  result=self.call('POST',self.base+'/suites/validate',self.body(),identity='viewer');self.assertEqual((result['valid'],result['persisted'],result['dispatched']),(True,False,False));self.assertEqual(result['expandedCases'],[])
  self.assertEqual(before,{t:self.count(t) for t in before});self.call('POST','/v1/workspaces/foreign/environments/local/suites/validate',self.body(),status=404)
 def test_02_all_five_typed_assertions_use_actual_original_capture_proofs(self):
  steps=[{'kind':'connect'},self.assertion('payload',step=1,field='status',equals='Accepted'),self.assertion('schema',step=1,equals=True),self.assertion('envelope',step=1,equals='CALLRESULT'),self.assertion('latency',step=1,maxMs=30000),self.assertion('state',field='registered',equals=True)]
  run=self.admit(self.suite(self.body(steps)));result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Passed','Passed'));self.assertEqual(len(result['checks']),6)
  frames={str(f['sequence']):f for f in self.frames(run)}
  for c in result['checks']:self.assertTrue(c['passed']);self.assertIn(str(c['frameSequence']),frames)
  measured=next(c for c in result['checks'] if 'latency assertion' in c['title']);self.assertGreaterEqual(measured['actual']['observedCaptureIntervalMs'],0)
 def test_03_mismatched_state_fails_without_losing_observed_session_or_cleanup(self):
  steps=self.body()['steps'];steps.insert(4,self.assertion('state',field='transactionActive',equals=False));run=self.admit(self.suite(self.body(steps)));result=self.finished(run)
  self.assertEqual((result['state'],result['cleanup'],result['gate']),('Failed','Complete','Blocked'));self.assertFalse(next(c for c in result['checks'] if c['title']=='Counterpart state: transactionActive')['passed'])
  session=next(s for s in self.call('GET',self.base+'/sessions')['items'] if s['runId']==run['id']);self.assertTrue(session['stopAcknowledged'])
 def test_04_null_expectation_cannot_match_an_observed_actual_status(self):
  steps=self.body()['steps']+[self.assertion('payload',step=6,field='idTagInfo.status',equals=None)];run=self.admit(self.suite(self.body(steps)));result=self.finished(run);self.assertEqual(result['state'],'Failed');self.assertEqual(result['checks'][-1]['actual'],'Accepted');self.assertFalse(result['checks'][-1]['passed'])
 def test_05_expected_business_rejection_allows_only_trailing_evidence_assertions(self):
  steps=[{'kind':'connect'},{'kind':'authorize','expect':'Invalid'},self.assertion('payload',step=2,field='idTagInfo.status',equals='Invalid'),self.assertion('envelope',step=2,equals='CALLRESULT'),self.assertion('state',field='transactionActive',equals=False)]
  run=self.admit(self.suite(self.body(steps,reference={'authorizeStatus':'Invalid'})));result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Passed','Passed'));self.assertFalse(any(f['action']=='StartTransaction' for f in self.frames(run)))
  self.call('POST',self.base+'/suites',self.body(steps+[{'kind':'heartbeat'}],reference={'authorizeStatus':'Invalid'}),400)
 def test_06_expected_rpc_error_requires_matching_persisted_original_reply(self):
  steps=[{'kind':'connect'},{'kind':'heartbeat','expectError':'InternalError'},self.assertion('envelope',step=2,equals='CALLERROR'),self.assertion('schema',step=2,equals=True),self.assertion('state',field='transactionActive',equals=False)]
  run=self.admit(self.suite(self.body(steps,reference={'rules':[{'action':'Heartbeat','onCall':1,'errorCode':'InternalError'}]})));result=self.finished(run)
  self.assertEqual((result['state'],result['gate']),('Passed','Passed'));self.assertTrue(any(c['title']=='Expected protocol error' and c['passed'] for c in result['checks']))
  proof=next(f for f in self.frames(run) if f['action']=='Heartbeat' and f['direction']=='in');self.assertEqual(proof['wire'][0],4)
 def test_07_wrong_rpc_error_and_normal_reply_fail_the_negative_expectation(self):
  for actual in ['InternalError',None]:
   with self.subTest(actual=actual):
    ref={'rules':[{'action':'Heartbeat','onCall':1,'errorCode':actual}]} if actual else {}
    run=self.admit(self.suite(self.body([{'kind':'connect'},{'kind':'heartbeat','expectError':'SecurityError'}],reference=ref)));result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Failed','Blocked'));self.assertFalse(result['checks'][-1]['passed'])
 def test_08_expected_start_and_stop_errors_keep_bounded_owned_cleanup(self):
  for action,kind in [('StartTransaction','local-start'),('StopTransaction','local-stop')]:
   with self.subTest(action=action):
    steps=self.body()['steps'];index=next(i for i,s in enumerate(steps) if s['kind']==kind);steps=steps[:index+1];steps[-1]['expectError']='InternalError';steps.append(self.assertion('envelope',step=index+1,equals='CALLERROR'))
    run=self.admit(self.suite(self.body(steps,reference={'rules':[{'action':action,'onCall':1,'errorCode':'InternalError'}]})));result=self.finished(run);self.assertEqual((result['state'],result['cleanup'],result['gate']),('Passed','Complete','Passed'))
    if action=='StopTransaction':self.assertEqual(sum(f['action']==action and f['direction']=='out' for f in self.frames(run)),2)
 def parameters(self):return {'base':{'unit':'Wh','minimum':0,'maximum':100,'default':10},'end':{'unit':'Wh','minimum':0,'maximum':1000,'default':123}}
 def parameterized(self):
  steps=self.body()['steps'];steps[3]['value']={'parameter':'base'};steps[4]['value']={'parameter':'end'};steps.insert(5,self.assertion('state',field='meterWh',equals={'parameter':'end'}));return self.body(steps,parameters=self.parameters(),cases=[{'id':'low','inputs':{'base':1,'end':7}},{'id':'high','inputs':{'base':100,'end':101}}])
 def test_09_defaults_inputs_and_explicit_cases_seal_one_execution_without_fanout(self):
  suite=self.suite(self.parameterized());original=copy.deepcopy(suite['definition'])
  for bindings,base,end,case in [({},10,123,None),({'inputs':{'base':2,'end':9}},2,9,None),({'caseId':'high'},100,101,'high')]:
   before=int(self.count('runs'));run=self.admit(suite,**bindings);result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Passed','Passed'));self.assertEqual(int(self.count('runs')),before+1)
   sealed=result['snapshot']['suiteExecution'];self.assertEqual(sealed['inputs'],{'base':base,'end':end});self.assertEqual(sealed['caseId'],case);self.assertEqual(len(sealed['expandedCases']),2)
   session=next(s for s in self.call('GET',self.base+'/sessions')['items'] if s['runId']==run['id']);self.assertEqual(session['energyWh'],end-base)
  self.assertEqual(self.call('GET',self.base+'/suites/'+suite['revisionId'])['definition'],original)
 def test_10_authoring_rejects_wrong_units_undeclared_future_unsafe_and_unknown_steps(self):
  bad=[]
  body=self.parameterized();body['parameters']['base']['unit']='ms';bad.append(body)
  bad+=[self.body([{'kind':'connect'},self.assertion('payload',step=1,field='__proto__.constructor',equals=None)]),self.body([{'kind':'connect'},self.assertion('envelope',step=3,equals='CALLRESULT')]),self.body([{'kind':'connect'},{'kind':'RemoteStartTransaction'}]),self.body([{'kind':'connect'},{'kind':'wait','value':{'parameter':'unknown'}}])]
  before=self.count('suites')
  for value in bad:
   with self.subTest(value=value):
    error=self.call('POST',self.base+'/suites',value,400)['error'];self.assertTrue(error['fieldErrors'])
  self.assertEqual(self.count('suites'),before)
 def test_11_finite_matrix_duplicates_bounds_and_resolved_sequence_are_checked(self):
  bad=[]
  for cases in [[{'id':'same'},{'id':'same'}],[{'id':'bad','inputs':{'end':1,'base':100}}],[{'id':'bad','inputs':{'foreign':1}}],[{'id':'x'+str(i)} for i in range(17)]]:
   body=self.parameterized();body['cases']=cases;bad.append(body)
  body=self.parameterized();body['parameters']['constructor']=body['parameters']['base'];bad.append(body)
  body=self.parameterized();body['parameters']['end']['default']=1001;bad.append(body)
  for body in bad:self.call('POST',self.base+'/suites/validate',body,400)
 def test_12_invalid_selected_inputs_fail_before_a_run_or_frame_is_created(self):
  suite=self.suite(self.parameterized());station=self.station();before=(self.count('runs'),self.count('frames'))
  for extra in [{'inputs':{'end':1,'base':100}},{'inputs':{'unknown':1}},{'inputs':{'end':1001}},{'caseId':'absent'},{'caseId':'high','inputs':{}}]:
   self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':1,**extra},400)
  self.assertEqual((self.count('runs'),self.count('frames')),before)
 def test_13_missing_or_tampered_execution_seal_sends_zero_frames(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:
   suite=self.suite(self.parameterized());one=self.admit(suite);two=self.admit(suite)
   self.lab.sql(f"UPDATE evlab.runs SET snapshot=snapshot-'suiteExecution' WHERE id='{one['id']}';UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{{suiteExecution,inputs,end}}','999') WHERE id='{two['id']}';")
   self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
   for run,reason in [(one,'SUITE_POLICY_MISSING'),(two,'SUITE_POLICY_MISMATCH')]:
    value=self.finished(run);self.assertEqual((value['state'],value['reason'],value['gate']),('InfrastructureError',reason,'Blocked'));self.assertEqual(self.frames(run),[])
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def test_14_roundtrip_immutable_revision_and_same_key_retry_preserve_original(self):
  body=self.parameterized();key=uuid.uuid4().hex;first=self.call('POST',self.base+'/suites',body,201,key=key);replayed=self.call('POST',self.base+'/suites',body,201,key=key);self.assertEqual(first,replayed)
  exported=self.call('GET',self.base+'/suites/'+first['revisionId'],identity='viewer')['definition'];imported=self.suite(exported);self.assertEqual(imported['definition'],exported)
  changed=copy.deepcopy(exported);changed['name']='Owned revised title';revision=self.call('POST',self.base+'/suites/'+first['revisionId']+'/revisions',changed,201);self.assertNotEqual(revision['revisionId'],first['revisionId']);self.assertEqual(self.call('GET',self.base+'/suites/'+first['revisionId'])['definition'],exported)
  self.call('POST',self.base+'/suites',body,403,identity='viewer');self.call('GET','/v1/workspaces/foreign/environments/local/suites/'+first['revisionId'],status=404)
 def test_15_native_cli_validation_matches_api_without_creating_any_suite(self):
  body=self.parameterized();expected=self.call('POST',self.base+'/suites/validate',body);before=self.count('suites')
  with tempfile.TemporaryDirectory(prefix='evlab-owned-suite-') as directory:
   path=Path(directory)/'input.json';path.write_text(json.dumps({'body':body}));r=subprocess.run([str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','viewer','--operation','suites.validate','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=15);self.assertEqual(r.returncode,0,r.stderr);self.assertEqual(json.loads(r.stdout),expected)
  self.assertEqual(self.count('suites'),before)
 def test_16_latency_uses_actual_capture_time_and_does_not_use_logical_ticks(self):
  steps=[{'kind':'connect'},{'kind':'heartbeat'},self.assertion('latency',step=2,maxMs=30000)]
  ref={'clock':{'origin':'2026-01-01T00:00:00.000Z','tickMs':0},'rules':[{'action':'Heartbeat','onCall':1,'delayMs':40}]};run=self.admit(self.suite(self.body(steps,reference=ref)));result=self.finished(run);self.assertEqual(result['gate'],'Passed');self.assertGreaterEqual(result['checks'][-1]['actual']['observedCaptureIntervalMs'],35)
  steps[-1]['assertion']['maxMs']=0;run=self.admit(self.suite(self.body(steps,reference=ref)));result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Failed','Blocked'))
 def test_17_worst_case_parameter_wait_budget_rejected_before_save(self):
  parameters={'delay':{'unit':'ms','minimum':0,'maximum':30000,'default':1}}
  self.call('POST',self.base+'/suites/validate',self.body([{'kind':'connect'}]+[{'kind':'wait','value':{'parameter':'delay'}} for _ in range(9)],parameters=parameters),400)
 def test_18_original_default_suite_retains_twenty_frames_and_six_checks(self):
  suite={'revisionId':'local-charge@1'};run=self.admit(suite);result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Passed','Passed'));self.assertEqual((len(self.frames(run)),len(result['checks'])),(20,6))
 def test_19_parameterized_wait_resolves_explicit_ms_without_logical_acceleration(self):
  body=self.body([{'kind':'connect'},{'kind':'wait','value':{'parameter':'pause'}},{'kind':'heartbeat'}],parameters={'pause':{'unit':'ms','minimum':0,'maximum':200,'default':120}},reference={'clock':{'origin':'2026-01-01T00:00:00.000Z','tickMs':0}})
  run=self.admit(self.suite(body));result=self.finished(run);self.assertEqual(result['gate'],'Passed');frames=self.frames(run);boot=next(f for f in frames if f['action']=='BootNotification' and f['direction']=='in');heartbeat=next(f for f in frames if f['action']=='Heartbeat' and f['direction']=='in');self.assertEqual(boot['wire'][2]['currentTime'],heartbeat['wire'][2]['currentTime']);self.assertEqual(result['snapshot']['suiteExecution']['inputs'],{'pause':120})
 def test_20_missing_expected_error_capture_cannot_be_a_passing_negative_result(self):
  name='owned_authoring_'+uuid.uuid4().hex[:10]
  self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='Heartbeat' AND NEW.direction='in' THEN RAISE EXCEPTION 'Owned assertion capture gap';END IF;RETURN NEW;END $$;CREATE TRIGGER {name} BEFORE INSERT ON evlab.frames FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
  try:
   run=self.admit(self.suite(self.body([{'kind':'connect'},{'kind':'heartbeat','expectError':'InternalError'}],reference={'rules':[{'action':'Heartbeat','onCall':1,'errorCode':'InternalError'}]})));result=self.finished(run);self.assertEqual((result['state'],result['gate']),('InfrastructureError','Blocked'));self.assertFalse(any(c['title']=='Expected protocol error' and c['passed'] for c in result['checks']))
  finally:self.lab.sql(f'DROP TRIGGER {name} ON evlab.frames;DROP FUNCTION evlab.{name}();')

 def test_21_reordered_input_keys_and_concurrent_retry_return_one_admission(self):
  suite=self.suite(self.parameterized());station=self.station();key=uuid.uuid4().hex;before=int(self.count('runs'));body={'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':1,'inputs':{'base':10,'end':20}}
  first=self.call('POST',self.base+'/runs',body,202,key=key);reordered={**body,'inputs':{'end':20,'base':10}}
  def retry(_):return self.lab.request('POST',self.base+'/runs',reordered,key=key)
  with ThreadPoolExecutor(max_workers=4) as pool:replies=list(pool.map(retry,range(6)))
  self.assertTrue(all(status==202 and value['id']==first['id'] for status,_,value in replies),replies);self.assertEqual(int(self.count('runs')),before+1);result=self.finished(first);self.assertEqual(result['snapshot']['suiteExecution']['inputs'],{'base':10,'end':20});self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.audit WHERE action='run.created' AND resource_id='{first['id']}';"),'1')
  self.call('POST',self.base+'/runs',{**body,'inputs':{'base':10,'end':21}},409,key=key)

if __name__=='__main__':unittest.main(verbosity=2)
