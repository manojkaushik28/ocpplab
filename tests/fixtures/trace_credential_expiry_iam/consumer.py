"""One native HTTP post-COMMIT expiry read; actual real-MFA/manual issuer upstream."""
from pathlib import Path
import hashlib,http.client,json,os,queue,re,subprocess,threading,time,uuid
ROOT=Path(__file__).resolve().parents[3]
def need(v,c):
 if not v:raise RuntimeError(c)
def quote(v):return "'"+str(v).replace("'","''")+"'"
def run_attached(d,proxy):
 need(os.environ.get('EVLAB_TRACE_CREDENTIAL_EXPIRY_CONSUMER')=='root-slot-approved','EXPLICIT_EXPIRY_CONSUMER_REQUIRED');need(d['format']=='owned-native-trace-expiry-input@1','EXACT_EXPIRY_INPUT_REQUIRED');p=Path(d['humanTokenPath']);need(p.is_file()and not p.is_symlink()and p.stat().st_mode&0o777==0o600,'OWN_PRIVATE_HUMAN_TOKEN_REQUIRED');human=p.read_text();api_port=d['apiPort'];checks=[];observations=[];issued=None;revoked=False;worker=None;responses=queue.Queue(maxsize=1);started=time.monotonic();limit=min(d['deadlineMonotonic'],started+120);token_path=None;failure=None;witness=None
 def live():need(time.monotonic()<limit,'EXPIRY_CONSUMER_120S_BOUND')
 def call(purpose,method,path,token,body=None,headers=None,expected=200,code=None):
  live();c=http.client.HTTPConnection('127.0.0.1',api_port,timeout=10)
  try:
   h={'Authorization':'Bearer '+token,'Content-Type':'application/json','Origin':'http://127.0.0.1:'+str(api_port)};h.update(headers or {});c.request(method,path,None if body is None else json.dumps(body,separators=(',',':')),h);r=c.getresponse();raw=r.read(33587201);need(len(raw)<=33587200,'EXPIRY_HTTP_ENTITY_BOUND');v=json.loads(raw);actual=v.get('error',{}).get('code')if type(v)is dict and type(v.get('error'))is dict else None;observations.append({'purpose':purpose,'status':r.status,'code':actual if actual in ['ACCESS_DENIED','UNAUTHENTICATED']else None});need(r.status==expected,'EXACT_EXPIRY_HTTP_STATUS_REQUIRED')
   if code:need(actual==code,'EXACT_EXPIRY_HTTP_CODE_REQUIRED')
   return v
  finally:c.close()
 def sql(text):
  live();guard="DO $$BEGIN IF current_setting('data_directory')<>"+quote(d['dataDirectory'])+" THEN RAISE EXCEPTION 'FOREIGN_DATABASE';END IF;END$$;\n";v=subprocess.run([d['psqlPath'],'-q','-X','-w','-h','127.0.0.1','-p',str(d['databasePort']),'-U','lab','-d','ev_charging_lab_test','-v','ON_ERROR_STOP=1','-A','-t'],input=guard+text,capture_output=True,text=True,timeout=3);need(v.returncode==0,'OWN_EXPIRY_SQL_FAILED');return v.stdout.strip()
 try:
  tenant=call('ActualOrganization','POST','/v1/organizations',human,{'organizationName':'Owned trace expiry tail','entityType':'education','country':'US','workspaceName':'Owned trace expiry workspace'},{'Idempotency-Key':uuid.uuid4().hex},201);need(tenant['environmentId']=='local'and tenant['role']=='Administrator','ACTUAL_OWNER_ONBOARDING_REQUIRED');base='/v1/workspaces/'+tenant['workspaceId']+'/environments/local';checks.append('ActualMFAOwnerOnboarding')
  rows=[{'format':'evlab-ocpp-trace@1','protocol':'OCPP2.0.1','clock':'DeclaredUnverifiedUTC'},{'connection':'expiry-owned-connection','direction':'StationToCSMS','observedAt':None,'frame':[2,'expiry-owned-rpc','Heartbeat',{}]},{'connection':'expiry-owned-connection','direction':'CSMSToStation','observedAt':None,'frame':[3,'expiry-owned-rpc',{'currentTime':'2026-12-30T00:00:00Z'}]}]
  created=call('ActualValidatedReportBirth','POST',base+'/trace-imports/validated',human,{'rawNDJSON':'\n'.join(json.dumps(v,separators=(',',':'))for v in rows)+'\n','consent':'TransientLocalProcessing','baselineId':'ocpp201-ed4-errata-2026-11-app15'},{'Idempotency-Key':uuid.uuid4().hex},201);identifier=created['record']['id'];detail=call('ActualBothLayerReview','POST',base+'/trace-imports/'+identifier+'/projection/review',human,{'acknowledge':'SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly'},{'If-Match':'"1"'});need(detail['record']['state']=='Reviewed'and detail['projectionReview']['state']=='Reviewed','ACTUAL_BOTH_REVIEWS_REQUIRED');checks.append('ActualNativeReportAndBothReviews')
  issued=call('ActualProjectionSingletonIssuance','POST',base+'/credentials',human,{'name':'Owned exact projection expiry read','scopes':['read'],'operations':['traceImports.projection'],'expiresAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(time.time()+3600))},expected=201);need(issued['allowedOperations']==['traceImports.projection']and issued['roleCeiling']=='Viewer'and issued['generation']==1 and re.fullmatch('evlab_[a-f0-9]{64}',issued['token']),'GENUINE_EXACT_PROJECTION_GRANT_REQUIRED');token_path=Path(d['output'])/'projection-bearer-private';fd=os.open(token_path,os.O_CREAT|os.O_EXCL|os.O_WRONLY|os.O_NOFOLLOW,0o600)
  with os.fdopen(fd,'w')as f:f.write(issued['token'])
  bearer=token_path.read_text();path=base+'/trace-imports/'+identifier+'/projection';positive=call('PreExpiryActualProjectionRead','GET',path,bearer);need(positive['record']['id']==identifier and type(positive['projection'])is str and type(positive['report'])is str,'POSITIVE_PREEXPIRY_REPORT_REQUIRED');checks.append('ActualManualSingletonPositiveRead')
  before=sql("SELECT count(*)FROM evlab.audit WHERE action='trace.payload.exported'");qid=quote(issued['id']);need(sql('UPDATE evlab.developer_credentials SET expires_at=clock_timestamp()+interval\'6 seconds\' WHERE id='+qid+'AND revoked_at IS NULL RETURNING generation')=='1','DECLARED_DB_CLOCK_FIXTURE_REQUIRED');need(sql('SELECT expires_at>clock_timestamp()FROM evlab.developer_credentials WHERE id='+qid)=='t','ACTUAL_PREEXPIRY_DB_REQUIRED')
  proxy.arm();request_started=time.monotonic()
  def request():
   try:responses.put(('Response',call('HeldCommitProjectionRead','GET',path,bearer,expected=403,code='ACCESS_DENIED')))
   except BaseException as error:responses.put(('Failure',error))
  worker=threading.Thread(target=request,name='owned-native-expiry-http',daemon=True);worker.start();witness=proxy.wait_held(4);need(responses.empty(),'NATIVE_AWAIT_MUST_WAIT_FOR_READY_Z');need(witness['grantReceipts']==4 and witness['projectionContentReceipts']==1 and witness['liveContentReceipts']==1,'EXACT_PRODUCT_TRANSACTION_FOUR_GRANTS_REQUIRED');pid=witness['backendPid'];state=json.loads(sql("SELECT jsonb_build_object('idle',state='idle','noTransaction',xact_start IS NULL,'sameDB',datname='ev_charging_lab_test')FROM pg_stat_activity WHERE pid="+str(pid)));need(state=={'idle':True,'noTransaction':True,'sameDB':True},'ACTUAL_COMMIT_RELEASED_TRANSACTION_REQUIRED');need(sql('SELECT expires_at>clock_timestamp()FROM evlab.developer_credentials WHERE id='+qid)=='t','GATE_MUST_ARRIVE_BEFORE_DB_EXPIRY');checks.append('ActualTargetCommitFourGrantsAndPrivatePIDIdleWitness')
  until=min(request_started+8.5,time.monotonic()+7)
  while sql('SELECT expires_at<=clock_timestamp()FROM evlab.developer_credentials WHERE id='+qid)!='t':need(time.monotonic()<until and responses.empty(),'DB_EXPIRY_BEFORE_HTTP_TIMEOUT_REQUIRED');time.sleep(.03)
  need(responses.empty(),'NO_HTTP_SUCCESS_BEFORE_EXPIRED_Z_RELEASE');proxy.release_once();worker.join(max(0,request_started+10-time.monotonic()));need(not worker.is_alive(),'ORIGINAL_HTTP10_BOUND_REQUIRED');kind,value=responses.get_nowait()
  if kind=='Failure':raise value
  need(type(value)is dict and set(value)=={'error'}and 'projection'not in value and 'report'not in value and positive['projection']not in json.dumps(value)and positive['report']not in json.dumps(value),'EXPIRED_RESPONSE_MUST_WITHHOLD_REPORT');need(sql("SELECT count(*)FROM evlab.audit WHERE action='trace.payload.exported'")==before,'NO_EXPORT_AUDIT_FROM_EXPIRED_READ');need(proxy.gates==1 and proxy.failure is None,'EXACT_ONE_UNALTERED_COMMIT_GATE_REQUIRED');checks.append('ActualDBExpiryThenNative403WithoutProjectionReportOrExportAudit')
 finally:
  if proxy.held and not proxy.release.is_set():proxy.release.set()
  if worker:worker.join(10)
  if issued:
   try:call('CurrentHumanRevokeExpiredCredential','POST',base+'/credentials/'+issued['id']+'/revoke',human,{});revoked=True
   finally:
    if token_path and token_path.exists():need(token_path.is_file()and not token_path.is_symlink()and token_path.stat().st_mode&0o777==0o600,'OWN_PRIVATE_PROJECTION_TOKEN_REQUIRED');token_path.unlink()
 need(revoked,'EXPIRED_MANUAL_GRANT_REVOKED_REQUIRED')
 return {'status':'Passed','checks':checks,'httpObservations':observations,'credentialIssued':1,'credentialRevoked':1,'clockFixture':'Only disposable actual issued expires_at shortened before request to DBclock+6s','frontier':'Original COMMIT command complete and backend idle; only original idle ReadyForQuery delayed','targetGrantReceipts':witness['grantReceipts'],'backendPidOutput':'OmittedPrivateFixtureMetadata','postCommitReportWithheld':True,'sameOriginalBudgets':True,'notRun':['NaturalRowLockTail','AllOtherIAMLifecyclePaths','NormalRuntimeActivation','DeviceActions']}
