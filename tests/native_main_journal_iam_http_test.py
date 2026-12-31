"""Frozen native Main HTTP journal/current IAM with owned cloned local services.

The retained source author is qualified Node code with controlled original
admission/catalog/registry, not a native Main writer or real-IAM source author.
"""
from datetime import datetime,timezone
from pathlib import Path
import hashlib,importlib.util,json,os,re,shutil,signal,socket,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
def load(name,p):
 spec=importlib.util.spec_from_file_location(name,p);v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v);return v
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
@unittest.skipUnless(os.environ.get('EVLAB_NATIVE_MAIN_JOURNAL_IAM')=='root-slot-approved','Owned real Keycloak/current native Main journal checkpoint required')
class NativeMainJournalIAM(unittest.TestCase):
 def test_positive_journal_and_current_manual_authority(self):
  sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')]
  support=load('native_journal_http_support',ROOT/'tests/fixtures/native_journal_iam_http/support.py');res=support.resources;a=support.CONFIG
  self.assertEqual(sha(support.BINARY),'a34f3d17c1a2cd9fdccbfd9b2077b531ea7aa9d365539bec5956bf02d5d0c5aa');self.assertEqual(json.loads(support.BINARY.with_suffix('.build.json').read_text())['binary_sha256'],sha(support.BINARY));self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
  for section in ['externalTools','pgTools']:
   for row in a[section].values():self.assertEqual(sha(row['path']),row['sha256'])
  author=ROOT/a['historicalAuthor']['artifact'];self.assertEqual(sha(author),a['historicalAuthor']['sha256'])
  fixture_files=list((ROOT/'tests/fixtures/native_journal_iam_http').glob('*.py'))+list((ROOT/'tests/fixtures/native_journal_iam_http').glob('*.json'))
  source_names=['tests/native_main_journal_iam_http_test.py','tests/identity_integration.py','tests/fixtures/device201_volume/fixture.py','scripts/identity.py','infra/identity/compose.yaml','scripts/local_db.py','packages/contracts/catalog.ts','apps/api/auth.ts','apps/api/credentials.ts','apps/api/device201/results/service.ts']+[str(p.relative_to(ROOT))for p in fixture_files]+[str(p.relative_to(ROOT))for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))]
  if os.environ.get('EVLAB_OFFLINE_SDK_MCP')=='root-slot-approved':source_names.append('tests/offline_trace_sdk_mcp_test.py')
  pins={p:sha(ROOT/p)for p in source_names};oldProtected=json.loads((ROOT/'.local/dev046-entry-prepared-native-compile/review-v3.json').read_text())['protectedPaths'];protected={p:sha(ROOT/p)for p in oldProtected}
  base=ROOT/'.local/dev046-journal-iam-qualification';base.mkdir(exist_ok=True);round_name='round-'+uuid.uuid4().hex[:12];out=base/round_name;out.mkdir(mode=0o700);author_dir=ROOT/'.local/dev046-transaction-history-native-reader'/round_name;author_dir.mkdir(mode=0o700)
  started=time.monotonic();deadline=started+600;db=identity=main=None;stage='ReadOnlyEndpointPreflight';failure=None;passed=False;cases=[];observations=[];cleanup={};private_files=[];sdk_result=None;author_result=None;old_alarm=signal.getsignal(signal.SIGALRM)
  def need(v,code):
   if not v:raise RuntimeError(code)
  def live(reserve=0):need(time.monotonic()+reserve<deadline and shutil.disk_usage(ROOT).free>=1073741824,'OWNED_BODY_CLOCK_OR_DISK_BOUND')
  def save(n,v):support.private(out/n,v)
  def progress():
   p=out/'progress.json';p.write_text(json.dumps({'stage':stage,'completedCheckpoints':len(cases),'seconds':round(time.monotonic()-started,3)}));p.chmod(0o600)
  def checkpoint(name):cases.append(name);progress()
  def call(method,path,token=None,body=None,status=200,code=None,purpose='CurrentMainHTTP'):
   live();s,value=main.call(method,path,token,body);actual_code=value.get('error',{}).get('code')if type(value)is dict and s>=400 else None;observations.append({'purpose':purpose,'method':method,'status':s,'code':actual_code});need(s==status,'EXACT_HTTP_STATUS_REQUIRED')
   if code is not None:need(actual_code==code,'EXACT_HTTP_CODE_REQUIRED')
   need(sha(support.BINARY)=='a34f3d17c1a2cd9fdccbfd9b2077b531ea7aa9d365539bec5956bf02d5d0c5aa','FROZEN_MAIN_CHANGED');return value
  def journal(token):
   value=call('GET',scope_path+'/ocpp201-device/runs/'+key['runId']+'/journal',token,purpose='ActualHTTPJournal')
   need(value['format']=='local-device201-journal-resource@1'and value['scope']==key and value['result']['status']=='Finished'and value['result']['current']['gate']=='Passed'and value['result']['recorded']['gate']=='Passed'and value['result']['common']['currentGate']=='Passed'and value['cleanup']['status']=='Complete','EXACT_POSITIVE_HTTP_JOURNAL_REQUIRED')
   need(len(value['frames']['frames'])==28 and value['coverage']['originalWireCount']==7 and len(value['transactions']['cores'])==3 and len(value['transactions']['attempts'])==9 and len(value['cases'])==5 and len(value['result']['comparisons'])==5,'ORIGINAL_NORMAL_HISTORY_COUNTS_REQUIRED');return value
  def issue(token,name,operation='deviceResults201.journal'):
   grant=call('POST',scope_path+'/credentials',token,{'name':name,'scopes':['read'],'operations':[operation],'expiresAt':datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat()},201,purpose='ActualManualIssuance')
   need(grant['roleCeiling']=='Viewer'and grant['scopes']==['read']and grant['allowedOperations']==[operation],'EXACT_MANUAL_RETURNED_CEILING_REQUIRED')
   stored=json.loads(db.sql("SELECT jsonb_build_object('owner',owner_id,'scopes',scopes,'operations',allowed_operations,'role',role_ceiling)::text FROM evlab.developer_credentials WHERE id="+res.quote(grant['id'])))
   need(stored=={'owner':viewer['identity'],'scopes':['read'],'operations':[operation],'role':'Viewer'},'EXACT_STORED_MANUAL_CEILING_REQUIRED');return grant
  def member():
   rows=call('GET',scope_path+'/members',admin_token,purpose='CurrentMemberRead')['members'];matches=[x for x in rows if x['id']==viewer['identity']];need(len(matches)==1,'EXACT_CURRENT_VIEWER_REQUIRED');return matches[0]
  def anchor():return db.sql("SELECT jsonb_build_object('creator',r.created_by,'snapshot',r.snapshot,'authority',m.authority_fingerprint,'payload',p.payload)::text FROM evlab.runs r JOIN evlab.device201_authority_metadata m ON(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)=(r.workspace_id,r.environment_id,r.id,'Session',r.id) JOIN evlab.device201_authority_payloads p ON(p.workspace_id,p.environment_id,p.run_id,p.kind,p.resource_id)=(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id) WHERE(r.workspace_id,r.environment_id,r.id)=("+','.join(res.quote(key[k])for k in ['workspaceId','environmentId','runId'])+")")
  def audit():return db.sql("SELECT count(*) FROM evlab.audit WHERE workspace_id="+res.quote(key['workspaceId'])+" AND environment_id='local' AND resource_id="+res.quote(key['runId'])+" AND action='device201.result.exported'")
  def alarm(_s,_f):raise TimeoutError('OWNED_JOURNAL_HTTP_600S_BOUND')
  try:
   signal.signal(signal.SIGALRM,alarm);signal.alarm(600)
   # Read-only endpoint/cache proof before any resource constructor or compose.
   endpoint=a['dockerHost'];need(endpoint=='unix://'+str(Path.home()/'.kiri/run/docker.sock'),'EXACT_KIRI_ENDPOINT_REQUIRED');docker=a['externalTools']['docker']['path'];env={'PATH':str(Path(docker).parent)+':/usr/bin:/bin','HOME':str(Path.home()),'DOCKER_HOST':endpoint}
   info=subprocess.run([docker,'info','--format','{{json .ServerVersion}}'],env=env,capture_output=True,text=True,timeout=15);need(info.returncode==0,'OWNED_KIRI_ENDPOINT_UNAVAILABLE')
   for image,digest in a['images'].items():
    x=subprocess.run([docker,'image','inspect','--format','{{.Id}}',image],env=env,capture_output=True,text=True,timeout=15);need(x.returncode==0 and x.stdout.strip()==digest,'EXACT_CACHED_IDENTITY_IMAGE_REQUIRED')
   save('endpoint-readonly.json',{'dockerHost':endpoint,'serverVersion':json.loads(info.stdout),'cachedImages':a['images'],'normalEndpointSwitched':False});checkpoint('ExactKiriEndpointAndCachedImagesReadOnly')
   stage='OwnedSetup';progress();db=support.Database(out,a,live);db.initialize();identity=support.Identity(out,a,live,db.port);identity.start();save('owned-resources.json',{'databasePort':db.port,'dataDirectory':str(db.data),'socketDirectory':str(db.socket),'identityPort':identity.port,'mailPort':identity.mail,'project':identity.project})
   stage='ControlledNodeRetainedSourceAuthor';progress();sys.path[:0]=[str(ROOT/'tests'),str(ROOT/'scripts')];f=load('journal_original_source_fixture',ROOT/'tests/fixtures/device201_volume/fixture.py');scopes=[f.VolumeFixture(db).seed(start=False)['context']for _ in range(4)];author_input=author_dir/'author-input.json';reader_input=author_dir/'reader-input.json';support.private(author_input,{'port':db.port,'user':'lab','database':'ev_charging_lab_test','dataDirectory':str(db.data),'scopes':scopes});private_files.extend([author_input,reader_input]);bounded=load('qualified_journal_author_bounded',ROOT/'.local/dev046-journal-iam-real-launch-member-v5/bounded-child.py');live(180)
   result=bounded.run([a['externalTools']['node']['path'],str(author),str(author_input),str(ROOT),str(reader_input)],ROOT,dict(os.environ,EVLAB_NATIVE_HISTORY_AUTHOR='root-slot-approved',LAB_AUTH_MODE='development',NODE_ENV='development'),180)
   for name in ['stdout','stderr']:p=out/('author.'+name);p.write_text(result[name]);p.chmod(0o600)
   need(result['returncode']==0 and result['stderrBytes']==0 and result['ownedProcessGroupGone']and not result['timedOut']and not result['diskFloorAborted'],'QUALIFIED_NODE_SOURCE_AUTHOR_FAILED');author_result=json.loads(result['stdout']);need(author_result['ok']is True and author_result['caseCount']==5 and author_result['admissions']==4 and all(x['passed']is True for x in author_result['cases']),'EXACT_CONTROLLED_SOURCE_AUTHOR_REQUIRED');original=json.loads(reader_input.read_text());need(len(original['runs'])==4 and original['runs'][0]['mode']=='NormalEnded'and original['dataDirectory']==str(db.data),'EXACT_AUTHORED_SOURCE_REQUIRED');key={k:original['runs'][0][k]for k in ['workspaceId','environmentId','runId']};scope_path='/v1/workspaces/'+key['workspaceId']+'/environments/local';checkpoint('ControlledNodeOriginalSourcesClosedNotMainWriter')
   stage='ActualMainAndMFA';progress();main=support.Main(out,db,identity,live,sha(support.BINARY));main.start();save('owned-main.json',{'port':main.port,'pid':main.process.pid,'binarySha256':sha(support.BINARY)})
   support_login=load('actual_keycloak_login_support',ROOT/'tests/identity_integration.py');support_login.identity_setup=identity.module;support_login.CALLBACK_URL=identity.origin+'/auth/callback';support_login.BROWSER_ORIGIN=identity.origin;users=[];cls=type('OwnedActualHumans',(object,),{'users':users,'realm':'/admin/realms/ev-charging-lab','issuer':identity.module.BASE+'/realms/ev-charging-lab','admin':identity.module.admin_token(),'fixture':classmethod(support_login.IdentityTests.fixture.__func__),'login':classmethod(support_login.IdentityTests.login.__func__),'otp':staticmethod(support_login.IdentityTests.otp)})
   admin_user=cls.fixture();viewer_user=cls.fixture();admin_token=cls.login(admin_user,'2')['access_token'];viewer_token=cls.login(viewer_user,'2')['access_token'];admin=call('GET','/api/auth/session',admin_token,purpose='ActualHumanMFA');viewer=call('GET','/api/auth/session',viewer_token,purpose='ActualHumanMFA');need(admin['acr']=='2'and viewer['acr']=='2'and admin['mode']=='keycloak'and viewer['mode']=='keycloak','REAL_HUMAN_MFA_REQUIRED');before=anchor();need(before,'ORIGINAL_SOURCE_ANCHOR_REQUIRED')
   db.sql("INSERT INTO evlab.members(workspace_id,identity,role) VALUES("+res.quote(key['workspaceId'])+","+res.quote(admin['identity'])+",'Administrator')");catalog=call('GET','/v1/catalog',admin_token,purpose='Current113Catalog');need(catalog['revision']=='local-v1.29'and len(catalog['operations'])==113,'CURRENT113_CATALOG_REQUIRED');journal(admin_token)
   invitation=call('POST',scope_path+'/invitations',admin_token,{'email':viewer_user['username'],'role':'Viewer'},201,purpose='ActualViewerInvitation');call('POST','/v1/invitations/accept',viewer_token,{'token':invitation['token']},purpose='ActualInvitationAcceptance');need(member()['role']=='Viewer','ACTUAL_VIEWER_ROLE_REQUIRED');journal(viewer_token);audit_before=audit();checkpoint('ActualMainHumanViewerPositiveJournal')
   stage='Actual113ManualCredentials';progress();grant=issue(viewer_token,'Owned singleton current journal');journal(grant['token']);old=issue(viewer_token,'Owned legacy-operation ceiling','runs201.journal');call('GET',scope_path+'/ocpp201-device/runs/'+key['runId']+'/journal',old['token'],status=403,code='ACCESS_DENIED',purpose='LegacyOperationCannotInheritJournal');checkpoint('ActualManualSingletonAndLegacyCeiling')
   stage='CurrentMembershipLoss';progress();m=member();call('PATCH',scope_path+'/members/'+viewer['identity'],admin_token,{'role':'Viewer','active':False,'revision':m['revision']},purpose='DeactivateViewer');call('GET',scope_path+'/ocpp201-device/runs/'+key['runId']+'/journal',viewer_token,status=404,code='NOT_FOUND',purpose='InactiveHumanDenied');call('GET',scope_path+'/ocpp201-device/runs/'+key['runId']+'/journal',grant['token'],status=401,code='UNAUTHENTICATED',purpose='OriginalCredentialRevoked');m=member();call('PATCH',scope_path+'/members/'+viewer['identity'],admin_token,{'role':'Viewer','active':True,'revision':m['revision']},purpose='RestoreViewer');journal(viewer_token);call('GET',scope_path+'/ocpp201-device/runs/'+key['runId']+'/journal',grant['token'],status=401,code='UNAUTHENTICATED',purpose='RestoreDoesNotReviveCredential');grant=issue(viewer_token,'Owned newly issued journal after restore');journal(grant['token']);checkpoint('MembershipRestoreNeedsNewManualCredential')
   stage='AttachedOfflineSDKMCP';progress()
   if os.environ.get('EVLAB_OFFLINE_SDK_MCP')=='root-slot-approved':
    live(120);token_file=out/'attached-human-token.json';descriptor=out/'shared-fixture.json';res.private(token_file,admin_token);private_files.extend([token_file,descriptor]);support.private(descriptor,{'format':'evlab-owned-offline-sdk-mcp-http@1','apiOrigin':main.origin,'apiBinaryPath':str(support.BINARY),'apiBinarySha256':sha(support.BINARY),'dataDirectory':str(db.data),'databasePort':db.port,'sourceWorkspaceId':key['workspaceId'],'deadlineMonotonic':deadline,'humanTokenPath':str(token_file)})
    sdk=load('attached_actual_sdk_mcp',ROOT/'tests/offline_trace_sdk_mcp_test.py');sdk_result=sdk.run_attached(descriptor);need(type(sdk_result)is dict and sdk_result.get('status')=='Passed','ATTACHED_SDK_MCP_FAILED');checkpoint('AttachedIndependentWorkspaceSDKMCPCompleted')
   stage='OwnerDisable';progress();identity.module.http(cls.realm+'/users/'+viewer_user['id'],'PUT',{'enabled':False},identity.module.admin_token());call('GET',scope_path+'/ocpp201-device/runs/'+key['runId']+'/journal',grant['token'],status=403,code='DISPATCH_REVOKED',purpose='ActualOwnerDisabled');need(db.sql('SELECT revoked_at IS NOT NULL FROM evlab.developer_credentials WHERE id='+res.quote(grant['id']))=='t','OWNER_REVOCATION_NOT_DURABLE');identity.module.http(cls.realm+'/users/'+viewer_user['id'],'PUT',{'enabled':True},identity.module.admin_token());call('GET',scope_path+'/ocpp201-device/runs/'+key['runId']+'/journal',grant['token'],status=401,code='UNAUTHENTICATED',purpose='EnableDoesNotReviveCredential');journal(admin_token);checkpoint('ActualOwnerDisableDurablyRevokes')
   stage='SourceExpiry';progress();db.sql('UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE(workspace_id,environment_id,id)=('+','.join(res.quote(key[k])for k in ['workspaceId','environmentId','runId'])+')');call('GET',scope_path+'/ocpp201-device/runs/'+key['runId']+'/journal',admin_token,status=410,code='DEVICE_RESULT_SOURCE_EXPIRED',purpose='ActualSourceExpiry');need(anchor()==before and audit()==audit_before,'READ_CHANGED_ORIGINAL_SOURCE_OR_EXPORT_AUDIT');checkpoint('Expiry410NoSourceReattributionOrExportAudit');passed=True;stage='Complete'
  except BaseException as error:failure=str(error)if type(error)is RuntimeError and re.fullmatch('[A-Z0-9_]{1,80}',str(error))else type(error).__name__;raise
  finally:
   signal.alarm(0);signal.signal(signal.SIGALRM,old_alarm)
   for name,obj in [('main',main),('identity',identity),('database',db)]:
    if obj:
     try:cleanup[name]=obj.close()
     except BaseException as error:cleanup[name]={'failed':type(error).__name__}
   for p in private_files:
    if p.exists():need(p.is_file()and not p.is_symlink()and p.stat().st_uid==os.getuid(),'OWN_PRIVATE_FILE_REQUIRED');p.unlink()
   if author_dir.exists():author_dir.rmdir()
   unchanged=all(sha(ROOT/p)==v for p,v in pins.items());normal_unchanged=all(sha(ROOT/p)==v for p,v in protected.items());save('report.json',{'format':'native-main-journal-current-iam-http@1','passed':passed and unchanged and normal_unchanged and all('failed'not in v for v in cleanup.values()),'stage':stage,'failure':failure,'seconds':round(time.monotonic()-started,3),'cases':cases,'httpObservations':observations,'sourceAuthor':'Node;ActualRetainedFactorySQLSources;ControlledOriginalAdmissionCatalogRegistry;NotNativeMainWriterOrRealIAMSourceAuthor','sourceAuthorCases':None if author_result is None else author_result['caseCount'],'sourcePins':pins,'sourceInputsUnchanged':unchanged,'protected164Unchanged':normal_unchanged,'binarySha256':sha(support.BINARY),'sdkResult':sdk_result,'cleanup':cleanup,'privateInputFilesAbsent':all(not p.exists()for p in private_files),'notRun':['NativeDeviceFourControlTiming','RealIAMSourceWriter','NaturalSevenDayExpiry','BroadCredentialConsentMatrix','NormalIdentityOrDatabaseModification']})
   if failure is None:self.assertTrue(unchanged and normal_unchanged);self.assertTrue(all('failed'not in v for v in cleanup.values()))
if __name__=='__main__':unittest.main(verbosity=2)
