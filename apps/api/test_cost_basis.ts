import {legacyRunSql} from './protocol_scope';
import {createHash} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {wholeRegister,EnergyFault,ENERGY_REVISION} from '../../packages/contracts/energy';
import {subtractUnsigned,compareUnsigned} from '../../packages/contracts/test_tariff_math';
import {sessionContext,projectSessions,type Frame,SESSION_EVIDENCE_REVISION} from './session_evidence';
import {BASELINE,TRANSPORT_REVISION,type Schemas} from './ocpp16';
import {modelResource,MODEL_REVISION} from './model_policy';
import {targetRevision} from './targets';
import type {Scope} from './store';

export const RETAINED_COST_BASIS_REVISION='local-retained-cost-basis@1';
const FRAME_LIMIT=4096;
const object=(value:any)=>value!==null && typeof value==='object' && !Array.isArray(value);
const identity=(value:any)=>typeof value==='string' && /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(value);
const fingerprint=(value:any)=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
type CostFrame=Frame&{validationReference:any;schemaFaultCode:string|null};

function canonical(value:any,depth=0,budget={nodes:0}):string{
 if(depth>32 || ++budget.nodes>30000)throw new Error('Retained record exceeds the bounded fingerprint structure.');
 if(value===null || typeof value==='string' || typeof value==='boolean')return JSON.stringify(value);
 if(typeof value==='number' && Number.isFinite(value))return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(item=>canonical(item,depth+1,budget)).join(',')+']';
 if(object(value))return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key],depth+1,budget)).join(',')+'}';
 throw new Error('Unsupported retained record value.');
}
function attempt(id:string):{runId:string;sequence:string}{
 const match=typeof id==='string'?/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.([1-9][0-9]{0,18})$/.exec(id):null;
 if(!match || match[2].length===19 && match[2]>'9223372036854775807')throw new ControlError(400,'VALIDATION_FAILED','Use an original session-attempt identity.',{sessionId:'Use the retained run ID and original start sequence.'});
 return {runId:match![1],sequence:match![2]};
}
function stamp(value:any):string|null{
 const text=value instanceof Date?(Number.isFinite(value.getTime())?value.toISOString():''):value;
 if(typeof text!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(text))return null;
 const fraction=(text.split('.')[1] || '').replace(/Z$/,'');
 // Never silently round an original sub-millisecond capture to our ms clock.
 if(fraction.length>3 && /[1-9]/.test(fraction.slice(3)))return null;
 const parsed=Date.parse(text);if(!Number.isSafeInteger(parsed))return null;
 const normalized=new Date(parsed).toISOString();
 return normalized.slice(0,19)===text.slice(0,19)?normalized:null;
}
function whole(value:any):string|null{
 try{return String(wholeRegister(value));}catch(error){if(!(error instanceof EnergyFault))throw error;return null;}
}
function originalBinding(row:any):any{
 const snapshot=row.snapshot,model=snapshot?.model,target=snapshot?.target,station=snapshot?.station;
 let valid=false;
 try{
  // The query uses to_jsonb for the original model row. Normalize its SQL
  // timestamp exactly as node-postgres Date serialization did at admission;
  // timezone spelling and sub-ms DB precision are not definition changes.
  const originalModel={...row.originalModel,created_at:new Date(row.originalModel.created_at).toISOString()};
  const saved=JSON.parse(JSON.stringify(modelResource(originalModel))),savedTarget=targetRevision(row.originalTarget);
  const evses=model?.configuration?.evses;
  valid=object(snapshot) && snapshot.baseline===BASELINE && snapshot.transportRevision===TRANSPORT_REVISION &&
   object(station) && station.id===row.stationId && station.model_revision_id===model?.revisionId && station.target_revision_id===target?.revisionId &&
   identity(model?.revisionId) && identity(target?.revisionId) && fingerprint(model?.fingerprint) && fingerprint(target?.fingerprint) &&
   model.protocol==='OCPP 1.6J' && model.schemaRevision===MODEL_REVISION && model.runtimeCompatible===true && saved.runtimeCompatible===true &&
   canonical(model)===canonical(saved) && canonical(target)===canonical(savedTarget) &&
   Array.isArray(evses) && evses.length===1 && evses[0]?.evseId===1 && Array.isArray(evses[0].connectors) && evses[0].connectors.length===1 &&
   evses[0].connectors[0]?.connectorId===1 && evses[0].connectors[0]?.ocpp16ConnectorId===1;
 }catch{valid=false;}
 return {state:valid?'Known':'Unknown',reasonCodes:valid?[]:['LEGACY_PROVENANCE'],stationId:row.stationId,
  modelRevisionId:identity(model?.revisionId)?model.revisionId:null,modelFingerprint:fingerprint(model?.fingerprint)?model.fingerprint:null,
  targetRevisionId:identity(target?.revisionId)?target.revisionId:null,targetFingerprint:fingerprint(target?.fingerprint)?target.fingerprint:null,
  topology:valid?{evseId:1,connectorId:1,ocpp16ConnectorId:1}:null,historicalStationRevision:null,
  meaning:'Original admitted immutable model/target definitions and explicit topology, compared with their scoped saved revisions. No historical station.revision is inferred; current association eligibility belongs to the caller.'};
}
function frameReference(frame:CostFrame|undefined,schemas:Schemas):any{
 if(!frame)return null;
 const type=Array.isArray(frame.wire)?frame.wire[0]:null;
 let reference:any=null;try{if([2,3,4].includes(type) && canonical(frame.validationReference)===canonical(schemas.reference(frame.action,type)))reference=schemas.reference(frame.action,type);}catch{}
 const sequence=String(frame.sequence),ordinal=Number(frame.captureOrdinal);
 return {sequence:/^[1-9][0-9]{0,18}$/.test(sequence)?sequence:null,epoch:typeof frame.epoch==='string' && /^[a-f0-9-]{36}$/.test(frame.epoch)?frame.epoch:null,
  action:['StartTransaction','StopTransaction'].includes(frame.action)?frame.action:'Unavailable',direction:['in','out'].includes(frame.direction)?frame.direction:'Unavailable',
  captureOrdinal:Number.isSafeInteger(ordinal) && ordinal>0?String(ordinal):null,capturedAt:stamp(frame.capturedAt),validationReference:reference};
}

