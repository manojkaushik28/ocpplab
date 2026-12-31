/** Browser adapter for sanitized-only scoped resources. No raw trace port. */
import {canonicalTraceEnvelopes,decodeTraceEnvelopes} from '../../packages/contracts/imported_trace.js';
import {traceEnvelopeIdentity} from '../../packages/contracts/trace_replay_comparison.js';
import type {TraceImportRecord,TraceImportList,TraceImportDetail} from '../../packages/contracts/trace_import_records.js';
export type TraceWorkspaceContext=Readonly<{apiBase:string;workspaceId:string;environmentId:string;role:string;canExport:boolean}>;
export type TraceWorkspaceRequest=(path:string,options?:RequestInit)=>Promise<unknown>;
const INVALID=()=>new Error('The saved trace response is unavailable or unrecognized. Refresh this workspace.');
const keys=['format','id','workspaceId','environmentId','revision','state','evidenceState','protocol','createdBy','createdAt','expiresAt','reviewedBy','reviewedAt','deletedAt','expiredAt','digest','byteLength','eventCount','connections','rpcAliases','timestampRegressions','coverage','payloadPolicy','validation','clock','deviceEffect','testAcceptance'];
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.exec(v)?.[0]===v;
const integer=(v:unknown,min:number,max:number)=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
const stamp=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.exec(v)?.[0]===v&&Number.isFinite(Date.parse(v));
function object(v:unknown,expected:readonly string[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==expected.length||Object.keys(v).some(k=>!expected.includes(k)))throw INVALID();return v as Record<string,unknown>;}
export function parseTraceRecord(value:unknown,c:TraceWorkspaceContext):TraceImportRecord{
 const r=object(value,keys);if(r.format!=='local-offline-trace-record@1'||!id(r.id)||r.workspaceId!==c.workspaceId||r.environmentId!==c.environmentId||!integer(r.revision,1,2147483647)||!['Quarantined','Reviewed'].includes(String(r.state))||!['Available','Expired','Deleted'].includes(String(r.evidenceState))||!['OCPP1.6J','OCPP2.0.1'].includes(String(r.protocol))||typeof r.createdBy!=='string'||!r.createdBy||r.createdBy.length>128||!stamp(r.createdAt)||!stamp(r.expiresAt)||!(r.reviewedBy===null||typeof r.reviewedBy==='string'&&r.reviewedBy.length<=128)||![r.reviewedAt,r.deletedAt,r.expiredAt].every(v=>v===null||stamp(v))||typeof r.digest!=='string'||/^[a-f0-9]{64}$/.exec(r.digest)?.[0]!==r.digest||!integer(r.byteLength,1,16*1024*1024)||!integer(r.eventCount,1,8192)||!integer(r.connections,1,8192)||!integer(r.rpcAliases,1,8192)||!integer(r.timestampRegressions,0,8191)||r.coverage!=='EnvelopeAndCorrelationOnly'||r.payloadPolicy!=='AllBodiesOmitted'||r.validation!=='WireSchemaNotValidated'||r.clock!=='DeclaredUnverifiedUTC'||r.deviceEffect!=='NotEvaluated'||r.testAcceptance!=='NotEvaluated')throw INVALID();
 if(c.role==='Viewer'&&r.state!=='Reviewed')throw INVALID();return Object.freeze({...r}) as TraceImportRecord;
}
export function traceImportClient(c:TraceWorkspaceContext,request:TraceWorkspaceRequest,assertCurrent:()=>void){
 if(!['Viewer','Operator','Administrator'].includes(c.role)||typeof c.canExport!=='boolean'||[c.workspaceId,c.environmentId].some(v=>typeof v!=='string'||/^[A-Za-z0-9-]{1,128}$/.exec(v)?.[0]!==v)||c.apiBase!=='/v1/workspaces/'+encodeURIComponent(c.workspaceId)+'/environments/'+encodeURIComponent(c.environmentId))throw INVALID();
 const base=c.apiBase+'/trace-imports',current=()=>{if(assertCurrent()!==undefined)throw INVALID();};
 async function call(path:string,options:RequestInit={}):Promise<unknown>{current();const result=await request(path,{...options,cache:'no-store'});current();return result;}
 const headers=(revision:number)=>({'Content-Type':'application/json','If-Match':'"'+revision+'"'});
 function available(r:TraceImportRecord){if(r.evidenceState!=='Available')throw Object.assign(new Error('This saved trace was unavailable at the last retrieval.'),{status:410,code:'EVIDENCE_EXPIRED'});if(Date.parse(r.expiresAt)<=Date.now())throw Object.assign(new Error('The saved trace display deadline was reached.'),{status:410,code:'TRACE_DISPLAY_EXPIRED'});}
 async function verifyBundle(bundle:unknown,record:TraceImportRecord,signal:AbortSignal){
  const trace=decodeTraceEnvelopes(bundle);
  const source=await traceEnvelopeIdentity(trace);
  current();
  if(signal.aborted || source.sha256!==record.digest || source.byteLength!==record.byteLength ||
    trace.protocol!==record.protocol || trace.events.length!==record.eventCount ||
    trace.connections!==record.connections || trace.rpcAliases!==record.rpcAliases ||
    trace.timestampRegressions!==record.timestampRegressions)throw INVALID();
  return canonicalTraceEnvelopes(trace);
 }
 function verifyTransition(original:TraceImportRecord,result:TraceImportRecord,changed:boolean){
  if(result.id!==original.id || result.digest!==original.digest || result.byteLength!==original.byteLength ||
    result.revision!==original.revision+(changed?1:0))throw INVALID();
  return result;
 }
 return Object.freeze({
  async list(signal:AbortSignal):Promise<TraceImportList>{const v=object(await call(base,{signal}),['items','limit','truncated']);if(!Array.isArray(v.items)||v.items.length>200||v.limit!==200||typeof v.truncated!=='boolean')throw INVALID();const items=v.items.map(x=>parseTraceRecord(x,c));if(new Set(items.map(x=>x.id)).size!==items.length)throw INVALID();return Object.freeze({items:Object.freeze(items),limit:200,truncated:v.truncated});},
  async create(bundle:string,key:string,signal:AbortSignal){
   if(c.role==='Viewer')throw new Error('Operator access is required.');
   const canonical=canonicalTraceEnvelopes(decodeTraceEnvelopes(bundle));
   const result=parseTraceRecord(await call(base,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({bundle:canonical}),signal}),c);
   await verifyBundle(canonical,result,signal);
   return result;
  },
  async get(identifier:string,signal:AbortSignal):Promise<TraceImportDetail>{
   if(!id(identifier))throw INVALID();
   const v=object(await call(base+'/'+identifier,{signal}),['record','bundle']),record=parseTraceRecord(v.record,c);
   if(record.id!==identifier)throw INVALID();
   available(record);
   const bundle=await verifyBundle(v.bundle,record,signal);
   available(record);
   return Object.freeze({record,bundle});
  },
  async review(record:TraceImportRecord,signal:AbortSignal){
   if(c.role==='Viewer')throw new Error('Operator access is required.');
   available(record);
   const reviewed=parseTraceRecord(await call(base+'/'+record.id+'/review',{method:'POST',headers:headers(record.revision),body:JSON.stringify({acknowledge:'EnvelopeAndCorrelationOnly'}),signal}),c);
   if(reviewed.state!=='Reviewed' || reviewed.evidenceState!=='Available')throw INVALID();
   return verifyTransition(record,reviewed,record.state!=='Reviewed');
  },
  async delete(record:TraceImportRecord,signal:AbortSignal){
   if(c.role==='Viewer')throw new Error('Operator access is required.');
   const deleted=parseTraceRecord(await call(base+'/'+record.id,{method:'DELETE',headers:headers(record.revision),signal}),c);
   if(deleted.evidenceState!=='Deleted' || deleted.deletedAt===null)throw INVALID();
   return verifyTransition(record,deleted,record.evidenceState!=='Deleted');
  },
  async export(record:TraceImportRecord,signal:AbortSignal){
   if(!c.canExport||record.state!=='Reviewed')throw new Error('Reviewed trace and explicit export access are required.');
   available(record);
   const bundle=await verifyBundle(JSON.stringify(await call(base+'/'+record.id+'/export',{signal})),record,signal);
   available(record);
   return bundle;
  }
 });
}
