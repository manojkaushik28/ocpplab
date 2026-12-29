import test from 'node:test';
import assert from 'node:assert/strict';
import {Client, type SessionMeasurementDownload} from '../../../packages/clients/typescript/src/index';

const ID='00000000-0000-4000-8000-000000000001.1';
const config={baseUrl:'http://127.0.0.1:1',workspaceId:'owned',environmentId:'local',token:'synthetic-only'};
const range={from:'2026-12-28T00:00:00Z',to:'2026-12-28T00:01:00.1Z'};
const detail=()=>({revision:'local-session-history@1',id:ID,scope:{workspaceId:'owned',environmentId:'local'},source:'Simulated',physicalSessions:false,
 summary:{id:ID,source:'Simulated',runState:'Failed',state:'Start unconfirmed',energyWh:null},
 measurements:{revision:'local-session-measurements@1',points:[{powerW:null,energyRegisterWh:null,energyStatus:'Gap'}],units:{energy:'Wh',power:'W'},truncated:true},
 range:{from:'2026-12-28T00:00:00.000Z',to:'2026-12-28T00:01:00.100Z',returnedPoints:1,availablePoints:2048}});
async function transport(fn:typeof fetch,body:()=>Promise<void>){const original=fetch;globalThis.fetch=fn;try{await body();}finally{globalThis.fetch=original;}}
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});

test('exact original bytes and scoped export only, retaining gaps and partial projection metadata',async()=>{
 const text='  '+JSON.stringify({...detail(),label:'é…'})+'\n';let calls=0;
 await transport(async(url,init)=>{calls++;const target=new URL(String(url));assert.equal(target.pathname,'/v1/workspaces/owned/environments/local/session-history/'+ID+'/export');assert.deepEqual(Object.fromEntries(target.searchParams),range);assert.equal(init?.method,'GET');assert.equal(init?.body,undefined);assert.equal(init?.redirect,'error');assert.equal(init?.credentials,'omit');return new Response(text);},async()=>{
  const file:SessionMeasurementDownload=await new Client(config).sessionHistory.downloadMeasurements(ID,range);
  assert.equal(new TextDecoder().decode(file.data),text);assert.equal(file.sessionId,ID);assert.equal(file.workspaceId,'owned');assert.equal(file.environmentId,'local');assert.equal(file.fileName,'session-'+ID+'-measurements.json');assert.equal(file.mediaType,'application/json');assert.equal(file.truncated,true);assert.equal(file.returnedPoints,1);assert.equal(file.availablePoints,2048);assert.equal(file.fromCapture,'2026-12-28T00:00:00.000Z');assert.equal(file.toCapture,'2026-12-28T00:01:00.100Z');assert.equal(JSON.parse(text).measurements.points[0].powerW,null);assert(Object.isFrozen(file));
 });assert.equal(calls,1);
});

test('wrong original identity, scope, source and selected range refuse a download',async()=>{
 for(const mutate of [(v:any)=>v.id='foreign',(v:any)=>v.summary.id='foreign',(v:any)=>v.scope.workspaceId='foreign',(v:any)=>v.scope.environmentId='foreign',(v:any)=>v.source='Physical',(v:any)=>v.summary.source='Physical',(v:any)=>v.range.to=null]){
  const value=detail();mutate(value);await transport(async()=>json(value),async()=>{await assert.rejects(new Client(config).downloadSessionMeasurements(ID,range),{code:'INVALID_RESPONSE'});});
 }
});

test('revision, units, available/returned counts and truncation metadata must be real',async()=>{
 for(const mutate of [(v:any)=>v.measurements.revision='unknown',(v:any)=>v.measurements.units.energy='kWh',(v:any)=>v.measurements.truncated=null,(v:any)=>v.range.returnedPoints=0,(v:any)=>v.range.availablePoints=0,(v:any)=>v.range.availablePoints=true,(v:any)=>v.range.availablePoints=2049]){
  const value=detail();mutate(value);await transport(async()=>json(value),async()=>{await assert.rejects(new Client(config).downloadSessionMeasurements(ID,range),{code:'INVALID_RESPONSE'});});
 }
});

test('current export denial/expiry/source bound retains exact structured API error without get/report fallback',async()=>{
 for(const[status,code]of[[401,'AUTHENTICATION_REQUIRED'],[403,'ACCESS_DENIED'],[410,'EVIDENCE_EXPIRED'],[503,'EVIDENCE_LIMIT']]as const){let calls=0;
  await transport(async()=>{calls++;return json({error:{code,message:'Controlled refusal',requestId:'original',retryable:true}},status);},async()=>{await assert.rejects(new Client(config).downloadSessionMeasurements(ID,range),{status,code,requestId:'original',retryable:true});});assert.equal(calls,1);
 }
});

