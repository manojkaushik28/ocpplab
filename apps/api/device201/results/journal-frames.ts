/** Inactive closed frame projection. The caller must separately prove the
 * whole retained inventory and current exact-operation authority under locks. */
import type {CapturedFrame} from './normalized-evidence';
import {projectDeviceJournalPayload} from './journal-payload';
import {BASELINE,PROFILE,RECEIPT} from '../source/types';
import {freeze} from '../types';

type Ref=Readonly<{kind:string;id:string;fingerprint:string}>;
export type JournalFrame=Readonly<{
 source:Ref;wire:Ref;wireEpoch:number;role:'Station'|'CSMS';direction:'Inbound'|'Outbound';
 stage:'Written'|'Received';action:string;type:2|3|4;wallTimestamp:string;logicalTimestamp:string;
 payload:Readonly<Record<string,unknown>>;
 validation:Readonly<{valid:boolean;kind:'PayloadSchema'|'RpcErrorEnvelope';faultCode:string|null;buildId:string;manifestSha256:string}>;
}>;
export type JournalFrames=Readonly<{
 kind:'ProjectedFrames';coverage:'ClosedSelectedFieldsOnly';ordering:'OriginalCaptureEnumerationNotCrossClockChronology';
 frames:readonly JournalFrame[];
}>|Readonly<{kind:'Unavailable';reason:'JOURNAL_FRAMES_UNSUPPORTED'|'JOURNAL_FRAMES_LIMIT'}>;
const UNSUPPORTED=Symbol('journal frames unsupported'),LIMIT=Symbol('journal frames limit');
function need(ok:unknown):asserts ok{if(!ok)throw UNSUPPORTED;}
function bounded(ok:unknown):asserts ok{if(!ok)throw LIMIT;}
const FRAME_KEYS=['kind','source','wire','wireEpoch','role','direction','stage','action','type','wallTimestamp','logicalTimestamp','projection','omissions','payload','validation','basis'];
const VALIDATION_KEYS=['valid','kind','faultCode','schemaId','schemaPath','schemaSha256','buildId','manifestSha256','profile','baseline','receiptSha256'];
const FAULTS=['FRAME_INVALID','PAYLOAD_SCHEMA_INVALID','FORMAT_INVALID','TYPE_INVALID','OCCURRENCE_INVALID','PROPERTY_INVALID','UNSUPPORTED_ACTION','FIXTURE_SCHEMA_INVALID'];
function record(input:unknown,keys:readonly string[]):Record<string,any>{
 need(input!==null&&typeof input==='object'&&!Array.isArray(input));
 const proto=Object.getPrototypeOf(input);need(proto===Object.prototype||proto===null);
 const own=Reflect.ownKeys(input);need(own.length===keys.length&&own.every(k=>typeof k==='string'&&keys.includes(k)));
 const out=Object.create(null);
 for(const key of keys){const d=Object.getOwnPropertyDescriptor(input,key);need(d&&Object.hasOwn(d,'value')&&d.enumerable);out[key]=d.value;}
 return out;
}
function array(input:unknown,max:number):unknown[]{
 need(Array.isArray(input)&&Object.getPrototypeOf(input)===Array.prototype);
 const d=Object.getOwnPropertyDescriptor(input,'length');need(d&&Object.hasOwn(d,'value'));
 const length=d.value;need(Number.isSafeInteger(length)&&length>=0);bounded(length<=max);
 need(Reflect.ownKeys(input).length===length+1);const out=[];
 for(let i=0;i<length;i++){const item=Object.getOwnPropertyDescriptor(input,String(i));need(item&&Object.hasOwn(item,'value')&&item.enumerable);out.push(item.value);}
 return out;
}
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.exec(v)?.[0]===v;
function reference(input:unknown,kind:string):Ref{
 const r=record(input,['kind','id','fingerprint']);need(r.kind===kind&&typeof r.id==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.exec(r.id)?.[0]===r.id&&digest(r.fingerprint));
 return {kind:r.kind,id:r.id,fingerprint:r.fingerprint};
}
function time(v:unknown):string{
 need(typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.exec(v)?.[0]===v&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v);return v;
}
function validation(input:unknown,action:string,type:2|3|4):JournalFrame['validation']{
 const v=record(input,VALIDATION_KEYS);
 need(typeof v.valid==='boolean'&&(v.valid?v.faultCode===null:FAULTS.includes(v.faultCode))&&digest(v.buildId)&&digest(v.manifestSha256));
 need(v.profile===PROFILE&&v.baseline===BASELINE&&v.receiptSha256===RECEIPT);
 if(type===4)need(v.kind==='RpcErrorEnvelope'&&v.schemaId===null&&v.schemaPath===null&&v.schemaSha256===null);
 else need(v.kind==='PayloadSchema'&&typeof v.schemaId==='string'&&v.schemaId.length>=1&&v.schemaId.length<=512&&v.schemaPath==='schemas/'+action+(type===2?'Request':'Response')+'.json'&&digest(v.schemaSha256));
 return {valid:v.valid,kind:v.kind,faultCode:v.faultCode,buildId:v.buildId,manifestSha256:v.manifestSha256};
}
/** Fresh explicit fields only; neither this type nor its output is authority. */
export function projectDeviceJournalFrames(input:readonly CapturedFrame[]):JournalFrames{
 try{
  const items=array(input,4096),frames:JournalFrame[]=[],seen=new Set<string>(),wires=new Map<string,string>();
  const out={kind:'ProjectedFrames' as const,coverage:'ClosedSelectedFieldsOnly' as const,ordering:'OriginalCaptureEnumerationNotCrossClockChronology' as const,frames};
  let bytes=Buffer.byteLength(JSON.stringify(out));
  for(const item of items){
   const f=record(item,FRAME_KEYS);need(f.kind==='CapturedFrame'&&f.projection==='Supported'&&array(f.omissions,32).length===0);
   const source=reference(f.source,'DeviceFrame'),wire=reference(f.wire,'WireIdentity');
   need(!seen.has(source.id));seen.add(source.id);
   need(Number.isSafeInteger(f.wireEpoch)&&f.wireEpoch>=1&&f.wireEpoch<=999999);
   need(['Station','CSMS'].includes(f.role)&&['Inbound','Outbound'].includes(f.direction)&&f.stage===(f.direction==='Outbound'?'Written':'Received'));
   need([2,3,4].includes(f.type)&&f.basis===(f.type===4?'OriginalRpcErrorEnvelope':'OriginalFrameAndSelectedPayload'));
   const payload=projectDeviceJournalPayload(f.action,f.type,f.payload);
   if(payload.kind==='Unavailable'){if(payload.reason==='JOURNAL_PAYLOAD_LIMIT')throw LIMIT;throw UNSUPPORTED;}
   const binding=JSON.stringify([wire.fingerprint,f.action,f.wireEpoch]),previous=wires.get(wire.id);need(previous===undefined||previous===binding);wires.set(wire.id,binding);
   const frame:JournalFrame={source,wire,wireEpoch:f.wireEpoch,role:f.role,direction:f.direction,stage:f.stage,action:f.action,type:f.type,
    wallTimestamp:time(f.wallTimestamp),logicalTimestamp:time(f.logicalTimestamp),payload:payload.payload,validation:validation(f.validation,f.action,f.type)};
   bytes+=Buffer.byteLength(JSON.stringify(frame))+(frames.length?1:0);bounded(bytes<=16777216);frames.push(frame);
  }
  bounded(Buffer.byteLength(JSON.stringify(out))<=16777216);return freeze(out);
 }catch(error){return freeze({kind:'Unavailable',reason:error===LIMIT?'JOURNAL_FRAMES_LIMIT':'JOURNAL_FRAMES_UNSUPPORTED'});}
}
