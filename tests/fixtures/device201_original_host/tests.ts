/** Controlled SQL/opaque registry only. Actual classes are constructed, no actor
 * startup, peer, DB connection, Current IAM, native or timing qualification. */
import {test,after} from 'node:test';import assert from 'node:assert/strict';
import {OriginalDeviceCommandHost} from '../../../apps/api/device201/command-http';
import {Device201Validation} from '../../../apps/api/device201/profile';
import {Ocpp201Validation} from '../../../apps/api/ocpp201_validation';
import {PgOriginalWorkerLeases,admitOriginalFactoryCommand,CLEANUP_HANDOFF_SQL,NORMAL_CLEANUP_HANDOFF_SQL} from '../../../apps/api/device201/worker/ownership';
import {state,reset} from './registry';
const root=process.env.EVLAB_ROOT??process.cwd();
const validation=new Device201Validation(new Ocpp201Validation(root+'/.local/ocpp201-runtime/artifacts'),root,root+'/docs/standards/ocpp201-device-action-selection.json');
function fixture(){reset();const calls:string[]=[];let role='Operator',active=true,commitLoss=false,scopeReads=0,commits=0;const grant={id:'grant',generation:2,owner_id:'dispatcher',role_ceiling:'Operator',scopes:['read','write'],allowed_operations:['deviceTests201.create','deviceRuns201.finish','deviceControls201.getVariables'],expires_at:new Date(Date.now()+60000)};
 const scope={workspaceId:'owned',environmentId:'local',principal:'dispatcher',role:'Operator' as const,acr:'1',authority:'credential:grant:2'};
 const client:any={query:async(raw:any)=>{const sql=typeof raw==='string'?raw:raw.text;calls.push(sql);
  if(sql==='COMMIT'){commits++;if(commitLoss)throw Error('Controlled acknowledgment loss');return {rows:[]};}if(sql==='BEGIN'||sql==='ROLLBACK')return {rows:[]};
  if(sql.startsWith('SELECT m.role,m.revision')){scopeReads++;return {rows:active?[{role,revision:1}]:[]};}
  if(sql.startsWith('SELECT role_ceiling'))return {rows:active?[{role_ceiling:role}]:[]};
  if(sql.startsWith('SELECT id,generation,owner_id'))return {rows:active?[grant]:[]};
  if(sql.startsWith('SELECT r.station_id,r.state'))return {rows:[]};
  throw Error('UNEXPECTED_CONTROLLED_QUERY');}};
 const database=async<T>(body:(c:any)=>Promise<T>)=>body(client),host=new OriginalDeviceCommandHost({database,validation});
 return {host,scope,calls,database,grant,role(v:string){role=v;},active(v:boolean){active=v;},loseCommit(){commitLoss=true;},counts:()=>({scopeReads,commits,headers:calls.filter(s=>s.startsWith('SELECT r.station_id,r.state')).length})};}
