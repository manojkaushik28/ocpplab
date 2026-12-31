/** Transient local selected-schema checks. No transport, storage or execution proof. */
import {readFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Schemas,BASELINE,LOCAL_ACTIONS} from '../ocpp16';
import {Ocpp201Validation,Ocpp201ValidationFault} from '../ocpp201_validation';
import {Device201Validation,DEVICE_PROFILE,DEVICE_PROTOCOL,DEVICE_BASELINE,STATION_ACTIONS,CONTROL_ACTIONS} from '../device201/profile';
import {canonicalTraceEnvelopes,type SanitizedTrace,type TraceEvent} from '../../../packages/contracts/imported_trace';

import type {LocalTracePayloadStatus,LocalTracePayloadIssue,LocalTracePayloadVerdict,LocalTracePayloadProvenance} from '../../../packages/contracts/trace_payload_records';
export type {LocalTracePayloadStatus,LocalTracePayloadIssue,LocalTracePayloadVerdict,LocalTracePayloadProvenance} from '../../../packages/contracts/trace_payload_records';
export type LocalTracePayloadValidation=Readonly<{provenance:LocalTracePayloadProvenance;recheck():void;validateBatch(envelope:SanitizedTrace,payloads:readonly unknown[]):readonly LocalTracePayloadVerdict[]}>;
export class LocalTracePayloadValidationFault extends Error{
 constructor(readonly code:'TRACE_PRIVATE_VALIDATOR_UNAVAILABLE'|'TRACE_VALIDATION_BINDING_INVALID'|'TRACE_VALIDATION_PAYLOAD_NOT_JSON'){super(code);this.name='LocalTracePayloadValidationFault';}
}
const MANIFEST16='819127cccb37d8b2fe0daaa61d562fdfca1e0669ab3e7eab73160d435c15523e';
const issues:readonly LocalTracePayloadIssue[]=['ProtocolError','TypeConstraintViolation','OccurrenceConstraintViolation','PropertyConstraintViolation','FormationViolation'];
function fault(code:LocalTracePayloadValidationFault['code']):never{throw new LocalTracePayloadValidationFault(code);}
const digest=(v:Buffer)=>createHash('sha256').update(v).digest('hex');
function selected16():Schemas{
 const path='docs/standards/ocpp16-baseline-candidate.json',s=lstatSync(path);
 if(s.isSymbolicLink()||!s.isFile()||s.size>256000||digest(readFileSync(path))!==MANIFEST16)fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');
 return new Schemas();
}
/** Inspect data descriptors only: no caller getter or toJSON is executed here.
 * Engine limits are local unchecked coverage, never a schema rejection. */
