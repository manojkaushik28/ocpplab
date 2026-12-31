/** Retained assessed reads/exports. No route/catalog activation or creator-current grant. */
import type {Client} from 'pg';
import {ControlError} from '../../../../packages/contracts/local';
import {audit} from '../../run_store';import type {Scope} from '../../store';
import {contextCopy} from '../types';import {digest} from '../source/policy';import {Device201Validation} from '../profile';
import {PgRetainedResultOriginals} from './retained-original';
import {composeDevice201Journal} from './journal-compose';
import {parseDevice201Result} from '../../../../packages/contracts/ocpp201_device_results';
import {requireQueuedNotExecuted} from './queued-original';
import {requireDeviceResourceOperation,requireCurrentDeviceResourceAccess,compiledDeviceResourceCatalog,type DeviceResourceCatalog} from './resource-access';
type Operation='deviceResults201.get'|'deviceResults201.report'|'deviceResults201.journal';export type ResultReadCatalog=DeviceResourceCatalog<Operation>;
const PROFILE='local-ocpp201-device-controls@1',BASELINE='ocpp201-ed4-errata-2026-11-app15';
function invalid(status:number,code:string,message:string):never{throw new ControlError(status,code,message);}
function runId(value:unknown):string{if(typeof value!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(value))invalid(400,'VALIDATION_FAILED','Use a device run identifier.');return value;}
const brief=(value:any)=>({authored:value.authored,source:value.source,comparisons:value.comparisons,cleanup:value.cleanup,gate:value.gate,termination:value.termination,reasons:value.reasons,comparisonCount:value.checks.length});
/** Explicit projection: never serialize private helper/header/rows or functions. */
function project(row:any,value:Awaited<ReturnType<PgRetainedResultOriginals['load']>>){return {format:'local-device201-result-resource@1',id:row.id,profile:PROFILE,baselineId:BASELINE,status:'Finished',plan:value.current.plan?{revisionId:value.current.plan.id,fingerprint:value.current.plan.fingerprint}:null,source:{state:'Available',inventoryFingerprint:value.inventoryFingerprint,sourceCount:value.sourceCount},common:{state:value.common.state,cleanup:value.common.cleanup,recordedGate:value.common.recordedGate,currentGate:value.common.currentGate,captureIntegrity:value.common.captureIntegrity},counts:{frames:value.counts.frames,comparisons:value.counts.comparisons,expectedFrames:value.counts.expectedFrames,expectedComparisons:value.counts.expectedComparisons,match:value.counts.match},recorded:brief(value.recorded),current:brief(value.current),comparisons:value.current.checks.map(c=>({caseKey:c.caseKey,comparisonKey:c.comparisonKey,title:c.title,description:c.description,expected:c.expected,actual:c.actual,status:c.status,reason:c.reason,sources:c.sources.map(s=>({kind:s.kind,id:s.id,fingerprint:s.fingerprint}))}))};}
function metadata(row:any,status:'Pending'|'Absent'|'NotExecuted'|'Expired'|'Unavailable',reason:string){return {format:'local-device201-result-resource@1',id:row.id,profile:PROFILE,baselineId:BASELINE,status,source:{state:['Absent','NotExecuted'].includes(status)?'NotInspected':status},common:{state:row.state,cleanup:row.cleanup,recordedGate:row.gate,currentGate:status==='Pending'?'Pending':'Blocked',captureIntegrity:status==='Pending'?'Pending':'Unavailable'},recorded:null,current:{gate:['Absent','NotExecuted'].includes(status)?'NotEvaluated':status==='Pending'?'Pending':'Blocked',reasons:[reason]},comparisons:null};}
async function read(client:Client,scope:Scope,id:unknown,requestId:string,validation:Device201Validation,operation:Operation,catalog:ResultReadCatalog,now:()=>number){
 requireDeviceResourceOperation(operation,catalog);const selected=runId(id),completeResource=operation!=='deviceResults201.get';await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');let committing=false;
 try{const first=await requireCurrentDeviceResourceAccess(client,scope,operation,catalog),current=first.scope,rows=(await client.query(`SELECT r.id,r.station_id,r.state,r.cleanup,r.gate,r.execution_phase,r.fence,r.snapshot->'deviceAssessment' AS assessment,
   r.snapshot#>>'{device,sourceFingerprint}' AS source_fingerprint,r.evidence_expired_at AS expired,r.finished_at AS finished,extract(epoch FROM clock_timestamp())*1000 AS observed_ms
   FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) AND r.snapshot->>'protocol'='OCPP 2.0.1' AND r.snapshot->>'profile'=$4 AND r.snapshot->>'baseline'=$5 FOR SHARE OF r`,[current.workspaceId,current.environmentId,selected,PROFILE,BASELINE])).rows;
  if(rows.length!==1)invalid(404,'NOT_FOUND','Device result not found.');const row=rows[0];let last=now();const observed=Number(row.observed_ms);if(!Number.isFinite(last)||last<0||!Number.isFinite(observed))invalid(503,'DEVICE_RESULT_CLOCK_UNAVAILABLE','Current result time is unavailable.');
  const expiry=row.finished===null?null:new Date(row.finished).getTime()+7*86400000,expired=()=>{const tick=now();if(!Number.isFinite(tick)||tick<last)invalid(503,'DEVICE_RESULT_CLOCK_UNAVAILABLE','Current result time is unavailable.');last=tick;return row.expired!==null||expiry!==null&&Math.max(observed,tick)>=expiry;};
  const faults=(await client.query('SELECT execution_fence,code FROM evlab.device201_source_faults WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) FOR SHARE',[current.workspaceId,current.environmentId,selected])).rows;first.checkFresh();let value:any,reportValue:any=null,journalValue:any=null,original:Awaited<ReturnType<PgRetainedResultOriginals['load']>>|null=null,queued:Awaited<ReturnType<typeof requireQueuedNotExecuted>>|null=null;
  if(expired()){if(completeResource)invalid(410,'DEVICE_RESULT_SOURCE_EXPIRED','Original result evidence expired.');value=metadata(row,'Expired','RESULT_SOURCE_EXPIRED');}
  else if(faults.length){if(completeResource)invalid(503,'DEVICE_RESULT_SOURCE_UNAVAILABLE','Original result evidence is unavailable.');value=metadata(row,'Unavailable','RESULT_CURRENT_SOURCE_FAULT');}
  else if(row.assessment===null){if(completeResource)invalid(409,'NO_AUTHORED_PLAN','This exploratory run has no authored assessment.');value=metadata(row,'Absent','NO_AUTHORED_PLAN');}
  else if(row.execution_phase!=='Finished'){if(completeResource)invalid(409,'DEVICE_RESULT_PENDING','The assessed result is not finalized.');value=metadata(row,'Pending','DEVICE_RESULT_PENDING');}
  else if(row.fence===null&&['Cancelled','TimedOut','Failed','InfrastructureError'].includes(row.state)){try{queued=await requireQueuedNotExecuted(client,{workspaceId:current.workspaceId,environmentId:current.environmentId,runId:selected},row,first.checkFresh);}catch(error){if(error instanceof ControlError&&[401,403,404].includes(error.status))throw error;invalid(503,'DEVICE_RESULT_SOURCE_UNAVAILABLE','Original queued execution absence cannot be independently verified.');}if(completeResource)invalid(409,'DEVICE_RESULT_NOT_EXECUTED','The queued assessment never executed.');value=metadata(row,'NotExecuted','DEVICE_RESULT_NOT_EXECUTED');}
  else{if(!digest(row.source_fingerprint)||typeof row.fence!=='string'||!row.fence||expiry===null||!Number.isFinite(expiry))invalid(503,'DEVICE_RESULT_SOURCE_UNAVAILABLE','Original result metadata is unavailable.');
   const ticket={context:contextCopy({workspaceId:current.workspaceId,environmentId:current.environmentId,runId:selected,stationId:row.station_id}),executionFence:row.fence,sourceFingerprint:row.source_fingerprint};
   try{original=await new PgRetainedResultOriginals(validation,now).load(client,ticket,first.checkFresh);value=project(row,original);}catch(error){if(error instanceof ControlError&&[401,403,404].includes(error.status))throw error;if((error as any)?.code==='RESULT_SOURCE_EXPIRED'){if(completeResource)invalid(410,'DEVICE_RESULT_SOURCE_EXPIRED','Original result evidence expired.');value=metadata(row,'Expired','RESULT_SOURCE_EXPIRED');}else invalid(503,'DEVICE_RESULT_SOURCE_UNAVAILABLE','Original result evidence cannot be independently verified.');}
  }
  if(operation==='deviceResults201.journal'){
   if(expired())invalid(410,'DEVICE_RESULT_SOURCE_EXPIRED','Original result evidence expired.');
   let parsed;try{parsed=parseDevice201Result(value);}catch{invalid(503,'DEVICE_JOURNAL_UNAVAILABLE','The complete journal is unavailable.');}
   const evidence=original?.normalizedEvidence,evaluated=Math.max(observed,last);
   if(!original||!evidence||evidence.kind!=='VerifiedSubset'||parsed.status!=='Finished'||!Number.isFinite(evaluated)||Math.abs(evaluated)>8640000000000000)invalid(503,'DEVICE_JOURNAL_UNAVAILABLE','The complete journal is unavailable.');
   const projected=composeDevice201Journal({evaluatedAt:new Date(evaluated).toISOString(),result:parsed,evidence});
   if(projected.kind==='Unavailable')invalid(503,projected.reason==='JOURNAL_PROJECTION_LIMIT'?'DEVICE_JOURNAL_LIMIT':'DEVICE_JOURNAL_UNAVAILABLE','The complete journal is unavailable.');
   journalValue=projected.document;
  }
  if(operation==='deviceResults201.report'){reportValue={format:'local-device201-retained-report@1',result:value};const bytes=Buffer.byteLength(JSON.stringify(reportValue));if(bytes>16777216)invalid(503,'DEVICE_RESULT_REPORT_LIMIT','The complete report exceeds its bounded export size.');await audit(client,current,'device201.result.exported',selected,requestId);}
  const final=await requireCurrentDeviceResourceAccess(client,current,operation,catalog);first.checkFresh();final.checkFresh();
  if(queued){try{await queued.recheck();}catch(error){if(error instanceof ControlError&&[401,403,404].includes(error.status))throw error;invalid(503,'DEVICE_RESULT_SOURCE_UNAVAILABLE','Original queued execution absence changed.');}}
  if(original){try{original.checkFresh();}catch(error){if(error instanceof ControlError&&[401,403,404].includes(error.status))throw error;if((error as any)?.code==='RESULT_SOURCE_EXPIRED'&&operation==='deviceResults201.get')value=metadata(row,'Expired','RESULT_SOURCE_EXPIRED');else if((error as any)?.code==='RESULT_SOURCE_EXPIRED')invalid(410,'DEVICE_RESULT_SOURCE_EXPIRED','Original result evidence expired.');else invalid(503,'DEVICE_RESULT_SOURCE_UNAVAILABLE','Original result evidence changed.');}}
  if(expired()){if(completeResource)invalid(410,'DEVICE_RESULT_SOURCE_EXPIRED','Original result evidence expired.');value=metadata(row,'Expired','RESULT_SOURCE_EXPIRED');}first.checkFresh();final.checkFresh();const output=operation==='deviceResults201.report'?reportValue:operation==='deviceResults201.journal'?journalValue:value;
  // Internal transport metadata only. Original public wrappers unwrap output.
  const lifecycle=operation==='deviceResults201.journal'?{observedAt:Math.max(observed,last),expiresAt:expiry,serverClockSample:last}:null;
  committing=true;await client.query('COMMIT');return {output,lifecycle};
 }catch(error){if(!committing)await client.query('ROLLBACK').catch(()=>{});else invalid(503,'DEVICE_RESULT_READ_COMMIT_UNCONFIRMED','The result read/export transaction receipt is uncertain.');throw error;}
}
export function getDeviceResult(client:Client,scope:Scope,id:unknown,validation:Device201Validation,catalog:ResultReadCatalog=compiledDeviceResourceCatalog,now:()=>number=Date.now){return read(client,scope,id,'',validation,'deviceResults201.get',catalog,now).then(read=>read.output);}
export function reportDeviceResult(client:Client,scope:Scope,id:unknown,requestId:string,validation:Device201Validation,catalog:ResultReadCatalog=compiledDeviceResourceCatalog,now:()=>number=Date.now){return read(client,scope,id,requestId,validation,'deviceResults201.report',catalog,now).then(read=>read.output);}

