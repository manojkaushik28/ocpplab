/** Independent retained 201 run services. Routes and capabilities are mounted separately. */
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {Validator} from 'jsonschema';
import {ControlError} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE,OCPP201_INTERNAL_ACTIONS as ACTIONS} from '../../packages/contracts/ocpp201_runtime';
import {EVIDENCE201_RPC_CODES} from './evidence201';
import {ocpp201Frame} from '../../packages/contracts/ocpp201_schemas';
import {verifyScope,type Scope} from './store';
import {write,audit} from './run_store';
import type {Resource201Gate} from './ocpp201_resources';
import {terminalInput201,type Terminal201Loaded} from './ocpp201_result_store';
import {evaluateOcpp201Terminal,type Terminal201Input,type Terminal201Output} from './ocpp201_result_gate';
import type {Assertion201Frame} from './ocpp201_assertions';

const context={protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE};
const predicates=`r.snapshot->>'protocol'=$4 AND r.snapshot->>'baseline'=$5 AND r.snapshot->>'profile'=$6`;
const schemaValidator=new Validator();
const states=['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'];
const gates=['Pending','Passed','Blocked'],cleanups=['Pending','Complete','Uncertain'];
function fail(code='OCPP201_RESULT_UNAVAILABLE',status=503):never{throw new ControlError(status,code,'The original OCPP 2.0.1 run evidence is unavailable.');}
function requireGate(gate:Resource201Gate):void{if(typeof gate!=='function')throw new ControlError(503,'RESOURCE_GUARD_REQUIRED','Current OCPP 2.0.1 operation access is required.');}
function runId(id:string):void{if(typeof id!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(id))fail('VALIDATION_FAILED',400);}
const safeId=(value:unknown):string|null=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(value)?value:null;
const safeReason=(value:unknown):string|null=>typeof value==='string'&&/^[A-Z][A-Z0-9_]{0,95}$/.test(value)?value:null;
function iso(value:any):string|null{if(value===null||value===undefined)return null;try{const date=new Date(value);return Number.isFinite(date.getTime())?date.toISOString():null;}catch{return null;}}
function count(value:unknown,max=Number.MAX_SAFE_INTEGER):number|null{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=max?value:null;}
function bounded<T>(value:T):T{if(Buffer.byteLength(JSON.stringify(value),'utf8')>16777216)fail('OCPP201_RESULT_LIMIT');return value;}
function recorded(row:any):{state:string;gate:string;cleanup:string}{
 const value={state:row.recorded_state??row.state,gate:row.recorded_gate??row.gate,cleanup:row.recorded_cleanup??row.cleanup};
 if(!states.includes(value.state)||!gates.includes(value.gate)||!cleanups.includes(value.cleanup))fail();return value;
}
const metadata=`r.id,r.station_id,r.suite_revision_id,r.created_by,r.state,r.gate,r.cleanup,r.reason,r.created_at,r.started_at,r.finished_at,r.cancel_requested,r.termination_state,
 r.snapshot#>>'{model,revisionId}' AS model_revision_id,r.snapshot#>>'{target,revisionId}' AS target_revision_id,
 (r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired,
 t.recorded_state,t.recorded_gate,t.recorded_cleanup,
 EXISTS(SELECT 1 FROM evlab.ocpp201_terminal_payloads p WHERE(p.workspace_id,p.environment_id,p.run_id)=(r.workspace_id,r.environment_id,r.id)) AS terminal_payload_present,
 CASE WHEN t.run_id IS NOT NULL THEN(SELECT count(*)::integer FROM evlab.ocpp201_terminal_sources s WHERE(s.workspace_id,s.environment_id,s.run_id)=(r.workspace_id,r.environment_id,r.id) AND s.source_kind='Frame') ELSE r.expected_frame_count END AS expected_count`;
