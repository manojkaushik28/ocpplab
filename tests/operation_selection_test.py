"""Controlled tests against current project source. Explicit DB/auth/HTTP/keyring/DOM
ports are mocked: no native, PostgreSQL, realOIDC, OS keychain or browser claim.
All generated inputs/bundles live in an owned temporary directory and are removed.
"""
from pathlib import Path
import hashlib,json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
SOURCE_FILES=[
 "packages/contracts/operation_selection.ts","packages/contracts/catalog.ts","packages/contracts/local.ts",
 "apps/api/credentials.ts","apps/api/developer_authorization.ts","apps/cli/developer_login.ts",
 "apps/cli/main.ts","apps/console/developers.ts","apps/console/developer_consent.ts",
 "apps/console/operation_selection_ui.ts","package-lock.json","tests/operation_selection_test.py"
]

class OperationSelectionTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  parent=ROOT/'.local/qualification';parent.mkdir(parents=True,exist_ok=True)
  cls.temporary=tempfile.TemporaryDirectory(prefix='dev036-policy-',dir=parent)
  cls.addClassCleanup(cls.temporary.cleanup);cls.work=Path(cls.temporary.name);cls.work.chmod(0o700)
  cls.sourcePins={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in SOURCE_FILES}
  modules={'policy':'packages/contracts/operation_selection','catalog':'packages/contracts/catalog','local':'packages/contracts/local','credentials':'apps/api/credentials','oauth':'apps/api/developer_authorization','login':'apps/cli/developer_login','ui':'apps/console/developers','uiPolicy':'apps/console/operation_selection_ui'}
  (cls.work/'entry.ts').write_text(''.join('export * as '+name+' from '+json.dumps(str(ROOT/path))+';\n' for name,path in modules.items()))
  (cls.work/'ports.ts').write_text(r'''
export async function withDatabase(fn:any){return fn((globalThis as any).__S.client)}
export async function verifyScope(client:any,principal:string,w:string,e:string,acr?:string,authority?:string){const s=(globalThis as any).__S;s.verifyCalls++;if(s.expireAtVerify===s.verifyCalls)s.now+=s.clockAdvanceMs;return {principal,workspaceId:w,environmentId:e,acr,authority,role:s.role};}
export async function checkAuthority(...args:any[]){const s=(globalThis as any).__S;s.authorityCalls++;if(s.failAuthority===s.authorityCalls)throw new s.ControlError(403,'ACCESS_DENIED','Current authority unavailable.');}
export async function assertServiceOwner(...args:any[]){}
export const api='/v1/workspaces/owned/environments/local';
export function escapeHtml(value:any){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'} as any)[c])}
export async function auth(){return {mode:'keycloak'}}
export async function secureAdministrator(){}
export async function authRequest(path:string){const s=(globalThis as any).__S;if(path==='/api/auth/session')return {acr:'2'};if(path==='/v1/catalog')return {revision:'local-v1.28',operations:s.uiCatalog};if(path===api)return {role:s.role,canExport:s.exportAllowed};if(path===api+'/credentials')return {items:[],operationSelection:{...s.feature,requiresHumanMfa:true,eligibleScopes:['read',...(s.role==='Viewer'?[]:['write']),...(s.exportAllowed?['export']:[])]}};throw Error('Unexpected UI port');}
export function keyringAccount(context:any){return 'owned-fixture-context'}
export function osKeyring(context:any){const s=(globalThis as any).__S;return {read:async()=>{s.keyringReads++;return null},write:async(value:any)=>{s.keyringWrites++;s.stored=value},remove:async()=>{s.keyringRemoves++}}}
export async function privateProcess(...args:any[]){throw Error('Unexpected browser launch')}
export function createServer(handler:any){const s=(globalThis as any).__S;s.callbackCreates++;const server={handler,on(){return server},listen(port:number,host:string,done:any){s.callbackPort=port||55555;s.callbackServer=server;done()},address(){return {port:s.callbackPort}},close(){s.callbackCloses++}};return server;}
export function request(options:any,callback:any){const s=(globalThis as any).__S;s.httpCalls++;const req:any={on(){return req},setTimeout(){return req},destroy(){},end(payload?:string){const body=payload?JSON.parse(payload):null;let value:any;
 if(options.path==='/api/auth/config')value={mode:'keycloak',...(s.oldServer?{}:{developerAuthorization:s.feature})};
 else if(options.path==='/api/developer/requests'){s.pendingBodies.push(body);value={authorizationId:'11111111-1111-4111-8111-111111111111',authorizationUrl:'http://127.0.0.1:55554/developer/authorize?request=11111111-1111-4111-8111-111111111111',expiresAt:new Date(Date.now()+300000).toISOString()};setTimeout(()=>{const response:any={setHeader(){},end(){s.callbackReplies++}};s.callbackServer.handler({method:'GET',headers:{host:'127.0.0.1:'+s.callbackPort},socket:{remoteAddress:'127.0.0.1'},url:'/evlab/oauth/callback?code='+('a'.repeat(64))+'&state='+body.state},response)},10);}
 else if(options.path==='/api/developer/token')value={id:'synthetic-grant',principal:'human',token:'synthetic-private-token',expiresAt:new Date(Date.now()+3600000).toISOString(),allowedOperations:s.replyOps??s.pendingBodies.at(-1).operations??s.defaultRead};
 else if(options.path==='/api/developer/logout'){s.logoutCalls++;value={revoked:true};}
 else throw Error('Unexpected HTTP mock port');
 const handlers:any={};const res:any={statusCode:200,on(name:string,fn:any){handlers[name]=fn}};queueMicrotask(()=>{callback(res);handlers.data?.(Buffer.from(JSON.stringify(value)));handlers.end?.()});}};return req;}
''')
  build=cls.work/'build.cjs';build.write_text(r'''
const esbuild=require('esbuild'),path=require('node:path'),fs=require('node:fs');
const root=process.argv[2],ports=path.join(__dirname,'ports.ts');
esbuild.build({entryPoints:[path.join(__dirname,'entry.ts')],bundle:true,platform:'node',format:'cjs',outfile:path.join(__dirname,'candidate.cjs'),metafile:true,plugins:[{name:'explicit-isolated-mock-ports',setup(b){b.onResolve({filter:/^(\.\/store|\.\/auth|\.\/auth\.js|\.\/context\.js|\.\/keyring|\.\/private_process|\.\.\/website\/src\/bridge\.js|node:http)$/},a=>({path:ports}))}}]}).then(r=>{fs.writeFileSync(path.join(__dirname,'metafile.json'),JSON.stringify(r.metafile,null,2));return esbuild.build({entryPoints:[path.join(root,'apps/cli/main.ts')],bundle:true,platform:'node',format:'cjs',outfile:path.join(__dirname,'cli-help.cjs')})}).catch(e=>{console.error(e.message);process.exit(1)});
''')
  done=subprocess.run(['node',str(build),str(ROOT)],cwd=ROOT,capture_output=True,text=True,timeout=30)
  if done.returncode:raise RuntimeError(done.stderr)
  cls.driver=cls.work/'driver.cjs';cls.driver.write_text(r'''
const m=require(process.argv[2]),fs=require('node:fs'),crypto=require('node:crypto');
const realNow=Date.now.bind(Date);const clone=v=>JSON.parse(JSON.stringify(v)),all=m.catalog.OPERATIONS.slice();globalThis.location={origin:'http://127.0.0.1:55554'};
function install(item){const s={now:realNow(),expireAtVerify:item.expireAtVerify,expireAtAudit:item.expireAtAudit,expireOnConnection:item.expireOnConnection,clockAdvanceMs:item.clockAdvanceMs??300001,requestLife:item.requestLife??300000,ControlError:m.local.ControlError,role:item.role??'Operator',exportAllowed:item.exportAllowed??true,failAuthority:item.failAuthority??0,verifyCalls:0,authorityCalls:0,begins:0,commits:0,rollbacks:0,grants:[],requests:[],audits:[],connections:[],httpCalls:0,keyringReads:0,keyringWrites:0,keyringRemoves:0,callbackCreates:0,callbackCloses:0,callbackReplies:0,pendingBodies:[],logoutCalls:0,feature:m.policy.operationSelectionFeature(),oldServer:item.oldServer??false,replyOps:item.replyOps,defaultRead:all.filter(o=>o.capability==='read').map(o=>o.id),uiCatalog:all.map(o=>({id:o.id,title:o.title,capability:o.capability}))};let saved;
 s.client={query:async(sql,args=[])=>{if(sql==='BEGIN'){s.begins++;saved=clone({grants:s.grants,requests:s.requests,audits:s.audits,connections:s.connections});return {rows:[]}}if(sql==='COMMIT'){s.commits++;return {rows:[]}}if(sql==='ROLLBACK'){s.rollbacks++;Object.assign(s,saved);return {rows:[]}}
 if(sql.includes('FROM evlab.export_grants'))return {rows:s.exportAllowed?[{}]:[]};
 if(sql.startsWith('INSERT INTO evlab.developer_credentials')){const row={id:args[0],workspaceId:args[1],environmentId:args[2],principal:args[3],name:args[4],tokenHint:args[6],scopes:JSON.parse(args[7]),roleCeiling:args[8],expiresAt:args[9],allowedOperations:JSON.parse(args[10]),generation:1};s.grants.push(row);return {rows:[clone(row)]};}
 if(sql.startsWith('UPDATE evlab.developer_credentials')){let row=s.grants.find(r=>r.id===args[0]);if(!row)return {rows:[]};if(sql.includes('SET revoked_at='))row.revokedAt=new Date().toISOString();else row.generation++;return {rows:[clone(row)]};}
 if(sql.startsWith('INSERT INTO evlab.audit')){s.audits.push({action:args[3],resourceId:args[4]});if(s.expireAtAudit===s.audits.length)s.now+=s.clockAdvanceMs;return {rows:[]};}
 if(sql.includes('pg_advisory_xact_lock')||sql.startsWith('DELETE FROM evlab.developer_authorizations'))return {rows:[]};
 if(sql.includes('count(*) AS n FROM evlab.developer_authorizations'))return {rows:[{n:s.requests.length}]};
 if(sql.startsWith('INSERT INTO evlab.developer_authorizations')){let row={id:args[0],client_id:args[1],workspace_id:args[2],environment_id:args[3],name:args[4],scopes:JSON.parse(args[5]),operations:JSON.parse(args[6]),credential_expires_at:args[7],redirect_uri:args[8],state_nonce:args[9],challenge:args[10],status:'Pending',live:true,expires_at:new Date(Date.now()+s.requestLife).toISOString(),expiresAt:new Date(Date.now()+s.requestLife).toISOString()};s.requests.push(row);return {rows:[{expiresAt:row.expiresAt}]};}
 if(sql.startsWith('SELECT *,expires_at'))return {rows:s.requests.filter(r=>r.id===args[0]).map(clone)};
 if(sql.startsWith('SELECT w.name'))return {rows:[{workspace:'Owned',environment:'Local'}]};
 if(sql.startsWith('UPDATE evlab.developer_authorizations SET status=$2')){Object.assign(s.requests.find(r=>r.id===args[0]),{status:args[1],principal:args[2],authority:args[3],code_hash:args[4]});return {rows:[]};}
 if(sql.startsWith('INSERT INTO evlab.developer_connections')){s.connections.push(args[0]);if(s.expireOnConnection)s.now+=s.clockAdvanceMs;return {rows:[]};}
 if(sql.includes("SET status='Consumed'")){Object.assign(s.requests.find(r=>r.id===args[0]),{status:'Consumed',credential_id:args[1]});return {rows:[]};}
 throw Error('Unexpected mock SQL');}};globalThis.__S=s;Date.now=()=>s.now;return s;}
function safeError(e){return {ok:false,status:e.status??null,code:e.code??'UNEXPECTED',message:e.message}}
async function run(item){m.catalog.OPERATIONS.splice(0,m.catalog.OPERATIONS.length,...all);const s=install(item),scope={workspaceId:'owned',environmentId:'local',principal:'human',role:'Operator',acr:'2',authority:'session:owned'},account={...scope,name:'Owned',email:'synthetic@example.test',mfaPreferred:true};let value;
 try{
  if(item.mode==='policy')value=m.policy[item.fn](...(item.args??[]));
  if(item.mode==='utf8')value=item.values.map(v=>({candidate:m.policy.selectionBytes(v),oracle:Buffer.byteLength(v,'utf8')}));
  if(item.mode==='uiPolicy')value=m.uiPolicy[item.fn](...(item.args??[]));
  if(item.mode==='manual'){const form={name:'Owned selector',scopes:item.scopes??['read'],expiresAt:new Date(Date.now()+3600000).toISOString(),...(Object.hasOwn(item,'operations')?{operations:item.operations}:{})};value=await m.credentials.credentialChange(s.client,scope,form,'owned-request');delete value.token;}
  if(item.mode==='rotate'){s.grants.push({id:'owned-old',scopes:['read'],allowedOperations:item.operations,generation:1,expiresAt:new Date(Date.now()+3600000).toISOString()});m.catalog.OPERATIONS.push({...all[0],id:'future.read'});value=await m.credentials.credentialChange(s.client,scope,{},'owned-rotate','owned-old');delete value.token;}
  if(item.mode==='revoke'){s.grants.push({id:'owned-old',scopes:['read'],allowedOperations:item.operations,generation:1,expiresAt:new Date(Date.now()-1000).toISOString()});value=await m.credentials.credentialChange(s.client,scope,{},'owned-revoke','owned-old',true);}
  if(item.mode==='oauth'){
   const verifier='b'.repeat(64),form={clientId:'evlab-native-cli',name:'Owned',workspaceId:'owned',environmentId:'local',scopes:['read'],expiresAt:new Date(Date.now()+(item.credentialMs??3600000)).toISOString(),redirectUri:'http://127.0.0.1:55555/evlab/oauth/callback',state:'c'.repeat(64),codeChallenge:crypto.createHash('sha256').update(verifier).digest('base64url'),codeChallengeMethod:'S256',...(Object.hasOwn(item,'operations')?{operations:item.operations}:{})};
   const pending=await m.oauth.createAuthorization(form,'http://127.0.0.1:55554'),frozen=clone(s.requests[0].operations);
   if(item.grow)m.catalog.OPERATIONS.push({...all[0],id:'future.read'});
   if(item.remove){let index=m.catalog.OPERATIONS.findIndex(o=>o.id===item.remove);m.catalog.OPERATIONS.splice(index,1);}
   const inspected=await m.oauth.inspectAuthorization(account,pending.authorizationId),decision=await m.oauth.decideAuthorization(account,pending.authorizationId,{decision:'approve'},'owned-approve'),code=new URL(decision.redirectUri).searchParams.get('code'),grant=await m.oauth.exchangeAuthorization({grantType:'authorization_code',clientId:'evlab-native-cli',authorizationId:pending.authorizationId,code,codeVerifier:verifier,redirectUri:form.redirectUri},'owned-exchange');value={frozen,inspected:inspected.operations,issued:grant.allowedOperations,scopes:grant.scopes};
  }
  if(item.mode==='cli')value=await m.login.developerLogin({apiOrigin:'http://127.0.0.1:55554',workspaceId:'owned',environmentId:'local'},{scopes:item.scopes??['read'],...(Object.hasOwn(item,'operations')?{operations:item.operations}:{}),expiresAt:new Date(Date.now()+3600000).toISOString(),name:'Owned',timeoutSeconds:2,noOpen:true,onProgress:()=>{}});
  if(item.mode==='render'){if(item.injectTitle)s.uiCatalog[0].title='<img src=x onerror=alert(1)>';value=await m.ui.developerScreen();}
  return {ok:true,value,counts:counts(s),operations:s.grants.map(r=>r.allowedOperations),pendingOperations:s.requests.map(r=>r.operations),pendingHttpOperations:s.pendingBodies.map(r=>Object.hasOwn(r,'operations')?r.operations:null)};
 }catch(e){return {...safeError(e),counts:counts(s),operations:s.grants.map(r=>r.allowedOperations),pendingOperations:s.requests.map(r=>r.operations),pendingStatuses:s.requests.map(r=>r.status)}}}
function counts(s){return {begins:s.begins,commits:s.commits,rollbacks:s.rollbacks,grants:s.grants.length,pending:s.requests.length,audits:s.audits.length,connections:s.connections.length,http:s.httpCalls,keyringReads:s.keyringReads,keyringWrites:s.keyringWrites,callbackCreates:s.callbackCreates,callbackCloses:s.callbackCloses,logoutCalls:s.logoutCalls};}
(async()=>{const items=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),out=[];for(const item of items)out.push(await run(item));const text=JSON.stringify(out);if(text.includes('synthetic-private-token'))throw Error('Mock private credential echoed');process.stdout.write(text);})().catch(e=>{console.error(e.message);process.exit(1)});
''')
 @classmethod
 def tearDownClass(cls):
  for name,expected in cls.sourcePins.items():
   if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=expected:raise AssertionError('Production source changed during controlled operation-selection tests: '+name)
 def call(self,items):
  path=self.work/'input.json';path.write_text(json.dumps(items));done=subprocess.run(['node',str(self.driver),str(self.work/'candidate.cjs'),str(path)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(done.returncode,0,done.stderr);self.assertEqual(done.stderr,'');return json.loads(done.stdout)
 def one(self,**value):return self.call([value])[0]
 def test_01_default_and_canonical_exact_selection(self):
  defaults=self.one(mode='policy',fn='selectOperations',args=[None,['read']]);self.assertFalse(defaults['ok']);picked=self.one(mode='policy',fn='selectOperations',args=[['runs201.journal','models.list'],['read']]);self.assertTrue(picked['ok']);self.assertEqual(picked['value'],['models.list','runs201.journal'])
 def test_02_closed_shapes_unknown_duplicate_empty_and_scope_mismatch(self):
  cases=[None,[],['unknown.read'],['runs201.journal','runs201.journal'],[' runs201.journal'],['RUNS201.journal'],['*'],[1],['models.create'],['evlab_accidentally_pasted_private_value']]
  for r in self.call([dict(mode='policy',fn='selectOperations',args=[v,['read']]) for v in cases]):self.assertFalse(r['ok']);self.assertEqual((r['status'],r['code']),(400,'VALIDATION_FAILED'));self.assertNotIn('accidentally',r['message'])
 def test_03_stored_ceiling_keeps_original_order(self):
  r=self.one(mode='policy',fn='storedOperations',args=[['runs201.journal','models.list'],['read']]);self.assertTrue(r['ok']);self.assertEqual(r['value'],['runs201.journal','models.list'])
 def test_04_utf8_counter_matches_buffer_and_csv_is_exact(self):
  r=self.one(mode='utf8',values=['plain','é','😀','\ud800','漢字']);self.assertTrue(r['ok']);self.assertTrue(all(x['candidate']==x['oracle'] for x in r['value']));r=self.one(mode='policy',fn='operationCsv',args=[' runs201.journal , models.list ',['read']]);self.assertEqual(r['value'],['models.list','runs201.journal'])
 def test_05_manual_singleton_and_omission_default(self):
  exact=self.one(mode='manual',operations=['runs201.journal']);default=self.one(mode='manual');self.assertTrue(exact['ok']);self.assertEqual(exact['value']['allowedOperations'],['runs201.journal']);self.assertEqual(exact['value']['roleCeiling'],'Viewer');self.assertTrue(default['ok']);self.assertGreater(len(default['value']['allowedOperations']),1)
 def test_06_invalid_manual_selection_before_transaction_effects(self):
  for r in self.call([dict(mode='manual',operations=v) for v in [[],None,['unknown.read'],['models.create']]]):self.assertFalse(r['ok']);self.assertEqual(r['counts']['begins'],0);self.assertEqual(r['counts']['grants'],0);self.assertEqual(r['counts']['audits'],0)
 def test_07_current_role_export_and_final_authority_failure_rollback(self):
  cases=[dict(mode='manual',role='Viewer',scopes=['write']),dict(mode='manual',scopes=['export'],exportAllowed=False),dict(mode='manual',operations=['runs201.journal'],failAuthority=2)]
  for r in self.call(cases):self.assertFalse(r['ok']);self.assertEqual(r['status'],403);self.assertEqual(r['counts']['rollbacks'],1);self.assertEqual(r['counts']['grants'],0);self.assertEqual(r['counts']['audits'],0)
 def test_08_explicit_pending_subset_frozen_after_catalog_growth(self):
  r=self.one(mode='oauth',operations=['runs201.journal'],grow=True);self.assertTrue(r['ok'],r);self.assertEqual(r['value']['frozen'],['runs201.journal']);self.assertEqual(r['value']['frozen'],r['value']['issued']);self.assertEqual(r['value']['inspected'],r['value']['issued'])
 def test_09_omitted_pending_default_does_not_gain_future_operation(self):
  r=self.one(mode='oauth',grow=True);self.assertTrue(r['ok'],r);self.assertEqual(r['value']['frozen'],r['value']['issued']);self.assertNotIn('future.read',r['value']['issued'])
 def test_10_removed_pending_operation_refuses_without_credential(self):
  r=self.one(mode='oauth',operations=['runs201.journal'],remove='runs201.journal');self.assertFalse(r['ok']);self.assertEqual(r['code'],'CONSENT_CHANGED');self.assertEqual(r['counts']['grants'],0)
 def test_11_rotation_preserves_original_ceiling(self):
  r=self.one(mode='rotate',operations=['models.list']);self.assertTrue(r['ok']);self.assertEqual(r['value']['allowedOperations'],['models.list']);self.assertEqual(r['value']['generation'],2)
 def test_12_cli_invalid_selection_has_no_network_keyring_or_callback(self):
  for r in self.call([dict(mode='cli',operations=v) for v in [[],['unknown.read'],['models.create']]]):self.assertFalse(r['ok']);self.assertEqual(r['code'],'CLIENT_CONFIG');self.assertEqual((r['counts']['http'],r['counts']['keyringReads'],r['counts']['callbackCreates']),(0,0,0))
 def test_13_cli_old_server_explicit_refuses_and_omitted_retains_defaults(self):
  r=self.one(mode='cli',operations=['runs201.journal'],oldServer=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'OPERATION_SELECTION_UNAVAILABLE');self.assertEqual((r['counts']['keyringReads'],r['counts']['callbackCreates']),(0,0));r=self.one(mode='cli',oldServer=True);self.assertTrue(r['ok'],r);self.assertEqual(r['pendingHttpOperations'],[None])
 def test_14_cli_subset_sent_and_mismatched_issue_revoked_not_stored(self):
  r=self.one(mode='cli',operations=['runs201.journal']);self.assertTrue(r['ok'],r);self.assertEqual(r['pendingHttpOperations'],[['runs201.journal']]);self.assertEqual(r['counts']['keyringWrites'],1);r=self.one(mode='cli',operations=['runs201.journal'],replyOps=['runs201.journal','models.list']);self.assertFalse(r['ok']);self.assertEqual(r['code'],'OPERATION_SELECTION_CHANGED');self.assertEqual((r['counts']['logoutCalls'],r['counts']['keyringWrites']),(1,0))
 def test_15_ui_selection_retains_explicitness_and_scope_eligibility(self):
  catalog=[{'id':'read.one','title':'Read','capability':'read'},{'id':'write.one','title':'Write','capability':'write'}];r=self.one(mode='uiPolicy',fn='exactSelection',args=[['write.one'],['read'],['read'],catalog]);self.assertFalse(r['ok']);r=self.one(mode='uiPolicy',fn='exactSelection',args=[['read.one'],['read'],['read'],catalog]);self.assertTrue(r['ok']);self.assertEqual(r['value'],['read.one'])
 def test_16_rendered_picker_defaults_exact_and_escapes_untrusted_title(self):
  r=self.one(mode='render',role='Viewer',exportAllowed=False,injectTitle=True);self.assertTrue(r['ok'],r);html=r['value'];self.assertIn('value="exact" checked',html);self.assertIn('value="write" disabled',html);self.assertIn('value="export" disabled',html);self.assertNotIn('<img src=x onerror',html);self.assertIn('&lt;img',html);self.assertIn('runs201.journal',html)
 def test_17_consent_reviews_stored_list_and_cli_discovery_declares_flag(self):
  source=(ROOT/'apps/console/developer_consent.ts').read_text();self.assertIn('<details open>',source);self.assertIn('data.operations.map',source);done=subprocess.run(['node',str(self.work/'cli-help.cjs'),'--help'],cwd=ROOT,env={k:v for k,v in __import__('os').environ.items() if not k.startswith('EVLAB_')},capture_output=True,text=True,timeout=15);self.assertEqual(done.returncode,0,done.stderr);self.assertIn('--operations',json.loads(done.stdout)['loginOptions'])
 def test_18_pending_expiry_after_actual_mock_scope_wait_rolls_back_approval(self):
  r=self.one(mode='oauth',operations=['runs201.journal'],expireAtVerify=2);self.assertFalse(r['ok']);self.assertEqual((r['status'],r['code']),(410,'AUTHORIZATION_EXPIRED'));self.assertEqual(r['counts']['audits'],0);self.assertEqual(r['counts']['grants'],0)
 def test_19_pending_expiry_immediately_before_approval_commit_rolls_back(self):
  r=self.one(mode='oauth',operations=['runs201.journal'],expireAtAudit=1);self.assertFalse(r['ok']);self.assertEqual(r['code'],'AUTHORIZATION_EXPIRED');self.assertEqual(r['counts']['audits'],0);self.assertEqual(r['counts']['grants'],0)
 def test_20_credential_expiry_after_scope_wait_rolls_back_approval(self):
  r=self.one(mode='oauth',operations=['runs201.journal'],credentialMs=1000,expireAtVerify=2,clockAdvanceMs=1001);self.assertFalse(r['ok']);self.assertEqual((r['status'],r['code']),(400,'VALIDATION_FAILED'));self.assertEqual(r['counts']['audits'],0);self.assertEqual(r['counts']['grants'],0)
 def test_21_credential_expiry_immediately_before_approval_commit_rolls_back(self):
  r=self.one(mode='oauth',operations=['runs201.journal'],credentialMs=1000,expireAtAudit=1,clockAdvanceMs=1001);self.assertFalse(r['ok']);self.assertEqual(r['code'],'VALIDATION_FAILED');self.assertEqual(r['counts']['audits'],0);self.assertEqual(r['counts']['grants'],0)
 def test_22_pending_expiry_after_exchange_scope_wait_cannot_issue(self):
  r=self.one(mode='oauth',operations=['runs201.journal'],expireAtVerify=3);self.assertFalse(r['ok']);self.assertEqual(r['code'],'AUTHORIZATION_EXPIRED');self.assertEqual(r['counts']['grants'],0);self.assertEqual(r['counts']['connections'],0);self.assertEqual(r['counts']['audits'],1)
 def test_23_pending_expiry_after_connection_insert_rolls_back_issued_secret_and_audit(self):
  r=self.one(mode='oauth',operations=['runs201.journal'],expireOnConnection=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'AUTHORIZATION_EXPIRED');self.assertEqual(r['counts']['grants'],0);self.assertEqual(r['counts']['connections'],0);self.assertEqual(r['counts']['audits'],1)
 def test_24_inherited_rotation_crossing_expiry_rolls_back_generation_token_and_audit(self):
  r=self.one(mode='rotate',operations=['models.list'],expireAtAudit=1,clockAdvanceMs=3600001);self.assertFalse(r['ok']);self.assertEqual((r['status'],r['code']),(404,'NOT_FOUND'));self.assertEqual(r['counts']['rollbacks'],1);self.assertEqual(r['counts']['audits'],0);self.assertEqual(r['operations'],[['models.list']])
 def test_25_revoking_expired_credential_remains_allowed(self):
  r=self.one(mode='revoke',operations=['models.list']);self.assertTrue(r['ok'],r);self.assertIsNotNone(r['value']['revokedAt']);self.assertEqual(r['counts']['audits'],1)
if __name__=='__main__':unittest.main(verbosity=2)
