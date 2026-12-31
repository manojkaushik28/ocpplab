/** Actual SDK serialization with mocked fetch; no HTTP/current authority proof. */
import assert from 'node:assert/strict';
import {Client,LabError,type OperationId} from '../../../packages/clients/typescript/src/index';
const original=globalThis.fetch;let calls=0,tokens=0,observed:string|undefined,observedSignal:AbortSignal|null|undefined;
const c=new Client({baseUrl:'http://127.0.0.1:61234',token:()=>{tokens++;return 'controlled-fixture-token';},workspaceId:'w',environmentId:'e'});
const encode=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v));
function documentAt(bytes:number){const overhead=encode({rawNDJSON:''}).length;const space=bytes-overhead;const v={rawNDJSON:'é'.repeat(Math.floor(space/2))+'x'.repeat(space%2)};assert.equal(encode(v).length,bytes);return v;}
async function main(){let checks=0;globalThis.fetch=async(_url,options)=>{calls++;observed=options?.body as string|undefined;observedSignal=options?.signal;return new Response('{}',{status:200});};
 try{
  const n=calls,t=tokens;for(const baseUrl of ['https://example.invalid','https://localhost.example.invalid','https://127.0.0.1.example.invalid','https://[2001:db8::1]']){const remote=new Client({baseUrl,token:()=>{tokens++;throw Error('REMOTE_TOKEN_READ');},workspaceId:'w',environmentId:'e'});await assert.rejects(remote.call('traceImports.validateCreate',{body:{toJSON(){throw Error('REMOTE_SERIALIZATION');}},idempotencyKey:'original'}),e=>e instanceof LabError&&e.code==='CLIENT_CONFIG');}assert.equal(calls,n);assert.equal(tokens,t);checks++;
  for(const baseUrl of ['http://localhost:61234','http://[::1]:61234','https://localhost:61234','https://127.0.0.1:61234','https://[::1]:61234'])await new Client({baseUrl,token:'controlled-fixture-token',workspaceId:'w',environmentId:'e'}).call('traceImports.validateCreate',{body:{},idempotencyKey:'original'});checks++;
  await new Client({baseUrl:'https://example.invalid',token:'controlled-fixture-token',workspaceId:'w',environmentId:'e'}).call('traceImports.list');checks++;
  const validBody={rawNDJSON:'{"format":"evlab-ocpp-trace@1","protocol":"OCPP2.0.1","clock":"DeclaredUnverifiedUTC"}\n',consent:'TransientLocalProcessing',baselineId:'ocpp201-ed4-errata-2026-11-app15'};const signal=AbortSignal.timeout(5000);await c.call('traceImports.validateCreate',{body:validBody,idempotencyKey:'original',signal});assert.equal(observed,JSON.stringify(validBody));assert.equal(observedSignal,signal);checks++;
  const unicode={...validBody,rawNDJSON:'é🔐'.repeat(20000)};assert(encode(unicode).length>65536);await c.call('traceImports.validateCreate',{body:unicode,idempotencyKey:'original'});assert.equal(observed,JSON.stringify(unicode));assert(observed!.includes('é🔐'));assert(!observed!.includes('\\u00e9'));checks++;
  // Exact transport entity; this does not claim valid raw NDJSON/payload schemas.
  const exact=documentAt(33554944);await c.call('traceImports.validateCreate',{body:exact,idempotencyKey:'original'});assert.equal(new TextEncoder().encode(observed).length,33554944);checks++;
  const beforeCalls=calls,beforeTokens=tokens;exact.rawNDJSON+='x';await assert.rejects(c.call('traceImports.validateCreate',{body:exact,idempotencyKey:'original'}),e=>e instanceof LabError&&e.code==='VALIDATION_FAILED'&&e.status===0);assert.equal(calls,beforeCalls);assert.equal(tokens,beforeTokens);checks++;
  for(const [operation,limit,options]of [['traceImports.create',33554496,{idempotencyKey:'old-original'}],['deviceControls201.setVariables',16384,{id:'owned',idempotencyKey:'control-original'}],['protocol201.validate',65536,{}]]as const){const body=documentAt(limit);await c.call(operation as OperationId,{...options,body});assert.equal(new TextEncoder().encode(observed).length,limit);body.rawNDJSON+='x';const n=calls;await assert.rejects(c.call(operation as OperationId,{...options,body}),e=>e instanceof LabError&&e.code==='VALIDATION_FAILED');assert.equal(calls,n);checks++;}
  console.log(JSON.stringify({status:'Passed',checks,fetches:calls,HTTP:false,transport:'MockedFetchActualSDK',newRequestBytes:33554944,timeoutMs:5000}));
 }finally{globalThis.fetch=original;}
}
void main().catch(()=>{console.log(JSON.stringify({status:'Failed',code:'TYPESCRIPT_REQUEST_BOUNDARY_FAILED'}));process.exitCode=1;});