/** Separate exact read operation: never borrows get/report or export grants. */
export function getDeviceJournal(client:Client,scope:Scope,id:unknown,validation:Device201Validation,catalog:ResultReadCatalog=compiledDeviceResourceCatalog,now:()=>number=Date.now){return read(client,scope,id,'',validation,'deviceResults201.journal',catalog,now).then(read=>read.output);}

/** Internal HTTP transport only: unchanged document plus original source lifetime.
 * No second read, source grant, new TTL or public DTO field. */
export async function getDeviceJournalHttpRead(client:Client,scope:Scope,id:unknown,validation:Device201Validation,catalog:ResultReadCatalog=compiledDeviceResourceCatalog,now:()=>number=Date.now){
 const retained=await read(client,scope,id,'',validation,'deviceResults201.journal',catalog,now),life=retained.lifecycle,tick=now();
 if(!life||!Number.isFinite(tick)||tick<life.serverClockSample||!Number.isFinite(life.observedAt)||life.expiresAt===null||!Number.isFinite(life.expiresAt))invalid(503,'DEVICE_RESULT_CLOCK_UNAVAILABLE','Current result time is unavailable.');
 // ceil(observed) can only shorten the client's original remaining lifetime.
 const observedAt=Math.ceil(Math.max(life.observedAt,tick)),expiresAt=life.expiresAt;
 if(!Number.isFinite(observedAt)||Math.abs(observedAt)>8640000000000000||Math.abs(expiresAt)>8640000000000000||expiresAt-observedAt>7*86400000)invalid(503,'DEVICE_RESULT_CLOCK_UNAVAILABLE','Current result time is unavailable.');
 if(observedAt>=expiresAt)invalid(410,'DEVICE_RESULT_SOURCE_EXPIRED','Original result evidence expired.');
 return Object.freeze({document:retained.output,lifecycle:Object.freeze({observedAt:new Date(observedAt).toISOString(),expiresAt:new Date(expiresAt).toISOString()})});
}
