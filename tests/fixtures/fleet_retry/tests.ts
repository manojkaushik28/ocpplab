import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceDeployment,changeDeployment,deploymentDetail,previewDeployment} from '../../../apps/api/fleet_deployment';
import {bindDeployment,deploymentPanel} from '../../../apps/console/fleet_deployment';
import {DOM} from '../fleet_recovery/dom';
import {api,base,calls,setReply,authRequest,authLost} from '../fleet_recovery/ports';
import {Store,use} from './ports';

const collection=api+'/fleet/deployments';
const target=collection+'/fleet-one';
const step=(store:Store)=>advanceDeployment(use(store),'owned','local','fleet-one');
const retry=(store:Store,revision=store.committed.job.revision)=>changeDeployment(use(store),store.scope as any,'fleet-one',revision,'retry','owned-request');
const detail=(store:Store)=>deploymentDetail(use(store),store.scope as any,'fleet-one');
async function queued(){
 const store=new Store();
 const preview=await previewDeployment(use(store),store.scope as any,store.committed.job.plan);
 store.committed.job.fingerprint=preview.fingerprint;
 return store;
}
async function partial(){
 const store=await queued();
 await step(store);
 store.denied=true;
 await step(store);
 store.denied=false;
 assert.equal(store.committed.job.state,'Partial');
 return store;
}
test('worker failure after partial progress preserves created station and fails only queued items',async()=>{
 const store=await partial();
 assert.deepEqual(store.committed.items.map(i=>i.state),['Created','Failed','Failed']);
 assert.deepEqual(store.committed.items.map(i=>i.error_code),[null,'ACCESS_DENIED','ACCESS_DENIED']);
 assert.equal(store.committed.stations.size,1);
 assert.equal(await step(store.restart()),false);
});

test('retry requeues only failed identities and clears their failure codes',async()=>{
 const store=await partial();
 const first=structuredClone(store.committed.items[0]);
 const receipt=await retry(store);
 assert.deepEqual(receipt,{id:'fleet-one',revision:4,state:'Queued'});
 assert.deepEqual(store.committed.items[0],first);
 assert.deepEqual(store.committed.items.map(i=>i.state),['Created','Queued','Queued']);
 assert.deepEqual(store.committed.items.map(i=>i.error_code),[null,null,null]);
 assert.deepEqual(store.committed.audit,['station.created','fleet.deployment.retry']);
});

test('worker restarts after retry complete each original identity once',async()=>{
 let store=await partial();
 const first=store.committed.items[0].station_id;
 await retry(store);
 store=store.restart();
 await step(store);
 assert.equal(store.committed.job.state,'Running');
 store=store.restart();
 await step(store);
 assert.equal(await step(store),false);
 assert.equal(store.committed.job.state,'Complete');
 assert.equal(store.committed.items[0].station_id,first);
 assert.equal(store.committed.stations.size,3);
 assert.equal(new Set(store.committed.stations.values()).size,3);
 assert.equal(store.committed.audit.filter(a=>a==='station.created').length,3);
});

test('stale retry revision cannot replay a committed retry',async()=>{
 const store=await partial();
 await retry(store);
 await assert.rejects(retry(store,3),{status:409});
 assert.equal(store.committed.audit.filter(a=>a==='fleet.deployment.retry').length,1);
});

test('retry rejects an altered site revision, model or target fingerprint',async()=>{
 for(const field of ['siteRevision','model','target'] as const){
  const store=await partial();
  if(field==='siteRevision')store.siteRevision++;
  else store[field]='new-fingerprint';
  await assert.rejects(retry(store),{status:409});
  assert.equal(store.committed.job.state,'Partial');
  assert.equal(store.committed.stations.size,1);
 }
});

