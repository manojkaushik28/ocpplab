/** Historical201 source loader. Caller owns consistent scoped read/owner fence. */
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {withDatabase} from './store';
import {lockRunFence} from './run_fence';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE} from '../../packages/contracts/ocpp201_runtime';
import {suite201Input} from '../../packages/contracts/ocpp201_resources';
import {fingerprint201,canonical201,loadModel201,loadSuite201,loadTarget201} from './ocpp201_resources';
import {fingerprintAssertion201,type Assertion201Scope} from './ocpp201_assertions';
import {RESULT201_POLICY,evaluateOcpp201Terminal,type Terminal201Input,type Terminal201Recorded,type Terminal201Seal,type Terminal201SealPayload,type Terminal201InventoryRef,type Terminal201Output} from './ocpp201_result_gate';

export type Terminal201Loaded={run:{id:string;stationId:string;suiteRevisionId:string;createdAt:string|null;startedAt:string|null;finishedAt:string|null;reason:string|null};input:Terminal201Input;loadFailure?:'SourceLimit'};
const iso=(value:any):string|null=>{try{const date=new Date(value);return value!==null&&Number.isFinite(date.getTime())?date.toISOString():null;}catch{return null;}};
function fail(code:string,status=503):never{throw new ControlError(status,code,'The original OCPP 2.0.1 retained result is unavailable.');}
function ordered(refs:Terminal201InventoryRef[]):Terminal201InventoryRef[]{return refs.slice().sort((a,b)=>{const left=a.kind+':'+a.id,right=b.kind+':'+b.id;return left<right?-1:left>right?1:0;});}
/** This does not grant authority, begin a transaction, reconstruct identities or
 * consult today's mutable station binding. Read under current scope/grant and
 * a run share lock; finalization uses the active cleanup fence instead. */
