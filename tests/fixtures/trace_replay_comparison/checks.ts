import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setMaxListeners} from 'node:events';
import {test} from 'node:test';
import {canonicalTraceEnvelopes,decodeTraceEnvelopes,importTraceEnvelopes} from '../../../packages/contracts/imported_trace';
import {canonicalTraceReplayComparison,compareTraceReplays,decodeTraceReplayComparison,TRACE_COMPARISON_MAX_BYTES} from '../../../packages/contracts/trace_replay_comparison';
import {mountTraceWorkspace} from '../../../apps/console/offline_trace_workspace';
import {ControlledDocument,ControlledNode} from '../ocpp201_device_journal_ui/dom';

setMaxListeners(256);
const raw=[
 {format:'evlab-ocpp-trace@1',protocol:'OCPP1.6J',clock:'DeclaredUnverifiedUTC'},
 ...[
  [2,'private-1','Heartbeat',{secret:'private-body'}],[3,'private-1',{}],
  [3,'private-1',{}],[3,'private-orphan',{}],
  [2,'private-2','Heartbeat',{}],[4,'private-2','InternalError','private-description',{}],
  [2,'private-3','Heartbeat',{}]
 ].map((frame,i)=>({frame,connection:'private-endpoint',direction:frame[0]===2?'StationToCSMS':'CSMSToStation',
  observedAt:i===0?'2026-12-28T00:00:00.000002Z':i===1?'2026-12-28T00:00:00.000001Z':null}))
].map(v=>JSON.stringify(v)).join('\n');
const trace=importTraceEnvelopes(raw),bundle=canonicalTraceEnvelopes(trace);
const digest=createHash('sha256').update(bundle).digest('hex');
const id='12345678-1234-1234-1234-123456789012';
const context={apiBase:'/v1/workspaces/w/environments/e',workspaceId:'w',environmentId:'e',role:'Operator',canExport:true};
const record={format:'local-offline-trace-record@1',id,workspaceId:'w',environmentId:'e',revision:2,state:'Reviewed',evidenceState:'Available',
 protocol:trace.protocol,createdBy:'operator',createdAt:'2026-01-01T00:00:00Z',expiresAt:'2099-01-08T00:00:00Z',reviewedBy:'operator',reviewedAt:'2026-01-01T00:01:00Z',
 deletedAt:null,expiredAt:null,digest,byteLength:Buffer.byteLength(bundle),eventCount:trace.events.length,connections:trace.connections,rpcAliases:trace.rpcAliases,
 timestampRegressions:trace.timestampRegressions,coverage:trace.coverage,payloadPolicy:trace.payloadPolicy,validation:trace.validation,clock:trace.clock,deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated'};
const manifest=async()=>canonicalTraceReplayComparison(await compareTraceReplays(trace));
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
async function until(predicate:()=>boolean){
 for(let i=0;i<200&&!predicate();i++)await tick();
 assert(predicate(),'Expected controlled UI transition');
}

test('two independent complete folds preserve omissions and pending aliases',async()=>{
 const result=await compareTraceReplays(trace);
 assert.equal(trace.timestampRegressions,1);
 assert.equal(result.replay.equal,true);
 assert.notEqual(result.replay.first,result.replay.second);
 assert.deepEqual(result.replay.first,result.replay.second);
 const {consumed,completed,failed,pending,duplicates,orphans}=result.replay.first;
 assert.deepEqual([consumed,completed,failed,pending.length,duplicates,orphans],[7,1,1,1,1,1]);
 assert.equal(result.source.sha256,digest);
 assert.equal(result.source.byteLength,Buffer.byteLength(bundle));
 assert.equal(result.deviceEffect,'NotEvaluated');
 assert.equal(result.payloadSchema,'NotEvaluated');
 assert.equal(result.network,'NoTransportAdapter');
 assert(Object.isFrozen(result)&&Object.isFrozen(result.replay.first.pending));
 assert(!canonicalTraceReplayComparison(result).includes('private-'));
});
test('an exported sanitized bundle reproduces the same canonical comparison',async()=>{
 const text=await manifest();
 assert.equal(canonicalTraceReplayComparison(await decodeTraceReplayComparison(text,decodeTraceEnvelopes(bundle))),text);
});
test('no raw, forged envelope or caller-supplied comparison instances',async()=>{
 await assert.rejects(compareTraceReplays(raw as never));
 await assert.rejects(compareTraceReplays({...trace}));
 assert.throws(()=>canonicalTraceReplayComparison(JSON.parse('{}')));
});
test('wrong source, claimed result, revision and duplicate fields are rejected',async()=>{
 const text=await manifest();
 for(const wrong of [text.replace(digest,'0'.repeat(64)),text.replace('envelope-fold@1','envelope-fold@2'),
  text.replace('"equal":true','"equal":false'),text.replace('"consumed":7','"consumed":8'),
  text.replace('"passes":2','"passes":2,"passes":2'),text+'\n','{',JSON.stringify(raw)]){
  await assert.rejects(decodeTraceReplayComparison(wrong,trace));
 }
 await assert.rejects(decodeTraceReplayComparison(text,importTraceEnvelopes(raw.replace('000002Z','000003Z'))));
});
test('bounded manifest and empty or invalid text',async()=>{
 for(const value of [null,'','x'.repeat(TRACE_COMPARISON_MAX_BYTES+1),'💡'.repeat(TRACE_COMPARISON_MAX_BYTES/2)]){
  await assert.rejects(decodeTraceReplayComparison(value,trace));
 }
});
type Options={role?:string;canExport?:boolean;record?:Partial<typeof record>;onExport?:()=>Promise<unknown>};
async function setup(options:Options={}){
 const doc=new ControlledDocument(),host=doc.createElement('section'),calls:string[]=[];
 const oldTimer=globalThis.setTimeout,oldClear=globalThis.clearTimeout;
 globalThis.setTimeout=(()=>1) as unknown as typeof setTimeout;
 globalThis.clearTimeout=()=>{};
 const r={...record,...options.record};let allowed=true;
 const view=mountTraceWorkspace(host as unknown as HTMLElement,{...context,role:options.role??'Operator',canExport:options.canExport??true},async(path)=>{
  calls.push(path);
  if(path.endsWith('/trace-imports'))return{items:[r],limit:200,truncated:false};
  if(path.endsWith('/export'))return options.onExport?options.onExport():JSON.parse(bundle);
  return{record:r,bundle};
 },()=>{if(!allowed)throw Error('scope no longer current');});
 const button=(label:string)=>host.querySelectorAll('button').find(n=>n.textContent===label)!;
 const select=()=>host.querySelector<ControlledNode>('button[aria-label="Open saved trace '+id+'"]')!.click();
 const file=()=>host.querySelector<ControlledNode>('input')!;
 await view.refresh();select();await until(()=>host.textContent.includes('Opened ')||host.textContent.includes('unavailable or rejected'));
 const compare=()=>button('Compare two replays').click();
 const download=()=>button('Download replay comparison');
 return {host,doc,calls,view,button,select,file,compare,download,deny(){allowed=false;},close(){view.dispose();globalThis.setTimeout=oldTimer;globalThis.clearTimeout=oldClear;}};
}
async function using(body:(s:Awaited<ReturnType<typeof setup>>)=>Promise<void>,options:Options={}){
 const s=await setup(options);
 try{await body(s);}finally{s.close();}
}
test('local comparison issues no requests, including repeated playback and reset',()=>using(async s=>{
 const count=s.calls.length;
 s.button('Next event').click();s.button('Reset playback').click();
 s.compare();await until(()=>s.host.textContent.includes('Both final states match.'));
 assert(s.host.textContent.includes('7 events · 1 completed · 1 error · 1 pending · 1 orphan · 1 duplicate'));
 s.compare();await until(()=>!s.download().disabled);
 assert.equal(s.calls.length,count);
 assert(!s.host.textContent.includes('private-'));
}));
test('only reviewed available saved records offer comparison',()=>using(async s=>{
 assert(!s.button('Compare two replays'));
 assert(!s.download());
},{record:{state:'Quarantined'}}));
test('Viewer can compare reviewed evidence without gaining export',()=>using(async s=>{
 s.compare();await until(()=>s.host.textContent.includes('Both final states match.'));
 assert(s.download().hidden&&s.download().disabled);
 s.download().click();assert(!s.calls.some(path=>path.endsWith('/export')));
},{role:'Viewer',canExport:false}));
test('a mismatched stored digest blocks opening the trace and comparison',()=>using(async s=>{
 assert(s.host.textContent.includes('unavailable or rejected'));
 assert(!s.host.querySelector('table')&&!s.download());
},{record:{digest:'0'.repeat(64)}}));
test('an explicit export checks access, revokes the URL and verifies a reopened manifest offline',()=>using(async s=>{
 const create=URL.createObjectURL,revoke=URL.revokeObjectURL;let blob:Blob|undefined,revocations=0;
 URL.createObjectURL=value=>{blob=value as Blob;return 'blob:owned-comparison';};
 URL.revokeObjectURL=value=>{assert.equal(value,'blob:owned-comparison');revocations++;};
 try{
  s.compare();await until(()=>!s.download().disabled);
  s.download().click();s.download().click();await until(()=>revocations===1);
  assert.equal(s.calls.filter(p=>p.endsWith('/export')).length,1);
  assert.equal(await blob!.text(),await manifest());
  s.select();await until(()=>s.host.textContent.includes('Opened Reviewed'));
  const count=s.calls.length;
  Object.assign(s.file(),{files:[blob]});s.file().emit('change');
  await until(()=>s.host.textContent.includes('Manifest verified.'));
  assert.equal(s.calls.length,count);
 }finally{URL.createObjectURL=create;URL.revokeObjectURL=revoke;}
}));
test('invalid local file cannot preserve an old export action',()=>using(async s=>{
 s.compare();await until(()=>!s.download().disabled);
 Object.assign(s.file(),{files:[new Blob(['private-manifest'])]});s.file().emit('change');
 await until(()=>s.host.textContent.includes('does not match this trace'));
 assert(s.download().disabled);assert(!s.host.textContent.includes('private-manifest'));
}));
test('a late digest cannot repopulate after clear or dispose',()=>using(async s=>{
 s.compare();s.button('Clear trace').click();await tick();await tick();
 assert(!s.host.textContent.includes('Both final states match.'));
 assert(s.download().disabled);
 s.select();await until(()=>s.host.textContent.includes('Opened Reviewed'));
 s.compare();s.view.dispose();await tick();assert(!s.host.textContent.includes('Both final states match.'));
}));
test('access loss clears comparison while a digest is pending',()=>using(async s=>{
 s.compare();s.deny();await until(()=>s.host.textContent.includes('Current access unavailable'));
 assert(!s.host.querySelector('table')&&!s.download());
}));
test('export denial and a changed envelope both prevent creating download URLs',async()=>{
 for(const onExport of [async()=>{throw Object.assign(Error('denied'),{status:403});},async()=>JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(raw.replace('000002Z','000003Z'))))]){
  await using(async s=>{
   const create=URL.createObjectURL;let calls=0;
   URL.createObjectURL=()=>{calls++;return 'blob:unexpected';};
   try{
    s.compare();await until(()=>!s.download().disabled);s.download().click();
    await until(()=>!s.download());assert.equal(calls,0);assert(!s.host.querySelector('table'));
   }finally{URL.createObjectURL=create;}
  },{onExport});
 }
});
test('a late authorized export cannot complete after workspace disposal',async()=>{
 let deliver:(value:unknown)=>void=()=>{};
 await using(async s=>{
  const create=URL.createObjectURL;let calls=0;URL.createObjectURL=()=>{calls++;return 'blob:unexpected';};
  try{
   s.compare();await until(()=>!s.download().disabled);s.download().click();s.view.dispose();deliver(JSON.parse(bundle));
   await tick();assert.equal(calls,0);assert(!s.host.textContent.includes('Comparison download prepared.'));
  }finally{URL.createObjectURL=create;}
 },{onExport:()=>new Promise(resolve=>{deliver=resolve;})});
});
test('expiry while waiting for export blocks URL creation and clears evidence',async()=>{
 const oldNow=Date.now,create=URL.createObjectURL;let urls=0;
 const deadline=Date.parse(record.expiresAt);
 Date.now=()=>deadline-5000;URL.createObjectURL=()=>{urls++;return 'blob:unexpected';};
 try{
  await using(async s=>{
   s.compare();await until(()=>!s.download().disabled);s.download().click();
   await until(()=>!s.download());assert.equal(urls,0);assert(!s.host.querySelector('table'));
  },{onExport:async()=>{Date.now=()=>deadline;return JSON.parse(bundle);}});
 }finally{Date.now=oldNow;URL.createObjectURL=create;}
});
test('bad UTF-8 and oversized files fail closed before verification',()=>using(async s=>{
 for(const blob of [new Blob([Uint8Array.of(255)]),new Blob(['a'.repeat(TRACE_COMPARISON_MAX_BYTES+1)])]){
  s.compare();await until(()=>!s.download().disabled);
  Object.assign(s.file(),{files:[blob]});s.file().emit('change');
  await until(()=>s.host.textContent.includes('does not match this trace'));
  assert(s.download().disabled);assert.equal(s.file().getAttribute('value'),null);
 }
}));
