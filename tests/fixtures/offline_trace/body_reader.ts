import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readTraceImportBody} from '../../../apps/api/offline_trace/routes';
import {TRACE_IMPORT_REQUEST_BYTES} from '../../../packages/contracts/trace_import_records';
import type {IncomingMessage} from 'node:http';
let checks=0;async function test(body:()=>Promise<void>){await body();checks++;}
function request(type='application/json'){const r=new EventEmitter() as EventEmitter&{headers:Record<string,string>};r.headers={'content-type':type};return r;}
async function main(){
 await test(async()=>{const r=request(),p=readTraceImportBody(r as unknown as IncomingMessage);r.emit('data',Buffer.from('{"bundle":"ok"}'));r.emit('end');assert.deepEqual(await p,{bundle:'ok'});});
 await test(async()=>{const r=request(),p=readTraceImportBody(r as unknown as IncomingMessage),b=Buffer.from('{"bundle":"é"}');const index=b.indexOf(0xc3);r.emit('data',b.subarray(0,index+1));r.emit('data',b.subarray(index+1));r.emit('end');assert.deepEqual(await p,{bundle:'é'});});
 await test(async()=>{const r=request(),p=readTraceImportBody(r as unknown as IncomingMessage);r.emit('data',Buffer.concat([Buffer.from('{"bundle":"'),Buffer.from([0xff]),Buffer.from('"}')]));r.emit('end');await assert.rejects(p,{status:400,code:'VALIDATION_FAILED'});});
 await test(async()=>{const r=request(),p=readTraceImportBody(r as unknown as IncomingMessage);r.emit('data',Buffer.from('{"bundle":"'));r.emit('data',Buffer.from([0xc3]));r.emit('end');await assert.rejects(p,{status:400,code:'VALIDATION_FAILED'});});
 await test(async()=>{const r=request(),p=readTraceImportBody(r as unknown as IncomingMessage);r.emit('data',Buffer.alloc(TRACE_IMPORT_REQUEST_BYTES+1));r.emit('end');await assert.rejects(p,{status:413,code:'TRACE_SIZE_LIMIT'});});
 await test(async()=>{const r=request(),p=readTraceImportBody(r as unknown as IncomingMessage);r.emit('data',Buffer.from('{"bundle":"secret'));r.emit('aborted');r.emit('end');await assert.rejects(p,{status:400,code:'VALIDATION_FAILED'});});
 await test(async()=>{await assert.rejects(readTraceImportBody(request('text/plain') as unknown as IncomingMessage),{status:415,code:'VALIDATION_FAILED'});});
 console.log(JSON.stringify({format:'offline-trace-body-reader-controlled@1',checks,HTTP:false,PG:false,authority:false}));
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