test('reserved or occupied failed identity blocks the whole retry',async()=>{
 for(const reservation of [true,false]){
  const store=await partial();
  if(reservation)store.reserved.add('Fleet-03');
  else store.committed.stations.set('Fleet-03','another-station');
  await assert.rejects(retry(store),{status:409});
  assert.deepEqual(store.committed.items.map(i=>i.state),['Created','Failed','Failed']);
 }
});

test('changed membership or original human session prevents retry',async()=>{
 for(const change of [{membershipRevision:8},{authority:'new-session'}]){
  const store=await partial();
  Object.assign(store.scope,change);
  await assert.rejects(retry(store),{status:409});
  assert.equal(store.committed.job.revision,3);
 }
});

test('viewer, service credential and foreign operator cannot retry',async()=>{
 for(const change of [{role:'Viewer'},{authority:'credential:other'},{principal:'other'}]){
  const store=await partial();
  Object.assign(store.scope,change);
  await assert.rejects(retry(store),{status:change.principal?404:403});
  assert.equal(store.committed.job.state,'Partial');
 }
});

test('worker rechecks membership after retry and cannot create more identities after revocation',async()=>{
 const store=await partial();
 await retry(store);
 store.scope.membershipRevision++;
 await step(store);
 assert.equal(store.committed.job.state,'Partial');
 assert.equal(store.committed.stations.size,1);
 assert.deepEqual(store.committed.items.map(i=>i.state),['Created','Failed','Failed']);
});

test('worker rolls back a crash during station insert, audit or before commit',async()=>{
 for(const failure of ['station','audit','before-commit']){
  const store=await queued();
  store.failure=failure;
  await assert.rejects(step(store),/INTERRUPTED/);
  assert.equal(store.committed.stations.size,0);
  assert.equal(store.committed.items[0].state,'Queued');
  const next=store.restart();
  next.failure='';
  await step(next);
  assert.equal(next.committed.stations.size,1);
  assert.equal(next.committed.items[0].state,'Created');
  assert.equal(next.committed.audit.length,1);
 }
});

test('lost worker commit response leaves the next worker at the next identity',async()=>{
 const store=await queued();
 store.failure='after-commit';
 await assert.rejects(step(store),/RESPONSE_LOST/);
 const restarted=store.restart();
 restarted.failure='';
 await step(restarted);
 assert.deepEqual([...restarted.committed.stations.keys()],['Fleet-01','Fleet-02']);
 assert.equal(restarted.committed.audit.length,2);
});

test('final authority loss rolls back station and receipt together',async()=>{
 const store=await queued();
 store.denyTail=true;
 await assert.rejects(step(store),{status:403});
 assert.equal(store.committed.stations.size,0);
 assert.equal(store.committed.job.revision,1);
 assert.equal(store.committed.audit.length,0);
});

test('audit failure rolls back retry and all item changes',async()=>{
 const store=await partial();
 store.failure='audit';
 await assert.rejects(retry(store),/INTERRUPTED/);
 assert.equal(store.committed.job.state,'Partial');
 assert.deepEqual(store.committed.items.map(i=>i.state),['Created','Failed','Failed']);
});

const timers=new Map<number,()=>void>();
let serial=0;
const globals={location:{pathname:base+'/stations'},setTimeout:(fn:()=>void)=>{const id=++serial;timers.set(id,fn);return id;},
 clearTimeout:(id:number)=>timers.delete(id)};
for(const [name,value] of Object.entries(globals))Object.defineProperty(globalThis,name,{value,configurable:true});
const wait=async()=>{for(let count=0;count<64;count++)await Promise.resolve();};
const writes=()=>calls.filter(c=>c.options.method==='POST');
const click=async(dom:DOM,id:string)=>{dom.get('deployment-'+id).click();await wait();};
const action=(dom:DOM)=>dom.root.querySelector('[data-deployment-action="retry"]')!;
const execute=async(dom:DOM)=>{action(dom).click();await wait();};
async function mount(store:Store){
 timers.clear();
 const dom=new DOM().install(deploymentPanel());
 bindDeployment(authRequest);
 dom.get('deployment-panel').open=true;
 setReply(async(path,options)=>{
  if(path===target)return detail(store);
  if(path===target+'/retry' && options.method==='POST')return retry(store,JSON.parse(String(options.body)).revision);
  throw Error('UNEXPECTED_REQUEST');
 });
 dom.get('deployment-open').elements.namedItem('id')!.value='fleet-one';
 dom.get('deployment-open').emit('submit');
 await wait();
 return dom;
}

