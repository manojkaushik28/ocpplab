"""Closed finite scenarios against the real owned native HTTP server."""
import hashlib,json,time,uuid
BASE='/v1/workspaces/pilot/environments/local'
ACK='SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly'
SECRET='RAW_UNICODE_SECRET_efa18 é🔐 "private"'
RPC='PRIVATE_TRACE_RPC_7251';CONNECTION='PRIVATE_TRACE_CONNECTION_2918'
CURRENT_TIME='2026-12-30T00:00:00Z'
REQUEST_BYTES=2*16*1024*1024+512

def raw(protocol='OCPP2.0.1',invalid=False,current_time=CURRENT_TIME):
 return '\n'.join(json.dumps(value,ensure_ascii=False,separators=(',',':'))for value in [dict(format='evlab-ocpp-trace@1',protocol=protocol,clock='DeclaredUnverifiedUTC'),dict(connection=CONNECTION,direction='StationToCSMS',observedAt=None,frame=[2,RPC,'Heartbeat',{'password':SECRET,'endpoint':'https://never-send.invalid'}if invalid else{}]),dict(connection=CONNECTION,direction='CSMSToStation',observedAt=None,frame=[3,RPC,{'currentTime':current_time}])])+'\n'
def body(protocol='OCPP2.0.1',invalid=False,current_time=CURRENT_TIME):return dict(rawNDJSON=raw(protocol,invalid,current_time),consent='TransientLocalProcessing',baselineId='ocpp201-ed4-errata-2026-11-app15'if protocol=='OCPP2.0.1'else'ocpp16-ed2-errata-2025-04')
def quote(value):return "'"+str(value).replace("'","''")+"'"
def require(value,code):
 if not value:raise RuntimeError(code)