test('invalid IDs and ranges stop before token callback/fetch',async()=>{
 let calls=0;const client=new Client({...config,token:()=>{calls++;return config.token;}});
 await transport(async()=>{calls++;return json(detail());},async()=>{
  for(const selected of [{from:null},{from:'not-a-date'},{from:'2026-02-30T00:00:00Z'},{from:range.to,to:range.from},{runId:'other'},[],null])await assert.rejects(client.downloadSessionMeasurements(ID,selected as any),{code:'VALIDATION_FAILED'});
  for(const identifier of ['bad/id',ID+'\n',null])await assert.rejects(client.downloadSessionMeasurements(identifier as any),{code:'VALIDATION_FAILED'});
 });assert.equal(calls,0);
});

test('scope change during asynchronous response refuses relabelling',async()=>{
 for(const field of ['workspaceId','environmentId']as const){const mutable={...config};
  await transport(async()=>{mutable[field]='foreign';return json(detail());},async()=>{await assert.rejects(new Client(mutable).downloadSessionMeasurements(ID,range),{code:'CLIENT_CONTEXT_CHANGED'});});
 }
});

test('existing response cap allows exact byte document and rejects plus one without truncation',async()=>{
 const base=JSON.stringify({...detail(),label:'é🔐'});
 const exact=new Response(base+' '.repeat(5242880-new TextEncoder().encode(base).length));
 await transport(async()=>exact,async()=>{assert.equal((await new Client(config).downloadSessionMeasurements(ID,range)).data.length,5242880);});assert.equal(exact.body?.locked,false);
 const over=new Response(base+' '.repeat(5242881-new TextEncoder().encode(base).length));
 await transport(async()=>over,async()=>{await assert.rejects(new Client(config).downloadSessionMeasurements(ID,range),{code:'RESULT_TOO_LARGE'});});assert.equal(over.body?.locked,false);
});

test('invalid UTF8/nonJSON and a run report are never measurement artifacts',async()=>{
 for(const body of [new Uint8Array([255]),new TextEncoder().encode('null'),new TextEncoder().encode('<html>Unavailable</html>'),new TextEncoder().encode('{"run":{"id":"other"},"manifest":{"kind":"Export"}}')]){
  await transport(async()=>new Response(body),async()=>{await assert.rejects(new Client(config).downloadSessionMeasurements(ID,range),{code:'INVALID_RESPONSE'});});
 }
});

test('pre-abort denies before token/fetch and in-flight cancellation releases partial stream',async()=>{
 const controller=new AbortController();controller.abort();let calls=0;
 await transport(async()=>{calls++;return json(detail());},async()=>{await assert.rejects(new Client({...config,token:()=>{calls++;return config.token;}}).downloadSessionMeasurements(ID,range,controller.signal),{code:'ABORTED'});});assert.equal(calls,0);
 const active=new AbortController();let cancelled=0;
 const response=new Response(new ReadableStream({start(){queueMicrotask(()=>active.abort());},cancel(){cancelled++;}}));
 await transport(async()=>response,async()=>{await assert.rejects(new Client(config).downloadSessionMeasurements(ID,range,active.signal),{code:'ABORTED'});});assert.equal(cancelled,1);assert.equal(response.body?.locked,false);
});

test('uncertain transport error remains original error, one attempt, no fallback',async()=>{
 const failure=Error('Controlled transport failure');let calls=0;
 await transport(async()=>{calls++;throw failure;},async()=>{await assert.rejects(new Client(config).downloadSessionMeasurements(ID,range),error=>error===failure);});assert.equal(calls,1);
});

test('omitted or undefined range maps to null metadata and no extra detail read',async()=>{
 for(const selected of [{},{from:undefined,to:undefined}]){let calls=0;const value=detail()as any;value.range.from=null;value.range.to=null;
  await transport(async url=>{calls++;assert.equal(new URL(String(url)).search,'');return json(value);},async()=>{const file=await new Client(config).downloadSessionMeasurements(ID,selected);assert.equal(file.fromCapture,null);assert.equal(file.toCapture,null);});assert.equal(calls,1);
 }
});

test('caller range mutations during token await cannot change selected request or metadata',async()=>{
 const selected={...range};let calls=0;
 await transport(async url=>{calls++;assert.deepEqual(Object.fromEntries(new URL(String(url)).searchParams),range);return json(detail());},async()=>{
  const client=new Client({...config,token:async()=>{selected.from='2020-01-01T00:00:00Z';return config.token;}});
  assert.equal((await client.downloadSessionMeasurements(ID,selected)).fromCapture,'2026-12-28T00:00:00.000Z');
 });assert.equal(calls,1);
});