function payloadWithinLimits(payload:unknown):boolean{
 let nodes=0,limited=false;const ancestors=new Set<object>();
 function visit(value:unknown,depth:number):void{
  if(++nodes>4096||depth>16){limited=true;return;}
  if(value===null||typeof value==='string'||typeof value==='boolean')return;
  if(typeof value==='number'){if(!Number.isFinite(value))fault('TRACE_VALIDATION_PAYLOAD_NOT_JSON');return;}
  if(!value||typeof value!=='object'||ancestors.has(value))fault('TRACE_VALIDATION_PAYLOAD_NOT_JSON');
  const array=Array.isArray(value),proto=Object.getPrototypeOf(value);
  if(array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null)fault('TRACE_VALIDATION_PAYLOAD_NOT_JSON');
  ancestors.add(value);const keys=Reflect.ownKeys(value);
  if(array){const length=Object.getOwnPropertyDescriptor(value,'length');if(!length||!('value'in length)||!Number.isSafeInteger(length.value)||length.value<0||keys.length!==length.value+1)fault('TRACE_VALIDATION_PAYLOAD_NOT_JSON');}
  for(const key of keys){if(array&&key==='length')continue;const d=Object.getOwnPropertyDescriptor(value,key);if(typeof key!=='string'||!d||!('value'in d)||!d.enumerable||array&&!/^(0|[1-9][0-9]*)$/.test(key))fault('TRACE_VALIDATION_PAYLOAD_NOT_JSON');visit(d.value,depth+1);if(limited)break;}
  ancestors.delete(value);
 }
 visit(payload,0);if(limited)return false;
 // No accessor/toJSON survived the descriptor walk. The caller's parsed JSON is
 // transient; neither it nor its text/hash is returned or cached.
 return Buffer.byteLength(JSON.stringify(payload),'utf8')<=65536;
}
function result(e:TraceEvent,status:LocalTracePayloadStatus,categories:readonly LocalTracePayloadIssue[]=[],schemaId:string|null=null,schemaSha256:string|null=null):LocalTracePayloadVerdict{
 return Object.freeze({ordinal:e.ordinal,action:e.action,kind:e.kind,status,issues:Object.freeze([...categories]),schemaId,schemaSha256});
}
/** Fixed installed private roots; callers cannot select another baseline or schema. */
export function prepareLocalTracePayloadValidation(protocol:SanitizedTrace['protocol']):LocalTracePayloadValidation{
 if(protocol!=='OCPP1.6J'&&protocol!=='OCPP2.0.1')fault('TRACE_VALIDATION_BINDING_INVALID');
 let schemas: Schemas|undefined,device:Device201Validation|undefined,provenance:LocalTracePayloadProvenance;
 try{
  if(protocol==='OCPP1.6J'){
   schemas=selected16();provenance=Object.freeze({protocol,baselineId:BASELINE,engine:'Schemas16',manifestSha256:MANIFEST16,bundleSha256:schemas.bundleSha256,buildId:null,profile:null,sourceVerified:true,validation:'LocalSelectedPayloadSchemaOnly'});
  }else{
   device=new Device201Validation(new Ocpp201Validation('.local/ocpp201-runtime/artifacts'),'.','docs/standards/ocpp201-device-action-selection.json');const p=device.provenance.original;
   provenance=Object.freeze({protocol,baselineId:DEVICE_BASELINE,engine:'Device201Validation',manifestSha256:p.manifestSha256,bundleSha256:null,buildId:p.buildId,profile:DEVICE_PROFILE,sourceVerified:true,validation:'LocalSelectedPayloadSchemaOnly'});
  }
 }catch{return fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');}
 const referenceSnapshot=()=>JSON.stringify(protocol==='OCPP1.6J'?LOCAL_ACTIONS.flatMap(action=>[schemas!.reference(action,2),schemas!.reference(action,3)]):device!.schemaSources);
 const originalReferences=referenceSnapshot();
 function recheck():void{
  try{
   if(protocol==='OCPP1.6J'){const fresh=selected16();schemas=fresh;if(fresh.bundleSha256!==provenance.bundleSha256)fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');}
   else device!.recheck();
   if(referenceSnapshot()!==originalReferences)fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');
  }catch{return fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');}
 }
 function validateBatch(envelope:SanitizedTrace,payloads:readonly unknown[]):readonly LocalTracePayloadVerdict[]{
  try{
  try{canonicalTraceEnvelopes(envelope);}catch{return fault('TRACE_VALIDATION_BINDING_INVALID');}
  if(envelope.protocol!==protocol||!Array.isArray(payloads)||payloads.length!==envelope.events.length)fault('TRACE_VALIDATION_BINDING_INVALID');
  if(Object.getPrototypeOf(payloads)!==Array.prototype||Reflect.ownKeys(payloads).length!==payloads.length+1)fault('TRACE_VALIDATION_BINDING_INVALID');
  for(let i=0;i<payloads.length;i++){const d=Object.getOwnPropertyDescriptor(payloads,String(i));if(!d||!('value'in d)||!d.enumerable)fault('TRACE_VALIDATION_BINDING_INVALID');}
  recheck();const rows:LocalTracePayloadVerdict[]=[];
  for(let i=0;i<envelope.events.length;i++){
   const e=envelope.events[i];
   if(e.kind==='Error'){rows.push(result(e,'NotApplicableErrorPayload'));continue;}
   if(e.action===null){rows.push(result(e,'UnresolvedOriginalAction'));continue;}
   if(!(protocol==='OCPP1.6J'?LOCAL_ACTIONS:[...STATION_ACTIONS,...CONTROL_ACTIONS] as readonly string[]).includes(e.action))fault('TRACE_VALIDATION_BINDING_INVALID');
   const selected=protocol==='OCPP1.6J'?schemas!.reference(e.action,e.kind==='Call'?2:3):device!.schemaSources[e.action+(e.kind==='Call'?'Request':'Response')+'.json'];
   if(!selected?.schemaId||!selected.schemaSha256)fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');
   if(!payloadWithinLimits(payloads[i])){rows.push(result(e,'UncheckedLocalLimits',[],selected.schemaId,selected.schemaSha256));continue;}
   try{
    if(protocol==='OCPP1.6J'){
     const ref=schemas!.reference(e.action,e.kind==='Call'?2:3);if(ref.kind!=='payload-schema'||!ref.schemaId||!ref.schemaSha256)fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');
     const code=schemas!.failureCode(e.action,payloads[i],e.kind==='Result'),category=code==='OccurenceConstraintViolation'?'OccurrenceConstraintViolation':code;
     if(category!==null&&!issues.includes(category as LocalTracePayloadIssue))fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');
     rows.push(result(e,code===null?'Valid':'Invalid',category===null?[]:[category as LocalTracePayloadIssue],ref.schemaId,ref.schemaSha256));
    }else{
     const v=device!.validateAction({protocol:DEVICE_PROTOCOL,baselineId:DEVICE_BASELINE,profile:DEVICE_PROFILE,action:e.action,direction:e.kind==='Call'?'Request':'Response'},payloads[i]);
     const categories=[...new Set(v.issues.map(issue=>issue.code))];if(categories.some(code=>!issues.includes(code)))fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');
     rows.push(result(e,v.valid?'Valid':'Invalid',categories,v.schemaId,v.schemaSha256));
    }
   }catch(error){
    if(error instanceof Ocpp201ValidationFault&&['PAYLOAD_STRUCTURE_LIMIT','PAYLOAD_FRAME_LIMIT'].includes(error.code))rows.push(result(e,'UncheckedLocalLimits'));
    else return fault('TRACE_PRIVATE_VALIDATOR_UNAVAILABLE');
   }
  }
  recheck();return Object.freeze(rows);
  }catch(error){if(error instanceof LocalTracePayloadValidationFault)throw error;return fault('TRACE_VALIDATION_PAYLOAD_NOT_JSON');}
 }
 return Object.freeze({provenance,recheck,validateBatch});
}
