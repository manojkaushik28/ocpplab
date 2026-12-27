"""Actual local Keycloak, native API/CLI and disposable OS-store qualification."""
import base64,hashlib,http.client,json,os,select,secrets,socket,subprocess,sys,time,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from datetime import datetime,timezone
from urllib.parse import urlsplit,parse_qs
import identity_integration as identity_support
identity_setup,local_db,ROOT=identity_support.identity_setup,identity_support.local_db,identity_support.ROOT
sys.path.insert(0,str(ROOT/'scripts'))
from owned_keychain import OwnedKeychain

class DeveloperAuthorization(unittest.TestCase):
 for name in ['api','fixture','login','otp']:locals()[name]=identity_support.IdentityTests.__dict__[name]
 @classmethod
 def setUpClass(cls):
  cls.admin=identity_setup.admin_token();cls.users=[];cls.realm='/admin/realms/'+identity_setup.REALM;cls.issuer=identity_setup.BASE+'/realms/'+identity_setup.REALM;local_db.migrate('ev_charging_lab_test')
  with socket.socket() as sock:sock.bind(('127.0.0.1',0));cls.port=sock.getsockname()[1]
  cls.origin=f'http://127.0.0.1:{cls.port}';cls.start()
 @classmethod
 def start(cls):
  env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='keycloak',LAB_DB_NAME='ev_charging_lab_test',LAB_API_PORT=str(cls.port),LAB_PREVIEW_ORIGIN=getattr(cls,'preview_origin',cls.origin),LAB_RUNNER='off',LAB_SCHEDULER='off',LAB_RETENTION='off',LAB_ASSISTANT_RUNNER='off',LAB_ENQUIRY_CONFIG=str(ROOT/'.local/dev037/no-enquiry-config.json'))
  cls.process=subprocess.Popen([str(ROOT/'.local/native/control-api')],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  for _ in range(100):
   try:
    if cls.api('GET','/health/ready')[1]['ready']:return
   except OSError:pass
   if cls.process.poll() is not None:raise RuntimeError('Owned developer API exited.')
   time.sleep(.05)
  raise RuntimeError('Owned developer API readiness failed.')
 @classmethod
 def tearDownClass(cls):
  cls.process.terminate();cls.process.wait(timeout=5)
  for user in cls.users:identity_setup.http(cls.realm+'/users/'+user,'DELETE',token=identity_setup.admin_token())
 def setUp(self):
  self.user=self.fixture();self.weak=self.login(self.user)['access_token'];self.strong=self.login(self.user,'2')['access_token']
  self.org=self.checked('POST','/v1/organizations',self.strong,{'organizationName':'Owned developer authorization','workspaceName':'CLI consent fixture','entityType':'company','country':'IN'},201,str(uuid.uuid4()));self.workspace=self.org['workspaceId'];self.base=f'/v1/workspaces/{self.workspace}/environments/local'
 def checked(self,method,path,token=None,value=None,status=200,key=None):
  actual,body=self.api(method,path,token,value,key);self.assertEqual(actual,status,'Unexpected status from owned developer fixture');return body
 def pending(self,**changes):
  verifier=secrets.token_hex(32);form={'clientId':'evlab-native-cli','name':'Owned CLI consent','workspaceId':self.workspace,'environmentId':'local','scopes':['read'],'expiresAt':datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat(),'redirectUri':'http://127.0.0.1:49129/evlab/oauth/callback','state':secrets.token_hex(32),'codeChallenge':base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('='),'codeChallengeMethod':'S256',**changes}
  created=self.checked('POST','/api/developer/requests',value=form,status=201);return created,form,verifier
 def approve(self,pending):
  result=self.checked('POST','/api/developer/requests/'+pending['authorizationId'],self.strong,{'decision':'approve'});return parse_qs(urlsplit(result['redirectUri']).query)['code'][0]
 def exchange(self,pending,form,verifier,code,**changes):return {'grantType':'authorization_code','clientId':'evlab-native-cli','authorizationId':pending['authorizationId'],'code':code,'codeVerifier':verifier,'redirectUri':form['redirectUri'],**changes}
 def count(self):return int(local_db.sql("SELECT count(*) FROM evlab.developer_credentials WHERE workspace_id='"+self.workspace+"';",'ev_charging_lab_test'))
 def tearDown(self):
  local_db.sql("UPDATE evlab.developer_authorizations SET expires_at=least(expires_at,clock_timestamp()) WHERE workspace_id='"+self.workspace+"';",'ev_charging_lab_test')
 def test_01_anonymous_validation_and_non_enumerating_scope(self):
  pending,form,_=self.pending()
  bad=[{'clientId':'other-client'},{'codeChallengeMethod':'plain'},{'codeChallenge':'short'},{'scopes':['read','read']},{'scopes':['admin']},{'expiresAt':'2020-01-01T00:00:00Z'},{'unknown':'field'}]
  bad += [{'redirectUri':v} for v in ['http://localhost:49129/evlab/oauth/callback','https://127.0.0.1:49129/evlab/oauth/callback','http://127.0.0.1:80/evlab/oauth/callback','http://127.0.0.1:49129/elsewhere','http://127.0.0.1:49129/evlab/oauth/callback?x=1','http://example.test:49129/evlab/oauth/callback']]
  for change in bad:self.checked('POST','/api/developer/requests',value={**form,**change},status=400)
  self.checked('GET','/api/developer/requests/'+pending['authorizationId'],status=401)
  foreign,_,_=self.pending(workspaceId='unavailable-owned-scope');self.checked('GET','/api/developer/requests/'+foreign['authorizationId'],self.strong,status=404);self.assertEqual(self.count(),0)
 def test_02_mfa_review_single_use_and_server_scope(self):
  pending,form,verifier=self.pending();path='/api/developer/requests/'+pending['authorizationId']
  self.checked('POST',path,self.weak,{'decision':'approve'},403)
  detail=self.checked('GET',path,self.strong);self.assertEqual(detail['status'],'Pending');self.assertEqual(detail['scopes'],['read'])
  code=self.approve(pending);exchange=self.exchange(pending,form,verifier,code)
  grant=self.checked('POST','/api/developer/token',value=exchange);self.assertEqual(grant['allowedOperations'],detail['operations']);self.assertTrue(grant['showOnce']);self.assertEqual(self.count(),1)
  self.checked('GET',self.base,grant['token']);self.checked('POST',self.base+'/stations',grant['token'],{'identity':'DENIED','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},403,str(uuid.uuid4()))
  self.checked('POST','/api/developer/token',value=exchange,status=409);self.checked('GET','/api/developer/requests/'+pending['authorizationId'],grant['token'],status=404)
  entry=self.checked('GET',self.base+'/credentials',self.strong)['items'][0];self.assertEqual(entry['connectedApp'],'evlab-native-cli');self.assertNotIn('token',entry)
  dump=local_db.sql("SELECT to_jsonb(a)::text FROM evlab.developer_authorizations a WHERE id='"+pending['authorizationId']+"';",'ev_charging_lab_test')
  for value in [verifier,code,grant['token']]:self.assertNotIn(value,dump,'Sensitive proof was persisted')
 def test_03_changed_proofs_and_concurrent_exchange(self):
  pending,form,verifier=self.pending();code=self.approve(pending);valid=self.exchange(pending,form,verifier,code)
  for change in [{'code':'b'*64},{'codeVerifier':'c'*64},{'redirectUri':'http://127.0.0.1:49130/evlab/oauth/callback'}]:self.checked('POST','/api/developer/token',value={**valid,**change},status=401)
  self.assertEqual(self.count(),0)
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:self.api('POST','/api/developer/token',value=valid)[0],range(2)))
  self.assertEqual(sorted(results),[200,409]);self.assertEqual(self.count(),1)
 def test_04_deny_expiry_and_approver_logout(self):
  pending,form,verifier=self.pending();result=self.checked('POST','/api/developer/requests/'+pending['authorizationId'],self.strong,{'decision':'deny'});self.assertEqual(parse_qs(urlsplit(result['redirectUri']).query)['error'],['access_denied']);self.assertEqual(self.count(),0)
  pending,form,verifier=self.pending();code=self.approve(pending);local_db.sql("UPDATE evlab.developer_authorizations SET expires_at=clock_timestamp()-INTERVAL '1 second' WHERE id='"+pending['authorizationId']+"';",'ev_charging_lab_test');self.checked('POST','/api/developer/token',value=self.exchange(pending,form,verifier,code),status=410)
  pending,form,verifier=self.pending();code=self.approve(pending);self.checked('POST','/api/auth/logout',self.strong,{})
  self.checked('POST','/api/developer/token',value=self.exchange(pending,form,verifier,code),status=403);self.assertEqual(self.count(),0)
 def test_05_current_role_and_export_authority_rechecked(self):
  pending,form,verifier=self.pending(scopes=['write']);code=self.approve(pending)
  local_db.sql("UPDATE evlab.members SET role='Viewer' WHERE workspace_id='"+self.workspace+"';",'ev_charging_lab_test')
  self.checked('POST','/api/developer/token',value=self.exchange(pending,form,verifier,code),status=403);self.assertEqual(self.count(),0)
  pending,_,_=self.pending(scopes=['export']);local_db.sql("UPDATE evlab.export_grants SET active=false WHERE workspace_id='"+self.workspace+"';",'ev_charging_lab_test');self.checked('POST','/api/developer/requests/'+pending['authorizationId'],self.strong,{'decision':'approve'},403)
 def test_06_restart_invalidates_pending_session_authority(self):
  pending,form,verifier=self.pending();code=self.approve(pending);self.__class__.process.terminate();self.__class__.process.wait(timeout=5);self.__class__.start()
  self.checked('POST','/api/developer/token',value=self.exchange(pending,form,verifier,code),status=403);self.assertEqual(self.count(),0)
 def test_07_connected_self_logout_cannot_revoke_manual_grants(self):
  pending,form,verifier=self.pending();grant=self.checked('POST','/api/developer/token',value=self.exchange(pending,form,verifier,self.approve(pending)))
  manual=self.checked('POST',self.base+'/credentials',self.strong,{'name':'Unrelated manual service','scopes':['read'],'expiresAt':form['expiresAt']},201)
  self.checked('POST','/api/developer/logout',manual['token'],{},404);self.checked('GET',self.base,manual['token'])
  self.checked('POST','/api/developer/logout',grant['token'],{});self.checked('GET',self.base,grant['token'],status=401);self.checked('GET',self.base,manual['token'])
 def cli_env(self,keychain,token=None):
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_KEYCHAIN_PATH']=str(keychain)
  if token is not None:env['EVLAB_TOKEN']=token
  return env
 def command(self,*args):return [str(ROOT/'.local/native/lab'),*args,'--port',str(self.port),'--workspace',self.workspace,'--environment','local']
 def start_cli_login(self,store,timeout='20'):
  process=subprocess.Popen(self.command('auth','login','--scopes','read','--expires-at',datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat(),'--no-open','--timeout',timeout),cwd=ROOT,env=self.cli_env(store.path),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  self.addCleanup(self.stop_cli,process)
  until=time.monotonic()+12
  while time.monotonic()<until:
   if select.select([process.stdout],[],[],.1)[0]:
    line=process.stdout.readline()
    if not line:break
    value=json.loads(line)
    if value.get('status')=='awaiting-browser':return process,value
   if process.poll() is not None:break
  self.fail('Native CLI did not reach its bounded callback wait; inspect owned fixture.')
 @staticmethod
 def stop_cli(process):
  if process.poll() is None:process.terminate()
  try:process.wait(timeout=5)
  except subprocess.TimeoutExpired:process.kill();process.wait(timeout=3)
 def callback(self,url):
  value=urlsplit(url);connection=http.client.HTTPConnection(value.hostname,value.port,timeout=3);connection.request('GET',value.path+'?'+value.query);response=connection.getresponse();response.read();connection.close();return response.status
 def test_08_native_cli_login_status_ci_precedence_and_logout(self):
  store=OwnedKeychain();self.addCleanup(store.close);process,pending=self.start_cli_login(store)
  detail=self.checked('GET','/api/developer/requests/'+pending['authorizationId'],self.strong);approved=self.checked('POST','/api/developer/requests/'+pending['authorizationId'],self.strong,{'decision':'approve'})
  wrong=approved['redirectUri'].replace('state=','state=bad');self.assertEqual(self.callback(wrong),400);self.assertIsNone(process.poll());self.assertEqual(self.callback(approved['redirectUri']),200)
  stdout,stderr=process.communicate(timeout=12);self.assertEqual(process.returncode,0,'Native login failed after callback');self.assertNotIn('evlab_',stdout+stderr);result=json.loads(stdout.strip().splitlines()[-1]);self.assertTrue(result['authenticated']);self.assertEqual(result['credentialSource'],'os-keyring')
  status=subprocess.run(self.command('auth','status'),cwd=ROOT,env=self.cli_env(store.path),capture_output=True,text=True,timeout=10);self.assertEqual(status.returncode,0);self.assertEqual(json.loads(status.stdout)['credentialSource'],'os-keyring');self.assertNotIn('evlab_',status.stdout+status.stderr)
  manual=self.checked('POST',self.base+'/credentials',self.strong,{'name':'CI precedence','scopes':['read'],'expiresAt':detail['credentialExpiresAt']},201)
  ci=subprocess.run(self.command('auth','status'),cwd=ROOT,env=self.cli_env(store.root/'missing.keychain-db',manual['token']),capture_output=True,text=True,timeout=10);self.assertEqual(ci.returncode,0);self.assertEqual(json.loads(ci.stdout)['credentialSource'],'environment');self.assertNotIn(manual['token'],ci.stdout+ci.stderr)
  empty=subprocess.run(self.command('auth','status'),cwd=ROOT,env=self.cli_env(store.path,''),capture_output=True,text=True,timeout=10);self.assertEqual(empty.returncode,2)
  refused_logout=subprocess.run(self.command('auth','logout'),cwd=ROOT,env=self.cli_env(store.path,manual['token']),capture_output=True,text=True,timeout=10);self.assertEqual(refused_logout.returncode,2)
  retained=subprocess.run(self.command('auth','status'),cwd=ROOT,env=self.cli_env(store.path),capture_output=True,text=True,timeout=10);self.assertEqual(retained.returncode,0);self.assertEqual(json.loads(retained.stdout)['credentialSource'],'os-keyring')
  logout=subprocess.run(self.command('auth','logout'),cwd=ROOT,env=self.cli_env(store.path),capture_output=True,text=True,timeout=10);self.assertEqual(logout.returncode,0);self.assertEqual(json.loads(logout.stdout)['serverRevocation'],'confirmed');self.checked('GET',self.base,manual['token'])
 def test_09_native_deny_and_timeout_release_the_callback(self):
  store=OwnedKeychain();self.addCleanup(store.close);process,pending=self.start_cli_login(store)
  detail=self.checked('GET','/api/developer/requests/'+pending['authorizationId'],self.strong);denied=self.checked('POST','/api/developer/requests/'+pending['authorizationId'],self.strong,{'decision':'deny'});self.assertEqual(self.callback(denied['redirectUri']),200)
  stdout,stderr=process.communicate(timeout=5);self.assertEqual(process.returncode,2);self.assertIn('ACCESS_DENIED',stderr);self.assertEqual(self.count(),0)
  process,pending=self.start_cli_login(store,'1');detail=self.checked('GET','/api/developer/requests/'+pending['authorizationId'],self.strong);stdout,stderr=process.communicate(timeout=5);self.assertEqual(process.returncode,2);self.assertIn('LOGIN_TIMEOUT',stderr);port=urlsplit(detail['redirectUri']).port
  with socket.socket() as probe:self.assertNotEqual(probe.connect_ex(('127.0.0.1',port)),0)
 def test_10_store_failure_revokes_only_new_connection(self):
  store=OwnedKeychain();self.addCleanup(store.close);process,pending=self.start_cli_login(store)
  approved=self.checked('POST','/api/developer/requests/'+pending['authorizationId'],self.strong,{'decision':'approve'});store.close();self.assertEqual(self.callback(approved['redirectUri']),200)
  stdout,stderr=process.communicate(timeout=12);self.assertEqual(process.returncode,2);self.assertIn('KEYRING_STORE_FAILED',stderr);self.assertNotIn('evlab_',stdout+stderr)
  rows=self.checked('GET',self.base+'/credentials',self.strong)['items'];self.assertEqual(len(rows),1);self.assertIsNotNone(rows[0]['revokedAt'])
 def test_11_pending_request_ceiling_is_serialized_and_metadata_expires(self):
  pending,form,_=self.pending();live=int(local_db.sql('SELECT count(*) FROM evlab.developer_authorizations WHERE expires_at>clock_timestamp();','ev_charging_lab_test'));created=[]
  try:
   for _ in range(64-live):created.append(self.checked('POST','/api/developer/requests',value=form,status=201)['authorizationId'])
   self.checked('POST','/api/developer/requests',value=form,status=429);self.assertEqual(self.count(),0)
   local_db.sql("UPDATE evlab.developer_authorizations SET expires_at=clock_timestamp()-INTERVAL '1 second' WHERE id='"+pending['authorizationId']+"';",'ev_charging_lab_test')
   self.checked('POST','/api/developer/requests',value=form,status=201)
   self.assertEqual(local_db.sql("SELECT count(*) FROM evlab.developer_authorizations WHERE id='"+pending['authorizationId']+"';",'ev_charging_lab_test'),'0')
  finally:
   if created:local_db.sql('DELETE FROM evlab.developer_authorizations WHERE id IN ('+','.join("'"+v+"'" for v in created)+');','ev_charging_lab_test')
 def test_12_malformed_os_entry_has_no_plaintext_or_fixture_fallback(self):
  store=OwnedKeychain();self.addCleanup(store.close)
  account=hashlib.sha256(json.dumps([self.origin,self.workspace,'local'],separators=(',',':')).encode()).hexdigest();sentinel='owned-invalid-entry'
  written=store.security(['-i'],'add-generic-password -a "'+account+'" -s "org.evcharginglab.native-cli.v1" -w "'+sentinel+'" "'+str(store.path)+'"\n');self.assertEqual(written.returncode,0)
  result=subprocess.run(self.command('auth','status'),cwd=ROOT,env=self.cli_env(store.path),capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,2);self.assertIn('KEYRING_INVALID',result.stderr);self.assertNotIn(sentinel,result.stdout+result.stderr);self.assertEqual(self.count(),0)

if __name__=='__main__':unittest.main(verbosity=2)
