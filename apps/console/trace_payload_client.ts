/** Scoped local-payload client. The parent owns the explicit local
 * destination/consent UI and request port; the server owns current authority.
 * No fetch, storage, timer, retry, key generation or model transport lives here. */
import {importTraceEnvelopes,canonicalTraceEnvelopes,type SanitizedTrace} from '../../packages/contracts/imported_trace.js';
import {TRACE_PAYLOAD_CONSENT,TRACE_PAYLOAD_ACKNOWLEDGEMENT,TRACE_PAYLOAD_REQUEST_BYTES,decodeTracePayloadCreateResponse,decodeTracePayloadDetail,type TracePayloadCreateResponse,type TracePayloadDetail} from '../../packages/contracts/trace_payload_records.js';
import {traceImportRecordSchema,type TraceImportRecord} from '../../packages/contracts/trace_import_records.js';
import type {TraceWorkspaceContext,TraceWorkspaceRequest} from './offline_trace_client.js';

export type TracePayloadClientFailureCode='TRACE_PAYLOAD_CLIENT_INVALID'|'TRACE_PAYLOAD_ACCESS_UNAVAILABLE'|'TRACE_PAYLOAD_CANCELLED'|'TRACE_PAYLOAD_INPUT_REJECTED'|'TRACE_PAYLOAD_RESPONSE_INVALID'|'TRACE_PAYLOAD_HTTP_REJECTED'|'TRACE_PAYLOAD_REQUEST_UNCONFIRMED';
export type TracePayloadClientOutcome='NotSubmitted'|'Unconfirmed'|'NotApplicable';
const messages:Record<TracePayloadClientFailureCode,string>={
 TRACE_PAYLOAD_CLIENT_INVALID:'The trace payload request is unavailable or unrecognized.',
 TRACE_PAYLOAD_ACCESS_UNAVAILABLE:'The current workspace or access is unavailable. Check the original request outcome before submitting again.',
 TRACE_PAYLOAD_CANCELLED:'The trace payload request was cancelled. Check the original request outcome before submitting again.',
 TRACE_PAYLOAD_INPUT_REJECTED:'The trace input, selected baseline or explicit consent was rejected locally.',
 TRACE_PAYLOAD_RESPONSE_INVALID:'The trace payload response was unrecognized. Check the original request outcome before submitting again.',
 TRACE_PAYLOAD_HTTP_REJECTED:'The server rejected the trace payload request. Refresh current access and the original request outcome.',
 TRACE_PAYLOAD_REQUEST_UNCONFIRMED:'No trace payload response was confirmed. Preserve the original request key and check its outcome.'
};
export class TracePayloadClientFault extends Error{
 constructor(readonly code:TracePayloadClientFailureCode,readonly outcome:TracePayloadClientOutcome='NotApplicable',readonly status:number|null=null){super(messages[code]);this.name='TracePayloadClientFault';}
}
function fail(code:TracePayloadClientFailureCode,outcome:TracePayloadClientOutcome='NotApplicable',status:number|null=null):never{throw new TracePayloadClientFault(code,outcome,status);}
function own(input:unknown,keys:readonly string[]):Record<string,any>{
 try{
  if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input)))throw null;
  const actual=Reflect.ownKeys(input);if(actual.length!==keys.length||actual.some(k=>typeof k!=='string'||!keys.includes(k)))throw null;
  const result=Object.create(null);for(const key of keys){const d=Object.getOwnPropertyDescriptor(input,key);if(!d||!('value'in d)||!d.enumerable)throw null;result[key]=d.value;}return result;
 }catch{return fail('TRACE_PAYLOAD_CLIENT_INVALID','NotSubmitted');}
}
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.exec(v)?.[0]===v;
const recordKeys=Object.keys(traceImportRecordSchema.properties);
const contextKeys=['apiBase','workspaceId','environmentId','role','canExport'];
const outcome=(mutation:boolean,started:boolean):TracePayloadClientOutcome=>mutation?(started?'Unconfirmed':'NotSubmitted'):'NotApplicable';
function httpStatus(error:unknown):number|null{
 try{if(!error||typeof error!=='object')return null;const d=Object.getOwnPropertyDescriptor(error,'status');return d&&'value'in d&&typeof d.value==='number'&&[400,401,403,404,409,410,412,413,422,429,500,502,503,504].includes(d.value)?d.value:null;}catch{return null;}
}
/** Context and metadata are hints, never grants. The parent must invalidate the
 * current guard on scope/access/lifecycle changes, including display expiry. */
