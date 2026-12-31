"""Opt-in actual 113-born credential continuity through an owned 51→52 upgrade."""
from pathlib import Path
import hashlib,importlib.util,json,os,re,shutil,signal,socket,stat,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
FIXTURE=ROOT/'tests/fixtures/preupgrade_trace_credential'
BASE=ROOT/'.local/dev078-preupgrade-trace-credential'
OLD_OPERATIONS=['traceImports.create','traceImports.list','traceImports.get','traceImports.review','traceImports.delete','traceImports.export']
SAFE_CODES={'ACCESS_DENIED','DISPATCH_REVOKED','UNAUTHENTICATED','NOT_FOUND','MFA_REQUIRED','VALIDATION_FAILED','DEPENDENCY_UNAVAILABLE'}
def need(value,code):
 if not value:raise RuntimeError(code)
def sha(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);v=importlib.util.module_from_spec(spec);spec.loader.exec_module(v);return v
def clock_live(deadline,reserve=0):
 need(time.monotonic()+reserve<deadline,'OWNED_COMPAT_600S_BOUND');need(shutil.disk_usage(ROOT).free>=1024**3,'DISK_FLOOR_REQUIRED')
def inputs():
 a=json.loads((FIXTURE/'config.json').read_text());paths=[Path(__file__).resolve(),*FIXTURE.glob('*'),ROOT/'tests/identity_integration.py',ROOT/'scripts/identity.py',ROOT/'scripts/local_db.py',ROOT/'scripts/local_config.py',ROOT/'infra/identity/compose.yaml',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py']
 paths+=list((ROOT/'tests/fixtures/native_journal_iam_http').glob('*.py'))+list((ROOT/'tests/fixtures/native_journal_iam_http').glob('*.json'))+list((ROOT/'apps/api/migrations').glob('*.sql'))
 inherited=a['inheritedQualifiedResources'];need(sha(ROOT/inherited['path'])==inherited['sha256'],'EXACT_INHERITED_RESOURCES_REQUIRED')
 historical=json.loads((ROOT/a['oldArtifact']['sourceManifest']).read_text());need(len(historical)==403,'HISTORICAL_OLD403_RECORD_REQUIRED')
 for kind in ['oldArtifact','newArtifact']:
  artifact=a[kind];binary=ROOT/artifact['binary'];meta=binary.with_suffix('.build.json');manifest=ROOT/artifact['sourceManifest']
  need(sha(binary)==artifact['sha256']and sha(meta)==artifact['metadataSha256']and sha(manifest)==artifact['sourceManifestSha256'],'EXACT_BOTH_NATIVE_ARTIFACTS_REQUIRED');need(json.loads(meta.read_text())['binary_sha256']==artifact['sha256'],'EXACT_NATIVE_BUILD_BINDING_REQUIRED');paths += [binary,meta,manifest]
 current=json.loads((ROOT/a['newArtifact']['sourceManifest']).read_text());need(current['format']=='validated-trace-main-source-inputs@1'and current['migrationCount']==52 and current['actualBundleInputs']==348 and len(current['sourcePins'])==404,'EXACT_CURRENT404_MANIFEST_REQUIRED')
 for rel,digest in current['sourcePins'].items():need(sha(ROOT/rel)==digest,'CURRENT117_SOURCE_FREEZE_REQUIRED');paths.append(ROOT/rel)
 migrations=sorted((ROOT/'apps/api/migrations').glob('*.sql'));need(len(migrations)==52 and [int(p.name[:3])for p in migrations]==list(range(1,53)),'EXACT_001_TO_052_REQUIRED')
 for p in migrations[:51]:need(historical.get(str(p.relative_to(ROOT)))==sha(p),'EXACT_HISTORICAL_001_TO_051_REQUIRED')
 for section in ['externalTools','pgTools']:
  for row in a[section].values():need(sha(row['path'])==row['sha256'],'EXACT_QUALIFIED_TOOL_REQUIRED')
 need(Path(sys.executable).resolve()==Path(a['externalTools']['python']['path']).resolve()and sys.flags.optimize==0,'PINNED_ASSERTIONS_ON_PYTHON_REQUIRED')
 pins={str(p.relative_to(ROOT)):sha(p)for p in paths if p.is_file()};need(all(not(ROOT/p).is_symlink()for p in pins),'NO_INPUT_SYMLINK_REQUIRED')
 names=json.loads((ROOT/'.local/dev046-entry-prepared-native-compile/review-v3.json').read_text())['protectedPaths'];protected={p:sha(ROOT/p)for p in names};need(len(protected)==164,'EXACT_PROTECTED164_REQUIRED')
 return a,pins,protected
def envelope():
 events=[{'ordinal':i,'line':i+1,'connection':'connection-1','direction':'StationToCSMS'if i==1 else'CSMSToStation','rpc':'rpc-1','kind':'Call'if i==1 else'Result','action':'Heartbeat','correlation':'Call'if i==1 else'Matched','observedAt':None,'relativeMicros':None,'payload':'Omitted','errorDescription':'Omitted'}for i in [1,2]]
 return json.dumps({'format':'local-offline-trace-envelope@1','protocol':'OCPP1.6J','coverage':'EnvelopeAndCorrelationOnly','payloadPolicy':'AllBodiesOmitted','validation':'WireSchemaNotValidated','clock':'DeclaredUnverifiedUTC','events':events,'connections':1,'rpcAliases':1,'timestampRegressions':0},separators=(',',':'))
def validated_body():
 rows=[{'format':'evlab-ocpp-trace@1','protocol':'OCPP2.0.1','clock':'DeclaredUnverifiedUTC'},{'connection':'owned-compat-connection','direction':'StationToCSMS','observedAt':None,'frame':[2,'owned-compat-rpc','Heartbeat',{}]},{'connection':'owned-compat-connection','direction':'CSMSToStation','observedAt':None,'frame':[3,'owned-compat-rpc',{'currentTime':'2026-12-30T00:00:00Z'}]}]
 return {'rawNDJSON':'\n'.join(json.dumps(v,separators=(',',':'))for v in rows)+'\n','consent':'TransientLocalProcessing','baselineId':'ocpp201-ed4-errata-2026-11-app15'}
def preflight():
 """All constructors with no processes/network; source/time/artifact checks are real."""
 need(os.environ.get('EVLAB_PREUPGRADE_TRACE_PREFLIGHT')=='root-slot-approved','EXPLICIT_COMPAT_PREFLIGHT_REQUIRED');a,pins,protected=inputs();sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')]
 helper=load('preupgrade_constructor_preflight',FIXTURE/'resources.py');Database,Identity,Main,res,groups=helper.adapters(a)
 original_popen=subprocess.Popen;original_socket=socket.socket;original_free=res.free_port;oldenv=dict(os.environ);out=None;db=None
 def deny(*_a,**_k):raise RuntimeError('NO_SERVICE_PREFLIGHT_CONSTRUCTOR_ATTEMPT')
 candidate=iter([49161,49162,49163,49164,49165])
 try:
  subprocess.Popen=deny;socket.socket=deny;res.free_port=lambda excluded:next(candidate)
  BASE.mkdir(exist_ok=True);out=BASE/('round-preflight-'+uuid.uuid4().hex[:10]);out.mkdir(mode=0o700)
  db=Database(out,a,lambda:None);identity=Identity(out,a,lambda:None,db.port);old=Main(out,db,identity,lambda:None,a['oldArtifact'],'old113');new=Main(out,db,identity,lambda:None,a['newArtifact'],'new117',old.port)
  db.guard();need(old.port==new.port and old.binary!=new.binary and db.workspace==out/'workspace'and identity.module.PROJECT==identity.project,'SAME_ENDPOINT_CONSTRUCTOR_REQUIRED')
  deadline=time.monotonic()+2;clock_live(deadline)
  try:clock_live(time.monotonic()-1)
  except RuntimeError as error:need(str(error)=='OWNED_COMPAT_600S_BOUND','EXACT_CLOCK_REFUSAL_REQUIRED')
  else:need(False,'EXPIRED_CLOCK_NOT_REJECTED')
  need(len(json.loads(envelope())['events'])==2 and validated_body()['consent']=='TransientLocalProcessing','FINITE_LITERAL_INPUTS_REQUIRED')
 finally:
  subprocess.Popen=original_popen;socket.socket=original_socket;res.free_port=original_free;os.environ.clear();os.environ.update(oldenv)
  if db and db.socket.exists():need(db.socket.is_dir()and not db.socket.is_symlink()and not any(db.socket.iterdir()),'ONLY_EMPTY_PREFLIGHT_SOCKET_REQUIRED');db.socket.rmdir()
  if out and out.exists():need(out.parent==BASE and not out.is_symlink(),'OWN_PREFLIGHT_DIRECTORY_REQUIRED');shutil.rmtree(out)
 need(all(sha(ROOT/p)==h for p,h in pins.items())and all(sha(ROOT/p)==h for p,h in protected.items()),'PREFLIGHT_INPUTS_CHANGED')
 poison={k:oldenv[k]for k in ['PATH','HOME','USER','LOGNAME','LANG']if k in oldenv};poison.update(PYTHONOPTIMIZE='0',PYTHONDONTWRITEBYTECODE='1',LAB_DB_PORT='forbidden-not-a-port',LAB_IDENTITY_PORT='forbidden-not-a-port',LAB_IDENTITY_CONFIG='/forbidden-owner-config',DOCKER_HOST='unix:///forbidden-owner-endpoint')
 child=None
 try:
  child=subprocess.Popen([a['externalTools']['python']['path'],str(Path(__file__).resolve())],cwd=ROOT,env=poison,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True);stdout,stderr=child.communicate(timeout=15);need(child.returncode==0 and 'skipped=1'in stderr,'NOARGS_POISON_BEFORE_CONSTRUCTORS_REQUIRED')
 finally:
  if child:need(groups.finish_owned_group(child)['gone'],'NOARGS_PREFLIGHT_GROUP_REMAINS')
 receipt={'format':'preupgrade-credential-no-service-preflight@1','passed':True,'inputCount':len(pins),'sourcePins':pins,'protected164Unchanged':True,'checks':['ExactOldAndNewArtifactsAndMetadata','Historical403RecordAndExact51DDL','Current404SourceFreeze','ExactToolsAndPython','AllOriginalOperationalConstructorsNoPopenNoSocket','SameAPIEndpointConstructor','ActualExpiredClockRefusal','LiteralInputs','NoargsPoisonRefusalBeforeConstructors'],'servicesStarted':False}
 target=BASE/('preflight-'+uuid.uuid4().hex[:12]+'.json');res.private(target,json.dumps(receipt,separators=(',',':')));print(str(target.relative_to(ROOT)))
@unittest.skipUnless(os.environ.get('EVLAB_PREUPGRADE_TRACE_CREDENTIAL')=='root-slot-approved','Explicit owned pre-upgrade real-IAM window required')
class PreupgradeCredentialContinuity(unittest.TestCase):
 def test_actual_113_birth_through_117_upgrade(self):
  a,pins,protected=inputs();clock_live(time.monotonic()+1);sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')]
  helper=load('actual_preupgrade_resources',FIXTURE/'resources.py');Database,Identity,Main,res,groups=helper.adapters(a);oldenv=dict(os.environ)
  BASE.mkdir(exist_ok=True);out=BASE/('round-'+uuid.uuid4().hex[:12]);out.mkdir(mode=0o700);started=time.monotonic();deadline=started+600;stage='OwnedSetup';cases=[];observations=[];cleanup={};failure=None;db=identity=old=new=None;issued=[];private_files=[];base=None;human_token=None;revoked=set();old_alarm=signal.getsignal(signal.SIGALRM)
  def save(name,value):res.private(out/name,json.dumps(value,separators=(',',':')))
  def progress():
   p=out/'progress.json';p.write_text(json.dumps({'stage':stage,'completedCheckpoints':len(cases),'seconds':round(time.monotonic()-started,3)}));p.chmod(0o600)
  def live(reserve=0):clock_live(deadline,reserve)
  def checkpoint(name):cases.append(name);progress()
  def http(api,purpose,method,path,token,body=None,expected=200,headers=None,code=None,raw=None):
   status,value=api.call(method,path,token,body,headers,raw);actual=value.get('error',{}).get('code')if type(value)is dict and type(value.get('error'))is dict else None
   observations.append({'purpose':purpose,'status':status,'code':actual if actual in SAFE_CODES else None});progress();need(status==expected,'EXACT_COMPAT_HTTP_STATUS_REQUIRED')
   if code:need(actual==code,'EXACT_COMPAT_HTTP_CODE_REQUIRED')
   return value
  def issue(api,name,operations,scopes):
   value=http(api,'ManualCredentialIssuance','POST',base+'/credentials',human_token,{'name':name,'scopes':scopes,'operations':operations,'expiresAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(time.time()+3600))},201)
   need(value['allowedOperations']==operations and value['scopes']==scopes and value['roleCeiling']==('Operator'if'write'in scopes else'Viewer')and re.fullmatch('evlab_[a-f0-9]{64}',value.get('token',''))is not None,'EXACT_MANUAL_CEILING_REQUIRED');issued.append(value['id']);p=out/('credential-'+str(len(issued))+'-private');res.private(p,value['token']);private_files.append(p);return value,p
  def quoted(v):return res.quote(v)
  def snapshot(identifier,credential,stable=False):
   qid=quoted(identifier);qidc=quoted(credential);return json.loads(db.sql("SELECT jsonb_build_object('metadata',(SELECT to_jsonb(t) FROM evlab.offline_trace_imports t WHERE id="+qid+"),'body',(SELECT to_jsonb(t) FROM evlab.offline_trace_import_payloads t WHERE id="+qid+"),'keys',(SELECT jsonb_agg(to_jsonb(t)ORDER BY key)FROM evlab.offline_trace_import_keys t WHERE resource_id="+qid+"),'credential',(SELECT to_jsonb(t)"+("-'last_used_at'"if stable else'')+" FROM evlab.developer_credentials t WHERE id="+qidc+"),'account',(SELECT jsonb_build_object('id',u.id,'issuer',u.issuer,'subject',u.subject,'securityRevision',u.security_revision,'mfaRequired',u.mfa_required)FROM evlab.users u JOIN evlab.developer_credentials c ON c.owner_id=u.id WHERE c.id="+qidc+"),'migrations',(SELECT jsonb_agg(to_jsonb(t)ORDER BY name)FROM evlab.schema_migrations t WHERE left(name,3)::integer<=51))"))
  def alarm(_s,_f):raise TimeoutError('OWNED_COMPAT_600S_BOUND')
  try:
   signal.signal(signal.SIGALRM,alarm);signal.alarm(600);progress();live()
   endpoint=a['dockerHost'];need(endpoint=='unix://'+str(Path.home()/'.kiri/run/docker.sock'),'EXACT_KIRI_ENDPOINT_REQUIRED');sock=Path(endpoint[7:]);need(stat.S_ISSOCK(sock.stat().st_mode)and sock.stat().st_uid==os.getuid(),'OWN_CURRENT_UNIX_ENDPOINT_REQUIRED')
   cfg=out/'endpoint-docker-config';cfg.mkdir(mode=0o700);res.private(cfg/'config.json','{"auths":{}}\n');docker=a['externalTools']['docker']['path'];env={'PATH':str(Path(docker).parent)+':/usr/bin:/bin','HOME':str(Path.home()),'DOCKER_HOST':endpoint,'DOCKER_CONFIG':str(cfg)}
   v=subprocess.run([docker,'info','--format','{{json .ServerVersion}}'],env=env,capture_output=True,text=True,timeout=15);need(v.returncode==0,'OWN_KIRI_ENDPOINT_UNAVAILABLE')
   for image,digest in a['images'].items():
    v=subprocess.run([docker,'image','inspect','--format','{{.Id}}',image],env=env,capture_output=True,text=True,timeout=15);need(v.returncode==0 and v.stdout.strip()==digest,'EXACT_CACHED_IMAGES_REQUIRED')
   checkpoint('ExactBothNativeArtifactsKiriAndCachedImages');stage='ActualOld51';progress();db=Database(out,a,live);db.initialize();identity=Identity(out,a,live,db.port);identity.start();old=Main(out,db,identity,live,a['oldArtifact'],'old113');old.start();save('owned-resources.json',{'pgPort':db.port,'data':str(db.data),'socket':str(db.socket),'project':identity.project,'identityPort':identity.port,'mailPort':identity.mail,'apiPort':old.port,'oldPid':old.process.pid});checkpoint('ActualOwnedDurable51AndOld113')
   stage='ActualOldMFAAndOnboarding';progress();login=load('preupgrade_actual_mfa_login',ROOT/'tests/identity_integration.py');login.identity_setup=identity.module;login.CALLBACK_URL=identity.origin+'/auth/callback';login.BROWSER_ORIGIN=identity.origin
   cls=type('OwnedPreupgradeMFAHuman',(object,),{'users':[],'realm':'/admin/realms/ev-charging-lab','issuer':identity.module.BASE+'/realms/ev-charging-lab','admin':identity.module.admin_token(),'fixture':classmethod(login.IdentityTests.fixture.__func__),'login':classmethod(login.IdentityTests.login.__func__),'otp':staticmethod(login.IdentityTests.otp)})
   human=cls.fixture();human_token=cls.login(human,'2')['access_token'];session=http(old,'OldActualMFASession','GET','/api/auth/session',human_token);need(session['mode']=='keycloak'and session['acr']=='2','REAL_MFA_REQUIRED');catalog=http(old,'OldCatalog113','GET','/v1/catalog',human_token);need(catalog['revision']=='local-v1.29'and len(catalog['operations'])==113,'ACTUAL_OLD113_REQUIRED')
   tenant=http(old,'OldActualOrganizationOnboarding','POST','/v1/organizations',human_token,{'organizationName':'Owned pre-upgrade credential continuity','entityType':'education','country':'US','workspaceName':'Owned pre-upgrade workspace'},201,{'Idempotency-Key':uuid.uuid4().hex});need(tenant['environmentId']=='local'and tenant['role']=='Administrator','ACTUAL_ADMIN_ONBOARDING_REQUIRED');base='/v1/workspaces/'+tenant['workspaceId']+'/environments/local';checkpoint('ActualOldMFAAndOrganizationOnboarding')
   stage='OldCredentialBirth';progress();grant,token_path=issue(old,'Owned six pre-upgrade trace operations',OLD_OPERATIONS,['read','write','export']);token=token_path.read_text();credential=json.loads(db.sql('SELECT to_jsonb(t)FROM evlab.developer_credentials t WHERE id='+quoted(grant['id'])));need(credential['generation']==1 and credential['allowed_operations']==OLD_OPERATIONS and credential['revoked_at']is None and credential['token_hash']==hashlib.sha256(token.encode()).hexdigest(),'ACTUAL_OLD51_CREDENTIAL_BIRTH_REQUIRED');checkpoint('ActualSixOperationCredentialBornAt113Schema51')
   stage='OldEnvelopeWorkflow';progress();bundle=envelope();key=uuid.uuid4().hex;created=http(old,'OldTokenCreate','POST',base+'/trace-imports',token,{'bundle':bundle},201,{'Idempotency-Key':key});identifier=created['id'];reviewed=http(old,'OldTokenReview','POST',base+'/trace-imports/'+identifier+'/review',token,{'acknowledge':'EnvelopeAndCorrelationOnly'},headers={'If-Match':'"1"'});need(reviewed['state']=='Reviewed'and reviewed['revision']==2,'OLD_REVIEW_REQUIRED');need(http(old,'OldTokenGet','GET',base+'/trace-imports/'+identifier,token)['bundle']==bundle,'OLD_GET_REQUIRED');need(any(r['id']==identifier for r in http(old,'OldTokenList','GET',base+'/trace-imports',token)['items']),'OLD_LIST_REQUIRED');before=snapshot(identifier,grant['id']);stable=snapshot(identifier,grant['id'],True);save('before-upgrade-private.json',before);private_files.append(out/'before-upgrade-private.json');checkpoint('OldTokenActualSanitizedCreateReviewGetList')
   stage='StopOldUpgrade52';progress();identity_hash=sha(out/'identity-app.json');cleanup['oldApiBeforeMigration']=old.close();db.upgrade52();need(snapshot(identifier,grant['id'])==before,'ORIGINAL_ROWS_AND_51_RECEIPTS_CHANGED_BY_UPGRADE');need(db.sql('SELECT count(*)FROM evlab.offline_trace_payload_imports')=='0','NO_IMPLICIT_PROJECTION_REQUIRED');new=Main(out,db,identity,live,a['newArtifact'],'new117',old.port);new.start();need(new.port==old.port and sha(out/'identity-app.json')==identity_hash,'SAME_ISSUER_CONFIG_AND_API_PORT_REQUIRED');catalog=http(new,'NewCatalog117','GET','/v1/catalog',human_token);need(catalog['revision']=='local-v1.30'and len(catalog['operations'])==117,'ACTUAL_NEW117_REQUIRED');checkpoint('OldStoppedSameDatabaseIssuerAndPortUpgradedTo52And117')
   stage='SameTokenContinuity';progress();need(token_path.read_text()==token,'SAME_ORIGINAL_LITERAL_TOKEN_REQUIRED');need(http(new,'SameOldTokenGetAfterUpgrade','GET',base+'/trace-imports/'+identifier,token)['bundle']==bundle,'OLD_BODY_CONTINUITY_REQUIRED');need(any(r['id']==identifier for r in http(new,'SameOldTokenListAfterUpgrade','GET',base+'/trace-imports',token)['items']),'OLD_LIST_CONTINUITY_REQUIRED');need(http(new,'SameOldTokenOriginalKeyAfterUpgrade','POST',base+'/trace-imports',token,{'bundle':bundle},201,{'Idempotency-Key':key})['id']==identifier,'ORIGINAL_KEY_NO_RECREATION_REQUIRED');need(snapshot(identifier,grant['id'],True)==stable,'OLD_CREDENTIAL_OR_RECORD_CONTINUITY_CHANGED');checkpoint('SameActualPreupgradeTokenOriginalRecordListAndKey')
   stage='NoNewOperationInheritance';progress();http(new,'OldTokenProjectionDenied','GET',base+'/trace-imports/'+identifier+'/projection',token,expected=403,code='ACCESS_DENIED');http(new,'OldTokenValidateBeforeMalformedBody','POST',base+'/trace-imports/validated',token,headers={'Idempotency-Key':uuid.uuid4().hex},expected=403,code='ACCESS_DENIED',raw=b'\xffnot-json');need(db.sql('SELECT count(*)FROM evlab.offline_trace_payload_imports')=='0'and snapshot(identifier,grant['id'],True)==stable,'DENIAL_MUST_NOT_PROCESS_OR_WIDEN');checkpoint('OldExactGrantDeniesNewOperationsBeforeBodyProcessing')
   stage='ExplicitNewGrant';progress();value=http(new,'HumanExplicitNewValidatedCreate','POST',base+'/trace-imports/validated',human_token,validated_body(),201,{'Idempotency-Key':uuid.uuid4().hex});newid=value['record']['id'];review=http(new,'HumanExplicitProjectionReview','POST',base+'/trace-imports/'+newid+'/projection/review',human_token,{'acknowledge':'SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly'},headers={'If-Match':'"1"'});need(review['record']['state']=='Reviewed'and review['projectionReview']['state']=='Reviewed','BOTH_REVIEWS_REQUIRED');fresh,fresh_path=issue(new,'Owned explicitly new projection singleton',['traceImports.projection'],['read']);need(http(new,'FreshExplicitSingletonRead','GET',base+'/trace-imports/'+newid+'/projection',fresh_path.read_text())['record']['id']==newid,'FRESH_SINGLETON_READ_REQUIRED');http(new,'OldTokenStillDeniedExistingProjection','GET',base+'/trace-imports/'+newid+'/projection',token,expected=403,code='ACCESS_DENIED');http(new,'FreshSingletonExplicitRevoke','POST',base+'/credentials/'+fresh['id']+'/revoke',human_token,{});revoked.add(fresh['id']);checkpoint('OnlyExplicitNewManualGrantReadsNewProjection')
   stage='ProviderManagementCurrentOwnerDisable';progress();identity.module.http(cls.realm+'/users/'+human['id'],'PUT',{'enabled':False},identity.module.admin_token());http(new,'ProviderDisabledOldOwnerCurrentDenied','GET',base+'/trace-imports',token,expected=403,code='DISPATCH_REVOKED');need(db.sql('SELECT count(*)FROM evlab.developer_credentials WHERE id IN('+','.join(quoted(i)for i in issued)+')AND revoked_at IS NULL')=='0','ALL_OWNER_CREDENTIALS_REVOKED_REQUIRED');revoked.update(issued);identity.module.http(cls.realm+'/users/'+human['id'],'PUT',{'enabled':True},identity.module.admin_token());http(new,'RestoredOwnerOldCredentialNotRevived','GET',base+'/trace-imports',token,expected=401,code='UNAUTHENTICATED');checkpoint('ActualProviderManagementDisableDurablyRevokesWithoutRevival');stage='Complete';progress()
  except BaseException as error:
   failure={'class':type(error).__name__,'code':str(error)if type(error)is RuntimeError and re.fullmatch('[A-Z0-9_]{1,100}',str(error))else'OWNED_PREUPGRADE_COMPAT_FAILED'}
  finally:
   signal.alarm(0);signal.signal(signal.SIGALRM,old_alarm)
   if base and human_token:
    active=new if new and new.process and new.process.poll()is None else old
    for identifier in issued:
     if identifier not in revoked and active and active.process and active.process.poll()is None:
      try:
       status,_=active.call('POST',base+'/credentials/'+identifier+'/revoke',human_token,{});need(status==200,'CLEANUP_CREDENTIAL_REVOCATION_REQUIRED');revoked.add(identifier)
      except BaseException as error:cleanup['credentialRevocation']={'failed':type(error).__name__}
   for name,obj in [('newApi',new),('oldApi',old),('identity',identity),('database',db)]:
    if obj:
     try:
      if name=='database'and db.started:
       db.guard();v=subprocess.run([db.tool('pg_ctl'),'-D',str(db.data),'status'],capture_output=True,timeout=10)
       if v.returncode==0:db.db.verify_cluster();v=subprocess.run([db.tool('pg_ctl'),'-D',str(db.data),'-m','fast','-w','stop'],capture_output=True,timeout=30);need(v.returncode==0,'OWN_PG_STOP_FAILED')
       v=subprocess.run([db.tool('pg_ctl'),'-D',str(db.data),'status'],capture_output=True,timeout=10);need(v.returncode==3 and not(db.data/'postmaster.pid').exists(),'OWN_PG_STATUS3_BEFORE_DELETE_REQUIRED');cleanup['pgStatusBeforeDelete']=3
      cleanup[name]=obj.close()
     except BaseException as error:cleanup[name]={'failed':type(error).__name__}
   independent={'portsAbsent':True,'groupsGone':True,'identityLabelCounts':{},'databaseDataAbsent':db is None or not db.data.exists(),'socketAbsent':db is None or not db.socket.exists()}
   for port in set(([]if db is None else[db.port])+([]if identity is None else[identity.port,identity.mail])+([]if old is None else[old.port])+([]if new is None else[new.port])):
    with socket.socket()as s:s.settimeout(.3);independent['portsAbsent']&=s.connect_ex(('127.0.0.1',port))!=0
   for api in [old,new]:
    if api and api.process:
     try:os.killpg(api.process.pid,0);independent['groupsGone']=False
     except ProcessLookupError:pass
     except PermissionError:independent['groupsGone']=False
   if identity:
    for kind,args in [('containers',['ps','-aq']),('volumes',['volume','ls','-q']),('networks',['network','ls','-q'])]:
     try:
      v=subprocess.run([docker,*args,'--filter','label=com.docker.compose.project='+identity.project],env=env,capture_output=True,text=True,timeout=15);independent['identityLabelCounts'][kind]=len(v.stdout.splitlines())if v.returncode==0 else-1
     except BaseException:independent['identityLabelCounts'][kind]=-1
   clean=all('failed'not in v for v in cleanup.values()if type(v)is dict)and all(independent[k]for k in ['portsAbsent','groupsGone','databaseDataAbsent','socketAbsent'])and all(v==0 for v in independent['identityLabelCounts'].values());removed=[]
   if clean:
    for path in private_files:
     need(path.is_file()and not path.is_symlink()and path.stat().st_uid==os.getuid()and stat.S_IMODE(path.stat().st_mode)==0o600,'OWN_PRIVATE0600_REQUIRED');path.unlink();removed.append(path.name)
    cfg=out/'endpoint-docker-config'
    if cfg.exists():(cfg/'config.json').unlink();cfg.rmdir()
   os.environ.clear();os.environ.update(oldenv);unchanged=all(sha(ROOT/p)==h for p,h in pins.items());normal=all(sha(ROOT/p)==h for p,h in protected.items());tools=all(sha(row['path'])==row['sha256']for section in ['externalTools','pgTools']for row in a[section].values());passed=failure is None and clean and unchanged and normal and tools and len(cases)==10 and stage=='Complete'and set(issued)==revoked
   report={'format':'actual-preupgrade-trace-credential-continuity@1','passed':passed,'stage':stage,'failure':failure,'seconds':round(time.monotonic()-started,3),'cases':cases,'httpObservations':observations,'issuedCount':len(issued),'revokedCount':len(revoked),'oldArtifact':a['oldArtifact'],'newArtifact':a['newArtifact'],'sourcePins':pins,'sourceInputsUnchanged':unchanged,'protected164Unchanged':normal,'toolsUnchanged':tools,'cleanup':cleanup,'independentCleanup':independent,'privateInputsRemoved':removed,'privateInputsAbsent':all(not p.exists()for p in private_files),'scope':['ActualOld113CredentialBirth','SameOwnedIssuerDatabaseAPIEndpoint','Actual51To52Migration','SameToken117CurrentChecks','ProviderManagementFixtureOwnerDisable'],'notRun':['95To117Upgrade','ProductSelfDisableUI','NativeDeviceActions','OSWideEgress','AllConsentOrClientPlatforms','NormalRuntimeReplacement']};save('report.json',report);print('Owned compatibility receipt: '+str((out/'report.json').relative_to(ROOT)))
  self.assertTrue(passed,'OWNED_PREUPGRADE_CREDENTIAL_CONTINUITY_FAILED')
if __name__=='__main__':
 if sys.argv[1:]==['--preflight']:preflight()
 else:unittest.main(verbosity=2)
