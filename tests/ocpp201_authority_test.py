"""Pure Node/esbuild authority/header composition fixtures; no PG/OAuth/API proof."""
from pathlib import Path
import json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Authority201Pure(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory(prefix='evlab201-authority-pure-');cls.addClassCleanup(cls.temp.cleanup);cls.folder=Path(cls.temp.name);cls.bundle=cls.folder/'authority.cjs'
  entry=cls.folder/'entry.ts';entry.write_text(f"import {{assertCurrentOperation201}} from {json.dumps(str(ROOT/'apps/api/operation_authority201.ts'))};\nimport {{requestContract}} from {json.dumps(str(ROOT/'apps/api/control_contracts.ts'))};\nimport {{OPERATIONS}} from {json.dumps(str(ROOT/'packages/contracts/catalog.ts'))};\nimport {{ControlError}} from {json.dumps(str(ROOT/'packages/contracts/local.ts'))};\nexport {{assertCurrentOperation201,requestContract,OPERATIONS,ControlError}};\n")
  build=cls.folder/'build.cjs'
  # Async plugin replaces only the external identity-service boundary. Actual
  # verifyScope, catalog selection, grant SQL construction and contracts run.
  build.write_text("const esbuild=require("+json.dumps(str(ROOT/'node_modules/esbuild/lib/main.js'))+");esbuild.build({entryPoints:["+json.dumps(str(entry))+"],outfile:"+json.dumps(str(cls.bundle))+",bundle:true,platform:'node',format:'cjs',plugins:[{name:'owned-identity-fixture',setup(b){b.onResolve({filter:/^\\.\\/auth$/},args=>({path:'owned-auth',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export async function checkAuthority(...args){return globalThis.__ownedAuth.check(...args)};export async function assertServiceOwner(...args){return globalThis.__ownedAuth.owner(...args)};',loader:'js'}))}}]}).catch(e=>{console.error(e.message);process.exitCode=1});")
  done=subprocess.run(['node',str(build)],cwd=ROOT,capture_output=True,text=True,timeout=30)
  if done.returncode:raise RuntimeError(done.stderr)
  cls.code=r'''const m=require(process.argv[1]),fs=require('node:fs'),input=JSON.parse(fs.readFileSync(0,'utf8'));
const state={clock:1000,memberActive:true,memberRole:'Operator',memberRevision:1,ownerCalls:0,humanCalls:[],queries:[],grantReads:0,
 grant:{id:'owned-key',generation:1,owner:'owned-user',workspace:'owned',environment:'local',revoked:false,expires:2000,roleCeiling:'Operator',scopes:['write'],operations:['runs201.create']},...input.state};
const currentScope={workspaceId:'owned',environmentId:'local',principal:'owned-user',role:'Administrator',acr:'2',authority:'credential:owned-key:1',...input.scope};
function active(p){const g=state.grant;return !g.revoked&&g.expires>state.clock&&p[0]===g.id&&p[1]===g.generation&&p[2]===g.owner&&p[3]===g.workspace&&p[4]===g.environment;}
const client={query:async(sql,p)=>{state.queries.push({sql,params:p});if(sql.includes('SELECT m.role,m.revision'))return {rows:state.memberActive?[{role:state.memberRole,revision:state.memberRevision}]:[]};
 if(sql.includes('SELECT role_ceiling FROM evlab.developer_credentials'))return {rows:active(p)?[{role_ceiling:state.grant.roleCeiling}]:[]};
 if(sql.includes('SELECT 1 FROM evlab.developer_credentials')){state.grantReads++;if(!sql.includes('expires_at>clock_timestamp()')||!sql.includes('FOR SHARE'))throw Error('Unreviewed grant SQL fixture');return {rows:active(p)&&state.grant.scopes.includes(p[5])&&state.grant.operations.includes(p[6])?[{'?column?':1}]:[]};}
 throw Error('Unexpected fixture query');}};
globalThis.__ownedAuth={owner:async(principal)=>{state.ownerCalls++;if(input.afterOwner)Object.assign(state,input.afterOwner);if(input.afterOwnerGrant)Object.assign(state.grant,input.afterOwnerGrant);if(input.ownerError)throw new m.ControlError(403,input.ownerError,'Owned fixture denial');},check:async(...args)=>{state.humanCalls.push(args);if(input.humanError)throw new m.ControlError(403,input.humanError,'Owned fixture denial');}};
(async()=>{try{if(input.mode==='headers'){const op=m.OPERATIONS.find(o=>o.id===(input.operation||'stations201.rebind'));m.requestContract(op,new URL('http://127.0.0.1/owned'+(input.query||'')),input.headers||{},input.rawHeaders);console.log(JSON.stringify({ok:true}));}else{await m.assertCurrentOperation201(client,currentScope,input.operation||'runs201.create');console.log(JSON.stringify({ok:true,state}));}}catch(e){console.log(JSON.stringify({ok:false,code:e.code||'UNEXPECTED',status:e.status||0,message:e.message,state}));}})().catch(e=>{console.error(e.stack);process.exitCode=1});'''
 def invoke(self,**value):
  done=subprocess.run(['node','-e',self.code,str(self.bundle)],input=json.dumps(value),cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(done.returncode,0,done.stderr);return json.loads(done.stdout)
 def grant(self,**updates):
  return {'id':'owned-key','generation':1,'owner':'owned-user','workspace':'owned','environment':'local','revoked':False,'expires':2000,'roleCeiling':'Operator','scopes':['write'],'operations':['runs201.create'],**updates}
 def allowed(self,**value):
  result=self.invoke(**value);self.assertTrue(result['ok'],result);return result
 def denied(self,code='ACCESS_DENIED',**value):
  result=self.invoke(**value);self.assertFalse(result['ok'],result);self.assertEqual(result['code'],code,result);return result
 def test_01_exact201_grants_all21_operations_without_legacy_run_grants(self):
  operations={'models201.list':'read','models201.get':'read','models201.create':'write','models201.revise':'write','targets201.list':'read','stations201.list':'read','stations201.get':'read','stations201.create':'write','stations201.rebind':'write','stations201.archive':'write','suites201.list':'read','suites201.get':'read','suites201.create':'write','suites201.revise':'write','runs201.list':'read','runs201.get':'read','runs201.create':'write','runs201.cancel':'write','runs201.frames':'read','runs201.report':'export','protocol201.validate':'read'}
  for operation,capability in operations.items():
   result=self.allowed(operation=operation,state={'grant':self.grant(scopes=[capability],operations=[operation])});self.assertEqual(result['state']['ownerCalls'],1);self.assertEqual(result['state']['grantReads'],2)
   exact=[q for q in result['state']['queries'] if q['sql'].startswith('SELECT 1 FROM evlab.developer_credentials')];self.assertEqual([q['params'][5:] for q in exact],[[capability,operation]]*2)
   self.assertNotIn('runs.create',json.dumps(result['state']['queries']))
 def test_02_frozen_old_grants_and_scope_only_or_operation_only_do_not_broaden(self):
  for grant in [self.grant(operations=['runs.create']),self.grant(operations=[]),self.grant(scopes=['read']),self.grant(scopes=['export']),self.grant(scopes=[],operations=['runs201.create'])]:self.denied(state={'grant':grant})
 def test_03_rotated_revoked_expired_foreign_owner_workspace_environment_deny(self):
  for updates in [{'generation':2},{'revoked':True},{'expires':1000},{'owner':'other'},{'workspace':'foreign'},{'environment':'foreign'}]:
   result=self.denied(state={'grant':self.grant(**updates)});self.assertEqual(result['state']['ownerCalls'],0)
 def test_04_current_member_and_role_ceiling_are_not_caller_supplied_roles(self):
  result=self.denied(state={'memberRole':'Viewer'});self.assertEqual(result['state']['grantReads'],0)
  result=self.denied(state={'grant':self.grant(roleCeiling='Viewer')});self.assertEqual(result['state']['grantReads'],0)
  self.denied(code='NOT_FOUND',state={'memberActive':False})
  self.allowed(operation='runs201.get',state={'memberRole':'Viewer','grant':self.grant(roleCeiling='Viewer',scopes=['read'],operations=['runs201.get'])})
 def test_05_export_needs_its_own_capability_and_exact_operation_in_own_scope(self):
  for grant in [self.grant(scopes=['read'],operations=['runs201.report']),self.grant(scopes=['export'],operations=['runs201.frames']),self.grant(scopes=['export'],operations=['runs201.report'],environment='foreign')]:self.denied(operation='runs201.report',state={'grant':grant})
  self.allowed(operation='runs201.report',state={'memberRole':'Viewer','grant':self.grant(scopes=['export'],operations=['runs201.report'],roleCeiling='Viewer')})
 def test_06_clock_expiry_or_revoke_during_service_owner_wait_is_rechecked(self):
  for change in [{'afterOwner':{'clock':2000}},{'afterOwnerGrant':{'revoked':True}},{'afterOwnerGrant':{'generation':2}},{'afterOwnerGrant':{'scopes':[]}},{'afterOwnerGrant':{'operations':[]}}]:
   result=self.denied(**change);self.assertEqual(result['state']['ownerCalls'],1);self.assertEqual(result['state']['grantReads'],2)
 def test_07_owner_revocation_is_mapped_without_success_or_identity_details(self):
  result=self.denied(ownerError='DISPATCH_REVOKED');self.assertEqual(result['status'],403);self.assertEqual(result['state']['grantReads'],1);self.assertNotIn('Owned fixture denial',result['message'])
 def test_08_human_current_administrator_calls_authority_with_admin_true(self):
  result=self.allowed(scope={'authority':'owned-human-session'},state={'memberRole':'Administrator'});self.assertEqual(result['state']['ownerCalls'],0);calls=result['state']['humanCalls'];self.assertEqual(len(calls),1);self.assertEqual(calls[0][:3],['owned-human-session','owned-user',True]);self.assertEqual(calls[0][3]['workspaceId'],'owned');self.assertEqual(calls[0][3]['environmentId'],'local')
  result=self.allowed(scope={'authority':'owned-human-session'},state={'memberRole':'Operator'});self.assertIs(result['state']['humanCalls'][0][2],False)
 def test_09_human_revoked_or_mfa_denial_and_viewer_mutation_fail(self):
  self.denied(humanError='DISPATCH_REVOKED',scope={'authority':'owned-human-session'})
  self.denied(code='MFA_REQUIRED',humanError='MFA_REQUIRED',scope={'authority':'owned-human-session'},state={'memberRole':'Administrator'})
  self.denied(scope={'authority':'owned-human-session'},state={'memberRole':'Viewer'})
 def test_10_unknown_and_all_legacy_operations_are_outside_this_guard(self):
  for operation in ['unknown201.write','runs.create','runs.get','sessionhistory.export','models.list','environment.get']:
   result=self.denied(operation=operation);self.assertEqual(result['state']['queries'],[])
 def test_11_if_match_valid_quoted_boundaries_and_case_insensitive_raw_header_names(self):
  for operation in ['stations201.rebind','stations201.archive']:
   for value in ['"1"','"999999999"','"2147483646"']:self.allowed(mode='headers',operation=operation,headers={'if-match':value,'idempotency-key':'original'},rawHeaders=['Idempotency-Key','original','iF-mAtCh',value])
 def test_12_if_match_missing_weak_wildcard_multiple_range_and_injection_deny(self):
  for value in [None,'','1','W/"1"','*','"0"','"01"','"-1"','"1.0"','"2147483647"','"9999999999"','"1", "2"','"1"\r\nHost:private-original-canary',['"1"']]:
   result=self.denied(code='VALIDATION_FAILED',mode='headers',headers={'if-match':value,'idempotency-key':'original'},rawHeaders=['If-Match',value]);self.assertEqual(result['status'],400);self.assertNotIn('private-original-canary',result['message'])
  self.denied(code='VALIDATION_FAILED',mode='headers',headers={'idempotency-key':'original'},rawHeaders=['Idempotency-Key','original'])
 def test_13_duplicate_raw_header_instances_fail_even_with_one_normalized_value(self):
  for raw in [['If-Match','"1"','if-match','"1"'],['if-match','"1"','IF-MATCH','"2"'],[]]:self.denied(code='VALIDATION_FAILED',mode='headers',headers={'if-match':'"1"','idempotency-key':'original'},rawHeaders=raw)
 def test_14_header_contract_preserves_legacy_without_declared_extension(self):
  self.allowed(mode='headers',operation='runs.get',headers={})
  self.allowed(mode='headers',operation='runs.create',headers={'idempotency-key':'original'})
  self.denied(code='VALIDATION_FAILED',mode='headers',headers={'if-match':'"1"','idempotency-key':'original'},rawHeaders=['If-Match','"1"'],query='?unexpected=1')
 def test_15_trailing_line_breaks_are_invalid_if_match_values(self):
  for value in ['"1"\n','"1"\r','"1"\r\n']:
   self.denied(code='VALIDATION_FAILED',mode='headers',headers={'if-match':value,'idempotency-key':'original'},rawHeaders=['If-Match',value])
if __name__=='__main__':unittest.main()
