import {EvidenceRedactor,REDACTION_REVISION} from './evidence';
import {LOCAL_ACTIONS} from './ocpp16';
import {ControlError} from '../../packages/contracts/local';
const privateKey=(key:string)=>{const name=key.replace(/[_ -]/g,'').toLowerCase();return !['idtaginfo','idtokeninfo'].includes(name) && /idtag|authorization|credentials|username|password|secret|token|iccid|imsi|serial|privatekey|apikey|accesskey|cookie|sessionid|emaid|licenseplate|email|certificate|vin/i.test(name);};
const protectedValue=(value:any)=>typeof value==='string' && /^\[REDACTED(?::[a-f0-9]{12}:\d{1,3})?\]$/.test(value);
// Read-side masking preserves aliases already persisted by the capture policy.
// It never invents a past alias dictionary or touches original verdict/time.
export function readEvidence(value:any,scope:string):any{
 const redactor=new EvidenceRedactor(scope);let nodes=0;
 const copy=(item:any,depth=0):any=>{
  if(depth>32 || ++nodes>20000)throw new ControlError(503,'EVIDENCE_UNAVAILABLE','Evidence exceeds the safe display bound.');
  if(typeof item==='string')return redactor.text(item);
  if(Array.isArray(item))return item.map(v=>copy(v,depth+1));
  if(item && typeof item==='object'){
   const result:Record<string,any>=Object.create(null);
   for(const key of Object.keys(item))result[redactor.text(key)]=privateKey(key)?(protectedValue(item[key])?item[key]:'[REDACTED]'):copy(item[key],depth+1);
   return result;
  }
  return item;
 };
 return copy(value);
}
export function displayCapture(row:any,scope:string):any{
 let wire=Array.isArray(row.wire)?row.wire.slice():[];
 if(wire[0]===4){wire[3]='[REDACTED ERROR DESCRIPTION]';wire[4]={redacted:true};}
 if(!row.schemaValid && wire.length)wire[wire[0]===2?3:2]={redacted:true,reason:'Invalid payload omitted'};
 const action=LOCAL_ACTIONS.includes(row.action)?row.action:'Unsupported';
 if(action==='Unsupported' && wire[0]===2)wire[2]='[REDACTED ACTION]';
 wire=readEvidence(wire,scope);
 return {...row,wire,action,messageId:typeof wire[1]==='string'?wire[1]:null,
  captureOrdinal:row.captureOrdinal || null,validationReference:row.validationReference || null,schemaFaultCode:row.schemaFaultCode || null,
  provenanceState:row.captureOrdinal && row.validationReference?'Observed':'LegacyUnavailable',
  redactionRevision:row.redactionRevision || 'legacy-key-mask@1',displayRedactionRevision:REDACTION_REVISION,schemaVerdictSource:'original-wire'};
}
