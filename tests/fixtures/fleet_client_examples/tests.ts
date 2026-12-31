import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '../../../packages/clients/typescript/src/index';
import {previewDeployment,prepareCreation,submitCreation,inspectDeployment,reviewFailedRetry,retryFailed,type FleetPlan} from '../../../packages/clients/examples/fleet_deployment';
import {deploymentPlan,deploymentItems} from '../../../packages/contracts/fleet_deployment';
const ID='00000000-0000-4000-8000-000000000001';
const PLAN:FleetPlan={prefix:'example',count:2,siteId:'site-one',siteRevision:3,modelRevisionId:'generic-ac@1',targetRevisionId:'internal-reference@1'};
const config={baseUrl:'http://127.0.0.1:1',workspaceId:'owned',environmentId:'local',token:'controlled-human-context-not-an-auth-proof'};
const preview=(input=PLAN)=>({plan:{...input},fingerprint:'c'.repeat(64),items:deploymentItems(deploymentPlan(input)).map(item=>({...item,available:true})),ready:true,onlineSlotsAvailable:0,createsConnections:false});
const job=(state='Partial',revision=7)=>({id:ID,state,revision,plan:{...PLAN},createdAt:'2026-12-28T00:00:00Z',updatedAt:'2026-12-28T00:01:00Z',items:[{ordinal:1,identity:'example-01',state:'Created',stationId:'station-created',errorCode:null},{ordinal:2,identity:'example-02',state:'Failed',stationId:null,errorCode:'DISPATCH_REVOKED'}]});
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
async function transport(fn:typeof fetch,action:()=>Promise<void>){const original=fetch;globalThis.fetch=fn;try{await action();}finally{globalThis.fetch=original;}}

test('bounded advisory preview agrees with source contract and creates no submission',async()=>{
 const plan={...PLAN,count:10};assert.deepEqual(deploymentPlan(plan),plan);let calls=0;
 await transport(async(url,init)=>{calls++;assert.equal(new URL(String(url)).pathname,'/v1/workspaces/owned/environments/local/fleet/deployments/preview');assert.equal(init?.method,'POST');assert.deepEqual(JSON.parse(String(init?.body)),plan);return json(preview(plan));},async()=>{const value=await previewDeployment(new Client(config),plan);assert.equal(value.items.length,10);assert.equal(value.createsConnections,false);assert.equal(value.onlineSlotsAvailable,0);assert.equal(prepareCreation(value,'original-key').count,10);});assert.equal(calls,1);
});

test('uncertain submission preserves exact frozen body/key and only explicit replay repeats',async()=>{
 const value=preview(),original=prepareCreation(value,'original-key');value.plan.siteRevision=99;value.fingerprint='d'.repeat(64);const failure=Error('Controlled acknowledgment loss');const attempts:{body:string;key:string}[]=[];
 await transport(async(_url,init)=>{attempts.push({body:String(init?.body),key:(init?.headers as Record<string,string>)['Idempotency-Key']});if(attempts.length===1)throw failure;return json({id:ID,state:'Queued',revision:1,count:2});},async()=>{
  const client=new Client(config);await assert.rejects(submitCreation(client,original),error=>error===failure);assert.equal(attempts.length,1);assert.equal((await submitCreation(client,original)).id,ID);
 });assert.deepEqual(attempts[1],attempts[0]);assert.deepEqual(JSON.parse(attempts[0].body),{plan:PLAN,fingerprint:'c'.repeat(64)});assert(Object.isFrozen(original));
});

test('confirmed creation ID survives failed follow-up GET without another admission',async()=>{const methods:string[]=[];
 await transport(async(_url,init)=>{methods.push(init!.method!);return init?.method==='POST'?json({id:ID,state:'Queued',revision:1,count:2}):json({error:{code:'DEPENDENCY_UNAVAILABLE'}},503);},async()=>{
  const client=new Client(config);const receipt=await submitCreation(client,prepareCreation(preview(),'original-key'));await assert.rejects(inspectDeployment(client,receipt.id,receipt.revision),{code:'DEPENDENCY_UNAVAILABLE',status:503});assert.equal(receipt.id,ID);
 });assert.deepEqual(methods,['POST','GET']);
});