/** Caller owns an open transaction, exact-operation authorization and its final
 * current-grant checks. This reader never opens/ends a transaction or dispatches.
 * Fingerprints describe retained redacted records, never original raw-wire bytes.
 */
export async function retainedCostBasis(client:Client,scope:Scope,sessionId:string,schemas:Schemas):Promise<any>{
 const selected=attempt(sessionId),args=[scope.workspaceId,scope.environmentId,selected.runId];
 const row=(await client.query(`SELECT r.id AS "runId",r.station_id AS "stationId",r.state AS "runState",r.cleanup,r.gate AS "recordedGate",r.snapshot,
  r.expected_frame_count AS "expectedFrameCount",r.finished_at AS "finishedAt",
  (r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired,
  c.status AS "wireIntegrity",c.frame_count AS "wireFrameCount",to_jsonb(m) AS "originalModel",to_jsonb(t) AS "originalTarget",
  (SELECT count(*)::text FROM evlab.frames f WHERE(f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id)) AS "retainedFrameCount",
  (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.sequence::bigint),'[]'::jsonb) FROM(
   SELECT f.sequence::text,f.epoch,f.direction,f.action,f.wire,f.schema_valid AS "schemaValid",f.redaction_revision AS "redactionRevision",
    f.capture_ordinal::text AS "captureOrdinal",f.validation_reference AS "validationReference",f.schema_fault_code AS "schemaFaultCode",
    to_char(f.captured_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "capturedAt"
   FROM evlab.frames f WHERE(f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id) ORDER BY f.sequence LIMIT 4097)p) AS frames
  FROM evlab.runs r LEFT JOIN evlab.run_capture_integrity c ON(c.workspace_id,c.environment_id,c.id)=(r.workspace_id,r.environment_id,r.id)
  LEFT JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(r.workspace_id,r.environment_id,r.snapshot#>>'{model,revisionId}')
  LEFT JOIN evlab.targets t ON(t.workspace_id,t.environment_id,t.revision_id)=(r.workspace_id,r.environment_id,r.snapshot#>>'{target,revisionId}')
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND ${legacyRunSql('r')} FOR SHARE OF r`,args)).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Session attempt unavailable.');
 if(row.expired || row.wireIntegrity==='Expired')throw new ControlError(410,'EVIDENCE_EXPIRED','Session evidence expired under the seven-day retention policy.');
 const count=Number(row.retainedFrameCount),frames:CostFrame[]=Array.isArray(row.frames)?row.frames:[];
 if(!Number.isSafeInteger(count) || count>FRAME_LIMIT || frames.length>FRAME_LIMIT)throw new ControlError(503,'EVIDENCE_LIMIT','Session capture exceeds the reviewed local cost-basis bound.');
 const startIndex=frames.findIndex(frame=>String(frame.sequence)===selected.sequence && frame.direction==='out' && frame.action==='StartTransaction' && Array.isArray(frame.wire) && frame.wire[0]===2 && frame.wire[2]==='StartTransaction');
 if(startIndex<0)throw new ControlError(404,'NOT_FOUND','Session attempt unavailable.');
 const reasons:string[]=[];const add=(reason:string)=>{if(!reasons.includes(reason))reasons.push(reason);};
 const binding=originalBinding(row);if(binding.state!=='Known')add('LEGACY_PROVENANCE');
 if(row.wireIntegrity!=='Complete' || count!==frames.length || Number(row.wireFrameCount)!==count || Number(row.expectedFrameCount)!==count)add('SOURCE_INCOMPLETE');
 const ordinals=new Map<string,number>();let previousSequence='0';
 for(const frame of frames){
  const sequence=String(frame.sequence),ordinal=Number(frame.captureOrdinal),type=Array.isArray(frame.wire)?frame.wire[0]:null;
  try{
   if(!/^[1-9][0-9]{0,18}$/.test(sequence) || compareUnsigned(sequence,previousSequence)<=0)throw new Error('Sequence');previousSequence=sequence;
   if(typeof frame.epoch!=='string' || !/^[a-f0-9-]{36}$/.test(frame.epoch) || frame.redactionRevision!=='local-redaction@2' ||
      !Number.isSafeInteger(ordinal) || ordinal<1 || ordinal!==(ordinals.get(frame.epoch) || 0)+1 || !frame.validationReference)throw new Error('Provenance');
   ordinals.set(frame.epoch,ordinal);
   if(![2,3,4].includes(type) || typeof frame.wire[1]!=='string' || frame.schemaValid!==true || frame.schemaFaultCode!==null ||
      canonical(frame.validationReference)!==canonical(schemas.reference(frame.action,type)))throw new Error('Validation');
   if(type===2 && (frame.direction!=='out' || frame.wire.length!==4 || frame.wire[2]!==frame.action || !object(frame.wire[3])) ||
      type===3 && (frame.direction!=='in' || frame.wire.length!==3 || !object(frame.wire[2])) ||
      type===4 && (frame.direction!=='in' || frame.wire.length!==5))throw new Error('Envelope');
   if(schemas.reference(frame.action,type).kind==='unsupported-action')throw new Error('Unsupported');
  }catch{add('SOURCE_INCOMPLETE');add('LEGACY_PROVENANCE');}
 }
 const start=frames[startIndex],{request,exchange}=sessionContext(frames),startExchange=exchange(startIndex),startResponse=startExchange.response as CostFrame|undefined;
 const summary=projectSessions({runId:row.runId,stationId:row.stationId,runState:row.runState,cleanup:row.cleanup},frames).find(item=>item.startRequestSequence===selected.sequence);
 const startPayload=start.wire[3],startResult=startResponse?.wire[2];
 let startAccepted=request(start,'StartTransaction') && startPayload?.connectorId===1 && startExchange.kind==='normal' && object(startResult) && startResult.idTagInfo?.status==='Accepted' && Number.isSafeInteger(startResult.transactionId);
 if(startExchange.kind==='ambiguous')add('AMBIGUOUS_CORRELATION');
 if(!startAccepted)add('START_NOT_ACCEPTED');
 let stops:{frame:CostFrame;response:CostFrame;index:number}[]=[];
 if(startAccepted){
  const repeatedStarts=frames.filter((frame,index)=>index!==startIndex && frame.epoch===start.epoch && request(frame,'StartTransaction') && exchange(index).kind==='normal' && exchange(index).response?.wire[2]?.idTagInfo?.status==='Accepted' && exchange(index).response?.wire[2]?.transactionId===startResult.transactionId);
  if(repeatedStarts.length){add('AMBIGUOUS_CORRELATION');startAccepted=false;}
  for(let index=startIndex+1;index<frames.length;index++){
   const frame=frames[index];if(frame.epoch!==start.epoch || !request(frame,'StopTransaction') || frame.wire[3].transactionId!==startResult.transactionId)continue;
   const observed=exchange(index);if(observed.kind==='ambiguous')add('AMBIGUOUS_CORRELATION');
   if(observed.kind==='normal' && observed.response)stops.push({frame,response:observed.response as CostFrame,index});
  }
 }
 if(stops.length>1)add('AMBIGUOUS_CORRELATION');
 const stop=stops.length===1?stops[0].frame:undefined,stopResponse=stops.length===1?stops[0].response:undefined;
 if(!stop)add('STOP_NOT_ACKNOWLEDGED');
 if(stop && startResponse && Number(stop.captureOrdinal)<=Number(startResponse.captureOrdinal))add('AMBIGUOUS_CORRELATION');
 const begin=whole(startPayload?.meterStart),end=stop?whole(stop.wire[3].meterStop):null;
 if(startAccepted && stop && (begin===null || end===null))add('SOURCE_INCOMPLETE');
 let inventoryFingerprint:string|null=null;
 try{
  const hash=createHash('sha256');hash.update(canonical({revision:RETAINED_COST_BASIS_REVISION,scope:{workspaceId:scope.workspaceId,environmentId:scope.environmentId},sessionId,
   run:{id:row.runId,stationId:row.stationId,runState:row.runState,cleanup:row.cleanup,expectedFrameCount:row.expectedFrameCount,wireIntegrity:row.wireIntegrity},
   original:{baseline:row.snapshot?.baseline ?? null,transportRevision:row.snapshot?.transportRevision ?? null,station:row.snapshot?.station ?? null,model:row.snapshot?.model ?? null,target:row.snapshot?.target ?? null}}));
  for(const frame of frames){hash.update('\n');hash.update(canonical({sequence:String(frame.sequence),epoch:frame.epoch,direction:frame.direction,action:frame.action,wire:frame.wire,
   schemaValid:frame.schemaValid,redactionRevision:frame.redactionRevision,captureOrdinal:frame.captureOrdinal ?? null,validationReference:frame.validationReference ?? null,schemaFaultCode:frame.schemaFaultCode ?? null,capturedAt:frame.capturedAt}));}
  inventoryFingerprint=hash.digest('hex');
 }catch{add('SOURCE_INCOMPLETE');}
 const global=reasons.filter(reason=>['LEGACY_PROVENANCE','SOURCE_INCOMPLETE','AMBIGUOUS_CORRELATION'].includes(reason));
 const qualifying=global.length===0 && startAccepted && !!stop && !!stopResponse && begin!==null && end!==null;
 let energyWh:string|null=null,elapsedMs:string|null=null;
 const energyReasons=global.slice(),timeReasons=global.slice(),sessionReasons=global.slice();
 for(const reason of reasons.filter(value=>['START_NOT_ACCEPTED','STOP_NOT_ACKNOWLEDGED'].includes(value))){energyReasons.push(reason);timeReasons.push(reason);sessionReasons.push(reason);}
 if(qualifying){
  if(compareUnsigned(end!,begin!)>=0 && summary?.stopAcknowledged && summary.stopRequestSequence===String(stop!.sequence))energyWh=subtractUnsigned(end!,begin!);
  else energyReasons.push('ENERGY_UNAVAILABLE');
 }
 const startedAt=stamp(start.capturedAt),stoppedAt=stop?stamp(stop.capturedAt):null,startAcknowledgedAt=startResponse?stamp(startResponse.capturedAt):null,stopAcknowledgedAt=stopResponse?stamp(stopResponse.capturedAt):null;
 if(qualifying){
  if(startedAt && stoppedAt && startAcknowledgedAt && stopAcknowledgedAt){
   const duration=Date.parse(stoppedAt)-Date.parse(startedAt);
   if(Number.isSafeInteger(duration) && duration>=0 && Date.parse(startAcknowledgedAt)>=Date.parse(startedAt) &&
      Date.parse(stoppedAt)>=Date.parse(startAcknowledgedAt) && Date.parse(stopAcknowledgedAt)>=Date.parse(stoppedAt))elapsedMs=String(duration);
  }
  if(elapsedMs===null)timeReasons.push('TIME_UNAVAILABLE');
 }
 if(energyWh===null && !energyReasons.length)energyReasons.push('ENERGY_UNAVAILABLE');
 if(elapsedMs===null && !timeReasons.length)timeReasons.push('TIME_UNAVAILABLE');
 if(!qualifying && !sessionReasons.length)sessionReasons.push('SOURCE_INCOMPLETE');
 const final=(await client.query(`SELECT(evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired
  FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${legacyRunSql('runs')}`,args)).rows[0];
 if(!final)throw new ControlError(404,'NOT_FOUND','Session attempt unavailable.');
 if(final.expired)throw new ControlError(410,'EVIDENCE_EXPIRED','Session evidence expired during cost-basis preparation.');
 const quantity=(value:string|null,codes:string[])=>({state:value===null?'Unknown':'Known',value,reasonCodes:[...new Set(codes)]});
 const reasonCodes=[...new Set([...reasons,...energyReasons,...timeReasons,...sessionReasons])];
 return {revision:RETAINED_COST_BASIS_REVISION,state:energyWh!==null && elapsedMs!==null && qualifying?'Known':'Unknown',reasonCodes,
  scope:{workspaceId:scope.workspaceId,environmentId:scope.environmentId},sessionId,runId:row.runId,startRequestSequence:selected.sequence,stationId:row.stationId,
  source:'Simulated',protocol:'OCPP 1.6J',runState:row.runState,cleanup:row.cleanup,recordedGate:row.recordedGate,originalBinding:binding,
  evidenceRevision:SESSION_EVIDENCE_REVISION,meteringRevision:ENERGY_REVISION,energyWh,elapsedMs,
  quantities:{energy:quantity(energyWh,energyReasons),elapsed:quantity(elapsedMs,timeReasons),session:quantity(qualifying?'1':null,sessionReasons)},
  clock:'ElapsedCaptureTime',startedAt,stoppedAt,startAcknowledgedAt,stopAcknowledgedAt,
  endpoints:{startRequest:frameReference(start,schemas),startResponse:frameReference(startResponse,schemas),stopRequest:frameReference(stop,schemas),stopResponse:frameReference(stopResponse,schemas)},
  wireIntegrity:row.wireIntegrity || 'Unverified',retainedFrameCount:count,inventoryFingerprint,
  fingerprintMeaning:'Scope-bound canonical retained redacted records, original validation metadata and critical admitted bindings; not original raw-wire-byte hashes. Transient evaluation time is excluded.'};
}
