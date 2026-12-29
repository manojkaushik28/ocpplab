import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsScreen,bindOperations} from '../../../apps/console/operations';
import {DOM} from '../fleet_recovery/dom';
import {api,base,calls,authLost,authRequest,setReply} from '../fleet_recovery/ports';

const location={pathname:base+'/settings'};
Object.defineProperty(globalThis,'location',{value:location,configurable:true});
const path=api+'/retention';
const eligible={eligibleRuns:2,eligibleDerived:1,eligibleAudit:3};
const empty={eligibleRuns:0,eligibleDerived:0,eligibleAudit:0};
const observed={completedAt:'2026-12-29T00:00:00.000Z',runsExpired:2,framesRemoved:9,auditRemoved:3};
const receipt={...observed,derivedRemoved:1,eventsRemoved:4,caseReviewPayloadsPurged:5,traceImportsPurged:6,testCostPayloadsPurged:7};
const nothing={...observed,runsExpired:0,framesRemoved:0,auditRemoved:0,derivedRemoved:0,eventsRemoved:0,caseReviewPayloadsPurged:0,traceImportsPurged:0};
const snapshot=(counts=eligible)=>({policy:{revision:'local-r0@1',onlineStations:10,concurrentRuns:2,runSeconds:300,stepSeconds:30,queueSeconds:120,
 cleanupSeconds:30,evidenceDays:7,auditDays:90,frameBytes:65536,outstandingRequests:8},automaticSweepEnabled:true,sweepIntervalSeconds:60,
 batchRuns:100,batchAudit:5000,batchDerived:100,batchEvents:5000,eligible:counts,lastSweep:null,retainedSummary:'Policy applies to this environment.'});
const denied=(status:number)=>Object.assign(new Error('private-error-detail'),{status});
const writes=()=>calls.filter(call=>call.options.method==='POST');
const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
const deferred=()=>{let resolve!:(value:unknown)=>void;const promise=new Promise<unknown>(done=>{resolve=done;});return {promise,resolve};};
type Reply=(url:string,options:RequestInit)=>Promise<unknown>;
async function mount(reply:Reply,role='Administrator'){
 location.pathname=base+'/settings';setReply(reply);
 const doc=new DOM().install(await settingsScreen(authRequest,role));
 const page=doc.createElement('window');
 const panel=doc.get('retention-panel');
 Object.assign(panel,{ownerDocument:{defaultView:page}});
 let refreshes=0;
 bindOperations(authRequest,async()=>{refreshes++;});
 const read=doc.get('read-retention'),message=doc.get('retention-status'),counts=doc.get('retention-observation');
 return {doc,page,panel,read,message,counts,button:doc.getElementById('sweep-retention'),
  click:()=>doc.get('sweep-retention').click(),get refreshes(){return refreshes;}};
}
const replies=(...responses:unknown[]):Reply=>async()=>{const value=responses.shift();if(value instanceof Error)throw value;return value;};

