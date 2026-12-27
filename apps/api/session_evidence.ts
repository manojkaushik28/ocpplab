import {aggregateEnergy,deliveredWh,EnergyFault,wholeRegister,ENERGY_REVISION} from '../../packages/contracts/energy';
export const SESSION_EVIDENCE_REVISION='local-session-evidence@2';
const object=(value:any)=>value!==null && typeof value==='object' && !Array.isArray(value);
const safeRegister=(value:any):number|null=>{try{return wholeRegister(value);}catch(error){if(!(error instanceof EnergyFault))throw error;return null;}};
export type Frame={sequence:string|number;epoch:string;direction:string;action:string;wire:any;schemaValid:boolean;redactionRevision:string;captureOrdinal?:string|null;capturedAt:any};
type Exchange={kind:'normal'|'error'|'invalid'|'missing'|'ambiguous'|'legacy';response?:Frame};
// Inputs are the retained, ordered database captures in one verified scope/run.
// Precise original aliases are required; scrubbed legacy IDs cannot be guessed.
export function sessionContext(frames:Frame[]){
 const groups=new Map<string,{requests:number[];responses:number[]}>();
 const key=(f:Frame)=>JSON.stringify([f.epoch,f.action,f.wire[1]]);
 const request=(f:Frame,action?:string)=>f.direction==='out' && f.schemaValid && Array.isArray(f.wire) && f.wire[0]===2 && f.wire[2]===f.action && (!action || f.action===action) && object(f.wire[3]);
 for(let i=0;i<frames.length;i++){
  const f=frames[i];if(!Array.isArray(f.wire) || typeof f.wire[1]!=='string')continue;
  const k=key(f),group=groups.get(k) || {requests:[],responses:[]};groups.set(k,group);
  if(f.direction==='out' && f.wire[0]===2)group.requests.push(i);
  if(f.direction==='in' && [3,4].includes(f.wire[0]))group.responses.push(i);
 }
 const exchange=(index:number):Exchange=>{
  const req=frames[index];if(req.redactionRevision!=='local-redaction@2')return {kind:'legacy'};
  const group=groups.get(key(req));if(!group || group.requests.length!==1 || group.responses.length>1)return {kind:'ambiguous'};
  if(!group.responses.length)return {kind:'missing'};
  const position=group.responses[0],response=frames[position];
  if(response.redactionRevision!=='local-redaction@2')return {kind:'legacy',response};
  if(position<=index || req.captureOrdinal && response.captureOrdinal && Number(response.captureOrdinal)<=Number(req.captureOrdinal))return {kind:'ambiguous',response};
  if(!response.schemaValid)return {kind:'invalid',response};
  return {kind:response.wire[0]===3?'normal':'error',response};
 };
 return {request,exchange};
}
export function projectSessions(run:any,frames:Frame[]):any[]{
 const {request,exchange}=sessionContext(frames);
 const items=[];
 for(let i=0;i<frames.length;i++){
  const start=frames[i];if(!request(start,'StartTransaction'))continue;
  const result=exchange(i),payload=result.response?.wire[2];
  const accepted=result.kind==='normal' && object(payload) && payload.idTagInfo?.status==='Accepted' && Number.isSafeInteger(payload.transactionId);
  const base=safeRegister(start.wire[3].meterStart),transactionId=accepted?payload.transactionId:null;
  let state=result.kind==='error'?'Start failed':result.kind==='normal' && object(payload) && typeof payload.idTagInfo?.status==='string' && payload.idTagInfo.status!=='Accepted'?'Start rejected':'Start unconfirmed';
  let register:number|null=null,energyRequest:Frame|undefined,energyResponse:Frame|undefined,stopRequest:Frame|undefined,stopResponse:Frame|undefined;
  let lastError=result.kind==='error'?String(result.response!.wire[2]):null,stopAcknowledged=false;
  if(accepted){
   state='Start acknowledged';
   for(let j=i+1;j<frames.length;j++){
    const f=frames[j];if(f.epoch!==start.epoch || !request(f) || !['MeterValues','StopTransaction'].includes(f.action) || f.wire[3].transactionId!==transactionId)continue;
    const observed=exchange(j);
    if(f.action==='StopTransaction'){
     stopRequest=f;stopResponse=observed.response;
     if(observed.kind==='error'){lastError=String(observed.response!.wire[2]);state='Stop failed';continue;}
     if(observed.kind!=='normal'){state='Stop unconfirmed';continue;}
     const value=safeRegister(f.wire[3].meterStop);
     if(base===null || value===null || value<base || register!==null && value<register){state='Stop unconfirmed';continue;}
     register=value;energyRequest=f;energyResponse=observed.response;stopAcknowledged=true;state='Stop acknowledged';break;
    }
    if(observed.kind!=='normal' || f.wire[3].connectorId!==1 || !Array.isArray(f.wire[3].meterValue))continue;
    let next:number|null=register;let valid=true,found=false;
    try{
     for(const meter of f.wire[3].meterValue){
      if(!Array.isArray(meter?.sampledValue)){valid=false;break;}
      for(const sample of meter.sampledValue){const value=aggregateEnergy(sample);if(value===null)continue;if(base===null || value<base || next!==null && value<next){valid=false;break;}next=value;found=true;}
      if(!valid)break;
     }
    }catch(error){if(!(error instanceof EnergyFault))throw error;valid=false;}
    if(valid && found){register=next;energyRequest=f;energyResponse=observed.response;}
   }
   if(!stopAcknowledged && !stopRequest && !['Running','Queued'].includes(run.runState))state='No retained stop acknowledgment';
  }
  const precise=result.kind!=='legacy' && result.kind!=='ambiguous';
  items.push({runId:run.runId,stationId:run.stationId,stationIdentity:run.stationIdentity,source:'Simulated',transactionId,
   sessionEvidenceId:run.runId+'#frame-'+start.sequence,state,startAcknowledged:accepted,stopAcknowledged,
   energyWh:accepted && base!==null && register!==null?deliveredWh(base,register):null,meterStartWh:accepted?base:null,meterRegisterWh:register,
   energySource:energyResponse?'Acknowledged simulated aggregate register':'Unavailable',energyObservedAt:energyResponse?.capturedAt || null,
   energyRequestSequence:energyRequest?String(energyRequest.sequence):null,energyResponseSequence:energyResponse?String(energyResponse.sequence):null,
   startRequestSequence:String(start.sequence),startResponseSequence:result.response?String(result.response.sequence):null,
   stopRequestSequence:stopRequest?String(stopRequest.sequence):null,stopResponseSequence:stopResponse?String(stopResponse.sequence):null,
   correlationState:precise?'Original scoped message identity':'Unavailable legacy or ambiguous identity',lastProtocolError:lastError,
   evidenceRevision:SESSION_EVIDENCE_REVISION,meteringRevision:ENERGY_REVISION,runState:run.runState,cleanup:run.cleanup,createdAt:run.createdAt,finishedAt:run.finishedAt});
 }
 return items;
}
