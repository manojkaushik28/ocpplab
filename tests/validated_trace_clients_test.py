"""Attached real-MFA/native117 SDK/CLI/MCP workflow; central owner owns services."""
from pathlib import Path
from http import client as http_client
from urllib.parse import urlsplit
import hashlib,importlib,importlib.util,json,os,re,shutil,sys,tempfile,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
NEW=['traceImports.validateCreate','traceImports.projection','traceImports.reviewProjection','traceImports.exportProjection']
FULL=NEW+['traceImports.get','traceImports.list','traceImports.delete']
ACK='SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly'
BASELINE='ocpp201-ed4-errata-2026-11-app15'
SECRET='CLIENT_PRIVATE_RAW_UNICODE_é🔐';RPC='CLIENT_PRIVATE_RPC';CONNECTION='CLIENT_PRIVATE_CONNECTION'
RESPONSE_BYTES=33587200
SAFE_CODES=frozenset({'ACCESS_DENIED','UNAUTHENTICATED','MFA_REQUIRED','NOT_FOUND','VALIDATION_FAILED','REVISION_CONFLICT','TRACE_IMPORT_DELETED','TRACE_BASELINE_MISMATCH','TRACE_PAYLOAD_REVIEW_REQUIRED','TRACE_PAYLOAD_CONTENT_UNAVAILABLE','TRACE_PAYLOAD_ACKNOWLEDGEMENT_REQUIRED','INTERNAL_ERROR','DEPENDENCY_UNAVAILABLE','RESULT_TOO_LARGE'})
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v);return v
helpers=load('qualified_offline_client_helpers',ROOT/'tests/offline_trace_sdk_mcp_test.py')
metadata=load('strict_actual_credential_metadata',ROOT/'tests/fixtures/validated_trace_sdk_iam/metadata.py')
need=helpers.need;private_path=helpers.private_path;write_private=helpers.write_private;bounded=helpers.bounded
def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def body(invalid=False):
 values=[{'format':'evlab-ocpp-trace@1','protocol':'OCPP2.0.1','clock':'DeclaredUnverifiedUTC'},{'connection':CONNECTION,'direction':'StationToCSMS','observedAt':None,'frame':[2,RPC,'Heartbeat',{'password':SECRET,'endpoint':'https://never-send.invalid'}if invalid else{}]},{'connection':CONNECTION,'direction':'CSMSToStation','observedAt':None,'frame':[3,RPC,{'currentTime':'2026-12-30T00:00:00Z'}]}]
 return {'rawNDJSON':'\n'.join(json.dumps(v,ensure_ascii=False,separators=(',',':'))for v in values)+'\n','consent':'TransientLocalProcessing','baselineId':BASELINE}
class ActualStatus(AssertionError):
 def __init__(self,status,expected,value):
  super().__init__('EXACT_HTTP_STATUS_REQUIRED');self.status=status;self.expected=expected;c=value.get('error',{}).get('code')if type(value)is dict and type(value.get('error'))is dict else None;self.code=c if c in SAFE_CODES else'Unavailable'
class CLIFailure(AssertionError):
 def __init__(self,result):
  super().__init__('ACTUAL_NATIVE_CLI_CALL_FAILED');self.returncode=result.returncode;self.code='Unavailable'
  allowed=SAFE_CODES|{'INPUT_CONFIG','INPUT_CONTRACT','INPUT_BODY','INPUT_LIMIT','INPUT_FILE','INPUT_JSON','INPUT_ENCODING','CLIENT_ERROR','CLIENT_CONFIG','INPUT_HEADERS','INPUT_OPERATION'}
  for text in [result.stdout,result.stderr]:
   try:
    value=json.loads(text);code=value.get('error',{}).get('code')if type(value)is dict and type(value.get('error'))is dict else None
    if code in allowed:self.code=code
   except(ValueError,TypeError):pass
