import test from'node:test';import assert from'node:assert/strict';
import{Client}from'../../../packages/clients/typescript/src/index';import{inspectSessions,inspectRun,exportMeasurements}from'../../../packages/clients/examples/session_history';
const config={baseUrl:'http://127.0.0.1:1',workspaceId:'owned',environmentId:'local',token:'synthetic-fixture-only'},run='run-one';
const summary=(id:string)=>({id,runId:run,stationId:'station-one',state:'Stop acknowledged',runState:'Passed',source:'Simulated',energyWh:null,startAcknowledged:true,stopAcknowledged:true,captureIntegrity:'Incomplete'});
const common={revision:'local-session-history@1',scope:{workspaceId:'owned',environmentId:'local'},source:'Simulated',physicalSessions:false};
const page=(id='run-one.1',cursor:string|null=null)=>({...common,query:{runId:run,runState:'Passed',transactionState:'Stop acknowledged',limit:25},items:[summary(id)],nextCursor:cursor,matchedCount:2,returnedCount:1,denominator:{matched:2,loaded:1}});
const detail=(id:string)=>({...common,id,summary:summary(id),measurements:{points:[{powerW:null,deliveredEnergyWh:null,energyStatus:'Gap'}]},range:{from:'2026-12-28T00:00:00.000Z',to:null,returnedPoints:1}});
async function transport(fn:typeof fetch,body:()=>Promise<void>){const old=fetch;globalThis.fetch=fn;try{await body();}finally{globalThis.fetch=old;}}
const json=(v:any,status=200)=>new Response(JSON.stringify(v),{status});
test('executable typed workflow pages exact filters and details with null gaps',async()=>{const paths:string[]=[];await transport(async path=>{const u=new URL(String(path));paths.push(String(path));if(u.pathname.endsWith('/session-history')){assert.equal(u.searchParams.get('runId'),run);assert.equal(u.searchParams.get('runState'),'Passed');assert.equal(u.searchParams.get('transactionState'),'Stop acknowledged');assert.equal(u.searchParams.get('limit'),'25');return json(u.searchParams.has('cursor')?page('run-one.2'):page('run-one.1','original'));}return json(detail(u.pathname.split('/').at(-1)!));},async()=>{const seen=[];for await(const value of inspectSessions(new Client(config),run,{from:'2026-12-28T00:00:00Z'}))seen.push(value);assert.equal(seen.length,2);assert.equal(seen[0].measurements.points[0].powerW,null);assert.equal(seen[0].measurements.points[0].deliveredEnergyWh,null);});assert.equal(new URL(paths[2]).searchParams.get('cursor'),'original');assert.ok(paths.filter(p=>!new URL(p).pathname.endsWith('/session-history')).every(p=>new URL(p).searchParams.get('from')==='2026-12-28T00:00:00Z'));});
test('revocation on next page stops with only previously yielded details',async()=>{let lists=0,details=0;await transport(async path=>{if(new URL(String(path)).pathname.endsWith('/session-history'))return ++lists===1?json(page('run-one.1','next')):json({error:{code:'ACCESS_DENIED',requestId:'revoked'}},403);details++;return json(detail('run-one.1'));},async()=>{const iterator=inspectSessions(new Client(config),run,{from:'2026-12-28T00:00:00Z'});assert.equal((await iterator.next()).value.id,'run-one.1');await assert.rejects(iterator.next(),{code:'ACCESS_DENIED',status:403});});assert.deepEqual([lists,details],[2,1]);});
test('expiry/stale/bound failures propagate, never empty or report fallback',async()=>{for(const[status,code]of[[401,'UNAUTHENTICATED'],[410,'EVIDENCE_EXPIRED'],[400,'VALIDATION_FAILED'],[503,'EVIDENCE_LIMIT']]as const){let calls=0;await transport(async()=>{calls++;return json({error:{code}},status);},async()=>{await assert.rejects(inspectSessions(new Client(config),run).next(),{status,code});});assert.equal(calls,1);}});
test('valid empty query yields nothing and optional report returns null',async()=>{let requests=0;await transport(async()=>{requests++;return json({...page(),items:[],matchedCount:0,returnedCount:0,denominator:{matched:0,loaded:0}});},async()=>{const values=[];for await(const value of inspectSessions(new Client(config),run))values.push(value);assert.deepEqual(values,[]);assert.equal(await inspectRun(new Client(config),run),null);});assert.equal(requests,2);});
test('optional report requests separate export once and retains blocked gate',async()=>{let exports=0;await transport(async path=>{if(String(path).includes('/report?')){exports++;return json({schemaVersion:1,redacted:true,run:{id:run},gate:'Blocked',evidenceComplete:false,manifest:{revision:'local-evidence-manifest@1',kind:'Export',runId:run,scope:common.scope,gate:'Blocked',evidenceComplete:false}});}return json(page());},async()=>{const result=await inspectRun(new Client(config),run);assert.equal(result?.gate,'Blocked');});assert.equal(exports,1);});
test('report denial cannot become null no-match success',async()=>{await transport(async path=>String(path).includes('/report?')?json({error:{code:'ACCESS_DENIED'}},403):json(page()),async()=>{await assert.rejects(inspectRun(new Client(config),run),{code:'ACCESS_DENIED'});});});
test('pre-aborted example performs no transport call',async()=>{const controller=new AbortController();controller.abort();let requests=0;await transport(async()=>{requests++;return json(page());},async()=>{await assert.rejects(inspectSessions(new Client(config),run,{},controller.signal).next(),{code:'ABORTED'});});assert.equal(requests,0);});
test('wrong detail scope refuses without yielding or saving it',async()=>{await transport(async path=>new URL(String(path)).pathname.endsWith('/session-history')?json(page()):json({...detail('run-one.1'),scope:{workspaceId:'foreign',environmentId:'local'}}),async()=>{await assert.rejects(inspectSessions(new Client(config),run,{from:'2026-12-28T00:00:00Z'}).next(),{code:'INVALID_RESPONSE'});});});