export async function terminalInput201(client:Client,scope:Pick<Assertion201Scope,'workspaceId'|'environmentId'>,runId:string):Promise<Terminal201Loaded>{return loadTerminal201(client,scope,runId);}
async function loadTerminal201(client:Client,scope:Pick<Assertion201Scope,'workspaceId'|'environmentId'>,runId:string,candidateRecorded?:Terminal201Recorded):Promise<Terminal201Loaded>{
 if(!scope||[scope.workspaceId,scope.environmentId,runId].some(value=>typeof value!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(value)))fail('VALIDATION_FAILED',400);
 const key=[scope.workspaceId,scope.environmentId,runId],owned:Assertion201Scope={workspaceId:scope.workspaceId,environmentId:scope.environmentId,runId};
 const row=(await client.query(`SELECT r.id,r.station_id,r.suite_revision_id,r.snapshot,r.state,r.gate,r.cleanup,r.reason,r.created_at,r.started_at,r.finished_at,
  r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired,
  to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS evaluated_at,
  x.source_fingerprint AS execution_fingerprint,t.fingerprint AS terminal_fingerprint,t.source_count,t.policy,t.source_fingerprint AS terminal_source_fingerprint,
  t.recorded_state,t.recorded_gate,t.recorded_cleanup,
  CASE WHEN r.evidence_expired_at IS NULL AND(r.finished_at IS NULL OR r.finished_at>clock_timestamp()-INTERVAL '7 days') THEN p.payload ELSE NULL END AS terminal_payload
  FROM evlab.runs r LEFT JOIN evlab.ocpp201_execution_metadata x ON(x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id)
  LEFT JOIN evlab.ocpp201_terminal_metadata t ON(t.workspace_id,t.environment_id,t.run_id)=(r.workspace_id,r.environment_id,r.id)
  LEFT JOIN evlab.ocpp201_terminal_payloads p ON(p.workspace_id,p.environment_id,p.run_id)=(r.workspace_id,r.environment_id,r.id)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3`,key)).rows[0];
 if(!row||row.snapshot?.protocol!==PROTOCOL)fail('NOT_FOUND',404);
 const snapshot=row.snapshot,runRecorded:Terminal201Recorded={state:row.state,gate:row.gate,cleanup:row.cleanup};
 const originalRecorded:Terminal201Recorded=row.terminal_fingerprint?{state:row.recorded_state,gate:row.recorded_gate,cleanup:row.recorded_cleanup}:runRecorded;
 const recorded:Terminal201Recorded=candidateRecorded??originalRecorded;
 let sourceFingerprint='',sourceCurrent=true;
 try{
  sourceFingerprint=fingerprint201(snapshot);
  if(snapshot.baseline!==BASELINE||snapshot.profile!==PROFILE||snapshot.assertionPolicy!=='local-ocpp201-assertions@1'||snapshot.assertionManifest?.format!=='local-ocpp201-assertion-manifest@1'||snapshot.assertionManifest?.policy!==snapshot.assertionPolicy||snapshot.suite?.revisionId!==row.suite_revision_id||snapshot.station?.id!==row.station_id)sourceCurrent=false;
  const suite=suite201Input(snapshot.suite?.definition);
  if(canonical201(suite)!==canonical201(snapshot.suite.definition)||canonical201(suite.assertions)!==canonical201(snapshot.assertionManifest.checks)||canonical201(suite.fixture)!==canonical201(snapshot.fixture))sourceCurrent=false;
  // Historical immutable revisions, not the station's current assignment.
  const model=await loadModel201(client,scope,snapshot.model?.revisionId),target=await loadTarget201(client,scope,snapshot.target?.revisionId),savedSuite=await loadSuite201(client,scope,snapshot.suite?.revisionId);
  if(canonical201(model)!==canonical201(snapshot.model)||canonical201(target)!==canonical201(snapshot.target)||canonical201(savedSuite)!==canonical201(snapshot.suite))sourceCurrent=false;
 }catch(error){if(!(error instanceof ControlError))throw error;sourceCurrent=false;}
 const seal:Terminal201Seal={scope:owned,fingerprint:row.terminal_fingerprint??'',sourceCount:row.source_count??0,payload:row.terminal_payload??null,sources:[]};
 if(row.terminal_fingerprint&&(row.policy!==RESULT201_POLICY||row.terminal_source_fingerprint!==sourceFingerprint||row.recorded_state!==recorded.state||row.recorded_gate!==recorded.gate||row.recorded_cleanup!==recorded.cleanup))sourceCurrent=false;
 if(row.terminal_fingerprint&&!candidateRecorded&&canonical201(runRecorded)!==canonical201(originalRecorded))sourceCurrent=false;
 const input:Terminal201Input={format:'local-ocpp201-terminal-input@1',scope:owned,protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE,evaluatedAt:row.evaluated_at,recorded,
  source:{state:row.expired===true?'Expired':sourceCurrent?'Available':'Unavailable',complete:false},
  admitted:{sourceFingerprint,suite:snapshot.suite?.definition,suiteFingerprint:snapshot.suite?.fingerprint??'',validator:snapshot.validator},executionSourceFingerprint:row.execution_fingerprint??'',seal,
  frames:[],cores:[],attempts:[],checkpoints:[],checks:[],diagnostics:[]};
 const run={id:row.id,stationId:row.station_id,suiteRevisionId:row.suite_revision_id,createdAt:iso(row.created_at),startedAt:iso(row.started_at),finishedAt:iso(row.finished_at),reason:row.reason};
 const checks=(await client.query(`SELECT check_id AS "checkId",step_index AS "stepIndex",subject,result_status AS "resultStatus",result_reason AS "resultReason",fingerprint,source_count AS "sourceCount"
  FROM evlab.ocpp201_check_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY step_index,check_id LIMIT 33`,key)).rows;
 input.checks=checks.map(check=>({scope:owned,...check,payload:null,sources:[]}));
 if(row.expired===true)return {run,input}; // No private child payloads on expiry.
 const counts=(await client.query(`SELECT
  (SELECT count(*)::integer FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS frames,
  (SELECT count(*)::integer FROM evlab.ocpp201_event_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS cores,
  (SELECT count(*)::integer FROM evlab.ocpp201_attempt_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS attempts,
  (SELECT count(*)::integer FROM evlab.ocpp201_step_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS checkpoints,
  (SELECT count(*)::integer FROM evlab.ocpp201_check_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS checks,
  (SELECT count(*)::integer FROM evlab.capture_diagnostics WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS diagnostics,
  (SELECT count(*)::integer FROM evlab.ocpp201_terminal_sources WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS inventory,
  coalesce((SELECT sum(octet_length(to_jsonb(f)::text)+256) FROM evlab.frames f WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(payload::text)) FROM evlab.ocpp201_event_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(payload::text)) FROM evlab.ocpp201_attempt_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(payload::text)) FROM evlab.ocpp201_step_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(payload::text)) FROM evlab.ocpp201_check_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(to_jsonb(m)::text)+256) FROM evlab.ocpp201_event_metadata m WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(to_jsonb(m)::text)+256) FROM evlab.ocpp201_attempt_metadata m WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(to_jsonb(m)::text)+256) FROM evlab.ocpp201_step_metadata m WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(to_jsonb(m)::text)+256) FROM evlab.ocpp201_check_metadata m WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(to_jsonb(s)::text)) FROM evlab.ocpp201_check_sources s WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(to_jsonb(s)::text)) FROM evlab.ocpp201_terminal_sources s WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(to_jsonb(d)::text)+256) FROM evlab.capture_diagnostics d WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT sum(octet_length(payload::text)) FROM evlab.ocpp201_terminal_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3),0)
  +coalesce((SELECT octet_length(snapshot::text) FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3),0) AS payload_bytes`,key)).rows[0];
 const bounds:Record<string,number>={frames:4096,cores:256,attempts:2304,checkpoints:32,checks:32,diagnostics:256,inventory:8192};
 const byteCount=Number(counts.payload_bytes);
 if(Object.entries(bounds).some(([name,bound])=>!Number.isSafeInteger(counts[name])||counts[name]<0||counts[name]>bound)||!Number.isSafeInteger(byteCount)||byteCount<0||byteCount>16777216){input.source={state:'Unavailable',complete:false};return {run,input,loadFailure:'SourceLimit'};}
 input.frames=(await client.query(`SELECT f.sequence::text AS sequence,f.epoch,f.capture_ordinal::text AS "captureOrdinal",f.direction,f.capture_role AS "captureRole",f.capture_stage AS "captureStage",f.action,f.wire,f.schema_valid AS "schemaValid",f.schema_fault_code AS "schemaFaultCode",f.validation_reference AS "validationReference",
  to_char(f.captured_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "capturedAt" FROM evlab.frames f WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.run_id=$3 ORDER BY f.sequence LIMIT 4097`,key)).rows.map(frame=>({scope:owned,...frame}));
 input.cores=(await client.query(`SELECT m.core_id AS "coreId",m.fingerprint,p.payload FROM evlab.ocpp201_event_metadata m LEFT JOIN evlab.ocpp201_event_payloads p USING(workspace_id,environment_id,run_id,core_id) WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 ORDER BY m.created_at,m.core_id LIMIT 257`,key)).rows.map(core=>({scope:owned,...core}));
 input.attempts=(await client.query(`SELECT m.record_id AS "recordId",m.fingerprint,p.payload FROM evlab.ocpp201_attempt_metadata m LEFT JOIN evlab.ocpp201_attempt_payloads p USING(workspace_id,environment_id,run_id,record_id) WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 ORDER BY m.created_at,m.record_id LIMIT 2305`,key)).rows.map(attempt=>({scope:owned,...attempt}));
 input.checkpoints=(await client.query(`SELECT m.step_index,m.fingerprint,p.payload FROM evlab.ocpp201_step_metadata m LEFT JOIN evlab.ocpp201_step_payloads p USING(workspace_id,environment_id,run_id,step_index) WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 ORDER BY m.step_index LIMIT 33`,key)).rows.map(checkpoint=>({scope:owned,id:'step-'+checkpoint.step_index,fingerprint:checkpoint.fingerprint,receipt:checkpoint.payload}));
 const checkPayloads=(await client.query('SELECT check_id,payload FROM evlab.ocpp201_check_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 LIMIT 33',key)).rows;
 for(const check of input.checks){
  check.payload=checkPayloads.find(value=>value.check_id===check.checkId)?.payload??null;
  check.sources=(await client.query('SELECT source_kind AS kind,source_id AS id,fingerprint FROM evlab.ocpp201_check_sources WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND check_id=$4 ORDER BY source_kind,source_id LIMIT 8193',[...key,check.checkId])).rows;
 }
 input.diagnostics=(await client.query(`SELECT epoch||':'||code AS id,epoch,code,severity,occurrences,schema_verdict AS "schemaVerdict",
  to_char(first_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "firstAt",to_char(last_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "lastAt" FROM evlab.capture_diagnostics WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY epoch,code LIMIT 257`,key)).rows.map(diagnostic=>({scope:owned,...diagnostic}));
 input.seal.sources=(await client.query('SELECT source_kind AS kind,source_id AS id,fingerprint FROM evlab.ocpp201_terminal_sources WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY source_kind,source_id LIMIT 8193',key)).rows;
 input.source.complete=sourceCurrent&&input.cores.every(core=>core.payload!==null)&&input.attempts.every(attempt=>attempt.payload!==null)&&input.checkpoints.every(checkpoint=>checkpoint.receipt!==null)&&input.checks.every(check=>check.payload!==null);
 return {run,input};
}

