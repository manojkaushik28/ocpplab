/** Dedicated opt-in route selection. Raw input must use validated_reader after
 * current local/scoped admission, never generic request snapshots or retries. */
import type {Client} from 'pg';
import {ControlError} from '../../../packages/contracts/local';
import type {TracePayloadOperation} from '../../../packages/contracts/trace_payload_records';
import type {Scope} from '../store';
import {createValidatedTraceImport,getTracePayloadProjection,reviewTracePayloadProjection} from './validated_service';
const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
export function tracePayloadOperation(method:string,suffix:string):TracePayloadOperation|null{
 if(suffix==='trace-imports/validated')return method==='POST'?'traceImports.validateCreate':null;
 const match=new RegExp('^trace-imports/('+uuid+')/projection(?:/(review|export))?$').exec(suffix);
 if(!match||match[0]!==suffix)return null;
 if(!match[2])return method==='GET'?'traceImports.projection':null;
 if(match[2]==='review')return method==='POST'?'traceImports.reviewProjection':null;
 return method==='GET'?'traceImports.exportProjection':null;
}
export async function dispatchTracePayloads(client:Client,scope:Scope,method:string,suffix:string,url:URL,input:unknown,key:string,requestId:string,localOnly:boolean,expectedRevision?:number):Promise<{status:number;value:unknown;filename?:string}>{
 const operation=tracePayloadOperation(method,suffix);
 if(!operation)throw new ControlError(404,'NOT_FOUND','Trace payload route not found.');
 if(url.search)throw new ControlError(400,'VALIDATION_FAILED','Trace payload resources do not accept query fields.');
 if(operation==='traceImports.validateCreate'){
  const pending=createValidatedTraceImport(client,scope,input,key,requestId,localOnly);input=undefined;
  return{status:201,value:await pending};
 }
 const id=suffix.split('/')[1];
 if(operation==='traceImports.reviewProjection')return{status:200,value:await reviewTracePayloadProjection(client,scope,id,input,expectedRevision as number,requestId)};
 const exporting=operation==='traceImports.exportProjection';
 return{status:200,value:await getTracePayloadProjection(client,scope,id,exporting,requestId),...(exporting?{filename:'safe-trace-fields-'+id+'.json'}:{})};
}
