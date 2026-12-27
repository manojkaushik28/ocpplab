import {aggregateEnergy,deliveredWh,energyRegister,wholeRegister,EnergyFault,ENERGY_REVISION} from '../../packages/contracts/energy';
import {projectSessions,sessionContext,type Frame} from './session_evidence';
export const SESSION_HISTORY_REVISION='local-session-history@1';
const timestamp=(value:any,normalize=false):string|null=>{
 const text=value instanceof Date?(Number.isFinite(value.getTime())?value.toISOString():null):value;if(typeof text!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(text) || !Number.isFinite(Date.parse(text)))return null;
 if(new Date(text.slice(0,10)+'T00:00:00Z').toISOString().slice(0,10)!==text.slice(0,10) || Number(text.slice(11,13))>23 || Number(text.slice(14,16))>59 || Number(text.slice(17,19))>59)return null;return normalize?new Date(text).toISOString():text;
};
const power=(sample:any):number|null=>{
 if(sample?.measurand!=='Power.Active.Import' || sample.phase!==undefined)return null;
 if(sample.format!==undefined && sample.format!=='Raw' || !['W','kW'].includes(sample.unit))throw new EnergyFault('NotSupported','Power unit/format unavailable.');
 return energyRegister(sample.value,sample.unit==='kW'?'kWh':'Wh').wh;
};
export function sessionIdentity(runId:string,sequence:string):string{return runId+'.'+sequence;}
export function measurementHistory(run:any,frames:Frame[],sequence:string):any{
 const summary=projectSessions(run,frames).find(row=>row.startRequestSequence===sequence);if(!summary)return null;
 const startIndex=frames.findIndex(frame=>String(frame.sequence)===sequence),start=frames[startIndex],{request,exchange}=sessionContext(frames),points:any[]=[];let register:number|null=summary.meterStartWh;
 const add=(req:Frame,response:Frame|undefined,kind:string,body:any,energy:number|null,watts:number|null,energyReason:string,powerReason:string)=>{
  if(points.length>=2048)return;
  points.push({ordinal:points.length+1,kind,capturedAt:timestamp(req.capturedAt,true),acknowledgedAt:response?timestamp(response.capturedAt,true):null,payloadTimestamp:timestamp(body?.timestamp),epoch:req.epoch,requestSequence:String(req.sequence),responseSequence:response?String(response.sequence):null,energyRegisterWh:energy,deliveredEnergyWh:energy===null || summary.meterStartWh===null?null:deliveredWh(summary.meterStartWh,energy),powerW:watts,sourceEnergyUnits:kind!=='Meter'?['Wh']:[...new Set((Array.isArray(body?.sampledValue)?body.sampledValue:[]).filter((sample:any)=>(sample.measurand??'Energy.Active.Import.Register')==='Energy.Active.Import.Register' && sample.phase===undefined).map((sample:any)=>['Wh','kWh'].includes(sample.unit??'Wh')?sample.unit??'Wh':'Unsupported'))],sourcePowerUnits:[...new Set((Array.isArray(body?.sampledValue)?body.sampledValue:[]).filter((sample:any)=>sample.measurand==='Power.Active.Import' && sample.phase===undefined).map((sample:any)=>['W','kW'].includes(sample.unit)?sample.unit:'Unsupported/unspecified'))],energyStatus:energy===null?'Gap':'Acknowledged',powerStatus:watts===null?'Unknown':'Acknowledged',energyReason,powerReason});
 };
 const startExchange=exchange(startIndex);add(start,startExchange.response,'Start',start.wire[3],summary.startAcknowledged?summary.meterStartWh:null,null,summary.startAcknowledged && summary.meterStartWh!==null?'Accepted start register':'Start was not uniquely acknowledged as accepted','No measured power in a start register');
 let truncated=false;
 if(summary.startAcknowledged)for(let i=startIndex+1;i<frames.length;i++){
  const frame=frames[i];if(frame.epoch!==start.epoch || !request(frame) || !['MeterValues','StopTransaction'].includes(frame.action) || frame.wire[3].transactionId!==summary.transactionId)continue;
  if(points.length>=2048){truncated=true;break;}
  const observed=exchange(i),body=frame.wire[3];
  if(observed.kind!=='normal'){
   add(frame,observed.response,frame.action==='MeterValues'?'Meter':'Stop',body,null,null,'Unqualified '+observed.kind+' acknowledgment','No qualified power acknowledgment');continue;
  }
  if(frame.action==='StopTransaction'){
   let value:number|null=null;try{const candidate=wholeRegister(body.meterStop);if(summary.meterStartWh!==null && candidate>=summary.meterStartWh && (register===null || candidate>=register))value=candidate;}catch(error){if(!(error instanceof EnergyFault))throw error;}
   add(frame,observed.response,'Stop',body,value,null,value===null?'Unsafe or decreasing stop register':'Acknowledged stop register','No measured power in a stop register');if(value!==null){register=value;break;}continue;
  }
  if(body.connectorId!==1 || !Array.isArray(body.meterValue)){add(frame,observed.response,'Meter',body,null,null,'Unsupported connector or meter batch','Unsupported meter batch');continue;}
  const batch:any[]=[];let next=register,validEnergy=true,energyReason='No supported aggregate energy sample';
  for(const meter of body.meterValue){
   if(!Array.isArray(meter?.sampledValue)){validEnergy=false;break;}
   let energy:number|null=null,watts:number|null=null,powerReason='No supported aggregate power sample',powerCount=0,powerInvalid=false;
   for(const sample of meter.sampledValue){
    try{const value=aggregateEnergy(sample);if(value!==null){if(summary.meterStartWh===null || value<summary.meterStartWh || next!==null && value<next){validEnergy=false;energyReason='Decreasing or unsafe aggregate register';}else{energy=value;next=value;}}}catch(error){if(!(error instanceof EnergyFault))throw error;validEnergy=false;energyReason='Unsupported or unsafe aggregate register';}
    try{const value=power(sample);if(value!==null){powerCount++;watts=value;powerReason='Acknowledged aggregate imported power';}}catch(error){if(!(error instanceof EnergyFault))throw error;powerInvalid=true;watts=null;powerReason='Unsupported or unsafe power unit/format';}
   }
   if(powerCount>1){watts=null;powerReason='Ambiguous multiple aggregate power samples';}if(powerInvalid)watts=null;batch.push({meter,energy,watts,powerReason});
  }
  if(!batch.length){add(frame,observed.response,'Meter',body,null,null,'No supported aggregate energy sample','No supported aggregate power sample');continue;}
  for(const row of batch){if(points.length>=2048){truncated=true;break;}const value=validEnergy?row.energy:null;add(frame,observed.response,'Meter',row.meter,value,row.watts,value!==null?'Acknowledged aggregate energy register':energyReason,row.powerReason);}
  if(validEnergy)register=next;
 }
 return {revision:SESSION_HISTORY_REVISION,id:sessionIdentity(run.runId,sequence),summary,measurements:{revision:'local-session-measurements@1',meteringRevision:ENERGY_REVISION,points,truncated,units:{energy:'Wh',power:'W'},clock:'capturedAt is the original outbound capture wall time; acknowledgedAt is its original reply capture; payloadTimestamp is the separately supplied protocol clock, not a replacement wall clock.',gapPolicy:'Nulls are gaps/unknown values, never zero. No interpolation, configured power or energy-derived instantaneous power is provided.',pricing:{state:'Unavailable',currency:null,cost:null,meaning:'No reviewed tariff or calculation is attached; absent price is not free charging.'}}};
}