/** Build from the complete locked inventory after actual cleanup. This is not a
 * passing verdict and does not persist or change the run; the pure gate checks it. */
export function terminalSeal201(input:Terminal201Input,recorded:Terminal201Recorded):Terminal201Seal{
 const sources:Terminal201InventoryRef[]=[];
 for(const frame of input.frames)sources.push({kind:'Frame',id:frame.sequence,fingerprint:fingerprintAssertion201(frame)});
 for(const core of input.cores)sources.push({kind:'EventCore',id:core.coreId,fingerprint:core.fingerprint});
 for(const attempt of input.attempts)sources.push({kind:'EventAttempt',id:attempt.recordId,fingerprint:attempt.fingerprint});
 for(const checkpoint of input.checkpoints)sources.push({kind:'Checkpoint',id:checkpoint.id,fingerprint:checkpoint.fingerprint});
 for(const check of input.checks)sources.push({kind:'Check',id:check.checkId,fingerprint:check.fingerprint});
 for(const diagnostic of input.diagnostics)sources.push({kind:'Diagnostic',id:diagnostic.id,fingerprint:fingerprintAssertion201(diagnostic)});
 const inventory=ordered(sources),last=input.checkpoints[input.checkpoints.length-1];
 const payload:Terminal201SealPayload={format:'local-ocpp201-terminal-seal@1',policy:RESULT201_POLICY,sourceFingerprint:input.admitted.sourceFingerprint,suiteFingerprint:input.admitted.suiteFingerprint,
  planFingerprint:fingerprintAssertion201({steps:input.admitted.suite.steps,checks:input.admitted.suite.assertions}),lastCheckpointId:last?.id??null,lastCheckpointFingerprint:last?.fingerprint??null,recorded,inventoryFingerprint:fingerprintAssertion201(inventory)};
 return {scope:input.scope,fingerprint:fingerprintAssertion201(payload),sourceCount:inventory.length,payload,sources:inventory};
}