const terminalJoin=`LEFT JOIN evlab.ocpp201_terminal_metadata t ON(t.workspace_id,t.environment_id,t.run_id)=(r.workspace_id,r.environment_id,r.id)`;
function fields(row:any):any{
 if(!safeId(row.id)||typeof row.station_id!=='string'||!/^[A-Za-z0-9-]{1,64}$/.test(row.station_id)||!safeId(row.suite_revision_id))fail();
 return {id:row.id,stationId:row.station_id,suiteRevisionId:row.suite_revision_id,createdAt:iso(row.created_at),startedAt:iso(row.started_at),finishedAt:iso(row.finished_at),reason:safeReason(row.reason),bindings:{modelRevisionId:safeId(row.model_revision_id),targetRevisionId:safeId(row.target_revision_id),suiteRevisionId:row.suite_revision_id}};
}
async function lockRun(client:Client,scope:Scope,id:string,update=false):Promise<any>{
 const row=(await client.query(`SELECT ${metadata} FROM evlab.runs r ${terminalJoin} WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND ${predicates} FOR ${update?'UPDATE':'SHARE'} OF r`,[scope.workspaceId,scope.environmentId,id,PROTOCOL,BASELINE,PROFILE])).rows[0];
 if(!row)fail('NOT_FOUND',404);return row;
}
async function expiredNow(client:Client,scope:Scope,id:string):Promise<boolean>{
 const row=(await client.query(`SELECT (r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND ${predicates}`,[scope.workspaceId,scope.environmentId,id,PROTOCOL,BASELINE,PROFILE])).rows[0];
 if(!row)fail('NOT_FOUND',404);return row.expired===true;
}
async function exportEntitlement(client:Client,scope:Scope):Promise<void>{
 if(!(await client.query('SELECT 1 FROM evlab.export_grants WHERE workspace_id=$1 AND environment_id=$2 AND identity=$3 AND active=true FOR SHARE',[scope.workspaceId,scope.environmentId,scope.principal])).rows.length)throw new ControlError(403,'ACCESS_DENIED','An explicit evidence export entitlement is required.');
}
/** Retry only a completely rolled-back read observation. A lease/terminal
 * transition can update the run between snapshot creation and its share lock.
 * Every attempt starts a new snapshot and repeats all current access checks. */
