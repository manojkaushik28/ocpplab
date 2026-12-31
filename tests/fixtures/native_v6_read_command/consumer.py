"""Actual native Main startup/idle finish/retained journal under real current IAM.

All resources, the single original GetVariables command and identity grants use actual HTTP.
SQL is read-only and owned-data guarded; receipt admission is not observed delivery.
"""
from pathlib import Path
from http import client as http_client
import hashlib,importlib.util,json,os,re,shutil,socket,stat,subprocess,time,uuid
ROOT=Path(__file__).resolve().parents[3]
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v);return v
bodies=load('genuine_device_idle_bodies',Path(__file__).with_name('bodies.py'))
def need(v,code):
 if not v:raise AssertionError(code)
def private_path(raw):
 p=Path(raw).absolute();need(p==p.resolve()and p.is_relative_to(ROOT/'.local')and p.is_file()and not p.is_symlink()and stat.S_IMODE(p.stat().st_mode)==0o600,'OWN_PRIVATE0600_REQUIRED');return p
SAFE_CODES=frozenset({'ACCESS_DENIED','NOT_FOUND','UNAUTHENTICATED','VALIDATION_FAILED','DEVICE_SOURCE_UNAVAILABLE','DEVICE_JOURNAL_UNAVAILABLE','DEVICE_RESULT_SOURCE_UNAVAILABLE','DEVICE_COMMAND_BUSY','DEVICE_RESULT_PENDING','DEVICE_JOURNAL_LIMIT','DEVICE_AUTHORITY_REVOKED','STORAGE_UNAVAILABLE','RUNTIME_FINISH_BUSY','DEVICE_JOURNAL_SOURCE_UNAVAILABLE','IDENTITY_UNAVAILABLE','DEPENDENCY_UNAVAILABLE','OCPP201_VALIDATOR_UNAVAILABLE'})
def safe_http_code(value):
 if type(value)is not dict:return 'Unavailable'
 error=value.get('error');code=error.get('code')if type(error)is dict else None
 return code if type(code)is str and code in SAFE_CODES else 'Unavailable'
def command_intent():
 planned=bodies.plan()['cases'][0]
 need(planned['key']=='ReadIndicator'and planned['action']['kind']=='Command'and planned['action']['request']['command']=={'kind':'ReadSettings','items':[{'setting':'IndicatorEnabled'}]},'EXACT_ORIGINAL_READ_CASE_REQUIRED')
 return {'format':'local-device201-planned-command-intent@1','caseKey':planned['key'],'request':planned['action']['request'],'confirmation':'ExecuteOnOwnedLocalVirtualStation'}
def require_command_journal(journal):
 result=journal['result'];need(result['status']=='Finished'and result['current']['gate']=='Passed'and result['recorded']['gate']=='Passed'and result['common']['currentGate']=='Passed','ORIGINAL_READ_ASSESSMENT_MUST_PASS')
 need(len(result['comparisons'])==1 and result['comparisons'][0]['status']=='Matched'and journal['coverage']['authoredCaseCount']==1 and journal['coverage']['normalizedCaseCount']==1 and len(journal['cases'])==1,'ORIGINAL_READ_COMPARISON_REQUIRED')
 case=journal['cases'][0];need(case['kind']=='Command'and case['caseKey']=='ReadIndicator'and case['commandKind']=='ReadSettings'and case['delivery']=='Acknowledged'and len(case['sources'])>0,'ORIGINAL_ACKNOWLEDGED_READ_REQUIRED')
 expected={'getVariableResult':[{'component':{'name':'EvLabCtrlr'},'variable':{'name':'IndicatorEnabled'},'attributeType':'Actual','attributeStatus':'Accepted','attributeValue':'false'}]}
 need(case['response']==expected,'INDEPENDENT_INITIAL_MODEL_READ_REQUIRED')
 need(journal['cleanup']['status']=='Complete','ACTUAL_RETAINED_COMPLETE_CLEANUP_REQUIRED')
