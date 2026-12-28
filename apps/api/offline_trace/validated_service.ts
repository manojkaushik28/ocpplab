/** Opt-in local validation service. No generic raw snapshots, caller-supplied
 * verdicts, background jobs or permission adapters. */
import type {Client} from 'pg';
import {createHash,randomUUID} from 'node:crypto';
import {ControlError} from '../../../packages/contracts/local';
import {decodeTracePayloadProjection,canonicalTracePayloadProjection} from '../../../packages/contracts/trace_payload_projection';
import {TRACE_PAYLOAD_ACKNOWLEDGEMENT,decodeTracePayloadReport,canonicalTracePayloadReport,decodeTracePayloadDetail,decodeTracePayloadTombstone,type TracePayloadDetail,type TracePayloadCreateResponse,type TraceProjectionReview} from '../../../packages/contracts/trace_payload_records';
import type {Scope} from '../store';
import {traceImportStorage as storage} from './service';
import {prepareValidatedTraceImport} from './validated_product';
const hash=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');
function fail(status:number,code:string,message:string):never{throw new ControlError(status,code,message);}
const unavailable=()=>fail(503,'TRACE_PAYLOAD_CONTENT_UNAVAILABLE','The sanitized payload projection is unavailable or failed integrity verification.');
const metadataFields=`review_state AS state,reviewed_by AS "reviewedBy",to_char(reviewed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "reviewedAt",product_sha256,product_byte_length,projection_sha256,projection_byte_length,report_sha256,report_byte_length,content_created`;
async function projectionMetadata(client:Client,current:Scope,id:string,writing=false):Promise<any>{
 const value=(await client.query(`SELECT ${metadataFields} FROM evlab.offline_trace_payload_imports WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR ${writing?'UPDATE':'SHARE'}`,[current.workspaceId,current.environmentId,id])).rows[0];
 if(!value)fail(404,'NOT_FOUND','Trace payload projection not found.');return value;
}
function reviewMetadata(row:any):TraceProjectionReview{return Object.freeze({state:row.state,reviewedBy:row.reviewedBy,reviewedAt:row.reviewedAt});}
function acknowledgement(input:unknown):void{
 try{
  if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input)))throw null;
  const keys=Reflect.ownKeys(input),d=Object.getOwnPropertyDescriptor(input,'acknowledge');
  if(keys.length!==1||keys[0]!=='acknowledge'||!d||!('value'in d)||!d.enumerable||d.value!==TRACE_PAYLOAD_ACKNOWLEDGEMENT)throw null;
 }catch{fail(400,'TRACE_PAYLOAD_ACKNOWLEDGEMENT_REQUIRED','Acknowledge selected allowlisted fields and limited local payload schema checks.');}
}
function keyDigest(key:string):string{
 if(typeof key!=='string'||/^[A-Za-z0-9_.:-]{1,128}$/.exec(key)?.[0]!==key)fail(400,'VALIDATION_FAILED','A valid Idempotency-Key is required.');
 return hash('local-transient-trace-validated-key@1\0'+key);
}
async function detail(client:Client,current:Scope,record:any,meta:any):Promise<TracePayloadDetail>{
 storage.available(record);
 if(current.role==='Viewer'&&(record.state!=='Reviewed'||meta.state!=='Reviewed'))fail(404,'NOT_FOUND','Trace payload projection not found.');
 const args=[current.workspaceId,current.environmentId,record.id];
 const parent=(await client.query('SELECT bundle FROM evlab.offline_trace_import_payloads WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR SHARE',args)).rows[0];
 const content=(await client.query('SELECT projection,report FROM evlab.offline_trace_payload_contents WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR SHARE',args)).rows[0];
 if(!parent||!content||meta.content_created!==true)unavailable();
 try{
  const bundle=storage.sanitized(parent.bundle),r=storage.metadata(record),t=bundle.trace;
  if(bundle.text!==parent.bundle||bundle.digest!==r.digest||bundle.bytes!==r.byteLength||t.protocol!==r.protocol||t.events.length!==r.eventCount||t.connections!==r.connections||t.rpcAliases!==r.rpcAliases||t.timestampRegressions!==r.timestampRegressions)throw null;
  if(typeof content.projection!=='string'||typeof content.report!=='string')throw null;
  const product=JSON.stringify({envelope:bundle.text,projection:content.projection,report:content.report});
  if(hash(product)!==meta.product_sha256||Buffer.byteLength(product,'utf8')!==Number(meta.product_byte_length)||hash(content.projection)!==meta.projection_sha256||Buffer.byteLength(content.projection,'utf8')!==Number(meta.projection_byte_length)||hash(content.report)!==meta.report_sha256||Buffer.byteLength(content.report,'utf8')!==Number(meta.report_byte_length))throw null;
  return decodeTracePayloadDetail({record:r,projectionReview:reviewMetadata(meta),projection:content.projection,report:content.report},bundle.trace);
 }catch{return unavailable();}
}
/** localOnly comes from trusted deployment/socket admission, never request JSON.
 * Raw ownership ends with prepareValidatedTraceImport; no raw digest is stored. */
