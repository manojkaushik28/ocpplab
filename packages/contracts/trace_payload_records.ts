/** Safe local payload-report DTOs. Decoding is neither authority nor private-source proof. */
import type {JsonSchema} from './operation_schemas';
import {TRACE_IMPORT_LIMITS,canonicalTraceEnvelopes,type SanitizedTrace,type TraceEvent} from './imported_trace';
import {decodeTracePayloadProjection,canonicalTracePayloadProjection} from './trace_payload_projection';
import {traceImportRecordSchema,type TraceImportRecord} from './trace_import_records';

export type TracePayloadOperation='traceImports.validateCreate'|'traceImports.projection'|'traceImports.reviewProjection'|'traceImports.exportProjection';
export const TRACE_PAYLOAD_ACKNOWLEDGEMENT='SelectedAllowlistedFieldsAndLocalPayloadSchemaOnly';
export const TRACE_PAYLOAD_CONSENT='TransientLocalProcessing';
export const TRACE_PAYLOAD_REQUEST_BYTES=2*TRACE_IMPORT_LIMITS.inputBytes+512;
export const TRACE_PAYLOAD_RESPONSE_BYTES=2*TRACE_IMPORT_LIMITS.inputBytes+32768;
export const TRACE_PAYLOAD_STATUSES=Object.freeze(['Valid','Invalid','UnresolvedOriginalAction','UncheckedLocalLimits','NotApplicableErrorPayload'] as const);
export const TRACE_PAYLOAD_ISSUES=Object.freeze(['ProtocolError','TypeConstraintViolation','OccurrenceConstraintViolation','PropertyConstraintViolation','FormationViolation'] as const);
export type LocalTracePayloadStatus=typeof TRACE_PAYLOAD_STATUSES[number];
export type LocalTracePayloadIssue=typeof TRACE_PAYLOAD_ISSUES[number];
export type LocalTracePayloadVerdict=Readonly<{ordinal:number;action:string|null;kind:TraceEvent['kind'];status:LocalTracePayloadStatus;issues:readonly LocalTracePayloadIssue[];schemaId:string|null;schemaSha256:string|null}>;
export type LocalTracePayloadProvenance=Readonly<{protocol:SanitizedTrace['protocol'];baselineId:string;engine:'Schemas16'|'Device201Validation';manifestSha256:string;bundleSha256:string|null;buildId:string|null;profile:string|null;sourceVerified:true;validation:'LocalSelectedPayloadSchemaOnly'}>;
export type TracePayloadReport=Readonly<{format:'local-offline-trace-payload-checks@1';coverage:'LocalSelectedPayloadSchemaOnly';sourceAuthenticity:'NotProven';deviceEffect:'NotEvaluated';testAcceptance:'NotEvaluated';provenance:LocalTracePayloadProvenance;events:readonly LocalTracePayloadVerdict[]}>;
export type TraceProjectionReview=Readonly<{state:'Quarantined'|'Reviewed';reviewedBy:string|null;reviewedAt:string|null}>;
export type TracePayloadDetail=Readonly<{record:TraceImportRecord;projectionReview:TraceProjectionReview;projection:string;report:string}>;
export type TracePayloadTombstone=Readonly<{record:TraceImportRecord&Readonly<{evidenceState:'Deleted'|'Expired'}>;projectionReview:TraceProjectionReview;projection:null;report:null}>;
export type TracePayloadCreateResponse=TracePayloadDetail|TracePayloadTombstone;
export class TracePayloadRecordFault extends Error{constructor(readonly code:'TRACE_PAYLOAD_RECORD_INVALID'|'TRACE_PAYLOAD_RECORD_LIMIT'){super(code);this.name='TracePayloadRecordFault';}}
const INVALID=Symbol('invalid'),LIMIT=Symbol('limit'),reports=new WeakSet<object>();
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.exec(v)?.[0]===v;
const integer=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const principal=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=128;
function stamp(v:unknown):v is string{
 if(typeof v!=='string')return false;const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?Z$/.exec(v);if(!m||m[0]!==v)return false;
 const [y,mo,d,h,mi,s]=m.slice(1,7).map(Number),date=new Date(0);date.setUTCFullYear(y,mo-1,d);date.setUTCHours(h,mi,s,0);return date.getUTCFullYear()===y&&date.getUTCMonth()===mo-1&&date.getUTCDate()===d&&date.getUTCHours()===h&&date.getUTCMinutes()===mi&&date.getUTCSeconds()===s;
}
function object(v:unknown,keys:readonly string[]):Record<string,any>{
 if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw INVALID;
 const names=Reflect.ownKeys(v);if(names.length!==keys.length||names.some(k=>typeof k!=='string'||!keys.includes(k)))throw INVALID;
 const result=Object.create(null);for(const key of keys){const d=Object.getOwnPropertyDescriptor(v,key);if(!d||!('value'in d)||!d.enumerable)throw INVALID;result[key]=d.value;}return result;
}
function text(v:unknown,maximum=TRACE_IMPORT_LIMITS.inputBytes):string{if(typeof v!=='string')throw INVALID;if(v.length>maximum||new TextEncoder().encode(v).length>maximum)throw LIMIT;return v;}
function protect<T>(body:()=>T):T{try{return body();}catch(e){throw new TracePayloadRecordFault(e===LIMIT?'TRACE_PAYLOAD_RECORD_LIMIT':'TRACE_PAYLOAD_RECORD_INVALID');}}
function provenance(v:unknown,protocol:SanitizedTrace['protocol']):LocalTracePayloadProvenance{
 const p=object(v,['protocol','baselineId','engine','manifestSha256','bundleSha256','buildId','profile','sourceVerified','validation']);
 if(p.protocol!==protocol||!hash(p.manifestSha256)||p.sourceVerified!==true||p.validation!=='LocalSelectedPayloadSchemaOnly')throw INVALID;
 if(protocol==='OCPP1.6J'?(p.baselineId!=='ocpp16-ed2-errata-2025-04'||p.engine!=='Schemas16'||!hash(p.bundleSha256)||p.buildId!==null||p.profile!==null):(p.baselineId!=='ocpp201-ed4-errata-2026-11-app15'||p.engine!=='Device201Validation'||p.bundleSha256!==null||!hash(p.buildId)||p.profile!=='local-ocpp201-device-controls@1'))throw INVALID;
 return Object.freeze({...p}) as LocalTracePayloadProvenance;
}
/** Requires a genuine envelope brand. Namespaces identify selected schema names;
 * hash shape/coherence does not independently verify private artifact bytes. */