test('partial review identifies exact failed identities, saved revisions and preserved created station',async()=>{
 const store=await partial();
 const dom=await mount(store);
 const summary=dom.get('deployment-retry-summary');
 assert.match(summary.textContent,/Revision 3 · 2 failed · 1 created/);
 assert.match(summary.textContent,/Fleet-02, Fleet-03/);
 assert.doesNotMatch(summary.textContent,/Fleet-01/);
 assert.equal(action(dom).getAttribute('aria-describedby'),summary.id);
 assert.match(dom.get('deployment-result').textContent,/site-one · revision 3/);
 assert.equal(writes().length,0);
});

test('restart and stale revisions explain recovery without substituting an authority or creating a job',async()=>{
 for(const [error,expected] of [
  ['DISPATCH_REVOKED',/Signing in again cannot restore that authority/],
  ['STATE_CONFLICT',/Compare the site, model and target revisions/]
 ] as const){
  const store=await partial();
  for(const row of store.committed.items)if(row.state==='Failed')row.error_code=error;
  const dom=await mount(store);
  const summary=dom.get('deployment-retry-summary');
  assert.match(summary.textContent,expected);
  assert.match(summary.textContent,/Fleet-02, Fleet-03/);
  assert.doesNotMatch(summary.textContent,/Fleet-01/);
  assert.equal(action(dom).getAttribute('aria-describedby'),summary.id);
  assert.equal(writes().length,0);
 }
});

test('actual UI retry uses only original revision and reads the current queued job',async()=>{
 const store=await partial();
 const dom=await mount(store);
 const original=action(dom);
 original.click();original.click();
 await wait();
 assert.equal(writes().length,1);
 assert.equal(writes()[0].path,target+'/retry');
 assert.deepEqual(JSON.parse(String(writes()[0].options.body)),{revision:3});
 assert.match(dom.get('deployment-retry-receipt').textContent,/Revision 4/);
 assert.equal(timers.size,1);
 assert.equal(store.committed.stations.size,1);
 assert.equal(action(dom),null);
});

test('malformed partial observations never authorize a retry',async()=>{
 for(const corrupt of [
  (j:any)=>j.items.pop(),(j:any)=>j.items[1].ordinal=1,(j:any)=>j.items[2].identity='Fleet-02',
  (j:any)=>j.items[2].state='Queued',(j:any)=>j.items[2].stationId='other-station',
  (j:any)=>j.items[2].errorCode=null,(j:any)=>j.items[0].stationId=null,(j:any)=>j.plan.count=11
 ]){
  const store=await partial();
  const dom=await mount(store);
  const job=await detail(store);
  corrupt(job);
  setReply(async()=>job);
  await click(dom,'read');
  assert.equal(action(dom).disabled,true);
  assert.match(dom.get('deployment-status').textContent,/incomplete, inconsistent/);
  assert.equal(writes().length,0);
 }
});

test('a partial response with no failed items cannot offer retry',async()=>{
 const store=await partial();
 const dom=await mount(store);
 const job=await detail(store);
 for(const item of job.items){item.state='Created';item.stationId='station-'+item.ordinal;item.errorCode=null;}
 setReply(async()=>job);
 await click(dom,'read');
 assert.equal(action(dom).disabled,true);
 assert.equal(writes().length,0);
});

test('a lower GET revision cannot reopen an old partial job after a newer observation',async()=>{
 const store=await partial();
 const dom=await mount(store);
 const job=await detail(store);
 setReply(async()=>({...job,revision:2}));
 await click(dom,'read');
 assert.equal(action(dom).disabled,true);
 assert.equal(dom.get('deployment-result').getAttribute('data-stale'),'true');
});