export async function createValidatedTraceImport(client:Client,scope:Scope,input:unknown,key:string,requestId:string,localOnly:boolean):Promise<TracePayloadCreateResponse>{
 try{
 const keyHash=keyDigest(key);
 return await storage.transaction<TracePayloadCreateResponse>(client,scope,'traceImports.validateCreate',async current=>{
  let prepared:ReturnType<typeof prepareValidatedTraceImport>;
  try{prepared=prepareValidatedTraceImport(input,localOnly);}finally{input=null;}
  const bundle=storage.sanitized(prepared.envelope);
  // Bind the actual producer output to its original branded envelope before any
  // storage birth. This is not acceptance of a client-supplied safe report.
  try{
   if(canonicalTracePayloadProjection(decodeTracePayloadProjection(prepared.projection,bundle.trace))!==prepared.projection||canonicalTracePayloadReport(decodeTracePayloadReport(prepared.report,bundle.trace))!==prepared.report)throw null;
   const combined=JSON.stringify({envelope:bundle.text,projection:prepared.projection,report:prepared.report});
   if(hash(combined)!==prepared.digest||Buffer.byteLength(combined,'utf8')!==prepared.byteLength)throw null;
  }catch{unavailable();}
  const args=[current.workspaceId,current.environmentId,current.principal,'traceImports.validateCreate',keyHash];
  const prior=(await client.query('SELECT product_sha256,resource_id FROM evlab.offline_trace_payload_keys WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 AND operation=$4 AND key=$5 FOR UPDATE',args)).rows[0];
  if(prior){
   if(prior.product_sha256!==prepared.digest)fail(409,'IDEMPOTENCY_CONFLICT','This key is bound to another sanitized validation product.');
   const record=await storage.row(client,current,prior.resource_id),meta=await projectionMetadata(client,current,prior.resource_id);
   if(record.evidenceState==='Deleted'||record.evidenceState==='Expired')return{value:decodeTracePayloadTombstone({record:storage.metadata(record),projectionReview:reviewMetadata(meta),projection:null,report:null})};
   return{value:await detail(client,current,record,meta),contentId:record.id};
  }
  const id=randomUUID(),t=bundle.trace;
  await client.query(`INSERT INTO evlab.offline_trace_imports(workspace_id,environment_id,id,created_by,protocol,bundle_sha256,byte_length,event_count,connections,rpc_aliases,timestamp_regressions) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,[current.workspaceId,current.environmentId,id,current.principal,t.protocol,bundle.digest,bundle.bytes,t.events.length,t.connections,t.rpcAliases,t.timestampRegressions]);
  await client.query('INSERT INTO evlab.offline_trace_import_payloads(workspace_id,environment_id,id,bundle_sha256,byte_length,bundle) VALUES($1,$2,$3,$4,$5,$6)',[current.workspaceId,current.environmentId,id,bundle.digest,bundle.bytes,bundle.text]);
  await client.query('INSERT INTO evlab.offline_trace_payload_imports(workspace_id,environment_id,id,product_sha256,product_byte_length,projection_sha256,projection_byte_length,report_sha256,report_byte_length) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[current.workspaceId,current.environmentId,id,prepared.digest,prepared.byteLength,hash(prepared.projection),Buffer.byteLength(prepared.projection,'utf8'),hash(prepared.report),Buffer.byteLength(prepared.report,'utf8')]);
  await client.query('INSERT INTO evlab.offline_trace_payload_contents(workspace_id,environment_id,id,projection,report) VALUES($1,$2,$3,$4,$5)',[current.workspaceId,current.environmentId,id,prepared.projection,prepared.report]);
  await client.query('INSERT INTO evlab.offline_trace_payload_keys(workspace_id,environment_id,principal,operation,key,product_sha256,resource_id) VALUES($1,$2,$3,$4,$5,$6,$7)',[...args,prepared.digest,id]);
  await storage.audit(client,current,'trace.payload.imported',id,requestId);
  return{value:await detail(client,current,await storage.row(client,current,id),await projectionMetadata(client,current,id)),contentId:id};
 });
 }finally{input=null;}
}
export async function getTracePayloadProjection(client:Client,scope:Scope,id:string,exporting=false,requestId=''):Promise<TracePayloadDetail>{
 storage.identifier(id);if(typeof exporting!=='boolean')fail(400,'VALIDATION_FAILED','Use the documented projection read operation.');
 return storage.transaction(client,scope,exporting?'traceImports.exportProjection':'traceImports.projection',async current=>{
  const record=await storage.row(client,current,id);storage.available(record);const meta=await projectionMetadata(client,current,id);
  if(current.role==='Viewer'&&meta.state!=='Reviewed')fail(404,'NOT_FOUND','Trace payload projection not found.');
  if(exporting&&(record.state!=='Reviewed'||meta.state!=='Reviewed'))fail(409,'TRACE_PAYLOAD_REVIEW_REQUIRED','Review both envelope and selected payload limitations before export.');
  const value=await detail(client,current,record,meta);if(exporting)await storage.audit(client,current,'trace.payload.exported',id,requestId);return{value,contentId:id};
 });
}
export async function reviewTracePayloadProjection(client:Client,scope:Scope,id:string,input:unknown,expectedRevision:number,requestId:string):Promise<TracePayloadDetail>{
 storage.identifier(id);storage.revision(expectedRevision);acknowledgement(input);
 return storage.transaction(client,scope,'traceImports.reviewProjection',async current=>{
  const old=await storage.row(client,current,id);storage.available(old);const meta=await projectionMetadata(client,current,id,true);
  if(old.revision!==expectedRevision)fail(409,'REVISION_CONFLICT','Refresh the trace import and explicitly review its current revision.');
  await detail(client,current,old,meta);
  if(old.state!=='Reviewed'||meta.state!=='Reviewed'){
   await client.query(`UPDATE evlab.offline_trace_imports SET revision=revision+1,state='Reviewed',reviewed_by=CASE WHEN state='Quarantined' THEN $4 ELSE reviewed_by END,reviewed_at=CASE WHEN state='Quarantined' THEN clock_timestamp() ELSE reviewed_at END WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,[current.workspaceId,current.environmentId,id,current.principal]);
   if(meta.state!=='Reviewed')await client.query("UPDATE evlab.offline_trace_payload_imports SET review_state='Reviewed',reviewed_by=$4,reviewed_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND id=$3",[current.workspaceId,current.environmentId,id,current.principal]);
   if(old.state!=='Reviewed')await storage.audit(client,current,'trace.reviewed',id,requestId);
   await storage.audit(client,current,'trace.payload.reviewed',id,requestId);
  }
  return{value:await detail(client,current,await storage.row(client,current,id),await projectionMetadata(client,current,id)),contentId:id};
 });
}