test('blocked or changed preview and out-of-bound input cannot prepare or dispatch creation',async()=>{
 const value=preview();value.ready=false;value.items[0].available=false;assert.throws(()=>prepareCreation(value,'original-key'),{code:'VALIDATION_FAILED'});let calls=0;
 await transport(async()=>{calls++;return json({...preview(),plan:{...PLAN,siteRevision:4}});},async()=>{
  await assert.rejects(previewDeployment(new Client(config),{...PLAN,count:11}),{code:'VALIDATION_FAILED'});assert.equal(calls,0);await assert.rejects(previewDeployment(new Client(config),PLAN),{code:'INVALID_RESPONSE'});
 });assert.equal(calls,1);
});

test('older-than-receipt or foreign detail stays stale without any action',async()=>{
 for(const value of [job('Partial',7),{...job('Partial',8),id:'foreign'}]){const methods:string[]=[];
  await transport(async(_url,init)=>{methods.push(init!.method!);return json(value);},async()=>{await assert.rejects(inspectDeployment(new Client(config),ID,8),{code:'INVALID_RESPONSE'});});assert.deepEqual(methods,['GET']);
 }
});

test('failed-item retry captures original revision, preserves created IDs and sends no invented key',async()=>{
 const observed=job();const selected=reviewFailedRetry(observed);observed.revision=99;assert.deepEqual(selected.failedIdentities,['example-02']);assert.deepEqual(selected.createdStationIds,['station-created']);let calls=0;
 const current=job('Queued',8);current.items[1].state='Queued';current.items[1].errorCode=null;
 await transport(async(url,init)=>{calls++;
  if(init?.method==='GET'){assert(new URL(String(url)).pathname.endsWith('/'+ID));return json(current);}
  assert(new URL(String(url)).pathname.endsWith('/'+ID+'/retry'));assert.deepEqual(JSON.parse(String(init?.body)),{revision:7});assert.equal((init?.headers as Record<string,string>)['Idempotency-Key'],undefined);return json({id:ID,state:'Queued',revision:8});
 },async()=>{const client=new Client(config);const receipt=await retryFailed(client,selected);assert.equal(receipt.revision,8);assert.equal(calls,1);const observed=await inspectDeployment(client,receipt.id,receipt.revision);assert.equal(observed.items[0].stationId,'station-created');assert.equal(observed.items[1].state,'Queued');});assert.equal(calls,2);
});

test('original-session denial, conflict and uncertainty do not fall back to new deployment or re-read',async()=>{
 const selected=reviewFailedRetry(job());
 for(const[status,code]of[[403,'ACCESS_DENIED'],[404,'NOT_FOUND'],[409,'STATE_CONFLICT']]as const){let calls=0;
  await transport(async()=>{calls++;return json({error:{code,requestId:'original'}},status);},async()=>{await assert.rejects(retryFailed(new Client(config),selected),{status,code,requestId:'original'});});assert.equal(calls,1);
 }
 let calls=0;const failure=Error('Controlled action uncertainty');await transport(async()=>{calls++;throw failure;},async()=>{await assert.rejects(retryFailed(new Client(config),selected),error=>error===failure);});assert.equal(calls,1);
});

test('invalid partial review and malformed creation receipt cannot become acknowledged success',async()=>{
 for(const value of [job('Paused'),{...job(),items:[job().items[0],{...job().items[0],ordinal:2,identity:'example-02'}]}])assert.throws(()=>reviewFailedRetry(value));
 let calls=0;await transport(async()=>{calls++;return json({id:ID,state:'Complete',revision:1,count:2});},async()=>{await assert.rejects(submitCreation(new Client(config),prepareCreation(preview(),'original-key')),{code:'INVALID_RESPONSE'});});assert.equal(calls,1);
 calls=0;await transport(async()=>{calls++;return json({id:ID,state:'Queued',revision:7});},async()=>{await assert.rejects(retryFailed(new Client(config),reviewFailedRetry(job())),{code:'INVALID_RESPONSE'});});assert.equal(calls,1);
});

test('pre-aborted explicit steps make no token or fetch call',async()=>{
 const abort=new AbortController();abort.abort();let calls=0;const client=new Client({...config,token:()=>{calls++;return config.token;}});
 await transport(async()=>{calls++;return json({});},async()=>{await assert.rejects(previewDeployment(client,PLAN,abort.signal),{code:'ABORTED'});await assert.rejects(submitCreation(client,prepareCreation(preview(),'original-key'),abort.signal),{code:'ABORTED'});await assert.rejects(inspectDeployment(client,ID,1,abort.signal),{code:'ABORTED'});await assert.rejects(retryFailed(client,reviewFailedRetry(job()),abort.signal),{code:'ABORTED'});});assert.equal(calls,0);
});