def prepare(output):
 node=Path(shutil.which('node')).resolve();env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin';fixture=ROOT/'tests/fixtures/validated_trace_sdk_iam'
 for args in [[node,ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',fixture/'client.ts'],[node,fixture/'build.mjs',output]]:
  v=bounded(args,env,30);need(v.returncode==0 and not v.stderr,'VALIDATED_CLIENT_PREPARATION_FAILED')
 v=bounded([node,output/'typescript-client.cjs','--no-service'],env,10);need(v.returncode==0 and not v.stderr and json.loads(v.stdout)=={'format':'validated-typescript-client@1','status':'NoService'},'EXACT_NO_SERVICE_ENTRY_REQUIRED');return node,env
def detail(value,invalid=False):
 need(type(value)is dict and set(value)=={'record','projectionReview','projection','report'},'CLOSED_VALIDATED_DETAIL_REQUIRED');record=value['record'];need(record['coverage']=='EnvelopeAndCorrelationOnly'and record['payloadPolicy']=='AllBodiesOmitted'and record['validation']=='WireSchemaNotValidated','ENVELOPE_MEANING_UNCHANGED_REQUIRED');p=json.loads(value['projection']);r=json.loads(value['report']);need(p['validation']=='WireSchemaNotValidated'and p['deviceEffect']=='NotEvaluated'and p['testAcceptance']=='NotEvaluated','NO_DEVICE_OR_TEST_ACCEPTANCE_REQUIRED');need(r['coverage']=='LocalSelectedPayloadSchemaOnly'and r['sourceAuthenticity']=='NotProven'and r['deviceEffect']=='NotEvaluated'and r['testAcceptance']=='NotEvaluated','LIMITED_LOCAL_REPORT_REQUIRED');need(r['provenance']['baselineId']==BASELINE and r['provenance']['sourceVerified']is True,'SELECTED_BASELINE_REQUIRED');need([e['status']for e in r['events']]==(['Invalid','Valid']if invalid else['Valid','Valid']),'ACTUAL_PRIVATE_VALIDATOR_RESULTS_REQUIRED')
 for sentinel in [SECRET,RPC,CONNECTION,'never-send.invalid','password']:need(sentinel not in json.dumps(value,ensure_ascii=False),'RAW_SENTINEL_OMISSION_REQUIRED')
 return r
def run_attached(descriptor_path):
 need(os.environ.get('EVLAB_VALIDATED_TRACE_CLIENTS')=='root-slot-approved','EXPLICIT_VALIDATED_CLIENT_RELEASE_REQUIRED');d=json.loads(private_path(descriptor_path).read_text());need(d['format']=='evlab-owned-validated-trace-clients@1','EXACT_CLIENT_DESCRIPTOR_REQUIRED');u=urlsplit(d['apiOrigin']);need(u.scheme=='http'and u.hostname=='127.0.0.1'and u.port and u.port not in [8787,8792,55439]and u.geturl()==f'http://127.0.0.1:{u.port}','OWNED_LOOPBACK_REQUIRED')
 binary=Path(d['apiBinaryPath']).resolve();cli=Path(d['cliBinaryPath']).resolve()
 for p,key in [(binary,'apiBinarySha256'),(cli,'cliBinarySha256')]:need(p.is_relative_to(ROOT/'.local')and p.is_file()and not p.is_symlink()and sha(p)==d[key],'EXACT_DEDICATED_NATIVE_BINARY_REQUIRED')
 data=Path(d['dataDirectory']).resolve();need(data.is_relative_to(ROOT/'.local')and(data/'PG_VERSION').read_text().strip()=='18'and(data/'postmaster.pid').is_file(),'ACTUAL_OWNED_PG18_REQUIRED');need(shutil.disk_usage(ROOT).free>=1024**3 and time.monotonic()+120<float(d['deadlineMonotonic']),'OWNED120SECOND_WINDOW_AND_FLOOR_REQUIRED');output=Path(tempfile.mkdtemp(prefix='validated-clients-',dir=ROOT/'.local/qualification'));output.chmod(0o700);deadline=min(float(d['deadlineMonotonic']),time.monotonic()+120);human=private_path(d['humanTokenPath']).read_text().strip();need(bool(human)and'\r'not in human and'\n'not in human,'ACTUAL_HUMAN_TOKEN_REQUIRED')
 paths=[Path(__file__).resolve(),ROOT/'tests/offline_trace_sdk_mcp_test.py',ROOT/'packages/clients/python/evcharginglab/__init__.py',ROOT/'packages/clients/python/evcharginglab/operations.py',*sorted((ROOT/'packages/clients/typescript/src').glob('*.ts')),*sorted((ROOT/'tests/fixtures/validated_trace_sdk_iam').glob('*')),ROOT/'packages/contracts/trace_payload_records.ts',ROOT/'packages/contracts/imported_trace.ts'];pins={str(p.relative_to(ROOT)):sha(p)for p in paths if p.is_file()}
 stage='Preparation';checks=[];observations=[];issued=[];revoked=set();private=[];failure=None;cleanup=[];ts_result=None;cli_checks=0;count=0;workspace=None;base=None
 def live():need(time.monotonic()+10<deadline and shutil.disk_usage(ROOT).free>=1024**3,'ACTUAL_CLIENT_CLOCK_OR_FLOOR_REQUIRED')
 def http(method,path,body=None,token=human,expected=200,headers=None):
  nonlocal count
  live();c=http_client.HTTPConnection('127.0.0.1',u.port,timeout=10);h={'Origin':d['apiOrigin'],'Authorization':'Bearer '+token,'Accept':'application/json'};h.update(headers or {});raw=None
  if body is not None:raw=json.dumps(body,ensure_ascii=False,separators=(',',':')).encode();h['Content-Type']='application/json'
  try:c.request(method,path,raw,h);r=c.getresponse();content=r.read(RESPONSE_BYTES+1);status=r.status
  finally:c.close()
  need(len(content)<=RESPONSE_BYTES,'COMPLETE_VALIDATED_ENTITY_REQUIRED');value=json.loads(content);code=value.get('error',{}).get('code')if type(value)is dict and type(value.get('error'))is dict else None;observations.append({'method':method,'status':status,'code':code if code in SAFE_CODES else None});count+=1
  if status!=expected:raise ActualStatus(status,expected,value)
  return value
 def checkpoint(name):checks.append(name)
 def revoke(identifier):
  if identifier not in revoked:http('POST',base+'/credentials/'+identifier+'/revoke',{});revoked.add(identifier)
 def mcp(token,method,params=None,expected=200):
  message={'jsonrpc':'2.0','id':count+1,'method':method}
  if params is not None:message['params']=params
  return http('POST','/mcp',message,token,expected,{'MCP-Protocol-Version':'2025-11-25','Accept':'application/json, text/event-stream'})
 def error(action,status,code):
  try:action()
  except LabError as e:need(e.status==status and e.code==code,'EXACT_PYTHON_CLIENT_DENIAL_REQUIRED')
  else:raise AssertionError('EXPECTED_PYTHON_CLIENT_DENIAL_REQUIRED')
 def child_file(name,value):
  p=output/name;write_private(p,value if type(value)is str else json.dumps(value,ensure_ascii=False,separators=(',',':')));private.append(p);return p
 def cli_call(operation,options,token):
  nonlocal cli_checks
  p=child_file('cli-'+uuid.uuid4().hex+'.json',options);live();v=bounded([cli,'call','--operation',operation,'--file',p,'--port',str(u.port),'--workspace',workspace,'--environment','local'],{**env,'EVLAB_TOKEN':token},min(15,deadline-time.monotonic()-10))
  if v.returncode!=0 or v.stderr:raise CLIFailure(v)
  value=json.loads(v.stdout);cli_checks+=1;return value
 def sql(query):
  config=json.loads((ROOT/'tests/fixtures/validated_trace_sdk_iam/qualified-resources.json').read_text());tool=config['pgTools']['psql'];need(sha(tool['path'])==tool['sha256'],'EXACT_OWNED_PSQL_REQUIRED');args=[tool['path'],'-h','127.0.0.1','-p',str(d['databasePort']),'-U','lab','-d','ev_charging_lab_test','-X','-qAt','-v','ON_ERROR_STOP=1','-c'];guard=bounded([*args,'SHOW data_directory'],env,10);need(guard.returncode==0 and not guard.stderr and Path(guard.stdout.strip()).resolve()==data,'EXACT_OWNED_DATABASE_REQUIRED');v=bounded([*args,query],env,10);need(v.returncode==0 and not v.stderr,'OWNED_EXPORT_REVOCATION_SQL_FAILED');return v.stdout.strip()
 try:
  node,env=prepare(output);stage='HumanAndOrganization';session=http('GET','/api/auth/session');need(session.get('mode')=='keycloak'and session.get('acr')=='2','ACTUAL_MFA_SESSION_REQUIRED');catalog=http('GET','/v1/catalog');expected_catalog=load('frozen_sdk_operation_discovery',ROOT/'packages/clients/python/evcharginglab/operations.py').OPERATIONS;need(catalog['revision']=='local-v1.30'and len(catalog['operations'])==117 and[v['id']for v in catalog['operations']]==[v['id']for v in expected_catalog]and len({v['id']for v in catalog['operations']})==117,'ACTUAL_EXACT_NATIVE117_CATALOG_REQUIRED');tenant=http('POST','/v1/organizations',{'organizationName':'Owned validated clients','entityType':'education','country':'IN','workspaceName':'Owned validated clients'},expected=201,headers={'Idempotency-Key':uuid.uuid4().hex});workspace=tenant['workspaceId'];need(re.fullmatch('[A-Za-z0-9_.-]{1,64}',workspace)is not None and workspace!=d['sourceWorkspaceId']and tenant['role']=='Administrator','OWN_SCOPED_ORGANIZATION_REQUIRED');base='/v1/workspaces/'+workspace+'/environments/local';checkpoint('ActualNative117RealMFAAndIndependentOrganization')
  def issue(name,scopes,operations):
   expires=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(time.time()+3600));v=http('POST',base+'/credentials',{'name':name,'scopes':scopes,'operations':operations,'expiresAt':expires},expected=201)
   if type(v.get('id'))is str and re.fullmatch('[a-f0-9-]{36}',v['id']):issued.append(v['id'])
   try:metadata.verify(v,name,scopes,operations,expires,catalog['operations'])
   except(AssertionError,KeyError,TypeError,ValueError):raise AssertionError('GENUINE_EXACT_CANONICAL_MANUAL_GRANT_REQUIRED')from None
   return v
  stage='ManualIssuance';full=issue('Owned validated seven operations',['read','write','export'],FULL);projection=issue('Owned reviewed projection only',['read'],['traceImports.projection']);old=issue('Owned old envelope list and get',['read'],['traceImports.list','traceImports.get']);checkpoint('ActualExactSevenOperationProjectionOnlyAndEnvelopeOnlyCredentials')
  sys.path.insert(0,str(ROOT/'packages/clients/python'));from evcharginglab import Client,LabError
  need(Path(importlib.import_module('evcharginglab').__file__).resolve()==ROOT/'packages/clients/python/evcharginglab/__init__.py','ACTUAL_PYTHON_SDK_REQUIRED');c=Client(base_url=d['apiOrigin'],token=full['token'],workspace_id=workspace,environment_id='local');reader=Client(base_url=d['apiOrigin'],token=projection['token'],workspace_id=workspace,environment_id='local');legacy=Client(base_url=d['apiOrigin'],token=old['token'],workspace_id=workspace,environment_id='local');need(c.request_timeout==10,'PYTHON10SECOND_TIMEOUT_REQUIRED')
  stage='ConsentAndBaseline';missing=body();del missing['consent'];http('POST',base+'/trace-imports/validated',missing,full['token'],400,{'Idempotency-Key':uuid.uuid4().hex});mismatch=body();mismatch['baselineId']='ocpp16-ed2-errata-2025-04';v=http('POST',base+'/trace-imports/validated',mismatch,full['token'],409,{'Idempotency-Key':uuid.uuid4().hex});need(v['error']['code']=='TRACE_BASELINE_MISMATCH','EXACT_BASELINE_DENIAL_REQUIRED');checkpoint('ExplicitConsentAndSelectedBaselineRemainRequired')
  stage='PythonCreate';key=uuid.uuid4().hex;created=c.call(NEW[0],body=body(True),idempotency_key=key);detail(created,True);identifier=created['record']['id'];need(created['record']['state']=='Quarantined'and created['projectionReview']['state']=='Quarantined','HONEST_QUARANTINE_REQUIRED');need(c.call(NEW[0],body=body(True),idempotency_key=key)['record']['id']==identifier,'ACTUAL_ORIGINAL_KEY_REQUIRED');need(any(v['id']==identifier for v in c.call('traceImports.list')['items']),'ACTUAL_PYTHON_LIST_REQUIRED');detail(c.call(NEW[1],id=identifier),True);error(lambda:reader.call(NEW[1],id=identifier),404,'NOT_FOUND');checkpoint('PythonActualPrivateValidationOriginalKeyAndRawOmissions')
  stage='PythonReviewExport';error(lambda:c.call(NEW[2],id=identifier,body={'acknowledge':ACK}),0,'VALIDATION_FAILED');reviewed=c.call(NEW[2],id=identifier,body={'acknowledge':ACK},headers={'If-Match':'"1"'});detail(reviewed,True);need(reviewed['record']['revision']==2 and reviewed['record']['state']=='Reviewed'and reviewed['projectionReview']['state']=='Reviewed','EXACT_ATOMIC_BOTH_LAYER_REVIEW_REQUIRED');need(c.call(NEW[3],id=identifier)==reviewed and reader.call(NEW[1],id=identifier)==reviewed,'EXACT_REVIEWED_EXPORT_AND_READ_REQUIRED');checkpoint('PythonIfMatchReviewExportAndExactNewReadGrant')
  stage='OldGrantCannotInherit';error(lambda:legacy.call(NEW[1],id=identifier),403,'ACCESS_DENIED');parent=legacy.call('traceImports.get',id=identifier);need(set(parent)=={'record','bundle'},'OLD_ENVELOPE_ONLY_RESPONSE_REQUIRED');checkpoint('GenuineOldOperationOnlyCeilingCannotInheritNewProjection')
  stage='MCPExclusion';need(mcp(projection['token'],'tools/list')['result']['tools']==[],'NEW_PROJECTION_GRANT_MUST_EXPOSE_NO_MCP_TOOL');need(mcp(projection['token'],'tools/call',{'name':'traceImports_projection','arguments':{'id':identifier}})['error']['code']==-32602,'FORCED_NEW_MCP_PROJECTION_DENIED');need(sorted(t['name']for t in mcp(full['token'],'tools/list')['result']['tools'])==['traceImports_get','traceImports_list'],'FULL_NEW_GRANTS_KEEP_ONLY_OLD_READ_MCP_TOOLS');need(mcp(full['token'],'tools/call',{'name':'traceImports_exportProjection','arguments':{'id':identifier}})['error']['code']==-32602,'EXACT_NEW_EXPORT_GRANT_STILL_MCP_DENIED');listed=mcp(old['token'],'tools/call',{'name':'traceImports_list','arguments':{}})['result'];loaded=mcp(old['token'],'tools/call',{'name':'traceImports_get','arguments':{'id':identifier}})['result'];need(listed['isError']is False and any(v['id']==identifier for v in listed['structuredContent']['items'])and loaded['isError']is False and loaded['structuredContent']==parent,'OLD_MCP_LIST_GET_POSITIVE_UNCHANGED');need('projection'not in loaded['structuredContent']and'report'not in loaded['structuredContent'],'NO_MCP_PAYLOAD_REPORT_TRANSPORT');checkpoint('NewAPIReadAllowedMCPNewToolsDeniedAndOldMCPReadPositive')
  stage='CurrentExportGrant';w="'"+workspace+"'";rows=sql('SELECT identity FROM evlab.members WHERE workspace_id='+w+" AND active AND role='Administrator'").splitlines();need(len(rows)==1,'ONE_API_ONBOARDED_ADMIN_REQUIRED');principal="'"+rows[0].replace("'","''")+"'";condition='workspace_id='+w+" AND environment_id='local' AND identity="+principal;need(sql('SELECT count(*) FROM evlab.export_grants WHERE '+condition+' AND active')=='1','API_SEEDED_EXPORT_GRANT_REQUIRED');before=sql("SELECT count(*) FROM evlab.audit WHERE workspace_id="+w+" AND action='trace.payload.exported'");need(sql('UPDATE evlab.export_grants SET active=false WHERE '+condition+' AND active RETURNING 1')=='1','EXACT_EXISTING_EXPORT_REVOKE_REQUIRED')
  try:error(lambda:c.call(NEW[3],id=identifier),403,'ACCESS_DENIED');need(sql("SELECT count(*) FROM evlab.audit WHERE workspace_id="+w+" AND action='trace.payload.exported'")==before,'DENIED_EXPORT_NO_AUDIT_GROWTH_REQUIRED')
  finally:need(sql('UPDATE evlab.export_grants SET active=true WHERE '+condition+' AND NOT active RETURNING 1')=='1','EXISTING_EXPORT_GRANT_RESTORE_REQUIRED')
  checkpoint('CurrentExistingExportEntitlementRevocationDeniedWithoutAudit')
  stage='TypeScript';tokenfile=child_file('typescript-token',full['token']);inputfile=child_file('typescript-input.json',{'format':'validated-typescript-input@1','apiOrigin':d['apiOrigin'],'workspaceId':workspace,'credentialTokenPath':str(tokenfile),'originalKey':uuid.uuid4().hex,'body':body()});live();v=bounded([node,output/'typescript-client.cjs','--run',inputfile],{**env,'EVLAB_VALIDATED_TRACE_CLIENTS':'root-slot-approved'},min(40,deadline-time.monotonic()-15));candidate=json.loads(v.stdout);ts_result={k:candidate[k]for k in ['format','status','checks','timeoutMs','stage','code','statusCode']if k in candidate};need(v.returncode==0 and not v.stderr and ts_result.get('status')=='Passed'and ts_result.get('checks')==12 and ts_result.get('timeoutMs')==5000,'ACTUAL_TYPESCRIPT_WORKFLOW_REQUIRED');checkpoint('TypeScriptActualSevenOperationWorkflowFiveSecondRequests')
  stage='NativeCLI';clikey=uuid.uuid4().hex;cli_created=cli_call(NEW[0],{'body':body(),'idempotencyKey':clikey},full['token']);detail(cli_created);ci=cli_created['record']['id'];need(cli_call(NEW[0],{'body':body(),'idempotencyKey':clikey},full['token'])['record']['id']==ci,'CLI_ORIGINAL_KEY_REQUIRED');detail(cli_call(NEW[1],{'id':ci},full['token']));cr=cli_call(NEW[2],{'id':ci,'body':{'acknowledge':ACK},'headers':{'If-Match':'"1"'}},full['token']);need(cr['record']['revision']==2,'CLI_REVISION_REVIEW_REQUIRED');need(cli_call(NEW[3],{'id':ci},full['token'])==cr,'CLI_EXACT_EXPORT_REQUIRED');need(cli_call('traceImports.get',{'id':ci},old['token'])['record']['id']==ci,'CLI_OLD_ENVELOPE_READ_REQUIRED');need(any(v['id']==ci for v in cli_call('traceImports.list',{},full['token'])['items']),'CLI_LIST_REQUIRED');need(cli_call('traceImports.delete',{'id':ci,'headers':{'If-Match':'"2"'}},full['token'])['evidenceState']=='Deleted','CLI_DELETE_REQUIRED');ct=cli_call(NEW[0],{'body':body(),'idempotencyKey':clikey},full['token']);need(ct['record']['id']==ci and ct['projection']is None and ct['report']is None,'CLI_ORIGINAL_KEY_CONTENT_FREE_TOMBSTONE_REQUIRED');checkpoint('DedicatedNativeCLIActualSevenOperationWorkflowNoOSCredentials')
  stage='PythonDelete';error(lambda:c.call('traceImports.delete',id=identifier,headers={'If-Match':'"1"'}),409,'REVISION_CONFLICT');deleted=c.call('traceImports.delete',id=identifier,headers={'If-Match':'"2"'});need(deleted['revision']==3 and deleted['evidenceState']=='Deleted','PYTHON_TOMBSTONE_REVISION_REQUIRED');error(lambda:c.call(NEW[1],id=identifier),410,'TRACE_IMPORT_DELETED');tomb=c.call(NEW[0],body=body(True),idempotency_key=key);need(tomb['record']['id']==identifier and tomb['projection']is None and tomb['report']is None,'PYTHON_ORIGINAL_KEY_CONTENT_FREE_TOMBSTONE_REQUIRED');checkpoint('PythonRevisionConflictDeleteAndContentFreeOriginalKey')
  stage='CurrentCredentialRevocation';revoke(projection['id']);error(lambda:reader.call(NEW[1],id=identifier),401,'UNAUTHENTICATED');need(mcp(projection['token'],'tools/list',expected=401)['error']['code']=='UNAUTHENTICATED','CURRENT_REVOKED_MCP401_REQUIRED');checkpoint('ActualManualRevocationAffectsAPIAndMCP');stage='Complete'
 except BaseException as e:
  failure={'stage':stage,'class':type(e).__name__,'code':str(e)if isinstance(e,AssertionError)and re.fullmatch('[A-Z0-9_]+',str(e))else'VALIDATED_CLIENT_WORKFLOW_FAILED'}
  if isinstance(e,ActualStatus):failure.update(status=e.status,expectedStatus=e.expected,httpCode=e.code)
  if isinstance(e,CLIFailure):failure.update(cliReturncode=e.returncode,cliCode=e.code)
 finally:
  for identifier in issued:
   if identifier not in revoked:
    try:revoke(identifier)
    except BaseException:cleanup.append('OWN_CREDENTIAL_REVOCATION_UNCONFIRMED')
  for p in private:
   if p.is_file()and not p.is_symlink():p.unlink()
  unchanged=all(sha(ROOT/p)==h for p,h in pins.items());binaries=sha(binary)==d['apiBinarySha256']and sha(cli)==d['cliBinarySha256'];report={'format':'validated-clients-real-mfa-http@1','status':'Passed'if failure is None and not cleanup and unchanged and binaries else'Failed','stage':stage,'failure':failure,'checks':checks,'typescript':ts_result,'nativeCLIChecks':cli_checks,'httpCalls':count,'httpObservations':observations,'manualCredentialsIssued':len(issued),'manualCredentialsRevoked':len(revoked),'privateInputsRemoved':all(not p.exists()for p in private),'cleanupFailures':cleanup,'sourcePins':pins,'sourceUnchanged':unchanged,'nativeBinariesUnchanged':binaries,'exportGrantFixture':'RevokedAndRestoredExistingGenuinelyOnboardedGrantOnly','legacyCredentialScope':'Genuinely117IssuedOldOperationOnlyCeilingNotPreUpgradeBirth','notRun':['AIOrModelPayloadTransport','NativeDeviceCommands','PreUpgradeCredentialBirthContinuity','NormalServicesModification']};p=output/'report.json';p.write_text(json.dumps(report,indent=2)+'\n');p.chmod(0o600);print('Validated clients receipt: '+str(p.relative_to(ROOT)))
 need(report['status']=='Passed','VALIDATED_CLIENTS_FAILED_AT_'+stage.upper());return report
@unittest.skipUnless(os.environ.get('EVLAB_VALIDATED_TRACE_CLIENTS')=='root-slot-approved','Explicit attached real-MFA native117 checkpoint required')
class ValidatedTraceClients(unittest.TestCase):
 def test_actual_attached_clients(self):self.assertEqual(run_attached(os.environ['EVLAB_VALIDATED_TRACE_CLIENTS_FIXTURE'])['status'],'Passed')
if __name__=='__main__':unittest.main(verbosity=2)