def run_attached(path):
 need(os.environ.get('EVLAB_NATIVE_V6_DEVICE_READ')=='root-slot-approved','EXPLICIT_IDLE_IAM_RELEASE_REQUIRED');descriptor=private_path(path);d=json.loads(descriptor.read_text());need(d['format']=='evlab-owned-native-v6-idle-iam@1','OWN_IDLE_DESCRIPTOR_REQUIRED')
 binary=Path(d['apiBinaryPath']);need(binary.is_relative_to(ROOT/'.local')and binary.is_file()and hashlib.sha256(binary.read_bytes()).hexdigest()==d['apiBinarySha256'],'EXACT_FROZEN_MAIN_REQUIRED');need(re.fullmatch(r'http://127\.0\.0\.1:[0-9]{5}',d['apiOrigin'])is not None,'OWN_LOOPBACK_ORIGIN_REQUIRED');port=int(d['apiOrigin'].rsplit(':',1)[1]);need(port not in [8787,8792,55439],'NORMAL_PORT_FORBIDDEN');data=Path(d['dataDirectory']);need(data.is_relative_to(ROOT/'.local')and(data/'PG_VERSION').read_text().strip()=='18'and(data/'postmaster.pid').is_file(),'OWN_CURRENT_PG_REQUIRED');need(time.monotonic()+120<float(d['deadlineMonotonic']),'FULL120SECOND_CONSUMER_WINDOW_REQUIRED');need(shutil.disk_usage(ROOT).free>=1024**3,'DISK_FLOOR_REQUIRED')
 deadline=time.monotonic()+120;human=private_path(d['humanTokenPath']).read_text().strip();viewer=private_path(d['viewerTokenPath']).read_text().strip();need(bool(human)and bool(viewer)and'\n'not in human+viewer and'\r'not in human+viewer,'ACTUAL_HUMAN_BEARERS_REQUIRED');out=descriptor.parent;checks=[];observations=[];stage='RealHumanSession';failure=None;grant=None;revoked=False;workspace=None;run=None;sql_facts=[];admission=None
 source_paths=[Path(__file__).resolve(),Path(__file__).with_name('bodies.py')];pins={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest()for p in source_paths}
 def live():need(time.monotonic()+10<deadline and time.monotonic()+10<float(d['deadlineMonotonic'])and shutil.disk_usage(ROOT).free>=1024**3,'ORIGINAL_CONSUMER_BOUND_REQUIRED')
 def http(method,path,body=None,token=human,expected=200,key=None,purpose='ActualHTTP'):
  live();headers={'Origin':d['apiOrigin'],'Authorization':'Bearer '+token,'Accept':'application/json'}
  if key:headers['Idempotency-Key']=key
  raw=None
  if body is not None:raw=json.dumps(body,separators=(',',':'));headers['Content-Type']='application/json'
  c=http_client.HTTPConnection('127.0.0.1',port,timeout=10)
  try:c.request(method,path,raw,headers);r=c.getresponse();payload=r.read(16777217);status=r.status
  finally:c.close()
  need(len(payload)<=16777216,'HTTP_COMPLETE_BODY_BOUND');value=json.loads(payload);observations.append({'purpose':purpose,'status':status,'expectedStatus':expected,'code':safe_http_code(value)});need(status==expected,'ACTUAL_IDLE_HTTP_STATUS_MISMATCH');return value
 def check(name):checks.append(name)
 def facts():
  need(workspace is not None and run is not None,'ACTUAL_RUN_SCOPE_REQUIRED');w=workspace;rid=run['id'];need(re.fullmatch('[A-Za-z0-9_.-]{1,128}',w)is not None and re.fullmatch('[A-Za-z0-9_.-]{1,128}',rid)is not None,'ACTUAL_SERVER_SCOPE_SHAPE_REQUIRED');scope="workspace_id='"+w+"' AND environment_id='local' AND run_id='"+rid+"'";counts={k:"(SELECT count(*) FROM evlab."+table+' WHERE '+scope+')'for k,table in [('commands','device201_command_metadata'),('commandAliases','device201_command_aliases'),('steps','device201_step_metadata'),('effects','device201_effect_metadata'),('caseBindings','device201_case_bindings'),('caseCheckpoints','device201_case_checkpoint_metadata'),('resultRows','device201_result_metadata')]}
  parts=[]
  for key,value in counts.items():parts.extend(["'"+key+"'",value])
  for kind in ['ControlCore','ControlWritten','ControlResponse','ControlUncertain']:
   parts.extend(["'"+kind+"'","(SELECT count(*) FROM evlab.device201_entry_metadata WHERE "+scope+" AND kind='"+kind+"')"])
  if admission is not None:
   need(re.fullmatch('[a-f0-9-]{36}',admission['id'])is not None,'ORIGINAL_COMMAND_ID_SHAPE_REQUIRED');rid="'"+admission['id']+"'"
   parts.extend(["'originalCommandLink'","(SELECT count(*) FROM evlab.device201_case_bindings b JOIN evlab.device201_case_checkpoint_metadata c USING(workspace_id,environment_id,run_id,case_key) JOIN evlab.device201_command_metadata m ON (m.workspace_id,m.environment_id,m.run_id,m.id::text)=(b.workspace_id,b.environment_id,b.run_id,b.resource_id) WHERE b.workspace_id='"+w+"' AND b.environment_id='local' AND b.run_id='"+run['id']+"' AND b.case_key='ReadIndicator' AND b.ordinal=1 AND b.resource_kind='Command' AND b.resource_id="+rid+" AND c.resource_id=b.resource_id AND c.resource_fingerprint=b.resource_fingerprint AND m.source_fingerprint=b.source_fingerprint AND c.source_fingerprint=b.source_fingerprint AND m.operation='deviceControls201.getVariables')"])
  parts.extend(["'runtimePhase'","(SELECT phase FROM evlab.device201_runtime_state WHERE "+scope+')',"'runtimeCleanup'","(SELECT count(*) FROM evlab.device201_entry_metadata WHERE "+scope+" AND kind='RuntimeCleanup')","'reservation'","(SELECT jsonb_build_object('state',state,'quality',quality,'onlineReleased',online_released_at IS NOT NULL,'executionReleased',execution_released_at IS NOT NULL) FROM evlab.run_reservations WHERE "+scope+')'])
  statement="BEGIN READ ONLY; DO $$BEGIN IF current_setting('data_directory')<>"+"'"+str(data).replace("'","''")+"' THEN RAISE EXCEPTION 'FOREIGN_DATABASE';END IF;END$$; SELECT jsonb_build_object("+','.join(parts)+')::text; COMMIT;'
  env={k:os.environ[k]for k in ['PATH','HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};live();v=subprocess.run([d['psqlPath'],'-q','-X','-w','-h','127.0.0.1','-p',str(d['databasePort']),'-U','lab','-d','ev_charging_lab_test','-v','ON_ERROR_STOP=1','-A','-t'],env=env,input=statement,capture_output=True,text=True,timeout=10);need(v.returncode==0,'OWN_READONLY_SQL_FAILED');value=json.loads(v.stdout.strip());sql_facts.append(value);return value
 def no_commands(value):need(all(value[k]==0 for k in ['commands','commandAliases','steps','effects','caseBindings','caseCheckpoints']),'NO_DISPATCH_OR_ACTION_SOURCE_REQUIRED')
 try:
  session=http('GET','/api/auth/session');need(session['mode']=='keycloak'and session['acr']=='2','REAL_MFA_HUMAN_REQUIRED');check('Actual native Main real MFA human')
  stage='OwnOrganization';tenant=http('POST','/v1/organizations',{'organizationName':'Owned genuine idle journal','entityType':'education','country':'IN','workspaceName':'Owned idle device'},expected=201,key=uuid.uuid4().hex,purpose='ActualOrgOnboarding');workspace=tenant['workspaceId'];need(tenant['environmentId']=='local'and tenant['role']=='Administrator','ACTUAL_OWNER_ORG_REQUIRED');base='/v1/workspaces/'+workspace+'/environments/local';check('Actual own IN organization and current owner')
  stage='Actual201Resources';model=http('POST',base+'/ocpp201/models',bodies.model(),expected=201,key=uuid.uuid4().hex,purpose='ActualModel201');suite=http('POST',base+'/ocpp201/suites',bodies.suite(),expected=201,key=uuid.uuid4().hex,purpose='ActualSuite201');station=http('POST',base+'/ocpp201/stations',{'identity':'IDLE-'+uuid.uuid4().hex[:12],'modelRevisionId':model['revisionId'],'targetRevisionId':'ocpp201-internal@1'},expected=201,key=uuid.uuid4().hex,purpose='ActualStation201');check('Genuine HTTP model station and fixture-only source suite')
  stage='ActualProfilePlanAdmission';profile=http('POST',base+'/ocpp201-device/profile/initialize',{},expected=201,key=uuid.uuid4().hex,purpose='ActualDeviceProfileInitialize');need(profile['profile']==bodies.DEVICE,'ACTUAL_DEVICE_PROFILE_REQUIRED');plan=http('POST',base+'/ocpp201-device/plans',bodies.plan(),expected=201,key=uuid.uuid4().hex,purpose='ActualImmutablePlan');run=http('POST',base+'/ocpp201-device/tests',bodies.assessed(station['id'],suite['revisionId'],plan['revisionId']),expected=202,key=uuid.uuid4().hex,purpose='ActualAssessedSession');need(run['ready']is False and run['admissionState']=='Queued'and run['assessment']['planRevisionId']==plan['revisionId']and run['sourceSuiteUse']=='FixtureOnlyNotAuthoredSteps','ORIGINAL_QUEUED_RECEIPT_REQUIRED');path=base+'/ocpp201-device/runs/'+run['id'];check('Actual profile authored one-command plan and assessed admission202')
  stage='OriginalOwnerReady';until=time.monotonic()+30
  while True:
   meta=http('GET',path,purpose='ActualOwnerMetadata')
   if meta['ownerPhase']=='Live':break
   need(meta['ownerPhase']not in ['Unavailable','Uncertain','Closed'],'ORIGINAL_OWNER_FAILED_CLOSED');need(time.monotonic()<until,'ORIGINAL30SECOND_READY_BOUND');time.sleep(.2)
  ready=facts();need(meta['state']=='Running'and meta['executionPhase']=='Executing'and ready['runtimePhase']=='Ready','ACTUAL_OWNER_AND_RUNTIME_READY_REQUIRED');no_commands(ready);need(ready['resultRows']==0,'NO_EARLY_RESULT_REQUIRED');check('Original owner Live retained Ready no command Step or effect')
  stage='OriginalGetVariablesAdmission';intent=command_intent();command_key=uuid.uuid4().hex;admission=http('POST',path+'/controls/get-variables',intent,expected=202,key=command_key,purpose='ActualOriginalGetVariablesAdmission');need(admission['format']=='local-device201-command-admission@1'and admission['runId']==run['id']and admission['operation']=='deviceControls201.getVariables'and admission['admission']=='OriginalResourceRecorded'and admission['delivery']=='NotReportedByAdmission'and admission['effect']=='NotReportedByAdmission','ADMISSION_IS_NOT_DELIVERY_OR_EFFECT');check('Actual original GetVariables resource admission202 not delivery proof')
  stage='OriginalCommandCheckpoint';until=time.monotonic()+30
  while True:
   current=facts();need(current['commands']==1 and current['steps']==0 and current['caseBindings']==1,'EXACTLY_ONE_ORIGINAL_COMMAND_REQUIRED')
   if current['caseCheckpoints']==1:break
   need(current['runtimePhase']not in ['Blocked','Terminal','Closing'],'ORIGINAL_COMMAND_FAILED_CLOSED');need(time.monotonic()<until,'ORIGINAL30SECOND_CASE_OBSERVATION_BOUND');time.sleep(.2)
  need(current['commandAliases']==1 and current['originalCommandLink']==1 and current['ControlCore']==1 and current['ControlWritten']==1 and current['ControlResponse']==1 and current['ControlUncertain']==0,'INDEPENDENT_ORIGINAL_COMMAND_SOURCE_LINK_REQUIRED');need(current['runtimePhase']=='Ready'and current['resultRows']==0,'ORIGINAL_READ_COMPLETED_BEFORE_FINISH');check('Independent retained command alias checkpoint response source and Ready')
  stage='ReadFinish';receipt=http('POST',path+'/finish',{},purpose='ActualSynchronousReadFinish');need(receipt['requested']=='FinishAndEvaluate','ACTUAL_FINISH_RECEIPT_REQUIRED');check('Actual original read command finish after retained checkpoint')
  stage='RetainedJournal';journal=http('GET',path+'/journal',purpose='ActualRetainedJournal');need(journal['format']=='local-device201-journal-resource@1'and journal['scope']=={'workspaceId':workspace,'environmentId':'local','runId':run['id']},'ACTUAL_RETAINED_JOURNAL_SCOPE_REQUIRED');require_command_journal(journal);result=journal['result'];closed=facts();need(closed['commands']==1 and closed['commandAliases']==1 and closed['steps']==0 and closed['caseBindings']==1 and closed['caseCheckpoints']==1 and closed['originalCommandLink']==1,'RETAINED_EXACT_ONE_COMMAND_REQUIRED');need(closed['runtimePhase']=='Terminal'and closed['runtimeCleanup']==1 and closed['resultRows']==1 and closed['reservation']['state']=='Released'and closed['reservation']['onlineReleased']and closed['reservation']['executionReleased'],'ACTUAL_TERMINAL_RECEIPT_SLOT_RELEASE_REQUIRED');check('Actual journal200 acknowledged GetVariables false Matched Passed and released originals')
  stage='InvitedViewerAndManual';invitation=http('POST',base+'/invitations',{'email':d['viewerEmail'],'role':'Viewer'},expected=201,purpose='ActualViewerInvite');http('POST','/v1/invitations/accept',{'token':invitation['token']},token=viewer,purpose='ActualViewerAccept');v=http('GET',path+'/journal',token=viewer,purpose='ActualInvitedViewerJournal');need(v['result']['current']['gate']==result['current']['gate'],'INDEPENDENT_VIEWER_SAME_TRUTH_REQUIRED');grant=http('POST',base+'/credentials',{'name':'Owned exact idle journal reader','scopes':['read'],'operations':['deviceResults201.journal'],'expiresAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(time.time()+3600))},token=viewer,expected=201,purpose='ActualSingletonJournalIssuance');need(grant['allowedOperations']==['deviceResults201.journal']and grant['scopes']==['read']and grant['roleCeiling']=='Viewer','EXACT_JOURNAL_SINGLETON_REQUIRED');v=http('GET',path+'/journal',token=grant['token'],purpose='ActualSingletonJournalRead');need(v['result']['current']['gate']==result['current']['gate'],'MANUAL_READER_SAME_TRUTH_REQUIRED');check('Actual invited Viewer and genuine singleton manual journal read');stage='Complete'
 except BaseException as error:failure={'stage':stage,'class':type(error).__name__,'code':str(error)if type(error)is AssertionError and re.fullmatch('[A-Z0-9_]{1,100}',str(error))else'GENUINE_IDLE_IAM_FAILED'}
 finally:
  cleanup_failure=None
  if grant:
   try:http('POST',base+'/credentials/'+grant['id']+'/revoke',{},token=viewer,purpose='ActualSingletonRevoke');revoked=True
   except BaseException:cleanup_failure='MANUAL_REVOCATION_UNCONFIRMED'
  unchanged=all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==v for p,v in pins.items());report={'format':'native-v6-original-read-journal@1','status':'Passed'if failure is None and cleanup_failure is None and unchanged else'Failed','stage':stage,'failure':failure,'checks':checks,'httpObservations':observations,'readonlySQLFacts':sql_facts,'manualCredentialsIssued':int(grant is not None),'manualCredentialsRevoked':int(revoked),'cleanupFailure':cleanup_failure,'sourcePins':pins,'sourceUnchanged':unchanged,'notRun':['Other three controls','Native performance claim','Any ManualStep','Membership revocation','Owner disable','Natural retention expiry']};p=out/'read-command-consumer-report.json';p.write_text(json.dumps(report,indent=2)+'\n');p.chmod(0o600)
 need(report['status']=='Passed','GENUINE_IDLE_IAM_FAILED_AT_'+stage.upper());return report
