import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '../../../packages/clients/typescript/src/index';
import {submitCi, observeCi, type CiSubmission} from '../../../packages/clients/examples/local_ci';

const RUN='00000000-0000-4000-8000-000000000001';
const config={baseUrl:'http://127.0.0.1:1',workspaceId:'owned',environmentId:'local',token:'synthetic-only'};
const request:CiSubmission={stationId:'station-one',suiteRevisionId:'local-charge@1',seed:39,provider:'generic',pipelineId:'local-pipeline',executionId:'original-execution',commitSha:'A'.repeat(40),idempotencyKey:'original-request-key'};
const body={stationId:request.stationId,suiteRevisionId:request.suiteRevisionId,seed:39,trigger:{kind:'ci',provider:request.provider,pipelineId:request.pipelineId,executionId:request.executionId,commitSha:request.commitSha}};
const complete=()=>({id:RUN,state:'Passed',gate:'Passed',cleanup:'Complete',evidenceState:'Available',checks:[{passed:true,frameSequence:'1'}]});
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
async function transport(fn:typeof fetch,action:()=>Promise<void>){const original=fetch;globalThis.fetch=fn;try{await action();}finally{globalThis.fetch=original;}}

test('explicit scoped admission followed by separate original-run observation',async()=>{
 const methods:string[]=[];
 await transport(async(url,init)=>{methods.push(init!.method!);assert.equal(init?.redirect,'error');assert.equal(init?.credentials,'omit');
  if(init?.method==='POST'){assert.equal(new URL(String(url)).pathname,'/v1/workspaces/owned/environments/local/runs');assert.deepEqual(JSON.parse(String(init.body)),body);assert.equal((init.headers as Record<string,string>)['Idempotency-Key'],request.idempotencyKey);return json({id:RUN,state:'Queued'});}
  assert.equal(new URL(String(url)).pathname,'/v1/workspaces/owned/environments/local/runs/'+RUN);return json(complete());
 },async()=>{const lab=new Client(config);const receipt=await submitCi(lab,request);assert.deepEqual(methods,['POST']);assert.equal((await observeCi(lab,receipt.id)).gate,'Passed');});
 assert.deepEqual(methods,['POST','GET']);
});

test('uncertain acknowledgment never resubmits and explicit replay keeps exact original request/key',async()=>{
 const failure=Error('Controlled acknowledgment loss');const attempts:{body:string;key:string}[]=[];
 await transport(async(_url,init)=>{attempts.push({body:String(init?.body),key:(init?.headers as Record<string,string>)['Idempotency-Key']});if(attempts.length===1)throw failure;return json({id:RUN});},async()=>{
  const lab=new Client(config);await assert.rejects(submitCi(lab,request),error=>error===failure);assert.equal(attempts.length,1);
  assert.equal((await submitCi(lab,request)).id,RUN); // Separate explicit caller replay.
 });assert.equal(attempts.length,2);assert.deepEqual(attempts[1],attempts[0]);
});

test('failed observation keeps original receipt without another POST',async()=>{
 const methods:string[]=[];
 await transport(async(_url,init)=>{methods.push(init!.method!);return init?.method==='POST'?json({id:RUN}):json({error:{code:'ACCESS_DENIED',requestId:'original-denial'}},403);},async()=>{
  const lab=new Client(config);const receipt=await submitCi(lab,request);await assert.rejects(observeCi(lab,receipt.id),{code:'ACCESS_DENIED',status:403,requestId:'original-denial'});assert.equal(receipt.id,RUN);
 });assert.deepEqual(methods,['POST','GET']);
});

test('incomplete evidence, cleanup or gate is an explicit failed CI gate',async()=>{
 for(const changed of [{evidenceState:'Unavailable'},{cleanup:'Uncertain'},{gate:'Blocked'},{checks:[]}]){const methods:string[]=[];
  await transport(async(_url,init)=>{methods.push(init!.method!);return json({...complete(),...changed});},async()=>{await assert.rejects(observeCi(new Client(config),RUN),{code:'RUN_GATE_BLOCKED'});});assert.deepEqual(methods,['GET']);
 }
});

test('missing admission identity is uncertainty, never a replacement submission',async()=>{let calls=0;
 await transport(async()=>{calls++;return json({id:null});},async()=>{await assert.rejects(submitCi(new Client(config),request),{code:'INVALID_RESPONSE'});});assert.equal(calls,1);
});

test('foreign observed run cannot satisfy the original receipt gate',async()=>{
 await transport(async()=>json({...complete(),id:'foreign'}),async()=>{await assert.rejects(observeCi(new Client(config),RUN),{code:'INVALID_RESPONSE'});});
});

test('pre-aborted observation makes no request and does not cancel/admit',async()=>{
 const abort=new AbortController();abort.abort();let calls=0;
 await transport(async()=>{calls++;return json(complete());},async()=>{await assert.rejects(observeCi(new Client(config),RUN,{signal:abort.signal}),{code:'ABORTED'});});assert.equal(calls,0);
});

test('CI trigger conflict preserves structured error without another identity',async()=>{let calls=0;
 await transport(async(_url,init)=>{calls++;assert.deepEqual(JSON.parse(String(init?.body)),body);return json({error:{code:'CI_TRIGGER_CONFLICT',requestId:'original-conflict'}},409);},async()=>{await assert.rejects(submitCi(new Client(config),request),{code:'CI_TRIGGER_CONFLICT',status:409,requestId:'original-conflict'});});assert.equal(calls,1);
});