test('initial scoped read displays current counts and fixed policy',async()=>{
 const s=await mount(replies(snapshot()));
 assert.equal(calls[0].path,path);assert.equal(calls[0].options.cache,'no-store');
 assert(s.counts.textContent.includes('Eligible run evidence2'));
 assert(s.doc.get('retention-policy').textContent.includes('Evidence retention (days)7'));
 assert.equal(s.button?.disabled,false);assert.equal(s.message.getAttribute('role'),'status');
});
test('positive batch displays the exact receipt and fresh remaining counts',async()=>{
 const s=await mount(replies(snapshot(),receipt,snapshot({eligibleRuns:1,eligibleDerived:0,eligibleAudit:0})));
 s.click();await tick();
 assert.equal(writes().length,1);assert.equal(writes()[0].path,path+'/sweep');
 assert.equal(writes()[0].options.body,'{}');assert.equal(new Headers(writes()[0].options.headers).get('Content-Type'),'application/json');
 assert.equal(calls[2].path,path);assert.equal(s.refreshes,0);
 for(const text of ['2 run evidence sets','9 frames','3 audit records','1 expired AI','4 events','5 case review payloads','6 trace imports','7 test cost payloads'])assert(s.message.textContent.includes(text));
 assert(s.counts.textContent.includes('Eligible run evidence1'));assert.equal(s.button?.disabled,false);
 assert.equal(s.doc.activeElement,s.message);assert.equal(s.panel.getAttribute('aria-busy'),'false');
});
test('a sweep empties all observed categories without losing its receipt',async()=>{
 const s=await mount(replies(snapshot(),receipt,snapshot(empty)));
 s.click();await tick();
 assert(s.button?.disabled);assert(s.message.textContent.includes('Sweep completed'));assert(s.message.textContent.includes('No eligible run evidence'));
});
test('empty eligible set disables the admin action and remains refreshable',async()=>{
 const s=await mount(replies(snapshot(empty),snapshot()));s.click();
 assert.equal(writes().length,0);assert(s.message.textContent.includes('No eligible run evidence'));
 s.read.click();await tick();assert.equal(s.button?.disabled,false);
});
test('an empty receipt reports only the observed removal counters',async()=>{
 const s=await mount(replies(snapshot(),nothing,snapshot(empty)));s.click();await tick();
 assert(s.message.textContent.includes('All reported removal counts are zero.'));assert(s.button?.disabled);
});
test('derived-only and audit-only work are eligible',async()=>{
 for(const c of [{...empty,eligibleDerived:1},{...empty,eligibleAudit:1}]){
  const s=await mount(replies(snapshot(c)));assert.equal(s.button?.disabled,false);
 }
});
test('Viewer and Operator retain read-only controls',async()=>{
 for(const role of ['Viewer','Operator']){
  const s=await mount(replies(snapshot(),snapshot(empty)),role);
  assert.equal(s.button,null);s.read.click();await tick();
  assert(s.message.textContent.includes('No eligible run evidence'));assert.equal(writes().length,0);
 }
});
test('initial unavailable read does not imply an empty result',async()=>{
 const s=await mount(replies(denied(503),snapshot()));
 assert(s.message.textContent.includes('unavailable'));assert(s.button?.disabled);assert(!s.counts.textContent);
 s.read.click();await tick();assert.equal(s.button?.disabled,false);assert(!s.panel.textContent.includes('private-error-detail'));
});
test('invalid observations do not invent empty or successful counts',async()=>{
 for(const c of [{...eligible,eligibleDerived:undefined},{...eligible,eligibleRuns:-1},{...eligible,eligibleAudit:NaN},{...eligible,eligibleRuns:'2'}]){
  const s=await mount(replies(snapshot(c as typeof eligible)));assert(s.button?.disabled);assert(!s.counts.textContent);
 }
});
test('missing or malformed receipts leave action disabled until a read',async()=>{
 for(const bad of [null,{...receipt,framesRemoved:-1},{...receipt,completedAt:'private-error-detail'},{...receipt,eventsRemoved:'1'}]){
  const s=await mount(replies(snapshot(),bad,snapshot(empty)));s.click();await tick();
  assert(s.button?.disabled);assert(s.message.textContent.includes('outcome unconfirmed'));assert(!s.panel.textContent.includes('private-error-detail'));
  s.read.click();await tick();assert(s.message.textContent.includes('outcome unconfirmed'));assert.equal(writes().length,1);
 }
});
test('lost response prevents automatic POST retry and clears old observations',async()=>{
 const s=await mount(replies(snapshot(),denied(503),snapshot()));s.click();await tick();
 assert(s.button?.disabled);assert(!s.counts.textContent);assert.equal(calls.length,2);
 s.click();s.read.click();await tick();assert.equal(writes().length,1);assert.equal(calls.length,3);
 assert(s.message.textContent.includes('outcome unconfirmed'));assert.equal(s.button?.disabled,false);
});
test('failed follow-up read preserves confirmed receipt and does not repeat the write',async()=>{
 const s=await mount(replies(snapshot(),receipt,denied(503),snapshot(empty)));s.click();await tick();
 assert(s.message.textContent.includes('Sweep completed'));assert(s.message.textContent.includes('Current counts are unavailable'));
 assert(s.button?.disabled);s.read.click();await tick();assert.equal(writes().length,1);
 assert(s.message.textContent.includes('Sweep completed'));assert(s.button?.disabled);
});
test('independent manual read failure clears stale values and permits read-only recovery',async()=>{
 const s=await mount(replies(snapshot(),denied(503),snapshot(empty)));
 s.read.click();await tick();assert(!s.counts.textContent);assert(s.button?.disabled);assert(!s.read.disabled);
 s.read.click();await tick();assert(s.message.textContent.includes('No eligible run evidence'));assert.equal(writes().length,0);
});
test('a pending POST blocks clicks and both refresh paths',async()=>{
 const post=deferred();const s=await mount(replies(snapshot(),post.promise,snapshot(empty)));
 s.click();s.click();s.read.click();s.doc.get('refresh-operations').click();
 assert.equal(writes().length,1);assert.equal(s.refreshes,0);assert(s.button?.disabled&&s.read.disabled);
 assert.equal(s.panel.getAttribute('aria-busy'),'true');post.resolve(receipt);await tick();
 assert.equal(s.read.disabled,false);assert.equal(s.doc.get('refresh-operations').disabled,false);
});
test('a pending GET blocks stale sweep actions and competing reads',async()=>{
 const read=deferred();const s=await mount(replies(snapshot(),read.promise));s.read.click();s.read.click();s.click();
 assert.equal(calls.length,2);assert.equal(writes().length,0);read.resolve(snapshot(empty));await tick();assert(s.button?.disabled);
});
test('current denial clears private policy and requires workspace authorization',async()=>{
 for(const status of [401,403,404]){
  const s=await mount(replies(snapshot(),denied(status)));s.click();await tick();
  assert(s.button?.disabled&&s.read.disabled);assert(!s.counts.textContent);assert(!s.doc.get('retention-policy').textContent);
  assert(s.message.textContent.includes('Current access unavailable'));assert(!s.panel.textContent.includes('private-error-detail'));
  s.doc.get('refresh-operations').click();assert.equal(s.refreshes,1);
 }
});
test('MFA challenge hides stale results without any replay',async()=>{
 const s=await mount(replies(snapshot(),Object.assign(denied(403),{code:'MFA_REQUIRED'})));s.click();await tick();
 assert(s.read.disabled&&s.button?.disabled);assert.equal(calls.length,2);
});
test('first denied read withholds controls for unavailable authority',async()=>{
 const s=await mount(replies(denied(403)));s.read.click();s.click();assert.equal(calls.length,1);assert(s.read.disabled&&s.button?.disabled);
});
test('auth loss cancels an outstanding request and clears observations',async()=>{
 const post=deferred();const s=await mount(replies(snapshot(),post.promise));
 s.click();authLost();assert(calls[1].options.signal?.aborted);post.resolve(receipt);await tick();
 assert.equal(calls.length,2);assert(!s.message.textContent.includes('Sweep completed'));assert(!s.counts.textContent);
});
test('pagehide invalidates pending read and clears private details',async()=>{
 const status=deferred();const s=await mount(replies(snapshot(),status.promise));s.read.click();s.page.emit('pagehide');
 status.resolve(snapshot());await tick();assert(!s.counts.textContent);assert(s.read.disabled);assert(calls[1].options.signal?.aborted);
});
test('detached and navigated screens ignore late responses',async()=>{
 for(const detach of [true,false]){
  const post=deferred();const s=await mount(replies(snapshot(),post.promise));s.click();
  if(detach)s.panel.remove();else location.pathname=base+'/overview';
  post.resolve(receipt);await tick();assert.equal(calls.length,2);assert(!s.message.textContent.includes('Sweep completed'));
 }
});
test('rebind disposes the old event listeners',async()=>{
 const s=await mount(replies(snapshot(),receipt,snapshot(empty)));bindOperations(authRequest,async()=>{});
 s.click();await tick();assert.equal(writes().length,1);assert.equal(calls.length,3);
});
test('escaped summary and revision cannot create a new element',async()=>{
 const data=snapshot();data.retainedSummary='<button id="injected">x</button>';data.policy.revision='<script>bad</script>';
 const s=await mount(replies(data));assert(!s.doc.getElementById('injected'));assert(!s.panel.querySelector('script'));
});
test('the current latest sweep is distinct from the receipt of this action',async()=>{
 const s=await mount(replies(snapshot(),receipt,{...snapshot(empty),lastSweep:{...nothing,completedAt:'2026-12-29T00:01:00.000Z'}}));
 s.click();await tick();assert(s.message.textContent.includes('00:00:00.000Z'));assert(s.counts.textContent.includes('00:01:00.000Z'));
});
test('a validation rejection remains distinct from an uncertain response',async()=>{
 const s=await mount(replies(snapshot(),denied(400),snapshot()));
 s.click();await tick();assert(s.button?.disabled);assert(s.message.textContent.includes('Sweep request rejected.'));
 assert(!s.message.textContent.includes('private-error-detail'));s.read.click();await tick();assert.equal(writes().length,1);
});