export function decodeTracePayloadReport(input:unknown,envelope:SanitizedTrace):TracePayloadReport{return protect(()=>{
 canonicalTraceEnvelopes(envelope);const r=object(JSON.parse(text(input)),['format','coverage','sourceAuthenticity','deviceEffect','testAcceptance','provenance','events']);
 if(r.format!=='local-offline-trace-payload-checks@1'||r.coverage!=='LocalSelectedPayloadSchemaOnly'||r.sourceAuthenticity!=='NotProven'||r.deviceEffect!=='NotEvaluated'||r.testAcceptance!=='NotEvaluated'||!Array.isArray(r.events)||r.events.length!==envelope.events.length)throw INVALID;
 const p=provenance(r.provenance,envelope.protocol),events:LocalTracePayloadVerdict[]=[],schemaHashes=new Map<string,string>();
 for(let i=0;i<r.events.length;i++){
  const e=envelope.events[i],v=object(r.events[i],['ordinal','action','kind','status','issues','schemaId','schemaSha256']);
  if(v.ordinal!==e.ordinal||v.action!==e.action||v.kind!==e.kind||!TRACE_PAYLOAD_STATUSES.includes(v.status)||!Array.isArray(v.issues)||v.issues.length>TRACE_PAYLOAD_ISSUES.length||v.issues.some((code:unknown)=>!TRACE_PAYLOAD_ISSUES.includes(code as LocalTracePayloadIssue))||new Set(v.issues).size!==v.issues.length)throw INVALID;
  if(e.kind==='Error'||e.action===null){if(v.status!==(e.kind==='Error'?'NotApplicableErrorPayload':'UnresolvedOriginalAction')||v.issues.length||v.schemaId!==null||v.schemaSha256!==null)throw INVALID;}
  else{
   if(!['Valid','Invalid','UncheckedLocalLimits'].includes(v.status)||!hash(v.schemaSha256))throw INVALID;
   if(v.status==='Invalid'?v.issues.length===0:v.issues.length!==0)throw INVALID;
   const schemaId=(envelope.protocol==='OCPP1.6J'?'urn:OCPP:1.6:2019:12:':'urn:OCPP:Cp:2:2020:3:')+e.action+(e.kind==='Call'?'Request':'Response');
   if(v.schemaId!==schemaId)throw INVALID;const previous=schemaHashes.get(schemaId);if(previous!==undefined&&previous!==v.schemaSha256)throw INVALID;schemaHashes.set(schemaId,v.schemaSha256);
  }
  events.push(Object.freeze({ordinal:e.ordinal,action:e.action,kind:e.kind,status:v.status,issues:Object.freeze([...v.issues]),schemaId:v.schemaId,schemaSha256:v.schemaSha256}));
 }
 const result:TracePayloadReport=Object.freeze({format:'local-offline-trace-payload-checks@1',coverage:'LocalSelectedPayloadSchemaOnly',sourceAuthenticity:'NotProven',deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated',provenance:p,events:Object.freeze(events)});text(JSON.stringify(result));reports.add(result);return result;
});}
export function canonicalTracePayloadReport(report:TracePayloadReport):string{return protect(()=>{if(!report||typeof report!=='object'||!reports.has(report))throw INVALID;return text(JSON.stringify(report));});}
const recordKeys=['format','id','workspaceId','environmentId','revision','state','evidenceState','protocol','createdBy','createdAt','expiresAt','reviewedBy','reviewedAt','deletedAt','expiredAt','digest','byteLength','eventCount','connections','rpcAliases','timestampRegressions','coverage','payloadPolicy','validation','clock','deviceEffect','testAcceptance'];
function record(v:unknown):TraceImportRecord{
 const r=object(v,recordKeys),id=r.id;
 if(r.format!=='local-offline-trace-record@1'||typeof id!=='string'||/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.exec(id)?.[0]!==id||[r.workspaceId,r.environmentId].some(v=>typeof v!=='string'||/^[A-Za-z0-9_.-]{1,128}$/.exec(v)?.[0]!==v)||!integer(r.revision,1,2147483647)||!['Quarantined','Reviewed'].includes(r.state)||!['Available','Deleted','Expired'].includes(r.evidenceState)||!['OCPP1.6J','OCPP2.0.1'].includes(r.protocol)||!principal(r.createdBy)||!stamp(r.createdAt)||!stamp(r.expiresAt)||!(r.reviewedBy===null||principal(r.reviewedBy))||![r.reviewedAt,r.deletedAt,r.expiredAt].every(v=>v===null||stamp(v))||!hash(r.digest)||!integer(r.byteLength,1,TRACE_IMPORT_LIMITS.inputBytes)||!integer(r.eventCount,1,8192)||!integer(r.connections,1,8192)||!integer(r.rpcAliases,1,8192)||!integer(r.timestampRegressions,0,8191)||r.coverage!=='EnvelopeAndCorrelationOnly'||r.payloadPolicy!=='AllBodiesOmitted'||r.validation!=='WireSchemaNotValidated'||r.clock!=='DeclaredUnverifiedUTC'||r.deviceEffect!=='NotEvaluated'||r.testAcceptance!=='NotEvaluated')throw INVALID;
 if(r.state==='Quarantined'?(r.reviewedBy!==null||r.reviewedAt!==null):(r.reviewedBy===null||r.reviewedAt===null))throw INVALID;
 if(r.evidenceState==='Available'&&(r.deletedAt!==null||r.expiredAt!==null)||r.evidenceState==='Deleted'&&r.deletedAt===null||Date.parse(r.expiresAt)<=Date.parse(r.createdAt))throw INVALID;
 return Object.freeze({...r}) as TraceImportRecord;
}
function review(v:unknown,parent:TraceImportRecord):TraceProjectionReview{
 const r=object(v,['state','reviewedBy','reviewedAt']);if(!['Quarantined','Reviewed'].includes(r.state))throw INVALID;
 if(r.state==='Quarantined'?(r.reviewedBy!==null||r.reviewedAt!==null):(parent.state!=='Reviewed'||!principal(r.reviewedBy)||!stamp(r.reviewedAt)))throw INVALID;
 return Object.freeze({...r}) as TraceProjectionReview;
}
export function decodeTracePayloadDetail(input:unknown,envelope:SanitizedTrace):TracePayloadDetail{return protect(()=>{
 canonicalTraceEnvelopes(envelope);const v=object(typeof input==='string'?JSON.parse(text(input,TRACE_PAYLOAD_RESPONSE_BYTES)):input,['record','projectionReview','projection','report']),r=record(v.record),projectionReview=review(v.projectionReview,r);
 if(r.evidenceState!=='Available'||r.protocol!==envelope.protocol||r.eventCount!==envelope.events.length||r.connections!==envelope.connections||r.rpcAliases!==envelope.rpcAliases||r.timestampRegressions!==envelope.timestampRegressions||r.byteLength!==new TextEncoder().encode(canonicalTraceEnvelopes(envelope)).length)throw INVALID;
 const projection=canonicalTracePayloadProjection(decodeTracePayloadProjection(text(v.projection),envelope)),report=canonicalTracePayloadReport(decodeTracePayloadReport(text(v.report),envelope));if(projection!==v.projection||report!==v.report)throw INVALID;
 // Matches the producer's combined sanitized-product bound, before HTTP escaping.
 text(JSON.stringify({envelope:canonicalTraceEnvelopes(envelope),projection,report}));
 const result=Object.freeze({record:r,projectionReview,projection,report});text(JSON.stringify(result),TRACE_PAYLOAD_RESPONSE_BYTES);return result;
});}
export function decodeTracePayloadTombstone(input:unknown):TracePayloadTombstone{return protect(()=>{
 const v=object(typeof input==='string'?JSON.parse(text(input,32768)):input,['record','projectionReview','projection','report']),r=record(v.record),projectionReview=review(v.projectionReview,r);
 if(!['Deleted','Expired'].includes(r.evidenceState)||v.projection!==null||v.report!==null)throw INVALID;
 return Object.freeze({record:r as TracePayloadTombstone['record'],projectionReview,projection:null,report:null});
});}
export function decodeTracePayloadCreateResponse(input:unknown,envelope?:SanitizedTrace):TracePayloadCreateResponse{return protect(()=>{
 const v=object(typeof input==='string'?JSON.parse(text(input,TRACE_PAYLOAD_RESPONSE_BYTES)):input,['record','projectionReview','projection','report']);
 if(v.projection===null||v.report===null)return decodeTracePayloadTombstone(v);
 if(envelope===undefined)throw INVALID;return decodeTracePayloadDetail(v,envelope);
});}

const obj=(properties:Record<string,JsonSchema>):JsonSchema=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const str:JsonSchema={type:'string',minLength:1,maxLength:128},stampSchema:JsonSchema={type:'string',minLength:20,maxLength:32},sha:JsonSchema={type:'string',minLength:64,maxLength:64,pattern:'^[a-f0-9]{64}$'},nullableSha:JsonSchema={anyOf:[sha,{type:'null'}]};
export const tracePayloadCreateBody=obj({rawNDJSON:{type:'string',minLength:1,maxLength:TRACE_IMPORT_LIMITS.inputBytes},consent:{const:TRACE_PAYLOAD_CONSENT},baselineId:{enum:['ocpp16-ed2-errata-2025-04','ocpp201-ed4-errata-2026-11-app15']}});
export const tracePayloadReviewBody=obj({acknowledge:{const:TRACE_PAYLOAD_ACKNOWLEDGEMENT}});
const provenanceCommon={manifestSha256:sha,sourceVerified:{const:true},validation:{const:'LocalSelectedPayloadSchemaOnly'}};
export const tracePayloadProvenanceSchema={oneOf:[
 obj({protocol:{const:'OCPP1.6J'},baselineId:{const:'ocpp16-ed2-errata-2025-04'},engine:{const:'Schemas16'},...provenanceCommon,bundleSha256:sha,buildId:{type:'null'},profile:{type:'null'}}),
 obj({protocol:{const:'OCPP2.0.1'},baselineId:{const:'ocpp201-ed4-errata-2026-11-app15'},engine:{const:'Device201Validation'},...provenanceCommon,bundleSha256:{type:'null'},buildId:sha,profile:{const:'local-ocpp201-device-controls@1'}})
]};
const actions16=['BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'],actions201=['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent','Reset','ChangeAvailability','GetVariables','SetVariables'];
const schemaIds=[...actions16.flatMap(action=>['Request','Response'].map(direction=>'urn:OCPP:1.6:2019:12:'+action+direction)),...actions201.flatMap(action=>['Request','Response'].map(direction=>'urn:OCPP:Cp:2:2020:3:'+action+direction))];
export const tracePayloadVerdictSchema=obj({ordinal:{type:'integer',minimum:1,maximum:8192},action:{enum:[...new Set([...actions16,...actions201]),null]},kind:{enum:['Call','Result','Error']},status:{enum:TRACE_PAYLOAD_STATUSES},issues:{type:'array',maxItems:5,uniqueItems:true,items:{enum:TRACE_PAYLOAD_ISSUES}},schemaId:{enum:[...schemaIds,null]},schemaSha256:nullableSha});
export const tracePayloadReportSchema=obj({format:{const:'local-offline-trace-payload-checks@1'},coverage:{const:'LocalSelectedPayloadSchemaOnly'},sourceAuthenticity:{const:'NotProven'},deviceEffect:{const:'NotEvaluated'},testAcceptance:{const:'NotEvaluated'},provenance:tracePayloadProvenanceSchema,events:{type:'array',minItems:1,maxItems:8192,items:tracePayloadVerdictSchema}});
export const traceProjectionReviewSchema=obj({state:{enum:['Quarantined','Reviewed']},reviewedBy:{anyOf:[str,{type:'null'}]},reviewedAt:{anyOf:[stampSchema,{type:'null'}]}});
const availableRecord={...traceImportRecordSchema,properties:{...traceImportRecordSchema.properties,evidenceState:{const:'Available'}}};
const reviewedRecord={...availableRecord,properties:{...availableRecord.properties,state:{const:'Reviewed'},reviewedBy:str,reviewedAt:stampSchema}};
const reviewedProjection=obj({state:{const:'Reviewed'},reviewedBy:str,reviewedAt:stampSchema});
const content={projection:{type:'string',minLength:1,maxLength:TRACE_IMPORT_LIMITS.inputBytes},report:{type:'string',minLength:1,maxLength:TRACE_IMPORT_LIMITS.inputBytes}};
export const tracePayloadDetailSchema=obj({record:availableRecord,projectionReview:traceProjectionReviewSchema,...content});
export const tracePayloadTombstoneSchema=obj({record:{...traceImportRecordSchema,properties:{...traceImportRecordSchema.properties,evidenceState:{enum:['Deleted','Expired']}}},projectionReview:traceProjectionReviewSchema,projection:{type:'null'},report:{type:'null'}});
export const tracePayloadCreateResponseSchema={oneOf:[tracePayloadDetailSchema,tracePayloadTombstoneSchema]};
export const tracePayloadReviewedDetailSchema=obj({record:reviewedRecord,projectionReview:reviewedProjection,...content});
export const TRACE_PAYLOAD_RESPONSE_SCHEMAS:Record<TracePayloadOperation,JsonSchema>={'traceImports.validateCreate':tracePayloadCreateResponseSchema,'traceImports.projection':tracePayloadDetailSchema,'traceImports.reviewProjection':tracePayloadReviewedDetailSchema,'traceImports.exportProjection':tracePayloadReviewedDetailSchema};