export type Finish201={state:'Passed'|'Failed'|'TimedOut'|'Cancelled'|'InfrastructureError';reason:string|null;cleanup:'Complete'|'Uncertain';cleanupReason:string|null;cleanupFinishedAt:string};
/** Trusted worker only. Actual socket/drain completion precedes this call.
 * A requested passing result is independently downgraded when proof is missing.
 * Seal, expected inventory, run outcome and audit commit atomically. */
export async function finishRun201(args:readonly [string,string,string,string],finish:Finish201,guard:(client:Client)=>Promise<void>):Promise<Terminal201Output>{
 if(!Array.isArray(args)||args.length!==4||args.some(value=>typeof value!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(value))||typeof guard!=='function'||!finish||!['Passed','Failed','TimedOut','Cancelled','InfrastructureError'].includes(finish.state)||!['Complete','Uncertain'].includes(finish.cleanup)||[finish.reason,finish.cleanupReason].some(value=>value!==null&&(typeof value!=='string'||!/^[A-Z][A-Z0-9_]{0,95}$/.test(value)))||iso(finish.cleanupFinishedAt)!==finish.cleanupFinishedAt)fail('OCPP201_TERMINAL_INPUT_INVALID',400);
 return withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   await lockRunFence(client,args.slice(),true);await guard(client);
   const row=(await client.query(`SELECT created_by,lease_until,execution_phase,cancel_requested,termination_state,termination_reason,
    cleanup_started_at IS NOT NULL AND cleanup_deadline IS NOT NULL
    AND $5::timestamptz>=date_trunc('milliseconds',cleanup_started_at) AND $5::timestamptz<=cleanup_deadline
    AND $5::timestamptz<=clock_timestamp() AS cleanup_current
    FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4`,[...args,finish.cleanupFinishedAt])).rows[0];
   if(!row||row.execution_phase!=='Cleanup')fail('OCPP201_TERMINAL_CLEANUP_REQUIRED',409);
   const loaded=await terminalInput201(client,{workspaceId:args[0],environmentId:args[1]},args[2]),input=loaded.input;
   if(input.executionSourceFingerprint!==input.admitted.sourceFingerprint||input.source.state!=='Available')fail('OCPP201_TERMINAL_SOURCE_UNAVAILABLE');
   let state:Finish201['state']=row.termination_state??(row.cancel_requested?'Cancelled':finish.state),reason:string|null=row.termination_reason??(row.cancel_requested?'RUN_CANCELLED':finish.reason);
   let cleanup=finish.cleanup,cleanupReason=finish.cleanupReason;
   if(cleanup==='Complete'&&row.cleanup_current!==true){cleanup='Uncertain';cleanupReason=cleanupReason??'CLEANUP_TIMEOUT';}
   if(state==='Passed'&&cleanup!=='Complete'){state='InfrastructureError';reason=reason??cleanupReason??'CLEANUP_UNCERTAIN';}
   let recorded:Terminal201Recorded={state,cleanup,gate:state==='Passed'&&cleanup==='Complete'?'Passed':'Blocked'};
   input.recorded=recorded;input.seal=terminalSeal201(input,recorded);
   let evaluated=evaluateOcpp201Terminal(input);
   if(recorded.gate==='Passed'&&evaluated.current.gate!=='Passed'){
    state='InfrastructureError';reason=reason??'OCPP201_TERMINAL_EVIDENCE_UNPROVEN';recorded={state,cleanup,gate:'Blocked'};input.recorded=recorded;input.seal=terminalSeal201(input,recorded);evaluated=evaluateOcpp201Terminal(input);
   }
   const seal=input.seal;
   if(!seal.payload||seal.sourceCount>8192)fail('OCPP201_TERMINAL_INVENTORY_LIMIT');
   await client.query(`INSERT INTO evlab.ocpp201_terminal_metadata(workspace_id,environment_id,run_id,policy,source_fingerprint,fingerprint,source_count,recorded_state,recorded_gate,recorded_cleanup)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[...args.slice(0,3),RESULT201_POLICY,input.admitted.sourceFingerprint,seal.fingerprint,seal.sourceCount,recorded.state,recorded.gate,recorded.cleanup]);
   await client.query('INSERT INTO evlab.ocpp201_terminal_payloads(workspace_id,environment_id,run_id,payload) VALUES($1,$2,$3,$4::jsonb)',[...args.slice(0,3),JSON.stringify(seal.payload)]);
   if(seal.sources.length)await client.query(`INSERT INTO evlab.ocpp201_terminal_sources(workspace_id,environment_id,run_id,source_kind,source_id,fingerprint)
    SELECT $1,$2,$3,x.kind,x.id,x.fingerprint FROM jsonb_to_recordset($4::jsonb) AS x(kind text,id text,fingerprint text)`,[...args.slice(0,3),JSON.stringify(seal.sources)]);
   await guard(client);await lockRunFence(client,args.slice(),true);
   // Re-read while still Running to detect any disagreement in the sealed
   // payload/inventory before the one atomic terminal transition.
   const source=await loadTerminal201(client,{workspaceId:args[0],environmentId:args[1]},args[2],recorded);
   if(fingerprintAssertion201(source.input.seal)!==fingerprintAssertion201(seal))fail('OCPP201_TERMINAL_SEAL_CHANGED');
   evaluated=evaluateOcpp201Terminal(source.input);
   if(recorded.gate==='Passed'&&evaluated.current.gate!=='Passed')fail('OCPP201_TERMINAL_SOURCE_CHANGED');
   const last=(await client.query('SELECT cancel_requested,termination_state,termination_reason FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3))).rows[0];
   if(last.cancel_requested!==row.cancel_requested||last.termination_state!==row.termination_state||last.termination_reason!==row.termination_reason)fail('OCPP201_TERMINATION_CHANGED',409);
   await client.query(`UPDATE evlab.runs SET state=$5,cleanup=$6,gate=$7,reason=$8,expected_frame_count=$9,expected_check_count=$10,
    execution_phase='Finished',cleanup_reason=$11,cleanup_finished_at=$12::timestamptz,finished_at=clock_timestamp(),lease_until=NULL
    WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4`,[...args,recorded.state,recorded.cleanup,recorded.gate,reason,input.frames.length,input.admitted.suite.assertions.length,cleanupReason,finish.cleanupFinishedAt]);
   await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
    VALUES($1,$2,$3,'run201.finished',$4,$5)`,[args[0],args[1],row.created_by,args[2],args[3]]);
   const current=(await client.query('SELECT $1::timestamptz>clock_timestamp() AS current',[row.lease_until])).rows[0];
   if(current?.current!==true)fail('LEASE_LOST',403);
   await client.query('COMMIT');return evaluated;
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}

