/** Scoped retained journal service bound to the production store and loader.
 * No caller-provided anchors, payloads, private seed or wire-ID reconstruction.
 * Ordinary journal reads do not create an export audit or mutate source.
 */
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE} from '../../packages/contracts/ocpp201_runtime';
import type {Journal201Anchor,Journal201Document,Journal201Recorded} from '../../packages/contracts/ocpp201_journal_projection';
import {verifyScope,type Scope} from './store';
import {terminalInput201} from './ocpp201_result_store';
import {RESULT201_POLICY,terminal201InventoryFingerprint,type Terminal201InventoryRef,type Terminal201Output} from './ocpp201_result_gate';
import {projectOcpp201Journal,JournalProjection201Fault} from './ocpp201_journal_projection';

export const JOURNAL201_OPERATION='runs201.journal';
/** Mandatory current exact-operation gate; never a caller authorization boolean. */
export type Journal201ReadGate=(client:Client,scope:Scope,operation:typeof JOURNAL201_OPERATION)=>Promise<void>;
const predicates=`r.snapshot->>'protocol'=$4 AND r.snapshot->>'baseline'=$5 AND r.snapshot->>'profile'=$6`;
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(value);
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const object=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
function fail(code='OCPP201_JOURNAL_SOURCE_UNAVAILABLE',status=503):never{throw new ControlError(status,code,'The original OCPP 2.0.1 journal evidence is unavailable.');}
const key=(scope:Scope,id:string)=>[scope.workspaceId,scope.environmentId,id,PROTOCOL,BASELINE,PROFILE];
function exactRecorded(row:any):Journal201Recorded{
 if(!['Passed','Failed','TimedOut','Cancelled','InfrastructureError'].includes(row.state)||!['Passed','Blocked'].includes(row.gate)||!['Complete','Uncertain'].includes(row.cleanup)||row.finished!==true)fail();
 if(row.recorded_state!==row.state||row.recorded_gate!==row.gate||row.recorded_cleanup!==row.cleanup)fail();
 return {state:row.recorded_state,gate:row.recorded_gate,cleanup:row.recorded_cleanup};
}
async function lockOriginalRun(client:Client,scope:Scope,id:string):Promise<any>{
 const row=(await client.query(`SELECT r.id,r.workspace_id,r.environment_id,r.state,r.gate,r.cleanup,r.finished_at IS NOT NULL AS finished,
  (r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired,
  x.source_fingerprint AS execution_fingerprint,t.run_id AS terminal_run_id,t.policy,t.source_fingerprint AS terminal_source_fingerprint,
  t.fingerprint AS terminal_fingerprint,t.source_count,t.recorded_state,t.recorded_gate,t.recorded_cleanup
  FROM evlab.runs r
  LEFT JOIN evlab.ocpp201_execution_metadata x ON(x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id)
  LEFT JOIN evlab.ocpp201_terminal_metadata t ON(t.workspace_id,t.environment_id,t.run_id)=(r.workspace_id,r.environment_id,r.id)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND ${predicates} FOR SHARE OF r`,key(scope,id))).rows[0];
 if(!row)fail('NOT_FOUND',404);
 if(row.workspace_id!==scope.workspaceId||row.environment_id!==scope.environmentId||row.id!==id)fail();
 return row;
}
function requireRetainedTerminal(row:any):void{
 if(row.expired===true)fail('EVIDENCE_EXPIRED',410);
 if(['Queued','Running'].includes(row.state))fail('OCPP201_JOURNAL_NOT_TERMINAL',409);
 if(row.expired!==false||row.terminal_run_id!==row.id||row.policy!==RESULT201_POLICY||!hash(row.execution_fingerprint)||!hash(row.terminal_source_fingerprint)||row.execution_fingerprint!==row.terminal_source_fingerprint||!hash(row.terminal_fingerprint))fail();
 exactRecorded(row);
 if(!Number.isSafeInteger(row.source_count)||row.source_count<0)fail();
 if(row.source_count>8192)fail('OCPP201_JOURNAL_LIMIT');
}
/** Independent metadata anchor. Inventory comes from the immutable source
 * membership table, NOT input.seal.payload.inventoryFingerprint or its arrays.
 * The seal fingerprint and admitted source anchor come from separate exact
 * scoped terminal/execution metadata rows, not hashes selected by a caller.
 */
