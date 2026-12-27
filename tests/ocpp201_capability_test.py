"""Pure controlled capability/authority ports; no real PG/OAuth/native API proof."""
from pathlib import Path
import json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Capability201Pure(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory(prefix='evlab201-capability-pure-');cls.addClassCleanup(cls.temp.cleanup);cls.work=Path(cls.temp.name);cls.module=cls.work/'capability.cjs'
  entry=cls.work/'entry.ts';entry.write_text(f"import {{capability201}} from {json.dumps(str(ROOT/'apps/api/capability201.ts'))};\nimport {{OCPP201_CAPABILITY_SCHEMA}} from {json.dumps(str(ROOT/'packages/contracts/ocpp201_capability.ts'))};\nimport {{OPERATIONS}} from {json.dumps(str(ROOT/'packages/contracts/catalog.ts'))};\nimport {{TARGET201_DEFINITION}} from {json.dumps(str(ROOT/'packages/contracts/ocpp201_resources.ts'))};\nimport {{ControlError}} from {json.dumps(str(ROOT/'packages/contracts/local.ts'))};\nimport {{Validator}} from {json.dumps(str(ROOT/'node_modules/jsonschema/lib/index.js'))};\nexport {{capability201,OCPP201_CAPABILITY_SCHEMA,OPERATIONS,TARGET201_DEFINITION,ControlError,Validator}};")
  build=cls.work/'build.cjs';build.write_text("const b=require("+json.dumps(str(ROOT/'node_modules/esbuild/lib/main.js'))+");b.build({entryPoints:["+json.dumps(str(entry))+"],outfile:"+json.dumps(str(cls.module))+",bundle:true,platform:'node',format:'cjs',plugins:[{name:'owned-auth-port',setup(x){x.onResolve({filter:/^\\.\\/auth$/},()=>({path:'auth',namespace:'owned'}));x.onLoad({filter:/.*/,namespace:'owned'},()=>({contents:'export async function checkAuthority(...args){return globalThis.__auth.check(...args)};export async function assertServiceOwner(...args){return globalThis.__auth.owner(...args)};',loader:'js'}));}}]}).catch(e=>{console.error(e.message);process.exitCode=1});")
  done=subprocess.run(['node',str(build)],cwd=ROOT,capture_output=True,text=True,timeout=30)
  if done.returncode:raise RuntimeError(done.stderr)
  cls.code=r'''const fs=require('node:fs'),m=require(process.argv[1]),input=JSON.parse(fs.readFileSync(0,'utf8')),ops=m.OPERATIONS.filter(o=>o.path.startsWith('ocpp201/'));
const state={clock:1000,txClock:1000,memberActive:true,memberRole:'Operator',memberRevision:1,exportEntitled:false,migrations:5,target:true,targetWrong:false,queries:[],ownerCalls:0,humanCalls:[],validatorCalls:0,...input.state};
state.grant={id:'owned-key',generation:1,owner:'owned-user',workspace:'owned',environment:'local',expires:2000,revoked:false,roleCeiling:'Operator',scopes:['read','write','export'],operations:ops.map(o=>o.id),...(input.grant||{})};
const scope={workspaceId:'owned',environmentId:'local',principal:'owned-user',role:'Administrator',acr:'2',authority:'credential:owned-key:1',...(input.scope||{})};
function active(p,stable=false){const g=state.grant;return !g.revoked&&g.expires>(stable?state.txClock:state.clock)&&p[0]===g.id&&p[1]===g.generation&&p[2]===g.owner&&p[3]===g.workspace&&p[4]===g.environment;}
function sourceWait(){if(input.afterSource)Object.assign(state,input.afterSource);if(input.afterSourceGrant)Object.assign(state.grant,input.afterSourceGrant);}
const client={query:async(sql,p=[])=>{state.queries.push({sql,params:p});
 if(/^BEGIN|^COMMIT|^ROLLBACK/.test(sql))return {rows:[]};
 if(sql.startsWith('SELECT id FROM evlab.workspaces'))return {rows:[{id:scope.workspaceId}]};
 if(sql.includes('SELECT m.role,m.revision'))return {rows:state.memberActive?[{role:state.memberRole,revision:state.memberRevision}]:[]};
 if(sql.includes('SELECT role_ceiling FROM evlab.developer_credentials'))return {rows:active(p,true)?[{role_ceiling:state.grant.roleCeiling}]:[]};
 if(sql.includes('SELECT scopes,allowed_operations FROM evlab.developer_credentials'))return {rows:active(p)?[{scopes:state.grant.scopes.slice(),allowed_operations:state.grant.operations.slice()}]:[]};
 if(sql.includes('SELECT 1 FROM evlab.developer_credentials'))return {rows:active(p)&&state.grant.scopes.includes(p[5])&&state.grant.operations.includes(p[6])?[{one:1}]:[]};
 if(sql.includes('SELECT 1 FROM evlab.export_grants'))return {rows:state.exportEntitled?[{one:1}]:[]};
 if(sql.startsWith('SELECT * FROM evlab.targets')){const definition={...m.TARGET201_DEFINITION};if(state.targetWrong)definition.baselineId='old';const rows=state.target?[{workspace_id:scope.workspaceId,environment_id:scope.environmentId,revision_id:'ocpp201-internal@1',name:'Original internal target',kind:'internal',definition}]:[];sourceWait();return {rows};}
 if(sql.includes('FROM evlab.schema_migrations'))return {rows:[{count:state.migrations}]};
 throw Error('Unexpected controlled query');}};
global.__auth={owner:async()=>{state.ownerCalls++;if(input.afterOwner)Object.assign(state,input.afterOwner);if(input.afterOwnerGrant)Object.assign(state.grant,input.afterOwnerGrant);if(input.ownerErrorOnCall===state.ownerCalls)throw new m.ControlError(403,'DISPATCH_REVOKED','Private owned identity canary');},check:async(...args)=>{state.humanCalls.push(args);if(input.humanDenied)throw new m.ControlError(403,'DISPATCH_REVOKED','Private owned session canary');}};
const validation=input.validatorMissing?undefined:{recheck(){state.validatorCalls++;if(input.validatorFailure)throw Error('Private validator canary');}};
(async()=>{try{const value=await m.capability201(client,scope,validation,input.runnerEnabled??true,input.journalVersion===true);const validator=new m.Validator();const errors=validator.validate(value,m.OCPP201_CAPABILITY_SCHEMA).errors.map(e=>e.stack);const extra=validator.validate({...value,authority:'forbidden'},m.OCPP201_CAPABILITY_SCHEMA).valid;const missing=[];for(const key of Object.keys(value)){const copy={...value};delete copy[key];if(validator.validate(copy,m.OCPP201_CAPABILITY_SCHEMA).valid)missing.push(key);}console.log(JSON.stringify({ok:true,value,errors,extra,missing,state,ops:ops.map(o=>({id:o.id,capability:o.capability}))}));}catch(error){console.log(JSON.stringify({ok:false,code:error.code||'UNEXPECTED',status:error.status||0,message:error.message,state}));}})().catch(e=>{console.error(e.stack);process.exitCode=1});'''
 def invoke(self,**args):
  done=subprocess.run(['node','-e',self.code,str(self.module)],input=json.dumps(args),cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(done.returncode,0,done.stderr);return json.loads(done.stdout)
 def good(self,**args):
  r=self.invoke(**args);self.assertTrue(r['ok'],r);self.assertEqual(r['errors'],[],r);self.assertFalse(r['extra']);self.assertEqual(r['missing'],[]);self.assertEqual(r['state']['queries'][-1]['sql'],'COMMIT');return r
 def denied(self,code='ACCESS_DENIED',**args):
  r=self.invoke(**args);self.assertFalse(r['ok'],r);self.assertEqual(r['code'],code,r);self.assertEqual(r['state']['queries'][-1]['sql'],'ROLLBACK');return r
 def test_01_selected_source_requires_exact_target_all_five_migrations_and_validator(self):
  r=self.good(state={'exportEntitled':True});v=r['value'];self.assertEqual(v['source'],{'state':'Available','reasonCode':None});self.assertEqual(len(v['allowedOperations']),21);self.assertTrue(v['canExport']);self.assertEqual(r['state']['validatorCalls'],1);self.assertEqual(r['state']['ownerCalls'],2)
  targets=[q for q in r['state']['queries'] if q['sql'].startswith('SELECT * FROM evlab.targets')];self.assertEqual(targets[0]['params'],['owned','local','ocpp201-internal@1']);self.assertEqual(len(targets),1)
  query=next(q['sql'] for q in r['state']['queries'] if 'FROM evlab.schema_migrations' in q['sql']);self.assertIn('049_ocpp_terminal_inventory.sql',query);self.assertIn('045_ocpp_event_journals.sql',query)
 def test_02_frozen_legacy_credential_has_no_selected_access_and_empty_operations(self):
  r=self.good(grant={'operations':['runs.create','runs.get','models.list'],'scopes':['read','write']});self.assertEqual(r['value']['allowedOperations'],[]);self.assertFalse(r['value']['canExport']);self.assertEqual(r['value']['source'],{'state':'Unavailable','reasonCode':'NO_SELECTED_PROTOCOL_ACCESS'});self.assertEqual(r['state']['validatorCalls'],0);self.assertEqual(r['state']['ownerCalls'],0)
 def test_03_exact_201_only_grants_need_no_legacy_operation(self):
  for operation,capability in [('runs201.create','write'),('runs201.get','read'),('protocol201.validate','read')]:
   r=self.good(grant={'operations':[operation],'scopes':[capability]});self.assertEqual(r['value']['allowedOperations'],[operation]);self.assertEqual(r['value']['source']['state'],'Available');self.assertNotIn('runs.create',json.dumps(r['state']['queries']))
 def test_04_viewer_and_role_ceiling_omit_all_writes(self):
  for args in [{'state':{'memberRole':'Viewer'}},{'grant':{'roleCeiling':'Viewer'}}]:
   r=self.good(**args);writes={o['id'] for o in r['ops'] if o['capability']=='write'};self.assertFalse(writes.intersection(r['value']['allowedOperations']));self.assertIn('runs201.get',r['value']['allowedOperations']);self.assertNotIn('runs201.report',r['value']['allowedOperations'])
 def test_05_export_needs_explicit_entitlement_export_scope_and_exact_report_grant(self):
  r=self.good(grant={'operations':['runs201.report'],'scopes':['export']});self.assertEqual(r['value']['allowedOperations'],[]);self.assertFalse(r['value']['canExport'])
  r=self.good(state={'exportEntitled':True},grant={'operations':['runs201.report'],'scopes':['read']});self.assertEqual(r['value']['allowedOperations'],[])
  r=self.good(state={'exportEntitled':True,'memberRole':'Viewer'},grant={'operations':['runs201.report'],'scopes':['export'],'roleCeiling':'Viewer'});self.assertEqual(r['value']['allowedOperations'],['runs201.report']);self.assertTrue(r['value']['canExport'])
 def test_06_mismatched_scopes_and_operations_never_broaden_access(self):
  r=self.good(grant={'operations':['runs201.create','runs.create'],'scopes':['read']});self.assertEqual(r['value']['allowedOperations'],[])
  r=self.good(grant={'operations':['runs201.get','runs.create'],'scopes':['read','write']});self.assertEqual(r['value']['allowedOperations'],['runs201.get'])
 def test_07_revoked_rotated_expired_or_foreign_credentials_deny(self):
  for updates in [{'revoked':True},{'generation':2},{'expires':1000},{'owner':'foreign'},{'workspace':'foreign'},{'environment':'foreign'}]:self.denied(grant=updates)
  self.denied(code='NOT_FOUND',state={'memberActive':False})
 def test_08_expiry_or_revocation_during_owner_wait_denies_without_response(self):
  self.denied(afterOwner={'clock':2000});self.denied(afterOwnerGrant={'revoked':True});self.denied(afterOwnerGrant={'generation':2})
 def test_09_expiry_revoke_or_owner_loss_after_source_wait_denies(self):
  self.denied(afterSource={'clock':2000});self.denied(afterSourceGrant={'revoked':True});r=self.denied(ownerErrorOnCall=2);self.assertNotIn('canary',r['message'])
 def test_10_missing_target_wrong_target_migration_or_validator_is_explicitly_unavailable(self):
  cases=[{'state':{'target':False}},{'state':{'targetWrong':True}},{'state':{'migrations':4}},{'state':{'migrations':6}},{'validatorMissing':True},{'validatorFailure':True}]
  for args in cases:
   r=self.good(**args);self.assertEqual(r['value']['source'],{'state':'Unavailable','reasonCode':'SELECTED_SOURCE_UNAVAILABLE'});self.assertIn('runs201.get',r['value']['allowedOperations']);self.assertNotIn('canary',json.dumps(r['value']))
 def test_11_qualified_context_schema_all_fields_and_runner_disabled_honesty(self):
  r=self.good(runnerEnabled=False);v=r['value'];self.assertEqual((v['protocol'],v['baselineId'],v['profile']),('OCPP 2.0.1','ocpp201-ed4-errata-2026-11-app15','local-ocpp201-internal@1'));self.assertEqual((v['workspaceId'],v['environmentId']),('owned','local'));self.assertFalse(v['runnerEnabled']);self.assertEqual(v['validForMs'],30000);self.assertEqual(v['qualification'],'InternalFiveActionSubset');self.assertEqual(v['actions'],['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent']);self.assertNotIn('credential:',json.dumps(v));self.assertNotIn('physicalCapability',v)
 def test_12_human_admin_authority_is_checked_and_viewer_observation_stays_read_only(self):
  r=self.good(scope={'authority':'owned-human-session'},state={'memberRole':'Administrator','exportEntitled':True});self.assertEqual(len(r['state']['humanCalls']),2);self.assertTrue(all(call[2] is True for call in r['state']['humanCalls']));self.assertEqual(len(r['value']['allowedOperations']),21)
  r=self.good(scope={'authority':'owned-human-session'},state={'memberRole':'Viewer'});self.assertFalse(any(o['capability']=='write' and o['id'] in r['value']['allowedOperations'] for o in r['ops']))
  self.denied(scope={'authority':'owned-human-session'},humanDenied=True)
 def test_13_later_observed_grant_cannot_expand_initial_filtered_ceiling(self):
  r=self.good(grant={'operations':['runs201.get'],'scopes':['read']},afterSourceGrant={'operations':['runs201.get','runs201.create'],'scopes':['read','write']});self.assertEqual(r['value']['allowedOperations'],['runs201.get']);self.assertFalse(r['value']['canExport'])
 def test_14_journal_capability_is_explicit_v2_and_never_implicit_v1(self):
  legacy=self.good(grant={'operations':['runs201.journal'],'scopes':['read']})['value'];self.assertEqual(legacy['format'],'local-ocpp201-capability@1');self.assertEqual(legacy['allowedOperations'],[])
  current=self.good(journalVersion=True,grant={'operations':['runs201.journal'],'scopes':['read']})['value'];self.assertEqual(current['format'],'local-ocpp201-capability@2');self.assertEqual(current['allowedOperations'],['runs201.journal']);self.assertFalse(current['canExport'])
  full=self.good(journalVersion=True,state={'exportEntitled':True})['value'];self.assertEqual(len(full['allowedOperations']),22)
 def test_15_frozen_v127_grant_remains21_even_when_new_capability_requested(self):
  ops=[o['id'] for o in self.good()['ops'] if o['id']!='runs201.journal'];value=self.good(journalVersion=True,state={'exportEntitled':True},grant={'operations':ops})['value'];self.assertEqual(len(value['allowedOperations']),21);self.assertNotIn('runs201.journal',value['allowedOperations'])
if __name__=='__main__':unittest.main()