/** Narrow run-owned failure recording after protocol execution has stopped.
 * Never establishes a passing gate or manufactures missing terminal proof. */
export async function finishBlockedRun201(args:readonly [string,string,string,string],finish:Finish201):Promise<void>{
 if(!Array.isArray(args)||args.length!==4||args.some(value=>typeof value!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(value))||!finish||!['Failed','TimedOut','Cancelled','InfrastructureError'].includes(finish.state)||!['Complete','Uncertain'].includes(finish.cleanup)||[finish.reason,finish.cleanupReason].some(value=>value!==null&&(typeof value!=='string'||!/^[A-Z][A-Z0-9_]{0,95}$/.test(value)))||iso(finish.cleanupFinishedAt)!==finish.cleanupFinishedAt)fail('OCPP201_BLOCKED_FINALIZATION_INVALID',400);
 await withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   await lockRunFence(client,args.slice(),true);
   const row=(await client.query(`SELECT created_by,snapshot,lease_until,cancel_requested,termination_state,termination_reason,execution_phase,
    cleanup_started_at IS NOT NULL AND $5::timestamptz>=date_trunc('milliseconds',cleanup_started_at)
     AND $5::timestamptz<=cleanup_deadline AND $5::timestamptz<=clock_timestamp() AS cleanup_current
    FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4`,[...args,finish.cleanupFinishedAt])).rows[0];
   const emergency=row?.execution_phase==='Executing'&&finish.cleanup==='Uncertain'&&finish.cleanupReason==='CLEANUP_PERSISTENCE_UNAVAILABLE';
   if(!row||row.execution_phase!=='Cleanup'&&!emergency||row.snapshot?.protocol!==PROTOCOL||row.snapshot?.baseline!==BASELINE||row.snapshot?.profile!==PROFILE)fail('OCPP201_BLOCKED_FINALIZATION_CONTEXT',403);
   const state=row.termination_state??(row.cancel_requested?'Cancelled':finish.state),reason=row.termination_reason??(row.cancel_requested?'RUN_CANCELLED':finish.reason??'OCPP201_FINALIZATION_UNAVAILABLE');
   const cleanup=finish.cleanup==='Complete'&&row.cleanup_current===true?'Complete':'Uncertain';
   const counts=(await client.query(`SELECT
    (SELECT count(*)::integer FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS frames,
    (SELECT count(*)::integer FROM evlab.ocpp201_check_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS checks`,args.slice(0,3))).rows[0];
   // A fallback cannot overwrite an already sealed terminal outcome.
   if((await client.query('SELECT 1 FROM evlab.ocpp201_terminal_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args.slice(0,3))).rows.length)fail('OCPP201_TERMINAL_ALREADY_RECORDED');
   await client.query(`UPDATE evlab.runs SET state=$5,cleanup=$6,gate='Blocked',reason=$7,
    expected_frame_count=$8,expected_check_count=CASE WHEN jsonb_typeof(snapshot#>'{suite,definition,assertions}')='array' THEN jsonb_array_length(snapshot#>'{suite,definition,assertions}') ELSE NULL END,
    execution_phase='Finished',cleanup_reason=$9,cleanup_finished_at=$10::timestamptz,finished_at=clock_timestamp(),lease_until=NULL
    WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4`,[...args,state,cleanup,reason,counts.frames,finish.cleanupReason??(cleanup==='Uncertain'?'CLEANUP_UNCERTAIN':null),finish.cleanupFinishedAt]);
   await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
    VALUES($1,$2,$3,'run201.finished.unproven',$4,$5)`,[args[0],args[1],row.created_by,args[2],args[3]]);
   if((await client.query('SELECT $1::timestamptz>clock_timestamp() AS current',[row.lease_until])).rows[0]?.current!==true)fail('LEASE_LOST',403);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
