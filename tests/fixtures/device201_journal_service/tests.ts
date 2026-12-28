/** Actual proposed service/composer with controlled SQL/retained originals and
 * an opaque fixture registry. No PostgreSQL, actor, OIDC or source-proof claim. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getDeviceJournal} from '../../../apps/api/device201/results/service';
import {requireDeviceResourceOperation} from '../../../apps/api/device201/results/resource-access';
import {parseDevice201Journal} from '../../../packages/contracts/ocpp201_device_journal';
import {controlledFixture} from '../device201_journal_contract/examples';
import {reader,resetReader} from '../../../tests/fixtures/device201_plan_resources/result_reader_fixture';
import {state,reset} from '../../../tests/fixtures/device201_plan_resources/registry';
import {ControlError} from '../../../packages/contracts/local';

const operation='deviceResults201.journal';
const catalog:any={classification:'ControlledFixture',find:(id:string)=>id===operation?{id,method:'GET',path:'ocpp201-device/runs/{id}/journal',capability:'read'}:null};
function fixture(machine=false){
 reset();resetReader();const synthetic=controlledFixture(),publicResult=synthetic.publicFinishedResult;
 const scope={workspaceId:'workspace-1',environmentId:'environment-1',principal:'engineer',role:'Operator' as const,acr:'1',authority:machine?'credential:grant:2':'a'.repeat(64)};
 let time=Date.parse(synthetic.evaluatedAt),role='Operator',revision=1,member=true,policy:any={security_revision:1,mfa_required:false};
 let grant:any={id:'grant',generation:2,owner_id:'engineer',role_ceiling:'Operator',scopes:['read'],allowed_operations:[operation],expires_at:new Date(Date.now()+100000)};
 const row:any={id:'run-1',station_id:'private-station',state:'Passed',cleanup:'Complete',gate:'Passed',execution_phase:'Finished',fence:'PRIVATE_FENCE',assessment:{format:'local-device201-assessment-binding@1'},source_fingerprint:synthetic.normalizedEvidence.sourceFingerprint,expired:null,finished:new Date(time-1000),observed_ms:time};
 const internal=(brief:any)=>({...brief,plan:{id:publicResult.plan!.revisionId,fingerprint:publicResult.plan!.fingerprint},checks:publicResult.comparisons});
 reader.value={recorded:internal(publicResult.recorded),current:internal(publicResult.current),counts:publicResult.counts,common:publicResult.common,inventoryFingerprint:publicResult.source.inventoryFingerprint,sourceCount:publicResult.source.sourceCount,normalizedEvidence:synthetic.normalizedEvidence};
 const calls:{sql:string;values:any[]}[]=[];let commits=0,rollbacks=0,audits=0,commitError:unknown=null,missing=false,faults:any[]=[];
 const client:any={query:async(sql:string,values:any[]=[])=>{
  calls.push({sql,values});if(sql==='BEGIN ISOLATION LEVEL REPEATABLE READ')return{rows:[]};if(sql==='COMMIT'){if(commitError)throw commitError;commits++;return{rows:[]};}if(sql==='ROLLBACK'){rollbacks++;return{rows:[]};}
  if(sql.startsWith('SELECT m.role,m.revision'))return{rows:member?[{role,revision}]:[]};
  if(sql.startsWith('SELECT role_ceiling'))return{rows:grant?[{role_ceiling:grant.role_ceiling}]:[]};
  if(sql.startsWith('SELECT security_revision'))return{rows:policy?[{...policy}]:[]};
  if(sql.startsWith('SELECT id,generation,owner_id'))return{rows:grant?[grant]:[]};
  if(sql.startsWith('SELECT r.id,r.station_id,r.state')){assert.deepEqual(values.slice(0,3),['workspace-1','environment-1','run-1']);assert(sql.endsWith('FOR SHARE OF r'));return{rows:missing?[]:[row]};}
  if(sql.startsWith('SELECT execution_fence,code'))return{rows:faults};
  if(sql.startsWith('INSERT INTO evlab.audit')){audits++;return{rows:[]};}
  throw Error('Unexpected controlled SQL');
 }};
 return{client,scope,row,calls,get:(selected=catalog)=>getDeviceJournal(client,scope,'run-1',null as any,selected,()=>time),commits:()=>commits,rollbacks:()=>rollbacks,audits:()=>audits,grant:()=>grant,setGrant:(g:any)=>{grant=g;},member:(m:boolean)=>{member=m;},policy:(p:any)=>{policy=p;},viewer:()=>{role='Viewer';},missing:()=>{missing=true;},fault:()=>{faults=[{code:'SOURCE_LOST'}];},tick:(t:number)=>{time=t;},commitError:(e:unknown)=>{commitError=e;}};
}
test('released journal descriptor exists while an omitted legacy set denies before SQL',async()=>{const f=fixture();assert.doesNotThrow(()=>requireDeviceResourceOperation(operation));const legacy:any={classification:'ControlledFixture',find:()=>null};await assert.rejects(getDeviceJournal(f.client,f.scope,'run-1',null as any,legacy),{code:'DEVICE_RESULT_OPERATION_NOT_RELEASED'});assert.equal(f.calls.length,0);assert.equal(reader.calls,0);});
test('forged compiled journal catalog cannot grant access',()=>{assert.throws(()=>requireDeviceResourceOperation(operation,{...catalog,classification:'CompiledCatalog'}),{code:'DEVICE_RESULT_CATALOG_AUTHORITY_INVALID'});});
for(const patch of [{method:'POST'},{capability:'export'},{path:'ocpp201/runs/{id}/journal'},{path:'ocpp201-device/runs/{id}/report'}])test('journal rejects incorrect descriptor '+JSON.stringify(patch),()=>{assert.throws(()=>requireDeviceResourceOperation(operation,{...catalog,find:()=>({...catalog.find(operation),...patch})}),{code:'DEVICE_RESULT_OPERATION_NOT_RELEASED'});});
test('exact journal-only credential reads through actual composer without get/report/export',async()=>{const f=fixture(true),j=parseDevice201Journal(await f.get());assert.equal(j.scope.runId,'run-1');assert.equal(j.frames.frames.length,2);assert.equal(j.transactions.cores.length,1);assert.equal(j.transactions.attempts.length,3);assert.equal(j.result.comparisons[0].title,'Literal authored title');assert.equal(reader.calls,1);assert.equal(f.commits(),1);assert.equal(f.audits(),0);for(const q of f.calls.filter(q=>q.sql.startsWith('SELECT id,generation,owner_id')))assert.deepEqual(q.values.slice(-2),['read',operation]);assert(!f.calls.some(q=>q.sql.includes('export_grants')));assert(!JSON.stringify(j).includes('PRIVATE_FENCE'));assert(!JSON.stringify(j).includes('private-station'));});
for(const allowed of [['deviceResults201.get'],['deviceResults201.report'],['runs201.journal']])test('unrelated frozen operation does not acquire journal '+allowed[0],async()=>{const f=fixture(true);f.setGrant({...f.grant(),allowed_operations:allowed,scopes:['read','export']});await assert.rejects(f.get(),{code:'DEVICE_RESULT_CREDENTIAL_REVOKED'});assert.equal(reader.calls,0);assert.equal(f.commits(),0);});
test('export-only credential cannot borrow read for journal',async()=>{const f=fixture(true);f.setGrant({...f.grant(),scopes:['export']});await assert.rejects(f.get(),{code:'DEVICE_RESULT_CREDENTIAL_REVOKED'});assert.equal(reader.calls,0);});
test('Viewer journal read does not need an export entitlement',async()=>{const f=fixture(true);f.viewer();f.setGrant({...f.grant(),role_ceiling:'Viewer'});assert.equal((await f.get()).format,'local-device201-journal-resource@1');assert.equal(f.audits(),0);});
test('current membership denial precedes private body and has scoped404',async()=>{const f=fixture();f.member(false);await assert.rejects(f.get(),{status:404,code:'NOT_FOUND'});assert.equal(reader.calls,0);assert.equal(f.rollbacks(),1);});
test('missing scoped run has404 with no private load',async()=>{const f=fixture();f.missing();await assert.rejects(f.get(),{status:404,code:'NOT_FOUND'});assert.equal(reader.calls,0);});
test('current MFA/account policy precedes journal data',async()=>{const f=fixture();f.policy({security_revision:1,mfa_required:true});await assert.rejects(f.get(),{status:403,code:'MFA_REQUIRED'});assert.equal(reader.calls,0);});
test('pending run returns409 rather than empty journal',async()=>{const f=fixture();f.row.execution_phase='Running';f.row.finished=null;await assert.rejects(f.get(),{status:409,code:'DEVICE_RESULT_PENDING'});assert.equal(reader.calls,0);});
test('exploratory run returns409 rather than invented assessment',async()=>{const f=fixture();f.row.assessment=null;await assert.rejects(f.get(),{status:409,code:'NO_AUTHORED_PLAN'});assert.equal(reader.calls,0);});
test('expired source has410 before private body',async()=>{const f=fixture();f.row.expired=new Date();await assert.rejects(f.get(),{status:410,code:'DEVICE_RESULT_SOURCE_EXPIRED'});assert.equal(reader.calls,0);});
test('source fault has503 before projection',async()=>{const f=fixture();f.fault();await assert.rejects(f.get(),{status:503,code:'DEVICE_RESULT_SOURCE_UNAVAILABLE'});assert.equal(reader.calls,0);});
test('missing normalized originals has503 and no fallback',async()=>{const f=fixture();reader.value.normalizedEvidence={kind:'Unavailable'};await assert.rejects(f.get(),{status:503,code:'DEVICE_JOURNAL_UNAVAILABLE'});assert.equal(f.commits(),0);});
test('malformed public projection has static503',async()=>{const f=fixture();reader.value.current.checks[0].title='\u0000';await assert.rejects(f.get(),{status:503,code:'DEVICE_JOURNAL_UNAVAILABLE'});assert.equal(f.commits(),0);});
test('private source linkage mismatch atomically denies journal',async()=>{const f=fixture();reader.value.normalizedEvidence={...reader.value.normalizedEvidence,inventoryFingerprint:'f'.repeat(64)};await assert.rejects(f.get(),{status:503,code:'DEVICE_JOURNAL_UNAVAILABLE'});assert.equal(f.commits(),0);});
test('midread membership loss discards composed journal',async()=>{const f=fixture();reader.onLoad=()=>f.member(false);await assert.rejects(f.get(),{status:404,code:'NOT_FOUND'});assert.equal(f.commits(),0);assert.equal(f.rollbacks(),1);});
test('midread current human expiry discards composed journal',async()=>{const f=fixture();reader.onLoad=()=>{state.expiresAt=0;};await assert.rejects(f.get(),{status:403,code:'DEVICE_RESULT_HUMAN_AUTHORITY_REVOKED'});assert.equal(f.commits(),0);});
test('midread exact machine operation loss discards composed journal',async()=>{const f=fixture(true);reader.onLoad=()=>f.setGrant({...f.grant(),allowed_operations:['deviceResults201.get']});await assert.rejects(f.get(),{status:403,code:'DEVICE_RESULT_CREDENTIAL_REVOKED'});assert.equal(f.commits(),0);});
for(const status of [401,403,404])test('typed private final-tail access'+status+' stays exact',async()=>{const f=fixture(),failure=new ControlError(status,'CONTROLLED_READ_UNAVAILABLE','Controlled current access loss.');reader.onTail=()=>{throw failure;};await assert.rejects(f.get(),e=>e===failure);assert.equal(f.commits(),0);assert.equal(f.rollbacks(),1);});
test('final source expiry discards projected journal',async()=>{const f=fixture();reader.onTail=()=>{throw Object.assign(Error('controlled'),{code:'RESULT_SOURCE_EXPIRED'});};await assert.rejects(f.get(),{status:410,code:'DEVICE_RESULT_SOURCE_EXPIRED'});assert.equal(f.commits(),0);});
test('final source change discards projected journal',async()=>{const f=fixture();reader.onTail=()=>{throw Error('controlled private loss');};await assert.rejects(f.get(),{status:503,code:'DEVICE_RESULT_SOURCE_UNAVAILABLE'});assert.equal(f.commits(),0);});
test('read COMMIT uncertainty never returns journal or pretends rollback',async()=>{const f=fixture();f.commitError(Error('controlled uncertain commit'));await assert.rejects(f.get(),{status:503,code:'DEVICE_RESULT_READ_COMMIT_UNCONFIRMED'});assert.equal(f.commits(),0);assert.equal(f.rollbacks(),0);assert.equal(f.audits(),0);});

test('journal evaluatedAt observes time after the private read',async()=>{const f=fixture(),evaluated=Date.parse(controlledFixture().evaluatedAt)+2500;reader.onLoad=()=>f.tick(evaluated);assert.equal((await f.get()).evaluatedAt,new Date(evaluated).toISOString());});
test('expiry during private read denies before composition',async()=>{const f=fixture();reader.onLoad=()=>f.tick(Date.parse(controlledFixture().evaluatedAt)+7*86400000);await assert.rejects(f.get(),{status:410,code:'DEVICE_RESULT_SOURCE_EXPIRED'});assert.equal(f.commits(),0);});