test('lost read-back preserves retry receipt, disables stale actions and recovers by GET',async()=>{
 const store=await partial();
 const dom=await mount(store);
 setReply(async(_path,options)=>{if(options.method==='POST')return retry(store);throw Error('READ_UNAVAILABLE');});
 await execute(dom);
 assert.match(dom.get('deployment-retry-receipt').textContent,/Revision 4/);
 assert.equal(action(dom).disabled,true);
 assert.equal(timers.size,0);
 setReply(async()=>detail(store));
 await click(dom,'read');
 assert.equal(calls[0].path,target);
 assert.equal(writes().length,0);
 assert.equal(timers.size,1);
});

test('an acknowledged retry cannot unlock the prior revision after stale read-back',async()=>{
 const store=await partial();
 const dom=await mount(store);
 const old=await detail(store);
 setReply(async(_path,options)=>options.method==='POST'?retry(store):old);
 await execute(dom);
 assert.equal(action(dom).disabled,true);
 assert.equal(writes().length,1);
 assert.equal(timers.size,0);
});

test('lost retry response requires explicit current read without replaying the POST',async()=>{
 const store=await partial();
 const dom=await mount(store);
 setReply(async(_path,options)=>{if(options.method==='POST'){await retry(store);throw Error('RESPONSE_LOST');}return detail(store);});
 await execute(dom);
 assert.equal(action(dom).disabled,true);
 assert.equal(dom.get('deployment-retry-receipt').textContent,'');
 await click(dom,'read');
 assert.equal(writes().length,1);
 assert.equal(action(dom),null);
 assert.equal(timers.size,1);
});

test('denied retry removes protected rows and suppresses stale actions',async()=>{
 for(const status of [401,403,404]){
  const store=await partial();
  const dom=await mount(store);
  setReply(async()=>{throw Object.assign(Error('Not available'),{status});});
  await execute(dom);
  assert.equal(dom.get('deployment-result').textContent,'');
  assert.equal(dom.get('deployment-retry-receipt').textContent,'');
  assert.equal(timers.size,0);
 }
});

test('a retry under changed membership remains blocked and explains the original-session requirement',async()=>{
 const store=await partial();
 const dom=await mount(store);
 store.scope.membershipRevision++;
 await execute(dom);
 assert.match(dom.get('deployment-status').textContent,/original legitimate session/);
 assert.equal(action(dom).disabled,true);
 assert.equal(store.committed.job.state,'Partial');
});

test('pending retry keeps the deployment selected and cannot switch to another job',async()=>{
 const store=await partial();
 const dom=await mount(store);
 let resolve!:(value:any)=>void;
 const held=new Promise<any>(done=>{resolve=done;});
 setReply(async(_path,options)=>options.method==='POST'?held:detail(store));
 action(dom).click();
 const field=dom.get('deployment-open').elements.namedItem('id')!;
 assert.ok(field.disabled);
 field.value='other-job';
 dom.get('deployment-open').emit('submit');
 assert.equal(calls.length,1);
 resolve(await retry(store));
 await wait();
 assert.match(dom.get('deployment-retry-receipt').textContent,/fleet-one/);
 assert.equal(calls[1].path,target);
});

test('authentication loss cancels pending observation and cannot restore a late receipt',async()=>{
 const store=await partial();
 const dom=await mount(store);
 let resolve!:(value:any)=>void;
 const held=new Promise<any>(done=>{resolve=done;});
 setReply(async()=>held);
 action(dom).click();
 authLost();
 resolve(await retry(store));
 await wait();
 assert.equal(dom.get('deployment-result').textContent,'');
 assert.equal(dom.get('deployment-retry-receipt').textContent,'');
 assert.equal(calls.length,1);
 assert.equal(timers.size,0);
});