const readOp:any={id:'deviceControls201.getVariables',method:'POST',capability:'write'};
test('host rejects a fabricated validator before touching database',()=>{let calls=0;assert.throws(()=>new OriginalDeviceCommandHost({database:async()=>{calls++;throw Error();},validation:{} as any}),{code:'ORIGINAL_DEVICE_HOST_COMPOSITION_REQUIRED'});assert.equal(calls,0);});
test('host rejects caller factory/actor injection options',()=>{assert.throws(()=>new OriginalDeviceCommandHost({database:async()=>{throw Error();},validation,actor:{}} as any),{code:'ORIGINAL_DEVICE_HOST_COMPOSITION_REQUIRED'});});
test('unknown route denies before any ownership or database lookup',async()=>{const f=fixture();await assert.rejects(f.host.dispatch(f.scope,readOp,'ocpp201-device/runs/run/controls/read',{},'key','request'),{code:'NOT_FOUND'});assert.equal(f.calls.length,0);});
test('terminal newline and wrong exact operation cannot select a route',async()=>{for(const [suffix,op]of [['ocpp201-device/runs/run/controls/get-variables\n',readOp],['ocpp201-device/runs/run/controls/get-variables',{...readOp,id:'deviceControls201.reset'}]]as const){const f=fixture();await assert.rejects(f.host.dispatch(f.scope,op as any,suffix,{},'key','request'),{code:'NOT_FOUND'});assert.equal(f.calls.length,0);}});
test('colon context refuses start before current gate or claim',async()=>{const f=fixture();await assert.rejects(f.host.startAdmitted({...f.scope,workspaceId:'owned:other'},'run','request'));assert.equal(f.calls.length,0);});
test('missing current member preserves typed NOT_FOUND before queue lookup',async()=>{const f=fixture();f.active(false);await assert.rejects(f.host.startAdmitted(f.scope,'run','request'),{code:'NOT_FOUND'});assert.equal(f.counts().headers,0);assert.equal(f.host.view('owned','local','run'),null);});
test('Viewer cannot start an assessed actor',async()=>{const f=fixture();f.role('Viewer');await assert.rejects(f.host.startAdmitted(f.scope,'run','request'),{code:'ACCESS_DENIED'});assert.equal(f.counts().headers,0);});
test('frozen credential cannot borrow a create operation',async()=>{const f=fixture();f.grant.allowed_operations=['runs.create'];await assert.rejects(f.host.startAdmitted(f.scope,'run','request'),{code:'PLAN_CREDENTIAL_REVOKED'});assert.equal(f.counts().headers,0);});
test('concurrent starts join one original missing-Queued source attempt',async()=>{const f=fixture(),outcomes=await Promise.allSettled(Array.from({length:8},()=>f.host.startAdmitted(f.scope,'run','request')));assert(outcomes.every(o=>o.status==='rejected'&&(o.reason as any).code==='ORIGINAL_QUEUE_RUN_MISSING'));assert.equal(f.counts().headers,1);assert.deepEqual(f.host.view('owned','local','run'),{phase:'Unavailable'});});
test('failed start remains sticky while the repeated caller is freshly gated',async()=>{const f=fixture();await assert.rejects(f.host.startAdmitted(f.scope,'run','request'),{code:'ORIGINAL_QUEUE_RUN_MISSING'});const before=f.counts();await assert.rejects(f.host.startAdmitted(f.scope,'run','request'),{code:'ORIGINAL_QUEUE_RUN_MISSING'});assert.equal(f.counts().headers,1);assert(f.counts().scopeReads>before.scopeReads);});
test('revocation denies a sticky failed start before returning its failure',async()=>{const f=fixture();await assert.rejects(f.host.startAdmitted(f.scope,'run','request'),{code:'ORIGINAL_QUEUE_RUN_MISSING'});f.active(false);await assert.rejects(f.host.startAdmitted(f.scope,'run','request'),{code:'NOT_FOUND'});assert.equal(f.counts().headers,1);});
test('access COMMIT uncertainty starts no actor or queue source query',async()=>{const f=fixture();f.loseCommit();await assert.rejects(f.host.startAdmitted(f.scope,'run','request'),{code:'DEVICE_HOST_ACCESS_COMMIT_UNCONFIRMED',uncertain:true});assert.equal(f.counts().headers,0);assert.equal(f.host.view('owned','local','run'),null);});
test('a missing original command owner is not a volatile fallback',async()=>{const f=fixture();await assert.rejects(f.host.dispatch(f.scope,readOp,'ocpp201-device/runs/run/controls/get-variables',{},'key','request'),{code:'ORIGINAL_DEVICE_OWNER_UNAVAILABLE'});assert.equal(f.counts().headers,0);assert(f.counts().scopeReads>0);});
test('unauthorized caller cannot learn original owner availability',async()=>{const f=fixture();f.active(false);await assert.rejects(f.host.dispatch(f.scope,readOp,'ocpp201-device/runs/run/controls/get-variables',{},'key','request'),{code:'NOT_FOUND'});});
test('public Finish cannot manufacture a missing original owner after current gate',async()=>{const f=fixture();f.grant.allowed_operations.push('deviceRuns201.finish');await assert.rejects(f.host.finish(f.scope,'run','request'),{code:'ORIGINAL_DEVICE_OWNER_UNAVAILABLE'});assert.equal(f.counts().headers,0);assert(f.counts().scopeReads>0);});
test('Finish does not borrow a control grant',async()=>{const f=fixture();f.grant.allowed_operations=['deviceControls201.getVariables'];await assert.rejects(f.host.finish(f.scope,'run','request'),{code:'PLAN_CREDENTIAL_REVOKED'});});
test('foreign empty cap cannot dispatch or expose a Session',async()=>{const f=fixture(),store=new PgOriginalWorkerLeases({database:f.database});await assert.rejects(admitOriginalFactoryCommand(Object.freeze({}),store,Object.freeze({}),f.scope,'deviceControls201.getVariables',{},'key','request'),{code:'ORIGINAL_FACTORY_CAPABILITY_REQUIRED'});assert.equal(f.calls.length,0);});
test('normal cleanup SQL keeps null first cause and never writes Passed',()=>{assert(NORMAL_CLEANUP_HANDOFF_SQL.includes("ELSE NULL END"));assert(!NORMAL_CLEANUP_HANDOFF_SQL.includes("'Passed'"));assert(NORMAL_CLEANUP_HANDOFF_SQL.includes("cleanup_deadline=statement_timestamp()+INTERVAL '30 seconds'"));assert(NORMAL_CLEANUP_HANDOFF_SQL.includes('$6::timestamptz>clock_timestamp()'));assert(CLEANUP_HANDOFF_SQL.includes('termination_state=coalesce(termination_state,'));});

import {attempts} from './deny-ws';
after(()=>{assert.deepEqual(attempts,{client:0,server:0});});
