import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setMaxListeners} from 'node:events';
// ControlledNode models browser AbortSignal listener cleanup with Node's
// EventTarget. A bounded rendered list legitimately has >10 listeners; this
// fixture-only warning threshold is not a product or access-limit change.
setMaxListeners(256);
import {mountTraceWorkspace} from '../../../apps/console/offline_trace_workspace';
import {traceDisplayBudget} from '../../../apps/console/offline_trace_expiry';
import {traceImportClient,parseTraceRecord,type TraceWorkspaceContext} from '../../../apps/console/offline_trace_client';
import {canonicalTraceEnvelopes,importTraceEnvelopes} from '../../../packages/contracts/imported_trace';
import {ControlledDocument,type ControlledNode} from '../ocpp201_device_journal_ui/dom';
let checks=0;const test=async(body:()=>unknown|Promise<unknown>)=>{await body();checks++;};
const raw=[JSON.stringify({format:'evlab-ocpp-trace@1',protocol:'OCPP1.6J',clock:'DeclaredUnverifiedUTC'}),JSON.stringify({connection:'secret-endpoint',direction:'StationToCSMS',observedAt:null,frame:[2,'secret-original-id','Heartbeat',{password:'secret-password'}]})].join('\n');
const bundle=canonicalTraceEnvelopes(importTraceEnvelopes(raw)),id='12345678-1234-1234-1234-123456789012',c:TraceWorkspaceContext={apiBase:'/v1/workspaces/w/environments/e',workspaceId:'w',environmentId:'e',role:'Operator',canExport:true};
const baseRecord=()=>({format:'local-offline-trace-record@1',id,workspaceId:'w',environmentId:'e',revision:1,state:'Quarantined',evidenceState:'Available',protocol:'OCPP1.6J',createdBy:'operator',createdAt:'2026-01-01T00:00:00.000Z',expiresAt:'2099-01-08T00:00:00.000Z',reviewedBy:null,reviewedAt:null,deletedAt:null,expiredAt:null,digest:createHash('sha256').update(bundle).digest('hex'),byteLength:Buffer.byteLength(bundle),eventCount:1,connections:1,rpcAliases:1,timestampRegressions:0,coverage:'EnvelopeAndCorrelationOnly',payloadPolicy:'AllBodiesOmitted',validation:'WireSchemaNotValidated',clock:'DeclaredUnverifiedUTC',deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated'});
const signal=()=>new AbortController().signal;
async function expiryFixture(body:(f:any)=>Promise<void>){
 const oldNow=Date.now,descriptor=Object.getOwnPropertyDescriptor(globalThis,'performance'),oldSet=globalThis.setTimeout,oldClear=globalThis.clearTimeout;let wall=Date.parse('2099-01-07T23:59:59.000Z'),mono=100;const timers=new Map<number,()=>void>();let next=1;
 Date.now=()=>wall;Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>mono}});globalThis.setTimeout=((fn:()=>void)=>{const id=next++;timers.set(id,fn);return id;}) as any;globalThis.clearTimeout=((id:number)=>{timers.delete(id);}) as any;
 const doc=new ControlledDocument(),host=doc.createElement('section');(doc as any).addEventListener=(event:string,fn:Function,options:unknown)=>doc.defaultView.addEventListener(event,fn,options);let reads=0,late=false,deliver:(v:unknown)=>void=()=>{};const record=baseRecord();
 const view=mountTraceWorkspace(host as unknown as HTMLElement,c,async path=>{if(path.endsWith('/trace-imports'))return{items:[record],limit:200,truncated:false};reads++;if(late)return new Promise(r=>{deliver=r;});return{record,bundle};},()=>{});
 const flush=async()=>{for(let i=0;i<4;i++)await new Promise<void>(resolve=>setImmediate(resolve));};
 try{await view.refresh();await body({doc,host,view,timers,flush,get reads(){return reads;},advance(ms:number){wall+=ms;mono+=ms;},open(){const b=host.querySelectorAll<ControlledNode>('button').find(x=>x.getAttribute('aria-label')==='Open saved trace '+id);assert(b);b.click();},late(){late=true;},deliver(){deliver({record,bundle});}});}
 finally{view.dispose();Date.now=oldNow;if(descriptor)Object.defineProperty(globalThis,'performance',descriptor);globalThis.setTimeout=oldSet;globalThis.clearTimeout=oldClear;}
}
const settle=async()=>{for(let i=0;i<6;i++)await new Promise<void>(resolve=>setImmediate(resolve));};
async function mutationFixture(body:(f:any)=>Promise<void>){
 const doc=new ControlledDocument(),host=doc.createElement('section');
 (doc as any).addEventListener=(event:string,fn:Function,options:unknown)=>doc.defaultView.addEventListener(event,fn,options);
 const requests:{path:string;options:RequestInit}[]=[];
 const response={list:async()=>({items:[baseRecord()],limit:200,truncated:false}) as any,
  mutation:async()=>baseRecord() as any,allowed:true};
 const view=mountTraceWorkspace(host as unknown as HTMLElement,c,async(path,options={})=>{
  requests.push({path,options});
  if(options.method)return response.mutation();
  if(path.endsWith('/trace-imports'))return response.list();
  return {record:baseRecord(),bundle};
 },()=>{if(!response.allowed)throw Error('Access lost');});
 const button=(name:string)=>host.querySelectorAll<ControlledNode>('button').find(b=>b.textContent===name)!;
 const click=async(name:string)=>{button(name).click();await settle();};
 const prepare=async(input=raw)=>{Object.assign(host.querySelector<ControlledNode>('textarea')!,{value:input});await click('Review locally');};
 const open=async()=>{host.querySelector<ControlledNode>('button[aria-label="Open saved trace '+id+'"]')!.click();await settle();};
 try{await settle();await body({host,doc,response,button,click,prepare,open,view,writes:()=>requests.filter(r=>r.options.method)});}
 finally{view.dispose();}
}
async function main(){
 await test(()=>assert.equal(parseTraceRecord(baseRecord(),c).id,id));
 await test(()=>assert.throws(()=>parseTraceRecord({...baseRecord(),workspaceId:'foreign'},c)));
 await test(()=>assert.throws(()=>parseTraceRecord({...baseRecord(),extra:'secret'},c)));
 await test(()=>assert.throws(()=>parseTraceRecord({...baseRecord(),digest:'x'},c)));
 await test(()=>assert.throws(()=>parseTraceRecord(baseRecord(),{...c,role:'Viewer'})));
 await test(()=>assert.throws(()=>traceImportClient({...c,apiBase:'/v1/workspaces/foreign/environments/e'},async()=>{},()=>{})));
 await test(async()=>{let calls=0;const client=traceImportClient(c,async()=>{calls++;return baseRecord();},()=>{});await assert.rejects(client.create(raw,'key',signal()));assert.equal(calls,0);});
 await test(async()=>{let sent:any;const client=traceImportClient(c,async(_path,options)=>{sent=JSON.parse(String(options?.body));assert.equal(new Headers(options?.headers).get('Idempotency-Key'),'stable-key');return baseRecord();},()=>{});await client.create(bundle,'stable-key',signal());assert.equal(sent.bundle,bundle);assert(!JSON.stringify(sent).includes('secret'));});
 await test(async()=>{const client=traceImportClient(c,async()=>({record:baseRecord(),bundle}),()=>{});assert.equal((await client.get(id,signal())).bundle,bundle);});
 await test(async()=>{const client=traceImportClient(c,async()=>({record:{...baseRecord(),eventCount:2},bundle}),()=>{});await assert.rejects(client.get(id,signal()));});
 await test(async()=>{const bad=JSON.parse(bundle);bad.events[0].rawBody={password:'secret'};const client=traceImportClient(c,async()=>({record:baseRecord(),bundle:JSON.stringify(bad)}),()=>{});await assert.rejects(client.get(id,signal()));});
 await test(async()=>{let current=true;const client=traceImportClient(c,async()=>{current=false;return{record:baseRecord(),bundle};},()=>{if(!current)throw Error('denied');});await assert.rejects(client.get(id,signal()));});
 await test(async()=>{let calls=0;const client=traceImportClient({...c,role:'Viewer'},async()=>{calls++;},()=>{});await assert.rejects(client.create(bundle,'key',signal()));await assert.rejects(client.review(baseRecord() as any,signal()));await assert.rejects(client.delete(baseRecord() as any,signal()));assert.equal(calls,0);});
 await test(async()=>{let sent:any;const client=traceImportClient(c,async(_p,o)=>{sent=o;return{...baseRecord(),state:'Reviewed',revision:2,reviewedBy:'operator',reviewedAt:'2026-01-01T00:01:00Z'};},()=>{});await client.review(baseRecord() as any,signal());assert.equal(new Headers(sent.headers).get('If-Match'),'"1"');assert.deepEqual(JSON.parse(sent.body),{acknowledge:'EnvelopeAndCorrelationOnly'});});
 await test(async()=>{const client=traceImportClient({...c,canExport:false},async()=>{throw Error('not called');},()=>{});await assert.rejects(client.export({...baseRecord(),state:'Reviewed'} as any,signal()));});
 await test(async()=>{const client=traceImportClient(c,async()=>JSON.parse(bundle),()=>{});assert.equal(await client.export({...baseRecord(),state:'Reviewed'} as any,signal()),bundle);});
 await test(async()=>{const doc=new ControlledDocument(),host=doc.createElement('section');const view=mountTraceWorkspace(host as unknown as HTMLElement,c,async()=>({items:[],limit:200,truncated:false}),()=>{});await view.refresh();assert(host.textContent.includes('No saved imports'));view.dispose();assert(host.textContent.includes('Local content cleared'));});
 await test(async()=>{const doc=new ControlledDocument(),host=doc.createElement('section');let resolve:(v:unknown)=>void=()=>{};const view=mountTraceWorkspace(host as unknown as HTMLElement,c,()=>new Promise(r=>{resolve=r;}),()=>{});view.dispose();resolve({items:[baseRecord()],limit:200,truncated:false});await Promise.resolve();await Promise.resolve();assert(!host.textContent.includes(id));});
 await test(async()=>{const doc=new ControlledDocument(),host=doc.createElement('section');const view=mountTraceWorkspace(host as unknown as HTMLElement,c,async()=>({items:[{...baseRecord(),workspaceId:'foreign'}],limit:200,truncated:false}),()=>{});await view.refresh();assert(!host.textContent.includes('foreign'));assert(host.textContent.includes('unavailable or rejected'));view.dispose();});
 await test(async()=>{const doc=new ControlledDocument(),host=doc.createElement('section');let allowed=true;const view=mountTraceWorkspace(host as unknown as HTMLElement,c,async()=>({items:[],limit:200,truncated:false}),()=>{if(!allowed)throw Error('scope lost');});await view.refresh();allowed=false;await view.refresh();assert(host.textContent.includes('Current workspace access is unavailable'));view.dispose();});
 await test(()=>{const deadline=100000,b=traceDisplayBudget(new Date(deadline).toISOString(),{wall:99000,monotonic:200});assert.equal(b.remaining({wall:99999,monotonic:1199}),1);assert.equal(b.remaining({wall:100000,monotonic:1200}),0);});
 await test(()=>{const b=traceDisplayBudget(new Date(100000).toISOString(),{wall:99000,monotonic:200});assert.equal(b.remaining({wall:98000,monotonic:1200}),0);});
 await test(()=>{const b=traceDisplayBudget(new Date(100000).toISOString(),{wall:99000,monotonic:200});assert.equal(b.remaining({wall:100001,monotonic:201}),0);assert.equal(b.remaining({wall:99000,monotonic:NaN}),0);});
 await test(()=>{const b=traceDisplayBudget(new Date(100000).toISOString(),{wall:99000,monotonic:200});assert.equal(b.remaining({wall:99000,monotonic:1250}),0);});
 await test(()=>expiryFixture(async f=>{f.open();await f.flush();assert(f.host.textContent.includes('Opened Quarantined'));assert.equal(f.timers.size,1);f.advance(1000);const callback=[...f.timers.values()][0] as ()=>void;f.timers.clear();callback();assert(f.host.textContent.includes('display expired'));assert.equal(f.host.querySelectorAll('table').length,0);assert(!f.host.textContent.includes('Acknowledge omissions and review'));assert(!f.host.textContent.includes('Export sanitized envelopes'));}));
 await test(()=>expiryFixture(async f=>{f.late();f.open();await f.flush();f.advance(1000);f.deliver();await f.flush();assert.equal(f.host.querySelectorAll('table').length,0);assert(!f.host.textContent.includes('Opened Quarantined'));assert(f.host.textContent.includes('display expired'));}));
 await test(()=>expiryFixture(async f=>{f.open();await f.flush();const callback=[...f.timers.values()][0] as ()=>void;f.view.dispose();f.advance(1000);callback();assert.equal(f.host.querySelectorAll('table').length,0);assert.equal(f.timers.size,0);assert(f.host.textContent.includes('workspace closed'));}));
 await test(()=>expiryFixture(async f=>{f.open();await f.flush();f.doc.hidden=true;f.doc.defaultView.emit('visibilitychange');assert.equal(f.host.querySelectorAll('table').length,0);assert.equal(f.timers.size,0);assert(f.host.textContent.includes('page is hidden'));}));
 await test(()=>expiryFixture(async f=>{f.late();f.open();await f.flush();f.doc.hidden=true;f.doc.defaultView.emit('visibilitychange');f.deliver();await f.flush();assert.equal(f.host.querySelectorAll('table').length,0);assert(!f.host.textContent.includes('Opened Quarantined'));assert(f.host.textContent.includes('page is hidden'));}));
 await test(()=>expiryFixture(async f=>{f.open();await f.flush();assert.equal(f.reads,1);f.open();await f.flush();assert.equal(f.reads,2);assert(f.host.textContent.includes('Opened Quarantined'));}));
 await test(()=>mutationFixture(async f=>{
  await f.prepare();
  f.response.mutation=async()=>{throw Object.assign(Error('Response lost'),{status:503});};
  await f.click('Save sanitized review');
  assert(f.button('Save sanitized review').disabled);
  assert(!f.button('Retry same sanitized upload').hidden);
  await f.prepare(raw.replace('Heartbeat','BootNotification'));
  await f.click('Save sanitized review');
  assert.equal(f.writes().length,1);
  await f.view.refresh();
  assert(f.button('Save sanitized review').disabled);
  f.response.mutation=async()=>baseRecord();
  await f.click('Retry same sanitized upload');
  const [first,second]=f.writes();
  assert.equal(first.options.body,second.options.body);
  assert.equal(JSON.parse(first.options.body).bundle,bundle);
  assert.equal(new Headers(first.options.headers).get('Idempotency-Key'),new Headers(second.options.headers).get('Idempotency-Key'));
  assert(!f.host.textContent.includes('secret'));
  assert(f.button('Retry same sanitized upload').hidden);
  assert(!f.button('Save sanitized review').disabled);
 }));
 await test(()=>mutationFixture(async f=>{
  await f.prepare();
  f.response.list=async()=>{throw Error('List unavailable');};
  await f.click('Save sanitized review');
  assert.match(f.host.textContent,/saved in quarantine/);
  assert.match(f.host.textContent,/Saved-list refresh failed/);
  assert(f.host.textContent.includes(id));
  assert(f.button('Retry same sanitized upload').hidden);
  assert(!f.button('Acknowledge omissions and review'));
  f.response.list=async()=>({items:[baseRecord()],limit:200,truncated:false});
  await f.click('Refresh saved imports');
  await f.open();
  assert.equal(f.writes().length,1);
  assert(f.button('Acknowledge omissions and review'));
 }));
 await test(()=>mutationFixture(async f=>{
  await f.open();
  f.response.list=async()=>{throw Error('List unavailable');};
  f.response.mutation=async()=>({...baseRecord(),revision:2,state:'Reviewed',reviewedAt:'2026-01-01T00:01:00Z',reviewedBy:'operator'});
  await f.click('Acknowledge omissions and review');
  assert(f.host.textContent.includes('Reviewed '+id));
  assert(f.host.textContent.includes('Saved-list refresh failed'));
  assert(!f.button('Export sanitized envelopes'));
  assert.equal(f.writes().length,1);
 }));
 await test(()=>mutationFixture(async f=>{
  await f.open();
  f.response.list=async()=>{throw Error('List unavailable');};
  f.response.mutation=async()=>({...baseRecord(),revision:2,evidenceState:'Deleted',deletedAt:'2026-01-01T00:01:00Z'});
  await f.click('Delete saved content');
  assert(f.host.textContent.includes('Saved content for '+id+' deleted'));
  assert(!f.button('Delete saved content'));
  assert.equal(f.writes().length,1);
 }));
 await test(()=>mutationFixture(async f=>{
  await f.prepare();
  f.response.list=async()=>{throw Object.assign(Error('Access lost'),{status:403});};
  await f.click('Save sanitized review');
  assert(!f.host.textContent.includes(id));
  assert(f.host.textContent.includes('Current access is unavailable'));
  assert(f.button('Retry same sanitized upload').hidden);
 }));
 await test(()=>mutationFixture(async f=>{
  await f.prepare();
  f.response.mutation=async()=>{throw Error('Lost response');};
  await f.click('Save sanitized review');
  f.doc.hidden=true;
  f.doc.defaultView.emit('visibilitychange');
  assert(f.button('Retry same sanitized upload').hidden);
  await f.click('Retry same sanitized upload');
  assert.equal(f.writes().length,1);
 }));
 await test(()=>mutationFixture(async f=>{
  await f.prepare();
  f.response.mutation=async()=>({...baseRecord(),revision:2,evidenceState:'Deleted',deletedAt:'2026-01-01T00:01:00Z'});
  await f.click('Save sanitized review');
  assert(f.host.textContent.includes('is Deleted'));
  assert(!f.host.textContent.includes('saved in quarantine'));
  assert(!f.button('Acknowledge omissions and review'));
  assert(!f.button('Delete saved content'));
 }));
 await test(async()=>{
  const changed=canonicalTraceEnvelopes(importTraceEnvelopes(raw.replace('Heartbeat','Authorize')));
  assert.equal(changed.length,bundle.length);
  const client=traceImportClient(c,async(path,options)=>{
   if(options?.method)return {...baseRecord(),digest:'0'.repeat(64)};
   if(path.endsWith('/export'))return JSON.parse(changed);
   return {record:baseRecord(),bundle:changed};
  },()=>{});
  await assert.rejects(client.create(bundle,'original',signal()));
  await assert.rejects(client.get(id,signal()));
  await assert.rejects(client.export({...baseRecord(),state:'Reviewed'} as any,signal()));
 });
 await test(async()=>{
  const original=parseTraceRecord(baseRecord(),c);
  const foreign={...baseRecord(),id:'00000000-0000-4000-8000-000000000001',revision:2};
  const client=traceImportClient(c,async(_path,options)=>options?.method==='DELETE'
   ?{...foreign,evidenceState:'Deleted',deletedAt:'2026-01-01T00:01:00Z'}
   :{...foreign,state:'Reviewed',reviewedBy:'operator',reviewedAt:'2026-01-01T00:01:00Z'},()=>{});
  await assert.rejects(client.review(original,signal()));
  await assert.rejects(client.delete(original,signal()));
 });
 await test(()=>mutationFixture(async f=>{
  await f.prepare();
  f.response.mutation=async()=>{f.response.allowed=false;return baseRecord();};
  await f.click('Save sanitized review');
  assert(!f.host.textContent.includes(id));
  assert(f.button('Retry same sanitized upload').hidden);
  assert(f.host.textContent.includes('Current access is unavailable'));
  assert.equal(f.writes().length,1);
 }));
 await test(()=>mutationFixture(async f=>{
  await f.prepare();
  f.response.list=async()=>({items:[{...baseRecord(),revision:2,evidenceState:'Deleted',deletedAt:'2026-01-01T00:01:00Z'}],limit:200,truncated:false});
  await f.click('Save sanitized review');
  assert(f.host.textContent.includes('The saved list shows a later state'));
  assert(!f.button('Acknowledge omissions and review'));
  assert(!f.button('Delete saved content'));
 }));
 await test(()=>mutationFixture(async f=>{
  await f.prepare();
  f.response.mutation=async()=>{throw Object.assign(Error('Too large'),{status:413});};
  await f.click('Save sanitized review');
  assert(f.button('Retry same sanitized upload').hidden);
  assert(!f.button('Save sanitized review').disabled);
  assert.equal(f.writes().length,1);
 }));
 console.log(JSON.stringify({format:'offline-trace-workspace-controlled@1',checks,HTTP:false,PG:false,realIAM:false}));
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
