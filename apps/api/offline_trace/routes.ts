import type {IncomingMessage} from 'node:http';
import type {Client} from 'pg';
import {ControlError} from '../../../packages/contracts/local';
import {TRACE_IMPORT_REQUEST_BYTES,type TraceImportOperation} from '../../../packages/contracts/trace_import_records';
import type {Scope} from '../store';
import {createTraceImport,listTraceImports,getTraceImport,reviewTraceImport,deleteTraceImport} from './service';
const idPattern='([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})';
export function traceImportOperation(method:string,suffix:string):TraceImportOperation|null{
 if(suffix==='trace-imports')return method==='GET'?'traceImports.list':method==='POST'?'traceImports.create':null;
 const m=new RegExp('^trace-imports/'+idPattern+'(?:/(review|export))?$').exec(suffix);if(!m||m[0]!==suffix)return null;
 if(!m[2])return method==='GET'?'traceImports.get':method==='DELETE'?'traceImports.delete':null;
 return m[2]==='review'&&method==='POST'?'traceImports.review':m[2]==='export'&&method==='GET'?'traceImports.export':null;
}
/** Dedicated transient reader. Do not route trace uploads through generic
 * body/idempotency/request-snapshot logging. No excerpts or input errors escape. */
export function readTraceImportBody(request:IncomingMessage):Promise<unknown>{
 if(String(request.headers['content-type']||'').split(';')[0].trim()!=='application/json')return Promise.reject(new ControlError(415,'VALIDATION_FAILED','Use application/json with sanitized bundle text.'));
 return new Promise((resolve,reject)=>{const chunks:Buffer[]=[];let bytes=0,failed=false;
  const fail=(status:number,code:string,message:string)=>{if(failed)return;failed=true;chunks.length=0;reject(new ControlError(status,code,message));};
  request.on('data',chunk=>{if(failed)return;const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(String(chunk),'utf8');bytes+=b.length;if(bytes>TRACE_IMPORT_REQUEST_BYTES)fail(413,'TRACE_SIZE_LIMIT','Sanitized trace request exceeds its technical bound.');else chunks.push(b);});
  request.on('end',()=>{if(failed)return;try{const bytes=Buffer.concat(chunks),text=bytes.toString('utf8');if(!Buffer.from(text,'utf8').equals(bytes)){fail(400,'VALIDATION_FAILED','Use valid UTF8 JSON containing only sanitized bundle text.');return;}const value=JSON.parse(text);chunks.length=0;resolve(value);}catch{fail(400,'VALIDATION_FAILED','Use a JSON object containing only sanitized bundle text.');}});
  request.on('aborted',()=>fail(400,'VALIDATION_FAILED','Sanitized trace request was interrupted.'));request.on('error',()=>fail(400,'VALIDATION_FAILED','Sanitized trace request could not be read.'));
 });
}
export async function dispatchTraceImports(client:Client,scope:Scope,method:string,suffix:string,url:URL,input:unknown,key:string,requestId:string,expectedRevision?:number):Promise<{status:number;value:unknown;filename?:string}>{
 const operation=traceImportOperation(method,suffix);if(!operation)throw new ControlError(404,'NOT_FOUND','Trace import route not found.');if(url.search)throw new ControlError(400,'VALIDATION_FAILED','Trace import resources do not accept query fields.');
 if(operation==='traceImports.create')return{status:201,value:await createTraceImport(client,scope,input,key,requestId)};
 if(operation==='traceImports.list')return{status:200,value:await listTraceImports(client,scope)};
 const id=suffix.split('/')[1];
 if(operation==='traceImports.get')return{status:200,value:await getTraceImport(client,scope,id)};
 if(operation==='traceImports.export'){const detail=await getTraceImport(client,scope,id,true,requestId);return{status:200,value:JSON.parse(detail.bundle),filename:'sanitized-trace-'+id+'.json'};}
 if(operation==='traceImports.review')return{status:200,value:await reviewTraceImport(client,scope,id,input,expectedRevision as number,requestId)};
 return{status:200,value:await deleteTraceImport(client,scope,id,expectedRevision as number,requestId)};
}