export function tracePayloadClient(context:TraceWorkspaceContext,request:TraceWorkspaceRequest,assertCurrent:()=>void){
 const c=Object.freeze(own(context,contextKeys));
 if(typeof request!=='function'||typeof assertCurrent!=='function'||!['Viewer','Operator','Administrator'].includes(c.role)||typeof c.canExport!=='boolean'||[c.workspaceId,c.environmentId].some(v=>typeof v!=='string'||/^[A-Za-z0-9_.-]{1,128}$/.exec(v)?.[0]!==v)||c.apiBase!=='/v1/workspaces/'+encodeURIComponent(c.workspaceId)+'/environments/'+encodeURIComponent(c.environmentId))fail('TRACE_PAYLOAD_CLIENT_INVALID','NotSubmitted');
 const base=c.apiBase+'/trace-imports';
 function current(signal:AbortSignal,mutation=false,started=false):void{
  try{if(!(signal instanceof AbortSignal))fail('TRACE_PAYLOAD_CLIENT_INVALID',outcome(mutation,started));if(signal.aborted)fail('TRACE_PAYLOAD_CANCELLED',outcome(mutation,started));if(assertCurrent()!==undefined)fail('TRACE_PAYLOAD_ACCESS_UNAVAILABLE',outcome(mutation,started));}
  catch(e){if(e instanceof TracePayloadClientFault)throw e;fail('TRACE_PAYLOAD_ACCESS_UNAVAILABLE',outcome(mutation,started));}
 }
 async function call(path:string,signal:AbortSignal,mutation:boolean,options:RequestInit):Promise<unknown>{
  current(signal,mutation);let value:unknown;
  try{value=await request(path,{...options,cache:'no-store',redirect:'error',signal});}
  catch(e){current(signal,mutation,true);const status=httpStatus(e);fail(status===null?'TRACE_PAYLOAD_REQUEST_UNCONFIRMED':'TRACE_PAYLOAD_HTTP_REJECTED',outcome(mutation,true),status);}
  current(signal,mutation,true);return value;
 }
 function record(input:TraceImportRecord,envelope:SanitizedTrace):Record<string,any>{
  const r=own(input,recordKeys);try{canonicalTraceEnvelopes(envelope);}catch{return fail('TRACE_PAYLOAD_CLIENT_INVALID','NotSubmitted');}
  if(Object.values(r).some(v=>v!==null&&!['string','number'].includes(typeof v))||!uuid(r.id)||r.workspaceId!==c.workspaceId||r.environmentId!==c.environmentId||!Number.isSafeInteger(r.revision)||r.revision<1||r.revision>2147483647||r.evidenceState!=='Available'||!['Quarantined','Reviewed'].includes(r.state)||r.protocol!==envelope.protocol||r.eventCount!==envelope.events.length||r.connections!==envelope.connections||r.rpcAliases!==envelope.rpcAliases||r.timestampRegressions!==envelope.timestampRegressions||r.byteLength!==new TextEncoder().encode(canonicalTraceEnvelopes(envelope)).length)fail('TRACE_PAYLOAD_CLIENT_INVALID','NotSubmitted');
  if(c.role==='Viewer'&&r.state!=='Reviewed')fail('TRACE_PAYLOAD_ACCESS_UNAVAILABLE','NotSubmitted');return r;
 }
 function scoped(value:TracePayloadCreateResponse,expected?:Record<string,any>,reviewed=false):void{
  const r=value.record;if(r.workspaceId!==c.workspaceId||r.environmentId!==c.environmentId||expected&&(r.id!==expected.id||r.protocol!==expected.protocol||r.revision<expected.revision||expected.state==='Reviewed'&&r.state!=='Reviewed'))fail('TRACE_PAYLOAD_RESPONSE_INVALID');
  if((c.role==='Viewer'||reviewed)&&(r.state!=='Reviewed'||value.projectionReview.state!=='Reviewed'))fail('TRACE_PAYLOAD_RESPONSE_INVALID');
 }
 function decode(value:unknown,envelope:SanitizedTrace):TracePayloadDetail{try{return decodeTracePayloadDetail(value,envelope);}catch{return fail('TRACE_PAYLOAD_RESPONSE_INVALID');}}
 function sanitize(error:unknown,mutation=false,started=false):never{if(error instanceof TracePayloadClientFault){if(mutation&&started&&error.outcome==='NotApplicable')fail(error.code,'Unconfirmed',error.status);throw error;}return fail('TRACE_PAYLOAD_CLIENT_INVALID',outcome(mutation,started));}
 return Object.freeze({
  async create(rawNDJSON:string,baselineId:string,explicitConsent:typeof TRACE_PAYLOAD_CONSENT,originalKey:string,signal:AbortSignal):Promise<TracePayloadCreateResponse>{
   let started=false;try{
    current(signal,true);if(c.role==='Viewer')fail('TRACE_PAYLOAD_ACCESS_UNAVAILABLE','NotSubmitted');
    if(explicitConsent!==TRACE_PAYLOAD_CONSENT||typeof rawNDJSON!=='string'||typeof originalKey!=='string'||/^[A-Za-z0-9_.:-]{1,128}$/.exec(originalKey)?.[0]!==originalKey)fail('TRACE_PAYLOAD_INPUT_REJECTED','NotSubmitted');
    let envelope:SanitizedTrace;try{envelope=importTraceEnvelopes(rawNDJSON);}catch{return fail('TRACE_PAYLOAD_INPUT_REJECTED','NotSubmitted');}
    if(baselineId!==(envelope.protocol==='OCPP1.6J'?'ocpp16-ed2-errata-2025-04':'ocpp201-ed4-errata-2026-11-app15'))fail('TRACE_PAYLOAD_INPUT_REJECTED','NotSubmitted');
    const body=JSON.stringify({rawNDJSON,consent:explicitConsent,baselineId});if(new TextEncoder().encode(body).length>TRACE_PAYLOAD_REQUEST_BYTES)fail('TRACE_PAYLOAD_INPUT_REJECTED','NotSubmitted');
    current(signal,true);started=true;const value=await call(base+'/validated',signal,true,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','Idempotency-Key':originalKey},body});
    let parsed:TracePayloadCreateResponse;try{parsed=decodeTracePayloadCreateResponse(value,envelope);}catch{return fail('TRACE_PAYLOAD_RESPONSE_INVALID','Unconfirmed');}
    const r=parsed.record;if(r.protocol!==envelope.protocol||r.eventCount!==envelope.events.length||r.connections!==envelope.connections||r.rpcAliases!==envelope.rpcAliases||r.timestampRegressions!==envelope.timestampRegressions||r.byteLength!==new TextEncoder().encode(canonicalTraceEnvelopes(envelope)).length)fail('TRACE_PAYLOAD_RESPONSE_INVALID','Unconfirmed');
    scoped(parsed);current(signal,true,true);return parsed;
   }catch(e){return sanitize(e,true,started);}finally{rawNDJSON='';}
  },
  async get(input:TraceImportRecord,envelope:SanitizedTrace,signal:AbortSignal):Promise<TracePayloadDetail>{
   try{current(signal);const r=record(input,envelope),value=decode(await call(base+'/'+r.id+'/projection',signal,false,{method:'GET',headers:{Accept:'application/json'}}),envelope);scoped(value,r);current(signal);return value;}catch(e){return sanitize(e);}
  },
  async review(input:TraceImportRecord,envelope:SanitizedTrace,signal:AbortSignal):Promise<TracePayloadDetail>{
   let started=false;try{current(signal,true);if(c.role==='Viewer')fail('TRACE_PAYLOAD_ACCESS_UNAVAILABLE','NotSubmitted');const r=record(input,envelope);if(r.revision>=2147483647)fail('TRACE_PAYLOAD_CLIENT_INVALID','NotSubmitted');
    current(signal,true);started=true;const value=decode(await call(base+'/'+r.id+'/projection/review',signal,true,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','If-Match':'"'+r.revision+'"'},body:JSON.stringify({acknowledge:TRACE_PAYLOAD_ACKNOWLEDGEMENT})}),envelope);scoped(value,r,true);
    if(value.record.revision>r.revision+1||r.state==='Quarantined'&&value.record.revision!==r.revision+1)fail('TRACE_PAYLOAD_RESPONSE_INVALID','Unconfirmed');current(signal,true,true);return value;
   }catch(e){return sanitize(e,true,started);}
  },
  async export(input:TraceImportRecord,envelope:SanitizedTrace,signal:AbortSignal):Promise<string>{
   try{current(signal);const r=record(input,envelope);if(!c.canExport||r.state!=='Reviewed')fail('TRACE_PAYLOAD_ACCESS_UNAVAILABLE','NotSubmitted');const value=decode(await call(base+'/'+r.id+'/projection/export',signal,false,{method:'GET',headers:{Accept:'application/json'}}),envelope);scoped(value,r,true);const download=JSON.stringify(value);current(signal);return download;}catch(e){return sanitize(e);}
  }
 });
}
