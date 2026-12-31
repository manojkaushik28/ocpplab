import type {Client} from 'pg';
import {createHash,randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {ControlError,requireObject} from '../../../packages/contracts/local';
import {decodeTraceEnvelopes,canonicalTraceEnvelopes,TraceImportFault,TRACE_IMPORT_LIMITS} from '../../../packages/contracts/imported_trace';
import {TRACE_IMPORT_ACKNOWLEDGEMENT,type TraceImportOperation,type TraceImportRecord,type TraceImportList,type TraceImportDetail} from '../../../packages/contracts/trace_import_records';
import type {Scope} from '../store';
import {traceAuthority,tracePayloadAuthority,type TracePayloadAuthorityOperation} from './authority';
const fields=`id,workspace_id AS "workspaceId",environment_id AS "environmentId",revision,state,protocol,created_by AS "createdBy",
 to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",to_char(expires_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "expiresAt",
 reviewed_by AS "reviewedBy",to_char(reviewed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "reviewedAt",to_char(deleted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "deletedAt",to_char(expired_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "expiredAt",
 bundle_sha256 AS digest,byte_length AS "byteLength",event_count AS "eventCount",connections,rpc_aliases AS "rpcAliases",timestamp_regressions AS "timestampRegressions",
 CASE WHEN deleted_at IS NOT NULL THEN 'Deleted' WHEN expired_at IS NOT NULL OR expires_at<=clock_timestamp() THEN 'Expired' ELSE 'Available' END AS "evidenceState"`;
const hash=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
function error(status:number,code:string,message:string):never{throw new ControlError(status,code,message);}
function exact(v:Record<string,unknown>,keys:string[]):void{if(Object.keys(v).length!==keys.length||Object.keys(v).some(k=>!keys.includes(k)))error(400,'VALIDATION_FAILED','Use only the documented trace import fields.');}
function identifier(id:string):void{if(typeof id!=='string'||/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.exec(id)?.[0]!==id)error(404,'NOT_FOUND','Trace import not found.');}
function revision(v:unknown):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<1||v>=2147483647)error(400,'VALIDATION_FAILED','A valid expected revision is required.');return v;}
function metadata(row:any):TraceImportRecord{return Object.freeze({...row,revision:Number(row.revision),byteLength:Number(row.byteLength),eventCount:Number(row.eventCount),connections:Number(row.connections),rpcAliases:Number(row.rpcAliases),timestampRegressions:Number(row.timestampRegressions),format:'local-offline-trace-record@1',coverage:'EnvelopeAndCorrelationOnly',payloadPolicy:'AllBodiesOmitted',validation:'WireSchemaNotValidated',clock:'DeclaredUnverifiedUTC',deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated'});}
function sanitized(raw:unknown):{text:string;digest:string;bytes:number;trace:ReturnType<typeof decodeTraceEnvelopes>}{
 try{const trace=decodeTraceEnvelopes(raw),text=canonicalTraceEnvelopes(trace),bytes=Buffer.byteLength(text,'utf8');if(bytes>TRACE_IMPORT_LIMITS.inputBytes)error(413,'TRACE_SIZE_LIMIT','Sanitized envelope bundle exceeds the technical bound.');return{text,digest:hash(text),bytes,trace};}
 catch(e){if(e instanceof TraceImportFault)throw new ControlError(e.code==='TRACE_SIZE_LIMIT'?413:400,e.code,'A valid sanitized envelope bundle is required.',{bundle:'Rejected sanitized bundle at line '+e.line+'. Raw input was not retained.'});throw e;}
}
async function audit(client:Client,scope:Scope,action:string,id:string,requestId:string){await client.query('INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id) VALUES($1,$2,$3,$4,$5,$6)',[scope.workspaceId,scope.environmentId,scope.principal,action,id,requestId]);}
async function expire(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>):Promise<number>{
 await client.query(`UPDATE evlab.offline_trace_imports SET expired_at=clock_timestamp(),revision=revision+1 WHERE workspace_id=$1 AND environment_id=$2 AND deleted_at IS NULL AND expired_at IS NULL AND expires_at<=clock_timestamp() AND revision<2147483647`,[scope.workspaceId,scope.environmentId]);
 const deleted=await client.query(`DELETE FROM evlab.offline_trace_import_payloads p USING evlab.offline_trace_imports m WHERE(m.workspace_id,m.environment_id,m.id)=(p.workspace_id,p.environment_id,p.id) AND m.workspace_id=$1 AND m.environment_id=$2 AND(m.deleted_at IS NOT NULL OR m.expired_at IS NOT NULL OR m.expires_at<=clock_timestamp())`,[scope.workspaceId,scope.environmentId]);return deleted.rowCount||0;
}
async function row(client:Client,scope:Scope,id:string):Promise<any>{const value=(await client.query(`SELECT ${fields} FROM evlab.offline_trace_imports WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND($4<>'Viewer' OR state='Reviewed') FOR UPDATE`,[scope.workspaceId,scope.environmentId,id,scope.role])).rows[0];if(!value)error(404,'NOT_FOUND','Trace import not found.');return value;}
function available(r:any):void{if(r.evidenceState==='Deleted')error(410,'TRACE_IMPORT_DELETED','Sanitized trace content was deleted.');if(r.evidenceState==='Expired')error(410,'EVIDENCE_EXPIRED','Sanitized trace content expired under the seven-day evidence policy.');}
// A fresh DB-clock remaining budget, sampled before its query, conservatively
// includes query/COMMIT latency. Clock failure/regression withholds the content.
async function liveContent(client:Client,scope:Scope,id:string):Promise<()=>void>{
 const wall=Date.now(),mono=performance.now();const q=(await client.query(`SELECT floor(extract(epoch FROM(expires_at-clock_timestamp()))*1000)::bigint AS remaining FROM evlab.offline_trace_imports WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND deleted_at IS NULL AND expired_at IS NULL`,[scope.workspaceId,scope.environmentId,id])).rows[0],remaining=Number(q?.remaining);
 const check=()=>{const elapsed=Math.max(Date.now()-wall,performance.now()-mono);if(!Number.isFinite(remaining)||!Number.isFinite(elapsed)||elapsed<0||remaining<=elapsed)error(410,'EVIDENCE_EXPIRED','Sanitized trace content is no longer available.');};check();return check;
}
async function transaction<T>(client:Client,scope:Scope,op:TraceImportOperation|TracePayloadAuthorityOperation,body:(current:Scope)=>Promise<{value:T;contentId?:string}>):Promise<T>{
 const authorize=()=>{
  if(op==='traceImports.validateCreate'||op==='traceImports.projection'||op==='traceImports.reviewProjection'||op==='traceImports.exportProjection')return tracePayloadAuthority(client,scope,op);
  return traceAuthority(client,scope,op);
 };
 await client.query('BEGIN');let committed=false;
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[scope.workspaceId]);const initial=await authorize();await expire(client,initial.scope);initial.checkFresh();
  const result=await body(initial.scope),final=await authorize();if(final.scope.role!==initial.scope.role)error(403,'ACCESS_DENIED','Current role changed while preparing this trace import.');const content=result.contentId?await liveContent(client,final.scope,result.contentId):()=>{};final.checkFresh();content();await client.query('COMMIT');committed=true;final.checkFresh();content();return result.value;
 }catch(e){if(!committed)try{await client.query('ROLLBACK');}catch{}if(e instanceof ControlError)throw e;throw new ControlError(503,'TRACE_IMPORT_STORAGE_UNAVAILABLE','Trace storage is unavailable. Refresh current access and resolve the original operation before retrying.');}
}
export async function createTraceImport(client:Client,scope:Scope,raw:unknown,key:string,requestId:string):Promise<TraceImportRecord>{
 const input=requireObject(raw);exact(input,['bundle']);if(typeof input.bundle!=='string')error(400,'TRACE_TEXT_REQUIRED','Send only sanitized bundle text.');if(typeof key!=='string'||/^[A-Za-z0-9_.:-]{1,128}$/.exec(key)?.[0]!==key)error(400,'VALIDATION_FAILED','A valid Idempotency-Key is required.');
 return transaction(client,scope,'traceImports.create',async current=>{
  const bundle=sanitized(input.bundle),args=[current.workspaceId,current.environmentId,current.principal,'traceImports.create',hash(key)];const prior=(await client.query('SELECT bundle_sha256,resource_id FROM evlab.offline_trace_import_keys WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 AND operation=$4 AND key=$5 FOR UPDATE',args)).rows[0];
  if(prior){if(prior.bundle_sha256!==bundle.digest)error(409,'IDEMPOTENCY_CONFLICT','This key is bound to another sanitized bundle.');return{value:metadata(await row(client,current,prior.resource_id))};}
  const id=randomUUID(),t=bundle.trace;await client.query(`INSERT INTO evlab.offline_trace_imports(workspace_id,environment_id,id,created_by,protocol,bundle_sha256,byte_length,event_count,connections,rpc_aliases,timestamp_regressions) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,[current.workspaceId,current.environmentId,id,current.principal,t.protocol,bundle.digest,bundle.bytes,t.events.length,t.connections,t.rpcAliases,t.timestampRegressions]);
  await client.query('INSERT INTO evlab.offline_trace_import_payloads(workspace_id,environment_id,id,bundle_sha256,byte_length,bundle) VALUES($1,$2,$3,$4,$5,$6)',[current.workspaceId,current.environmentId,id,bundle.digest,bundle.bytes,bundle.text]);await client.query('INSERT INTO evlab.offline_trace_import_keys(workspace_id,environment_id,principal,operation,key,bundle_sha256,resource_id) VALUES($1,$2,$3,$4,$5,$6,$7)',[...args,bundle.digest,id]);await audit(client,current,'trace.imported',id,requestId);return{value:metadata(await row(client,current,id))};
 });
}
export async function listTraceImports(client:Client,scope:Scope):Promise<TraceImportList>{return transaction(client,scope,'traceImports.list',async current=>{const rows=(await client.query(`SELECT ${fields} FROM evlab.offline_trace_imports WHERE workspace_id=$1 AND environment_id=$2 AND($3<>'Viewer' OR state='Reviewed') ORDER BY created_at DESC,id DESC LIMIT 201`,[current.workspaceId,current.environmentId,current.role])).rows;return{value:{items:rows.slice(0,200).map(metadata),limit:200 as const,truncated:rows.length>200}};});}
export async function getTraceImport(client:Client,scope:Scope,id:string,exporting=false,requestId=''):Promise<TraceImportDetail>{identifier(id);return transaction(client,scope,exporting?'traceImports.export':'traceImports.get',async current=>{
 const record=await row(client,current,id);available(record);if(exporting&&record.state!=='Reviewed')error(409,'TRACE_REVIEW_REQUIRED','Review the envelope-only limitations before export.');
 const stored=(await client.query('SELECT bundle FROM evlab.offline_trace_import_payloads WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR SHARE',[current.workspaceId,current.environmentId,id])).rows[0];if(!stored)error(503,'TRACE_IMPORT_CONTENT_UNAVAILABLE','Sanitized trace content is unavailable.');
 let bundle:ReturnType<typeof sanitized>;try{bundle=sanitized(stored.bundle);}catch{error(503,'TRACE_IMPORT_CONTENT_UNAVAILABLE','Sanitized trace content failed integrity verification.');}
 const t=bundle.trace;if(bundle.text!==stored.bundle||bundle.digest!==record.digest||bundle.bytes!==Number(record.byteLength)||t.protocol!==record.protocol||t.events.length!==record.eventCount||t.connections!==record.connections||t.rpcAliases!==record.rpcAliases||t.timestampRegressions!==record.timestampRegressions)error(503,'TRACE_IMPORT_CONTENT_UNAVAILABLE','Sanitized trace content failed integrity verification.');
 if(exporting)await audit(client,current,'trace.exported',id,requestId);return{value:{record:metadata(record),bundle:bundle.text},contentId:id};
 });}
export async function reviewTraceImport(client:Client,scope:Scope,id:string,raw:unknown,expected:number,requestId:string):Promise<TraceImportRecord>{identifier(id);revision(expected);const input=requireObject(raw);exact(input,['acknowledge']);if(input.acknowledge!==TRACE_IMPORT_ACKNOWLEDGEMENT)error(400,'TRACE_ACKNOWLEDGEMENT_REQUIRED','Acknowledge envelope-only coverage and omitted payloads.');return transaction(client,scope,'traceImports.review',async current=>{const old=await row(client,current,id);available(old);if(old.revision!==expected)error(409,'REVISION_CONFLICT','Refresh the trace import and explicitly review its current revision.');if(old.state==='Quarantined'){await client.query("UPDATE evlab.offline_trace_imports SET state='Reviewed',revision=revision+1,reviewed_by=$4,reviewed_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND id=$3",[current.workspaceId,current.environmentId,id,current.principal]);await audit(client,current,'trace.reviewed',id,requestId);}return{value:metadata(await row(client,current,id)),contentId:id};});}
export async function deleteTraceImport(client:Client,scope:Scope,id:string,expected:number,requestId:string):Promise<TraceImportRecord>{identifier(id);revision(expected);return transaction(client,scope,'traceImports.delete',async current=>{const old=await row(client,current,id);if(old.revision!==expected)error(409,'REVISION_CONFLICT','Refresh the trace import before deleting its current revision.');if(!old.deletedAt){await client.query('UPDATE evlab.offline_trace_imports SET revision=revision+1,deleted_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[current.workspaceId,current.environmentId,id]);await client.query('DELETE FROM evlab.offline_trace_import_payloads WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[current.workspaceId,current.environmentId,id]);await audit(client,current,'trace.deleted',id,requestId);}return{value:metadata(await row(client,current,id))};});}

/** Internal retention hook, never an HTTP operation or a source of read permission.
 * Root's existing retention scheduler can call this in its own DB transaction.
 * No bundle text is selected, reconstructed, refunded or retained in the audit. */
export async function purgeExpiredTraceImports(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>):Promise<number>{
 return expire(client,scope);
}

/** Internal lifecycle primitives shared with the separate opt-in projection
 * service. Only transaction authorizes/commits, using closed exact operations;
 * the remaining primitives require its current scope and transaction. */
export const traceImportStorage=Object.freeze({metadata,row,available,sanitized,audit,expire,liveContent,revision,identifier,exact,transaction});