async function storedAnchor(client:Client,scope:Scope,id:string,row:any):Promise<Journal201Anchor>{
 const rows=(await client.query(`SELECT source_kind AS kind,source_id AS id,fingerprint
  FROM evlab.ocpp201_terminal_sources WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3
  ORDER BY source_kind,source_id LIMIT 8193`,[scope.workspaceId,scope.environmentId,id])).rows;
 if(rows.length>8192)fail('OCPP201_JOURNAL_LIMIT');
 if(rows.length!==row.source_count)fail();
 const seen=new Set<string>(),sources:Terminal201InventoryRef[]=[];
 for(const member of rows){
  if(!object(member)||Object.keys(member).sort().join(',')!=='fingerprint,id,kind'||!['Frame','EventCore','EventAttempt','Checkpoint','Check','Diagnostic'].includes(member.kind as string)||typeof member.id!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(member.id)||!hash(member.fingerprint))fail();
  const name=member.kind+':'+member.id;if(seen.has(name))fail();seen.add(name);
  sources.push({kind:member.kind as Terminal201InventoryRef['kind'],id:member.id,fingerprint:member.fingerprint});
 }
 return {scope:{workspaceId:scope.workspaceId,environmentId:scope.environmentId,runId:id},protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE,evidenceState:'Available',sourceFingerprint:row.execution_fingerprint,terminalFingerprint:row.terminal_fingerprint,inventoryFingerprint:terminal201InventoryFingerprint(sources),recorded:exactRecorded(row)};
}
async function requireUnexpired(client:Client,scope:Scope,id:string):Promise<void>{
 const row=(await client.query(`SELECT (r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired
  FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND ${predicates}`,key(scope,id))).rows[0];
 if(!row)fail('NOT_FOUND',404);if(row.expired===true)fail('EVIDENCE_EXPIRED',410);if(row.expired!==false)fail();
}
async function readAttempt(client:Client,scope:Scope,id:string,gate:Journal201ReadGate):Promise<Journal201Document<Terminal201Output>>{
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  let current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  await gate(client,current,JOURNAL201_OPERATION);
  const row=await lockOriginalRun(client,current,id);
  // A run-share wait can consume credential/source lifetime. Check again
  // before reading the private retained child payloads, then once more at end.
  current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  await gate(client,current,JOURNAL201_OPERATION);requireRetainedTerminal(row);await requireUnexpired(client,current,id);
  const anchor=await storedAnchor(client,current,id,row);
  const loaded=await terminalInput201(client,{workspaceId:current.workspaceId,environmentId:current.environmentId},id);
  if(loaded.loadFailure==='SourceLimit')fail('OCPP201_JOURNAL_LIMIT');
  let value:Journal201Document<Terminal201Output>;
  try{value=projectOcpp201Journal(loaded.input,anchor);}
  catch(error){if(error instanceof JournalProjection201Fault)fail(error.code,error.status);throw error;}
  current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  await gate(client,current,JOURNAL201_OPERATION);await requireUnexpired(client,current,id);
  if(Buffer.byteLength(JSON.stringify(value),'utf8')>16777216)fail('OCPP201_JOURNAL_LIMIT');
  await client.query('COMMIT');return value;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
/** Like existing runs201 services: caller owns
 * a real withDatabase connection; there is no HTTP payload/anchor argument.
 * Only complete rolled-back SQL40001 observations retry (<=3,5s outer budget).
 */
export async function journal201(client:Client,scope:Scope,id:string,gate:Journal201ReadGate):Promise<Journal201Document<Terminal201Output>>{
 if(typeof gate!=='function')fail('RESOURCE_GUARD_REQUIRED');
 if(!scope||!validId(scope.workspaceId)||!validId(scope.environmentId)||!validId(id))fail('VALIDATION_FAILED',400);
 const requested={workspaceId:scope.workspaceId,environmentId:scope.environmentId,principal:scope.principal,role:scope.role,acr:scope.acr,authority:scope.authority};
 const deadline=Date.now()+5000;
 for(let attempt=0;;attempt++){
  try{return await readAttempt(client,requested,id,gate);}
  catch(error){if(error instanceof ControlError||(error as {code?:unknown})?.code!=='40001'||attempt>=2||Date.now()>=deadline)throw error;}
 }
}