test('measurement example makes one explicit range export and keeps original partial/null metadata',async()=>{
 const selected={from:'2026-12-28T00:00:00Z',to:'2026-12-28T00:01:00Z'};
 const value=detail('run-one.1')as any;value.measurements.revision='local-session-measurements@1';value.measurements.units={energy:'Wh',power:'W'};value.measurements.truncated=true;value.range.to='2026-12-28T00:01:00.000Z';value.range.availablePoints=2048;
 const original='  '+JSON.stringify(value)+'\n';let calls=0;
 await transport(async path=>{calls++;const url=new URL(String(path));assert.equal(url.pathname,'/v1/workspaces/owned/environments/local/session-history/run-one.1/export');assert.deepEqual(Object.fromEntries(url.searchParams),selected);return new Response(original);},async()=>{
  const file=await exportMeasurements(new Client(config),'run-one.1',selected);assert.equal(new TextDecoder().decode(file.data),original);assert.equal(JSON.parse(original).measurements.points[0].powerW,null);assert.equal(file.truncated,true);assert.equal(file.returnedPoints,1);assert.equal(file.availablePoints,2048);assert.equal(file.fromCapture,'2026-12-28T00:00:00.000Z');assert.equal(file.toCapture,'2026-12-28T00:01:00.000Z');
 });assert.equal(calls,1);
});

test('export rejection preserves exact access/source error and requests no detail/report fallback',async()=>{
 for(const[status,code]of[[403,'ACCESS_DENIED'],[410,'EVIDENCE_EXPIRED'],[503,'EVIDENCE_LIMIT']]as const){const paths:string[]=[];
  await transport(async path=>{paths.push(String(path));return json({error:{code,requestId:'original-export',retryable:true}},status);},async()=>{await assert.rejects(exportMeasurements(new Client(config),'run-one.1',{from:'2026-12-28T00:00:00Z',to:'2026-12-28T00:01:00Z'}),{code,status,requestId:'original-export',retryable:true});});assert.equal(paths.length,1);assert(new URL(paths[0]).pathname.endsWith('/session-history/run-one.1/export'));
 }
});

test('wrong export range rejects without a fallback artifact',async()=>{let calls=0;
 await transport(async()=>{calls++;return json(detail('run-one.1'));},async()=>{await assert.rejects(exportMeasurements(new Client(config),'run-one.1',{from:'2026-12-28T00:00:00Z',to:'2026-12-28T00:01:00Z'}),{code:'INVALID_RESPONSE'});});assert.equal(calls,1);
});

test('export transport uncertainty propagates original error and pre-abort never dispatches',async()=>{
 const selected={from:'2026-12-28T00:00:00Z',to:'2026-12-28T00:01:00Z'},failure=Error('Controlled transport failure');let calls=0;
 await transport(async()=>{calls++;throw failure;},async()=>{await assert.rejects(exportMeasurements(new Client(config),'run-one.1',selected),error=>error===failure);});assert.equal(calls,1);
 const abort=new AbortController();abort.abort();calls=0;
 await transport(async()=>{calls++;return json(detail('run-one.1'));},async()=>{await assert.rejects(exportMeasurements(new Client({...config,token:()=>{calls++;return config.token;}}),'run-one.1',selected,abort.signal),{code:'ABORTED'});});assert.equal(calls,0);
});