async function readRetry<T>(action:()=>Promise<T>):Promise<T>{
 const deadline=Date.now()+5000;
 for(let attempt=0;;attempt++){
  try{return await action();}
  catch(error){
   if(error instanceof ControlError||(error as {code?:unknown})?.code!=='40001'||attempt>=2||Date.now()>=deadline)throw error;
  }
 }
}
async function read<T>(client:Client,scope:Scope,id:string,operation:string,gate:Resource201Gate,action:(current:Scope,row:any)=>Promise<T>,onExpiry?:()=>T):Promise<T>{
 return readRetry(()=>readAttempt(client,scope,id,operation,gate,action,onExpiry));
}
async function readAttempt<T>(client:Client,scope:Scope,id:string,operation:string,gate:Resource201Gate,action:(current:Scope,row:any)=>Promise<T>,onExpiry?:()=>T):Promise<T>{
 requireGate(gate);runId(id);await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  let current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await gate(client,current,operation);if(operation==='runs201.report')await exportEntitlement(client,current);
  const row=await lockRun(client,current,id);
  if(row.expired===true&&!onExpiry)fail('EVIDENCE_EXPIRED',410);
  let value:T=await action(current,row);
  current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await gate(client,current,operation);if(operation==='runs201.report')await exportEntitlement(client,current);
  if(await expiredNow(client,current,id)){if(!onExpiry)fail('EVIDENCE_EXPIRED',410);value=onExpiry();}
  bounded(value);await client.query('COMMIT');return value;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
function expiredResult(input:Terminal201Input):Terminal201Output{
 // Metadata/check statuses survive retention. Never re-evaluate private arrays
 // loaded before a wall-clock expiry that occurred during this request.
 return evaluateOcpp201Terminal({...input,source:{state:'Expired',complete:false},seal:{...input.seal,payload:null,sources:[]},frames:[],cores:[],attempts:[],checkpoints:[],diagnostics:[],checks:input.checks.map(check=>({...check,payload:null,sources:[]}))});
}
function detail(row:any,loaded:Terminal201Loaded,expired=false):any{return {format:'local-ocpp201-run-resource@1',...context,...fields(row),result:expired?expiredResult(loaded.input):evaluateOcpp201Terminal(loaded.input)};}

export async function listRuns201(client:Client,scope:Scope,gate:Resource201Gate):Promise<any>{
 return readRetry(()=>listAttempt(client,scope,gate));
}
async function listAttempt(client:Client,scope:Scope,gate:Resource201Gate):Promise<any>{
 requireGate(gate);await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  let current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await gate(client,current,'runs201.list');
  const args=[scope.workspaceId,scope.environmentId,PROTOCOL,BASELINE,PROFILE],filter=`r.snapshot->>'protocol'=$3 AND r.snapshot->>'baseline'=$4 AND r.snapshot->>'profile'=$5`;
  const matched=Number((await client.query(`SELECT count(*) AS total FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND ${filter}`,args)).rows[0]?.total);
  if(!Number.isSafeInteger(matched)||matched<0)fail();
  const rows=(await client.query(`SELECT ${metadata} FROM evlab.runs r ${terminalJoin} WHERE r.workspace_id=$1 AND r.environment_id=$2 AND ${filter} ORDER BY r.created_at DESC,r.id DESC LIMIT 200 FOR SHARE OF r`,args)).rows;
  const items=rows.map(row=>({...fields(row),recorded:recorded(row),evidenceState:row.expired===true?'Expired':['Queued','Running'].includes(row.state)?'Pending':row.terminal_payload_present===true?'Available':'Unavailable',qualification:'NotEvaluated'}));
  current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await gate(client,current,'runs201.list');
  if(items.length){
   const expiry=(await client.query(`SELECT r.id,(r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=ANY($3::text[]) AND ${predicates}`,[scope.workspaceId,scope.environmentId,items.map(item=>item.id),PROTOCOL,BASELINE,PROFILE])).rows;
   if(expiry.length!==items.length)fail();for(const item of items)if(expiry.find(row=>row.id===item.id)?.expired===true)item.evidenceState='Expired';
  }
  const value=bounded({format:'local-ocpp201-run-list@1',...context,items,matchedCount:matched,returnedCount:items.length,truncated:rows.length<matched});await client.query('COMMIT');return value;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
export async function getRun201(client:Client,scope:Scope,id:string,gate:Resource201Gate):Promise<any>{
 let original:any,loaded:Terminal201Loaded|undefined;
 return read(client,scope,id,'runs201.get',gate,async(current,row)=>{original=row;loaded=await terminalInput201(client,current,id);return detail(row,loaded,row.expired===true);},()=>{if(!loaded)fail();return detail(original,loaded,true);});
}

/** Reject unexpected stored fields rather than re-redacting/reinterpreting them. */
function retainedPayloadShape(action:string,payload:any,response:boolean):boolean{
 const object=(value:any):boolean=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 const only=(value:any,keys:string[]):boolean=>object(value)&&Object.keys(value).every(key=>keys.includes(key));
 const redacted=(value:any):boolean=>only(value,['redacted'])&&value.redacted===true;
 const token=(value:any):boolean=>only(value,['idToken','type'])&&typeof value.idToken==='string'&&typeof value.type==='string';
 const info=(value:any):boolean=>only(value,['status','cacheExpiryDateTime','chargingPriority','evseId','groupIdToken'])&&(!value.groupIdToken||token(value.groupIdToken));
 if(only(payload,['redacted','reason'])&&payload.redacted===true&&payload.reason==='Unvalidated payload omitted')return true;
 if(response){
  if(action==='BootNotification')return only(payload,['status','interval','currentTime']);
  if(action==='Heartbeat')return only(payload,['currentTime']);
  if(action==='Authorize'||action==='TransactionEvent')return only(payload,['idTokenInfo'])&&(!payload.idTokenInfo||info(payload.idTokenInfo));
  return action==='StatusNotification'&&only(payload,[]);
 }
 if(action==='BootNotification')return only(payload,['reason','chargingStation'])&&(!payload.chargingStation||only(payload.chargingStation,['model','vendorName','firmwareVersion','serialNumber','modem'])&&(!Object.hasOwn(payload.chargingStation,'serialNumber')||payload.chargingStation.serialNumber==='[REDACTED]')&&(!payload.chargingStation.modem||redacted(payload.chargingStation.modem)));
 if(action==='Authorize')return only(payload,['idToken','certificate'])&&(!payload.idToken||token(payload.idToken))&&(!Object.hasOwn(payload,'certificate')||payload.certificate==='[REDACTED]');
 if(action==='Heartbeat')return only(payload,[]);
 if(action==='StatusNotification')return only(payload,['timestamp','connectorStatus','evseId','connectorId']);
 if(action!=='TransactionEvent'||!only(payload,['eventType','triggerReason','timestamp','seqNo','numberOfPhasesUsed','cableMaxCurrent','reservationId','offline','transactionInfo','evse','idToken','meterValue']))return false;
 if(payload.transactionInfo&&!only(payload.transactionInfo,['transactionId','chargingState','stoppedReason','timeSpentCharging'])||payload.evse&&!only(payload.evse,['id','connectorId'])||payload.idToken&&!token(payload.idToken))return false;
 if(payload.meterValue!==undefined&&(!Array.isArray(payload.meterValue)||!payload.meterValue.every((meter:any)=>only(meter,['timestamp','sampledValue'])&&(meter.sampledValue===undefined||Array.isArray(meter.sampledValue)&&meter.sampledValue.every((sample:any)=>only(sample,['value','context','measurand','phase','location','unitOfMeasure','signedMeterValue'])&&(!sample.unitOfMeasure||only(sample.unitOfMeasure,['unit','multiplier']))&&(!sample.signedMeterValue||redacted(sample.signedMeterValue)))))))return false;
 return true;
}

/** A source-preserving envelope check, not a second normative validator/redactor. */
function safeFrame(frame:Assertion201Frame,w:string,e:string,id:string,validator:Terminal201Input['admitted']['validator']):boolean{
 if(schemaValidator.validate(frame,ocpp201Frame).errors.length||frame.scope.workspaceId!==w||frame.scope.environmentId!==e||frame.scope.runId!==id)return false;
 const reference=frame.validationReference;
 if(reference.buildId!==validator?.buildId||reference.manifestSha256!==validator?.manifestSha256)return false;
 const wire=frame.wire;
 if(reference.kind==='payload-schema'){const schema=validator.schemas?.[frame.action+(wire[0]===2?'Request':'Response')+'.json'];if(!schema||wire[0]===4||reference.schemaId!==schema.schemaId||reference.schemaPath!==schema.schemaPath||reference.schemaSha256!==schema.schemaSha256)return false;}
 else if(reference.schemaId!==null||reference.schemaPath!==null||reference.schemaSha256!==null)return false;
 if(!/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(frame.action)||frame.schemaFaultCode!==null&&!/^[A-Za-z][A-Za-z0-9_]{0,95}$/.test(frame.schemaFaultCode))return false;
 if(wire[0]===2&&wire[2]!==((ACTIONS as readonly string[]).includes(frame.action)?frame.action:'Unsupported'))return false;
 if(Buffer.byteLength(JSON.stringify(wire),'utf8')>65536||typeof wire[1]!=='string'||(!/^rpc-[1-9][0-9]{0,3}$/.test(wire[1])||Number(wire[1].slice(4))>4096))return false;
 if(wire[0]===2){if(wire.length!==4||typeof wire[2]!=='string'||!wire[3]||typeof wire[3]!=='object'||Array.isArray(wire[3])||!retainedPayloadShape(frame.action,wire[3],false))return false;}
 else if(wire[0]===3){if(wire.length!==3||!wire[2]||typeof wire[2]!=='object'||Array.isArray(wire[2])||!retainedPayloadShape(frame.action,wire[2],true))return false;}
 else if(wire[0]===4){if(wire.length!==5||!EVIDENCE201_RPC_CODES.includes(wire[2] as string)||wire[3]!=='[REDACTED ERROR DESCRIPTION]'||!wire[4]||Object.keys(wire[4] as object).length!==0)return false;}
 else return false;
 // Stored identity-bearing fields must remain logical aliases, never raw IDs.
 let nodes=0;const inspect=(value:any,depth=0):boolean=>{
  if(depth>32||++nodes>4096)return false;if(value===null||typeof value!=='object')return true;
  if(Array.isArray(value))return value.every(child=>inspect(child,depth+1));
  for(const [key,child] of Object.entries(value)){
   if(key==='transactionId'&&(typeof child!=='string'||!/^tx-(?:[1-9][0-9]{0,2})$|^unmapped-transaction$/.test(child)))return false;
   if(key==='idToken'&&typeof child==='string'&&!/^identity-(?:[1-9][0-9]?)$|^unmapped-(?:identity|group)$/.test(child))return false;
   if(!inspect(child,depth+1))return false;
  }return true;
 };return inspect(wire);
}
function frameDocument(row:any,loaded:Terminal201Loaded,scope:Scope,id:string):any{
 const result=evaluateOcpp201Terminal(loaded.input),items=loaded.input.frames.filter(frame=>safeFrame(frame,scope.workspaceId,scope.environmentId,id,loaded.input.admitted.validator));
 const expectedCount=count(row.expected_count),whole=result.source.state==='Available'&&result.source.integrity==='Verified'&&result.provenance.wholeInventoryVerified&&result.capture.state==='Complete';
 const complete=whole&&expectedCount!==null&&expectedCount===items.length&&items.length===loaded.input.frames.length;
 return {format:'local-ocpp201-frame-document@1',...context,runId:id,items,expectedCount,returnedCount:items.length,availability:complete?'Available':'Incomplete',reason:complete?null:'OCPP201_FRAME_SOURCE_INCOMPLETE'};
}
export async function frames201(client:Client,scope:Scope,id:string,gate:Resource201Gate):Promise<any>{
 return read(client,scope,id,'runs201.frames',gate,async(current,row)=>{const loaded=await terminalInput201(client,current,id);if(loaded.input.source.state==='Expired')fail('EVIDENCE_EXPIRED',410);return frameDocument(row,loaded,current,id);});
}
export async function report201(client:Client,scope:Scope,id:string,gate:Resource201Gate,requestId:string=randomUUID()):Promise<any>{
 if(typeof requestId!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(requestId))fail('VALIDATION_FAILED',400);
 return read(client,scope,id,'runs201.report',gate,async(current,row)=>{
  const loaded=await terminalInput201(client,current,id);if(loaded.input.source.state==='Expired')fail('EVIDENCE_EXPIRED',410);
  const run=detail(row,loaded),frames=frameDocument(row,loaded,current,id);
  if(run.result.source.state!=='Available'||run.result.source.integrity!=='Verified'||!run.result.provenance.wholeInventoryVerified||frames.availability!=='Available')fail('OCPP201_REPORT_SOURCE_UNAVAILABLE');
  // This write shares the complete read transaction. End-of-read authority,
  // entitlement and expiry checks run after it; any denial or serialization
  // rollback removes the uncommitted audit together with that observation.
  await audit(client,current,'run201.report.exported',id,requestId);
  return {format:'local-ocpp201-report@1',...context,run,frames};
 });
}
export async function cancelRun201(client:Client,scope:Scope,id:string,requestId:string,gate:Resource201Gate):Promise<any>{
 requireGate(gate);runId(id);return write(client,scope,async current=>{
  await gate(client,current,'runs201.cancel');let row=await lockRun(client,current,id,true);
  if(current.role!=='Administrator'&&row.created_by!==current.principal)throw new ControlError(403,'ACCESS_DENIED','Only the owner or an administrator may cancel this run.');
  if(['Queued','Running'].includes(row.state)&&row.cancel_requested!==true){
   row=(await client.query(`UPDATE evlab.runs SET cancel_requested=true,
    state=CASE WHEN state='Queued' THEN coalesce(termination_state,'Cancelled') ELSE state END,
    cleanup=CASE WHEN state='Queued' THEN 'Complete' ELSE cleanup END,gate=CASE WHEN state='Queued' THEN 'Blocked' ELSE gate END,
    reason=CASE WHEN state='Queued' THEN coalesce(termination_reason,'RUN_CANCELLED') ELSE reason END,
    termination_state=coalesce(termination_state,'Cancelled'),termination_reason=coalesce(termination_reason,'RUN_CANCELLED'),termination_recorded_at=coalesce(termination_recorded_at,clock_timestamp()),
    execution_phase=CASE WHEN state='Queued' THEN 'Finished' ELSE execution_phase END,finished_at=CASE WHEN state='Queued' THEN clock_timestamp() ELSE finished_at END
    WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 RETURNING id,state,gate,cancel_requested,termination_state`,[current.workspaceId,current.environmentId,id])).rows[0];
   await gate(client,current,'runs201.cancel');await audit(client,current,'run201.cancel.requested',id,requestId);
  }
  await gate(client,current,'runs201.cancel');
  if(!states.includes(row.state)||!gates.includes(row.gate)||row.termination_state!==null&&!['Failed','TimedOut','Cancelled','InfrastructureError'].includes(row.termination_state))fail();
  return {format:'local-ocpp201-run-cancellation@1',...context,id,state:row.state,cancelRequested:row.cancel_requested===true,terminationState:row.termination_state,recordedGate:row.gate,accepted:row.cancel_requested===true&&[null,'Cancelled'].includes(row.termination_state)&&['Queued','Running','Cancelled'].includes(row.state)};
 });
}