def run(lab,live,record,stage):
 observations=[];checks=[];values={};key=uuid.uuid4().hex
 def count(table):return int(lab.sql('SELECT count(*) FROM evlab.'+table+';'))
 def call(label,method,path,input=None,status=200,identity='engineer',**kwargs):
  live()
  try:actual,headers,value=lab.request(method,path,input,identity=identity,**kwargs)
  except Exception:
   observations.append({'operation':label,'method':method,'status':None,'errorCode':'HTTP_TRANSPORT_UNCONFIRMED'});record(checks,observations);raise
  error=value.get('error',{}).get('code')if isinstance(value,dict)else None
  observations.append({'operation':label,'method':method,'status':actual,'completeJSONEntityBytes':lab.last_response_bytes,'errorCode':error if isinstance(error,str)and error.replace('_','').isalnum()and len(error)<=64 else None});record(checks,observations)
  require(actual==status,'EXACT_HTTP_STATUS_REQUIRED');require(SECRET not in json.dumps(value,ensure_ascii=False),'RAW_ERROR_OR_RESPONSE_ECHO');return value,headers
 def check(name,fn):
  stage[0]=name;fn();checks.append({'name':name,'passed':True});record(checks,observations)
 def projection(id):return BASE+'/trace-imports/'+id+'/projection'
 def create(protocol='OCPP2.0.1',invalid=False,original_key=None):
  value,headers=call('traceImports.validateCreate','POST',BASE+'/trace-imports/validated',body(protocol,invalid),201,key=original_key or uuid.uuid4().hex);require(next((v for k,v in headers.items()if k.lower()=='location'),None)==BASE+'/trace-imports/'+value['record']['id'],'EXACT_NESTED_RECORD_LOCATION_REQUIRED');return value
 def validate_detail(value,protocol):
  require(set(value)=={'record','projectionReview','projection','report'},'CLOSED_DETAIL_REQUIRED');require(value['record']['protocol']==protocol,'EXACT_PROTOCOL_REQUIRED');require(value['record']['coverage']=='EnvelopeAndCorrelationOnly'and value['record']['payloadPolicy']=='AllBodiesOmitted','ORIGINAL_ENVELOPE_MEANING_REQUIRED');p=json.loads(value['projection']);r=json.loads(value['report']);require(p['validation']=='WireSchemaNotValidated'and p['deviceEffect']=='NotEvaluated'and p['testAcceptance']=='NotEvaluated','NO_INVENTED_ACCEPTANCE_REQUIRED');require(r['sourceAuthenticity']=='NotProven'and r['deviceEffect']=='NotEvaluated'and r['testAcceptance']=='NotEvaluated','LIMITED_SCHEMA_REPORT_REQUIRED');require(r['provenance']['protocol']==protocol and r['provenance']['sourceVerified']is True,'PRIVATE_PROVENANCE_METADATA_REQUIRED');require([e['ordinal']for e in p['events']]==[1,2]and[e['ordinal']for e in r['events']]==[1,2],'EXACT_ORIGINAL_EVENT_BINDING_REQUIRED');return p,r
 def initial():
  require(lab.sql('SELECT count(*) FROM evlab.schema_migrations;')=='52','FRESH_SCHEMA52_REQUIRED');require(lab.sql('SHOW fsync;')=='on'and lab.sql('SHOW synchronous_commit;')=='on','DURABLE_SETTINGS_REQUIRED')
  catalog,_=call('catalog','GET','/v1/catalog');require(catalog['revision']=='local-v1.30'and len(catalog['operations'])==117,'NATIVE_CATALOG117_REQUIRED');ops={v['id']:v for v in catalog['operations']}
  for name,method,capability in [('validateCreate','POST','write'),('projection','GET','read'),('reviewProjection','POST','write'),('exportProjection','GET','export')]:require(ops['traceImports.'+name]['method']==method and ops['traceImports.'+name]['capability']==capability,'EXACT_NEW_OPERATION_REQUIRED')
  require(ops['deviceControls201.getVariables']['capability']=='write','GET_VARIABLES_WRITE_CEILING_REQUIRED');require(count('offline_trace_imports')==0,'HONEST_EMPTY_INSTALL_REQUIRED')
 check('Native117Fresh52AndHonestEmptyInstall',initial)
 def admission():
  for headers in [{'Host':'untrusted.invalid','X-Forwarded-Host':'localhost','X-Forwarded-For':'127.0.0.1'},{'Origin':'https://untrusted.invalid','Forwarded':'for=127.0.0.1;host=localhost'}]:call('LocalBoundary','POST',BASE+'/trace-imports/validated',body(),403,key=uuid.uuid4().hex,headers=headers)
  call('Unauthenticated','POST',BASE+'/trace-imports/validated',body(),401,identity=None,key=uuid.uuid4().hex)
  call('ViewerCreate','POST',BASE+'/trace-imports/validated',body(),403,identity='viewer',key=uuid.uuid4().hex)
  bad=body();bad.pop('consent');call('MissingConsent','POST',BASE+'/trace-imports/validated',bad,400,key=uuid.uuid4().hex)
  bad=body();bad['baselineId']='ocpp16-ed2-errata-2025-04';value,_=call('SelectedBaselineMismatch','POST',BASE+'/trace-imports/validated',bad,409,key=uuid.uuid4().hex);require(value['error']['code']=='TRACE_BASELINE_MISMATCH','BASELINE_MISMATCH_REQUIRED')
  bad=body();bad['report']={'valid':True};call('CallerVerdictRejected','POST',BASE+'/trace-imports/validated',bad,400,key=uuid.uuid4().hex);require(count('offline_trace_imports')==0,'FAILED_ADMISSION_MUST_NOT_SAVE')
 check('ExplicitConsentBaselineLocalAndRoleGates',admission)
 def protocols():
  for protocol in ['OCPP2.0.1','OCPP1.6J']:
   value=create(protocol,original_key=key if protocol=='OCPP2.0.1'else None);_,report=validate_detail(value,protocol);require([e['status']for e in report['events']]==['Valid','Valid'],'ACTUAL_SELECTED_PRIVATE_SCHEMA_SUCCESS_REQUIRED');require(value['record']['state']=='Quarantined'and value['projectionReview']['state']=='Quarantined','NEW_PRODUCT_QUARANTINE_REQUIRED');values[protocol]=value
  call('ViewerQuarantine','GET',projection(values['OCPP2.0.1']['record']['id']),status=404,identity='viewer')
 check('Native16And201PrivatePayloadValidation',protocols)
 def invalid():
  value=create(invalid=True);_,report=validate_detail(value,'OCPP2.0.1');require(report['events'][0]['status']=='Invalid','ORIGINAL_INVALID_SCHEMA_REQUIRED');require(value['record']['state']=='Quarantined'and value['projectionReview']['state']=='Quarantined','INVALID_IS_NOT_PASSED_REQUIRED');values['invalid']=value
  for sentinel in [SECRET,RPC,CONNECTION,'never-send.invalid','password']:require(sentinel not in json.dumps(value,ensure_ascii=False),'RAW_PRIVATE_FIELD_OMISSION_REQUIRED')
 check('InvalidSchemaRemainsQuarantinedAndNotAccepted',invalid)
 def families():
  first=values['OCPP2.0.1'];again=create(original_key=key);require(again['record']['id']==first['record']['id'],'ORIGINAL_KEY_REPLAY_REQUIRED')
  call('ChangedProductConflict','POST',BASE+'/trace-imports/validated',body(current_time='2026-12-30T00:00:01Z'),409,key=key)
  parent,_=call('OldEnvelopeOnlyGet','GET',BASE+'/trace-imports/'+first['record']['id']);require(set(parent)=={'record','bundle'},'OLD_ENVELOPE_ONLY_DETAIL_REQUIRED')
  ordinary,_=call('OldEnvelopeFamilyCreate','POST',BASE+'/trace-imports',{'bundle':parent['bundle']},201,key=key);require(ordinary['id']!=first['record']['id'],'SEPARATE_KEY_FAMILY_REQUIRED')
  oldreview,_=call('OldEnvelopeReview','POST',BASE+'/trace-imports/'+first['record']['id']+'/review',{'acknowledge':'EnvelopeAndCorrelationOnly'},headers={'If-Match':'"1"'});require(oldreview['revision']==2,'OLD_REVIEW_REVISION_REQUIRED')
  call('ViewerOldEnvelopeRead','GET',BASE+'/trace-imports/'+first['record']['id'],identity='viewer');call('ViewerProjectionStillHidden','GET',projection(first['record']['id']),status=404,identity='viewer')
  current,_=call('OperatorUnreviewedProjection','GET',projection(first['record']['id']));require(current['projectionReview']['state']=='Quarantined','OLD_ACK_MUST_NOT_REVIEW_PROJECTION')
  call('ProjectionExportBeforeBothReviews','GET',projection(first['record']['id'])+'/export',status=409);values['oldParentReview']=oldreview
 check('SeparateKeysAndOldEnvelopeReviewDoNotRevealProjection',families)
 def review_paths():
  first=values['OCPP2.0.1'];route=projection(first['record']['id'])+'/review';call('MissingIfMatch','POST',route,{'acknowledge':ACK},400)
  call('WrongProjectionAcknowledgement','POST',route,{'acknowledge':'EnvelopeAndCorrelationOnly'},400,headers={'If-Match':'"2"'})
  call('StaleParentRevision','POST',route,{'acknowledge':ACK},409,headers={'If-Match':'"1"'})
  reviewed,_=call('ProjectionReview','POST',route,{'acknowledge':ACK},headers={'If-Match':'"2"'});require(reviewed['record']['revision']==3 and reviewed['projectionReview']['state']=='Reviewed','EXACT_PROJECTION_REVIEW_REQUIRED');require(reviewed['record']['reviewedAt']==values['oldParentReview']['reviewedAt'],'PARENT_ORIGINAL_REVIEW_PRESERVED');call('ViewerBothReviewed','GET',projection(first['record']['id']),identity='viewer');values['reviewed']=reviewed
  legacy=values['OCPP1.6J'];both,_=call('OneReviewBothLayers','POST',projection(legacy['record']['id'])+'/review',{'acknowledge':ACK},headers={'If-Match':'"1"'});require(both['record']['state']=='Reviewed'and both['projectionReview']['state']=='Reviewed'and both['record']['revision']==2,'ATOMIC_BOTH_LAYER_REVIEW_REQUIRED');values['legacyReviewed']=both
 check('ExactNewReviewPathsIfMatchAndAtomicBothLayers',review_paths)
 def grants():
  route=projection(values['reviewed']['record']['id'])+'/export';call('ViewerExportDenied','GET',route,status=403,identity='viewer');exported,headers=call('CurrentProjectionExport','GET',route);require(exported==values['reviewed'],'EXACT_RETRIEVED_EXPORT_REQUIRED');require('safe-trace-fields-'in next((v for k,v in headers.items()if k.lower()=='content-disposition'),''),'SAFE_EXPORT_FILENAME_REQUIRED')
  before=lab.sql("SELECT count(*) FROM evlab.audit WHERE action='trace.payload.exported';");lab.sql("UPDATE evlab.export_grants SET active=false WHERE workspace_id='pilot'AND environment_id='local'AND identity='engineer';")
  try:call('FreshExportRevocation','GET',route,status=403)
  finally:lab.sql("UPDATE evlab.export_grants SET active=true WHERE workspace_id='pilot'AND environment_id='local'AND identity='engineer';")
  require(lab.sql("SELECT count(*) FROM evlab.audit WHERE action='trace.payload.exported';")==before,'DENIED_EXPORT_AUDIT_MUST_NOT_GROW')
  lab.sql("UPDATE evlab.members SET active=false,revision=revision+1 WHERE workspace_id='pilot'AND identity='engineer';")
  try:call('FreshMembershipRevocation','GET',projection(values['reviewed']['record']['id']),status=404)
  finally:lab.sql("UPDATE evlab.members SET active=true,revision=revision+1 WHERE workspace_id='pilot'AND identity='engineer';")
 check('ActualCurrentExportAndMembershipRevocation',grants)
 def literal_paths():
  route=projection(values['reviewed']['record']['id']);call('ProjectionUnknownQuery','GET',route+'?unexpected=1',status=400);call('ProjectionNoGetBody','GET',route,{},400);call('UnknownProjectionID','GET',projection(str(uuid.uuid4())),status=404)
 check('ExactProjectionQueryBodyAndScopedIDBoundaries',literal_paths)
 def restart():
  lab.stop_api();lab.start_api();loaded,_=call('RestartedRetainedProjection','GET',projection(values['reviewed']['record']['id']),identity='viewer');require(loaded==values['reviewed'],'RESTART_RETAINS_ORIGINAL_REPORT_REQUIRED')
 check('ActualNativeRestartPersistence',restart)
 def deletion():
  id=values['reviewed']['record']['id'];deleted,_=call('OldDeleteCascades','DELETE',BASE+'/trace-imports/'+id,headers={'If-Match':'"3"'});require(deleted['evidenceState']=='Deleted','DELETED_TOMBSTONE_REQUIRED');call('DeletedProjectionGet','GET',projection(id),status=410)
  tombstone=create(original_key=key);require(tombstone['record']['id']==id and tombstone['record']['evidenceState']=='Deleted'and tombstone['projection']is None and tombstone['report']is None,'ORIGINAL_KEY_CONTENT_FREE_TOMBSTONE_REQUIRED');require(lab.sql('SELECT count(*)FROM evlab.offline_trace_payload_contents WHERE id='+quote(id))=='0','OLD_DELETE_CASCADE_REQUIRED')
 check('NativeOldDeleteCascadeAndSameKeyTombstone',deletion)
 def expiry():
  # Qualification-only older birth from an actual native-created sanitized
  # product. No raw text, summary verdict, trigger bypass or TTL change.
  source=values['legacyReviewed']['record']['id'];id=str(uuid.uuid4());expiry_key=uuid.uuid4().hex;key_hash=hashlib.sha256(('local-transient-trace-validated-key@1\0'+expiry_key).encode()).hexdigest();s=quote(source);n=quote(id)
  lab.sql("BEGIN;SELECT id FROM evlab.workspaces WHERE id='pilot'FOR UPDATE;SELECT id FROM evlab.environments WHERE workspace_id='pilot'AND id='local'FOR UPDATE;SELECT id FROM evlab.offline_trace_imports WHERE id="+s+"FOR SHARE;INSERT INTO evlab.offline_trace_imports(workspace_id,environment_id,id,created_by,created_at,protocol,bundle_sha256,byte_length,event_count,connections,rpc_aliases,timestamp_regressions)SELECT workspace_id,environment_id,"+n+",created_by,clock_timestamp()-INTERVAL '7 days'+INTERVAL '2 seconds',protocol,bundle_sha256,byte_length,event_count,connections,rpc_aliases,timestamp_regressions FROM evlab.offline_trace_imports WHERE id="+s+";INSERT INTO evlab.offline_trace_import_payloads(workspace_id,environment_id,id,bundle_sha256,byte_length,bundle)SELECT workspace_id,environment_id,"+n+",bundle_sha256,byte_length,bundle FROM evlab.offline_trace_import_payloads WHERE id="+s+";INSERT INTO evlab.offline_trace_payload_imports(workspace_id,environment_id,id,product_sha256,product_byte_length,projection_sha256,projection_byte_length,report_sha256,report_byte_length)SELECT workspace_id,environment_id,"+n+",product_sha256,product_byte_length,projection_sha256,projection_byte_length,report_sha256,report_byte_length FROM evlab.offline_trace_payload_imports WHERE id="+s+";INSERT INTO evlab.offline_trace_payload_contents(workspace_id,environment_id,id,projection,report)SELECT workspace_id,environment_id,"+n+",projection,report FROM evlab.offline_trace_payload_contents WHERE id="+s+";INSERT INTO evlab.offline_trace_payload_keys(workspace_id,environment_id,principal,operation,key,product_sha256,resource_id)SELECT workspace_id,environment_id,'engineer','traceImports.validateCreate',"+quote(key_hash)+",product_sha256,id FROM evlab.offline_trace_payload_imports WHERE id="+n+";COMMIT;")
  require(lab.sql('SELECT(expires_at=created_at+INTERVAL \'7 days\')::text FROM evlab.offline_trace_imports WHERE id='+n)=='true','ORIGINAL_SEVEN_DAY_POLICY_REQUIRED');lab.sql('SELECT pg_sleep(greatest(0,extract(epoch FROM(expires_at-clock_timestamp())))+0.03)FROM evlab.offline_trace_imports WHERE id='+n)
  tombstone=create('OCPP1.6J',original_key=expiry_key);require(tombstone['record']['id']==id and tombstone['record']['evidenceState']=='Expired'and tombstone['projection']is None and tombstone['report']is None,'EXPIRED_ORIGINAL_KEY_TOMBSTONE_REQUIRED');call('ExpiredProjectionGet','GET',projection(id),status=410);require(lab.sql('SELECT count(*)FROM evlab.offline_trace_payload_contents WHERE id='+n)=='0','EXPIRY_PROJECTION_CASCADE_REQUIRED')
 check('DBClockExpiryOfDeclaredPastBirthAndNativeTombstone',expiry)
 def bounds():
  before=count('offline_trace_imports');path=BASE+'/trace-imports/validated'
  complete_entity=b' '*(REQUEST_BYTES+1);require(len(complete_entity)==REQUEST_BYTES+1,'EXACT_COMPLETE_ENTITY_FIXTURE_REQUIRED')
  status,_,content=lab.raw_request('POST',path,complete_entity,headers={'Content-Length':str(len(complete_entity))},key=uuid.uuid4().hex)
  try:limit_error=json.loads(content).get('error',{}).get('code')
  except(ValueError,AttributeError):limit_error=None
  observations.append({'operation':'DeclaredBoundCompleteEntity','method':'POST','status':status,'errorCode':limit_error,'completeJSONEntityBytes':lab.last_response_bytes});record(checks,observations);require(status==413 and limit_error=='TRACE_SIZE_LIMIT','DECLARED_REQUEST_BOUND_REQUIRED');require(SECRET.encode()not in content,'PRIVATE_LIMIT_ERROR_REQUIRED')
  encoded=json.dumps(body(invalid=True),ensure_ascii=False,separators=(',',':')).encode('utf8');require(b'\xc3\xa9'in encoded,'LITERAL_MULTIBYTE_FIXTURE_REQUIRED');encoded=encoded.replace(b'\xc3\xa9',b'\xff',1)
  status,_,content=lab.raw_request('POST',path,encoded,key=uuid.uuid4().hex);observations.append({'operation':'MalformedUTF8','method':'POST','status':status});record(checks,observations);require(status==400 and json.loads(content)['error']['code']=='VALIDATION_FAILED','INVALID_UTF8_READER_REJECTION_REQUIRED')
  too_large=body();too_large['rawNDJSON']='é'*(8*1024*1024+1);call('RawUTF8Limit','POST',path,too_large,400,key=uuid.uuid4().hex);require(count('offline_trace_imports')==before,'BOUNDS_MUST_NOT_SAVE_PARTIAL_PRODUCT')
 check('ActualHTTPDeclarationUTF8AndRawByteBounds',bounds)
 def privacy():
  census=lab.sql("SELECT coalesce(string_agg(value::text,''),'')FROM(SELECT to_jsonb(t)AS value FROM evlab.offline_trace_imports t UNION ALL SELECT to_jsonb(t)FROM evlab.offline_trace_import_payloads t UNION ALL SELECT to_jsonb(t)FROM evlab.offline_trace_import_keys t UNION ALL SELECT to_jsonb(t)FROM evlab.offline_trace_payload_imports t UNION ALL SELECT to_jsonb(t)FROM evlab.offline_trace_payload_contents t UNION ALL SELECT to_jsonb(t)FROM evlab.offline_trace_payload_keys t UNION ALL SELECT to_jsonb(t)FROM evlab.audit t WHERE action LIKE 'trace.%')x;")
  for text in [SECRET,RPC,CONNECTION,'never-send.invalid',hashlib.sha256(raw().encode()).hexdigest(),hashlib.sha256(raw(invalid=True).encode()).hexdigest()]:require(text not in census,'NO_RAW_DATABASE_OR_DIGEST_REQUIRED')
  require(lab.sql("SELECT count(*)FROM evlab.idempotency WHERE operation IN('traceImports.validateCreate','traceImports.projection','traceImports.reviewProjection','traceImports.exportProjection');")=='0','NO_GENERIC_RAW_SNAPSHOTS_REQUIRED')
  for filename in ['api.log','postgres.log']:
   text=(lab.output/filename).read_text(errors='replace')
   for sentinel in [SECRET,RPC,CONNECTION,'never-send.invalid']:require(sentinel not in text,'NO_RAW_OWNED_LOGS_REQUIRED')
 check('FiniteDatabaseAndOwnedLogPrivacyCensus',privacy)
 return {'checks':checks,'requests':observations,'caseCount':len(checks),'expiryFixture':'CopiedOnlyActualNativeSanitizedProductWithAllowedPastBirthAndDBClockCrossing','scope':'ActualNativeMain117AndFresh52HTTP;DevelopmentIdentityActualCurrentScopeExportSQL','notRun':['RealIAM','NonloopbackListenerDeployment','Browser','OSLogOrEgressCapture','PhysicalRAMerasure','NativeDeviceFourActions','FullReleaseAcceptance']}
