/** Actual reader over controlled stream events; no socket/server/authentication. */
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import type {IncomingMessage} from 'node:http';
import {readValidatedTraceBody,TRACE_VALIDATED_REQUEST_BYTES} from '../../../apps/api/offline_trace/validated_reader';
import {ControlError} from '../../../packages/contracts/local';
const secret='RAW_PRIVATE_c5a31 <script>doNotEcho()</script>';
class Request extends EventEmitter{
 headers:Record<string,any>={'content-type':'application/json'};socket:{remoteAddress?:string}={remoteAddress:'127.0.0.1'};aborted=false;destroyed=false;readableEnded=false;
}
let checks=0;async function check(body:()=>unknown){try{await body();checks++;}catch(error){console.error('READER_CASE_FAILED_'+(checks+1));throw error;}}
const read=(r:Request,...local:unknown[])=>readValidatedTraceBody(r as unknown as IncomingMessage,(local.length?local[0]:true)as boolean);
async function rejected(p:Promise<unknown>,status:number,code:string){let value:unknown;try{await p;assert.fail('EXPECTED_STATIC_REJECTION');}catch(error){value=error;}assert(value instanceof ControlError);assert.equal(value.status,status);assert.equal(value.code,code);assert(!JSON.stringify(value).includes(secret));assert(!value.message.includes(secret));return value;}
function end(r:Request,text:string|Buffer){r.emit('data',typeof text==='string'?Buffer.from(text):text);r.emit('end');}
async function main(){
for(const peer of ['127.0.0.1','::1','::ffff:127.0.0.1'])await check(async()=>{const r=new Request();r.socket.remoteAddress=peer;const p=read(r);end(r,JSON.stringify({rawNDJSON:secret,consent:'TransientLocalProcessing'}));assert.deepEqual(await p,{rawNDJSON:secret,consent:'TransientLocalProcessing'});});
for(const peer of [undefined,'203.0.113.9','10.0.0.1','localhost','127.0.0.1.evil','::ffff:203.0.113.9'])await check(async()=>{const r=new Request();r.socket.remoteAddress=peer;r.headers.host='localhost';r.headers.forwarded='for=127.0.0.1;host=localhost';r.headers['x-forwarded-for']='127.0.0.1';r.headers['x-forwarded-host']='localhost';await rejected(read(r),403,'TRACE_LOCAL_ONLY');assert.equal(r.listenerCount('data'),0);});
for(const local of [false,undefined,null,1,'true'])await check(async()=>{const r=new Request();await rejected(read(r,local),403,'TRACE_LOCAL_ONLY');assert.equal(r.listenerCount('data'),0);});
await check(async()=>{const r=new Request();let touched=0;for(const name of ['host','forwarded','x-forwarded-for','x-forwarded-host'])Object.defineProperty(r.headers,name,{get(){touched++;throw Error(secret);}});const p=read(r);end(r,'{}');assert.deepEqual(await p,{});assert.equal(touched,0);});
for(const media of ['application/json; charset=utf-8',' APPLICATION/JSON ; charset=UTF-8'])await check(async()=>{const r=new Request();r.headers['content-type']=media;const p=read(r);end(r,'{"ok":true}');assert.deepEqual(await p,{ok:true});});
for(const media of [undefined,'text/plain','application/jsonx',['application/json'],{toString(){throw Error(secret);}}])await check(async()=>{const r=new Request();r.headers['content-type']=media;await rejected(read(r),415,'VALIDATION_FAILED');assert.equal(r.listenerCount('data'),0);});
for(const declared of [String(TRACE_VALIDATED_REQUEST_BYTES+1),'1\n','-1','1.0','1e2','1 2','Infinity','9007199254740992',['2'],{toString(){throw Error(secret);}}])await check(async()=>{const r=new Request();r.headers['content-length']=declared;await rejected(read(r),413,'TRACE_SIZE_LIMIT');assert.equal(r.listenerCount('data'),0);});
await check(async()=>{const r=new Request(),text=JSON.stringify({rawNDJSON:'é🔐'+secret});r.headers['content-length']=String(Buffer.byteLength(text));const p=read(r),bytes=Buffer.from(text);for(let i=0;i<bytes.length;i++)r.emit('data',bytes.subarray(i,i+1));r.emit('end');assert.deepEqual(await p,{rawNDJSON:'é🔐'+secret});});
await check(async()=>{const r=new Request(),p=read(r);r.emit('data','{"rawNDJSON":"é');r.emit('data','🔐"}');r.emit('end');assert.deepEqual(await p,{rawNDJSON:'é🔐'});});
await check(async()=>{const r=new Request(),p=read(r);r.emit('data','{"rawNDJSON":"\ud800"}');r.emit('end');await rejected(p,400,'VALIDATION_FAILED');});
for(const invalid of [[0xff],[0xc3],[0xc0,0xaf],[0xed,0xa0,0x80],[0xf4,0x90,0x80,0x80]])await check(async()=>{const r=new Request(),p=read(r);r.emit('data',Buffer.from('{"rawNDJSON":"'));r.emit('data',Buffer.from(invalid));r.emit('data',Buffer.from('"}'));r.emit('end');await rejected(p,400,'VALIDATION_FAILED');});
await check(async()=>{const r=new Request(),p=read(r);end(r,JSON.stringify({rawNDJSON:'\ufffd'}));assert.deepEqual(await p,{rawNDJSON:'\ufffd'});});
await check(async()=>{const r=new Request(),prefix='{"rawNDJSON":"',suffix='"}',body=prefix+'x'.repeat(TRACE_VALIDATED_REQUEST_BYTES-prefix.length-suffix.length)+suffix;r.headers['content-length']=String(TRACE_VALIDATED_REQUEST_BYTES);const p=read(r);end(r,body);const actual=await p as any;assert.equal(actual.rawNDJSON.length,TRACE_VALIDATED_REQUEST_BYTES-prefix.length-suffix.length);});
await check(async()=>{const r=new Request(),p=read(r),chunk=Buffer.alloc(1024*1024,0x20);for(let i=0;i<32;i++)r.emit('data',chunk);r.emit('data',Buffer.alloc(513,0x20));r.emit('end');await rejected(p,413,'TRACE_SIZE_LIMIT');});
await check(async()=>{const r=new Request(),p=read(r);r.emit('data',Buffer.alloc(TRACE_VALIDATED_REQUEST_BYTES+1));r.emit('end');await rejected(p,413,'TRACE_SIZE_LIMIT');});
for(const declared of ['1','3'])await check(async()=>{const r=new Request();r.headers['content-length']=declared;const p=read(r);end(r,'{}');await rejected(p,400,'VALIDATION_FAILED');});
for(const state of ['aborted','destroyed','readableEnded']as const)await check(async()=>{const r=new Request();r[state]=true;await rejected(read(r),400,'VALIDATION_FAILED');assert.equal(r.listenerCount('data'),0);});
for(const event of ['aborted','close','error'])await check(async()=>{const r=new Request(),p=read(r);r.emit('data',Buffer.from('{"rawNDJSON":"'+secret));r.emit(event,Error(secret));r.emit('data',Buffer.from('"}'));r.emit('end');await rejected(p,400,'VALIDATION_FAILED');});
await check(async()=>{const r=new Request(),p=read(r);end(r,'{}');r.emit('close');r.emit('aborted');r.emit('error',Error(secret));assert.deepEqual(await p,{});});
await check(async()=>{const r=new Request(),p=read(r);end(r,'{"rawNDJSON":"'+secret);await rejected(p,400,'VALIDATION_FAILED');});
await check(async()=>{const r=new Request(),p=read(r);r.emit('end');await rejected(p,400,'VALIDATION_FAILED');});
await check(async()=>{let calls=0;const r=new Request(),p=read(r);r.emit('data',{toString(){calls++;throw Error(secret);}});r.emit('end');await rejected(p,400,'VALIDATION_FAILED');assert.equal(calls,0);});
await check(async()=>{let inspected=0;const hostile=new Proxy({},{get(){inspected++;throw Error(secret);},getPrototypeOf(){inspected++;throw Error(secret);}}),r=new Request(),p=read(r);r.emit('data',Buffer.from('{"rawNDJSON":"'+secret));r.emit('error',hostile);r.emit('end');await rejected(p,400,'VALIDATION_FAILED');assert.equal(inspected,0);});
await check(async()=>{let inspected=0;const hostile=new Proxy({},{get(){inspected++;throw Error(secret);},getPrototypeOf(){inspected++;throw Error(secret);}}),previous=JSON.parse,r=new Request(),p=read(r);JSON.parse=()=>{throw hostile;};try{end(r,'{}');await rejected(p,400,'VALIDATION_FAILED');}finally{JSON.parse=previous;}assert.equal(inspected,0);});
await check(async()=>{const r=new Request(),p=read(r);end(r,'null');assert.equal(await p,null);});
console.log(JSON.stringify({format:'transient-trace-reader-controlled@1',status:'Passed',checks,HTTP:false,authentication:false,schemaValidation:false,rawPersistence:false}));
}
main().catch(()=>{console.error('TRACE_VALIDATED_READER_CONTROLLED_FAILURE');process.exitCode=1;});
