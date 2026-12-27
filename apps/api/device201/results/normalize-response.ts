/** Original controller response correlation, read-only; no expected comparison input. */
import {DeviceFault,closed,type Action,type JsonObject} from '../types';
function itemKey(item:any):string{return JSON.stringify([item?.component?.name,item?.component?.instance??'',item?.component?.evse??null,item?.variable?.name,item?.variable?.instance??'',item?.attributeType??'Actual']);}
export function normalizeOriginalControlResponse(action:Action,payload:any,request:JsonObject):JsonObject{
 if(action==='Reset'||action==='ChangeAvailability'){closed(payload,['status','statusInfo']);if(!['Accepted','Rejected','Scheduled'].includes(payload.status))throw new DeviceFault('RESPONSE_INVALID');return {status:payload.status};}
 const write=action==='SetVariables',name=write?'setVariableResult':'getVariableResult',requestItems=request[write?'setVariableData':'getVariableData'];closed(payload,[name]);const results=payload[name];if(!Array.isArray(results)||results.length!==requestItems.length)throw new DeviceFault('RESULT_CARDINALITY');const seen=new Set<string>();
 const values=results.map((item:any)=>{closed(item,['component','variable','attributeType','attributeStatus',...(write?['attributeStatusInfo']:['attributeStatusInfo','attributeValue'])]);const key=itemKey(item),matched=requestItems.find((v:any)=>itemKey(v)===key);if(!matched||seen.has(key)||item.attributeType!==(matched.attributeType??'Actual')||!['Accepted','Rejected','UnknownComponent','UnknownVariable','NotSupportedAttributeType',...(write?['RebootRequired']:[])].includes(item.attributeStatus))throw new DeviceFault('RESULT_CORRELATION');seen.add(key);
  const value={component:{...matched.component},variable:{...matched.variable},attributeType:item.attributeType,attributeStatus:item.attributeStatus} as JsonObject;
  if(!write&&item.attributeStatus==='Accepted'){
   if(typeof item.attributeValue!=='string'||Array.from(item.attributeValue).length>2500)throw new DeviceFault('VARIABLE_VALUE_UNSUPPORTED');
   // Only admitted nonsecret model domains can enter a public logical result.
   const n=matched.variable.name,v=item.attributeValue;
   if(n==='IndicatorEnabled'&&!['true','false'].includes(v)||n==='OutputLimit'&&(!/^(0|[1-9][0-9]{0,2})$/.test(v)||Number(v)>100)||n==='StartupMode'&&!['Eco','Normal'].includes(v)||n==='ImmutableLabel'&&v!=='EV Charging Lab virtual station'||['ItemsPerMessage','BytesPerMessage'].includes(n)&&!['16','16384'].includes(v))throw new DeviceFault('VARIABLE_VALUE_UNSUPPORTED');value.attributeValue=v;
  }return value;
 });return {[name]:values};
}
