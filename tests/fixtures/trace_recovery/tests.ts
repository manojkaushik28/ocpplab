import test from 'node:test';
import assert from 'node:assert/strict';
import {bindTraceScreen,disposeTraceScreen,snapshotTraceScreen} from '../../../apps/console/trace_view';
import {DOM} from '../fleet_recovery/dom';
import {api,base,authRequest,calls,setReply,authLost} from '../fleet_recovery/ports';

const route=base+'/traces';
const selected='?runId=run-one&stationId=owned&action=Authorize&direction=out&epoch=E-2&messageId=A%2BB&limit=25&schemaValid=true';
const saved=selected+'&cursor=original&mode=paused';
const loc={pathname:route,search:saved};
const history={replaceState(_data:any,_title:string,url:string){loc.search=new URL(url,'https://example.invalid').search;}};
const timers=new Map<number,{fn:()=>void;ms:number}>();
const expirationTimers=new Map<number,{fn:()=>void;ms:number}>();
Object.defineProperty(Date,'now',{value:()=>Date.parse('2026-12-25T00:30:00Z'),configurable:true});
let timerId=0, selection='';
const globals={location:loc,history,setTimeout:(fn:()=>void,ms:number)=>{
 const id=++timerId;
 timers.set(id,{fn,ms});
 return id;
},clearTimeout:(id:number)=>timers.delete(id)};
for(const [name,value] of Object.entries(globals))Object.defineProperty(globalThis,name,{value,configurable:true});

const page=(cursor='original',sequence=28)=>{
 const savedPage=!!calls.at(-1)?.path.includes('cursor=');
 return {
  items:Array.from({length:savedPage?25:1},(_,index)=>({runId:'run-one',stationId:'owned',capturedAt:'2026-12-25T00:00:00Z',
   action:'Authorize',epoch:'E-2',direction:'out',messageId:'A+B',schemaValid:true,sequence:sequence-index,
   requestSequence:index?null:27,captureOrdinal:1,latencyMs:5})),
  pageCursor:cursor,firstCursor:savedPage?'first':cursor,previousCursor:savedPage?'previous':null,nextCursor:savedPage?'next':null,
  retentionNote:'Retained',redacted:true,
  querySnapshot:{revision:'local-trace-query@1',createdAt:'2026-12-25T00:01:00Z',expiresAt:'2026-12-25T01:01:00Z',
   selectedCount:savedPage?67:1,pageOffset:savedPage?25:0,missingOnPage:0,gap:false,truncated:false}
 };
};
const events=(items:any[]=[])=>({items:items.map(item=>({runId:'run-one',workspaceId:'owned',environmentId:'local',...item})),
 nextCursor:'checkpoint',gap:false,snapshotUrl:api+'/runs/run-one'});
const standard=async(path:string)=>path.startsWith(api+'/events')?events():page();
const error=(code='DOWN',status=503)=>Object.assign(Error('private message'),{code,status});
const wait=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
const deferred=()=>{
 let resolve!:(data:any)=>void,reject!:(error:any)=>void;
 const promise=new Promise<any>((a,b)=>{resolve=a;reject=b;});
 return {promise,resolve,reject};
};
let d:DOM;
const get=(id:string)=>d.get('trace-'+id);
const status=()=>get('update-status').textContent;
const results=()=>get('results').textContent;
const click=async(id:string)=>{get(id).click();await wait();};
const tick=async(ms=2000)=>{
 assert.equal(timers.size,1);
 const [id,timer]=[...timers.entries()][0];
 assert.equal(timer.ms,ms);
 timers.delete(id);
 timer.fn();
 await wait();
};
async function mount(reader:typeof standard=standard,search=saved){
 disposeTraceScreen();
 loc.pathname=route;
 loc.search=search;
 timers.clear();
 expirationTimers.clear();
 selection='';
 setReply(reader);
 const html=await snapshotTraceScreen(authRequest);
 assert.equal(calls.length,0);
 d=Object.assign(new DOM().install(html),{getSelection:()=>selection});
 Object.defineProperty(globalThis,'window',{value:Object.assign(d.createElement('window'),{
  setTimeout:(fn:()=>void,ms:number)=>{const id=++timerId;expirationTimers.set(id,{fn,ms});return id;},
  clearTimeout:(id:number)=>expirationTimers.delete(id)
 }),configurable:true});
 bindTraceScreen(authRequest);
 await wait();
}
const tracePath=api+'/traces'+selected+'&cursor=original';
const live=selected+'&mode=live';

test('mount renders loading and interrupt controls before the first read settles',async()=>{
 const hold=deferred();
 await mount(()=>hold.promise);
 assert.match(results(),/Loading retained/);
 assert.equal(get('interrupt').hidden,false);
 assert.equal(get('latest').getAttribute('aria-disabled'),'true');
 assert.equal(calls[0].path,tracePath);
 assert.equal(calls[0].options.signal?.aborted,false);
 bindTraceScreen(authRequest);
 await click('latest');
 assert.equal(calls.length,1);
});

test('interrupt and retry preserve the exact selected-run cursor, ignoring late completion',async()=>{
 const hold=deferred();
 await mount(async()=>calls.length===1?hold.promise:page());
 get('interrupt').focus();
 await click('interrupt');
 assert.ok(calls[0].options.signal?.aborted);
 assert.equal(d.activeElement,get('retry'));
 await click('retry');
 assert.deepEqual(calls.map(c=>c.path),[tracePath,tracePath]);
 hold.resolve(page('original',88));
 await wait();
 assert.match(results(),/Frame 28/);
 assert.doesNotMatch(results(),/Frame 88/);
 assert.equal(loc.search,saved);
});

test('retry after an interrupted new search keeps every filter and no invented cursor',async()=>{
 await mount(async()=>{if(calls.length===1)throw error();return page();},selected);
 assert.equal(get('retry').textContent,'Retry search');
 assert.doesNotMatch(status(),/private/);
 await click('retry');
 assert.deepEqual(calls.map(c=>c.path),[api+'/traces'+selected,api+'/traces'+selected]);
});

test('return and pagination links retain run, original page and filters',async()=>{
 await mount();
 const link=get('results').querySelector('a')!;
 const url=new URL(link.getAttribute('href')!,'https://example.invalid');
 assert.equal(url.pathname,base+'/runs/run-one');
 assert.equal(url.hash,'#frame-28');
 assert.equal(url.searchParams.get('trace'),saved);
 const pages=get('results').querySelector('nav')!.querySelectorAll('a').map(a=>a.getAttribute('href'));
 assert.deepEqual(pages,['first','previous','next'].map(c=>route+selected+'&cursor='+c+'&mode=paused'));
});

test('same-page read failure does not silently widen or retry',async()=>{
 await mount(async()=>{throw error();});
 assert.equal(calls.length,1);
 assert.equal(get('retry').hidden,false);
 assert.equal(loc.search,saved);
 assert.equal(timers.size,0);
 assert.doesNotMatch(status(),/private/);
});

test('expired cursor requires explicit new observation with same filters',async()=>{
 await mount(async()=>{if(calls.length===1)throw error('TRACE_CURSOR_UNAVAILABLE',400);return page('fresh');});
 assert.equal(get('retry').hidden,true);
 assert.match(status(),/expired/);
 assert.equal(get('reset').getAttribute('href'),route+selected+'&mode=paused');
 await click('toggle');
 assert.equal(calls.length,1);
 await click('latest');
 assert.equal(calls[1].path,api+'/traces'+selected);
 assert.match(loc.search,/cursor=fresh/);
});

test('malformed or mismatched page does not publish a replacement cursor',async()=>{
 await mount(async()=>page('foreign'));
 assert.doesNotMatch(results(),/Frame 28/);
 assert.equal(loc.search,saved);
 assert.equal(get('retry').hidden,false);
});

test('a foreign run response cannot appear in a selected-run investigation',async()=>{
 const foreign=page();
 foreign.items[0].runId='different-run';
 await mount(async()=>foreign);
 assert.doesNotMatch(results(),/Frame 28/);
 assert.equal(get('retry').hidden,false);
 assert.equal(loc.search,saved);
});

test('empty result and retention gaps stay distinct',async()=>{
 await mount(async()=>({...page(),items:[],querySnapshot:{...page().querySnapshot,selectedCount:0}}),selected);
 assert.match(results(),/No matching retained evidence/);
 await mount(async()=>({...page(),items:[],nextCursor:null,querySnapshot:{...page().querySnapshot,selectedCount:27,gap:true,missingOnPage:2}}));
 assert.match(results(),/Evidence gap: 2/);
 assert.match(results(),/No retained entries/);
 assert.equal(calls.length,1);
});

test('live bootstrap establishes a run-scoped checkpoint before first page',async()=>{
 await mount(standard,live);
 assert.deepEqual(calls.map(c=>c.path),[api+'/events?after=now&limit=200&runId=run-one',api+'/traces'+selected]);
 await tick();
 assert.equal(calls[2].path,api+'/events?limit=200&cursor=checkpoint&runId=run-one');
});

test('saved pagination forces paused behavior even with a live flag',async()=>{
 await mount(standard,saved.replace('paused','live'));
 assert.equal(calls[0].path,tracePath);
 assert.equal(timers.size,0);
 assert.equal(loc.search,saved);
});

test('checkpoint failure allows a paused search without another event read',async()=>{
 await mount(async(path)=>{if(path.includes('/events'))throw error();return page();},live);
 assert.equal(calls.length,1);
 await click('retry');
 assert.equal(calls[1].path,api+'/traces'+selected);
 assert.equal(timers.size,0);
 assert.match(results(),/Frame 28/);
});

test('pause interrupts a live page read and prevents a late restart',async()=>{
 const hold=deferred();
 await mount(async(path)=>path.includes('/events')?events():hold.promise,live);
 await click('toggle');
 assert.ok(calls[1].options.signal?.aborted);
 hold.resolve(page());
 await wait();
 assert.equal(timers.size,0);
 assert.doesNotMatch(results(),/Frame 28/);
 assert.equal(get('retry').hidden,false);
});

test('resume starts a fresh first page and keeps approved filters',async()=>{
 await mount();
 await click('toggle');
 assert.deepEqual(calls.map(c=>c.path),[tracePath,api+'/events?after=now&limit=200&runId=run-one',api+'/traces'+selected]);
 await click('toggle');
 assert.equal(timers.size,0);
 assert.equal(new URLSearchParams(loc.search).get('cursor'),'original');
 assert.equal(new URLSearchParams(loc.search).get('mode'),'paused');
});

test('automatic refresh rechecks inspection after the page arrives',async()=>{
 const hold=deferred();
 await mount(async(path)=>path.includes('/events')?events([{}]):calls.length===2?page():hold.promise,live);
 await tick();
 const link=get('results').querySelector('a')!;
 link.focus();
 hold.resolve(page('new',55));
 await wait();
 assert.equal(d.activeElement,link);
 assert.match(results(),/Frame 28/);
 assert.match(status(),/New recorded evidence/);
 assert.doesNotMatch(loc.search,/cursor=new/);
});

test('selection blocks replacement until explicitly requested',async()=>{
 await mount(async(path)=>path.includes('/events')?events([{}]):calls.length===2?page():page('new',55),live);
 selection='inspected';
 await tick();
 assert.equal(calls.length,3);
 assert.match(status(),/New recorded evidence/);
 get('latest').focus();
 await click('latest');
 assert.equal(d.activeElement,get('latest'));
 assert.match(results(),/Frame 55/);
});

test('failed background refresh preserves earlier page and stops automatic updates',async()=>{
 await mount(async(path)=>{if(path.includes('/events'))return events([{}]);if(calls.length===4)throw error();return page();},live);
 await tick();
 assert.equal(timers.size,0);
 assert.match(results(),/Frame 28/);
 assert.equal(get('latest').textContent,'Show new evidence');
 await click('retry');
 assert.equal(calls[4].path,tracePath);
 assert.match(loc.search,/mode=paused/);
});

test('event outage has bounded retries on the original checkpoint',async()=>{
 await mount(async(path)=>{if(calls.length>2)throw error();return standard(path);},live);
 await tick();
 await tick(4000);
 await tick(8000);
 assert.equal(timers.size,0);
 assert.match(status(),/stopped/);
 assert.equal(new Set(calls.slice(2).map(c=>c.path)).size,1);
});

test('event history gap never triggers automatic search',async()=>{
 await mount(async(path)=>calls.length===3?{...events([{}]),gap:true}:standard(path),live);
 await tick();
 assert.equal(calls.length,3);
 assert.match(status(),/gap/);
 assert.equal(timers.size,0);
});

test('denied refresh clears protected rows and explicit refresh can recover',async()=>{
 await mount(async()=>{if(calls.length===2)throw error('ACCESS_DENIED',403);return page();});
 await click('latest');
 assert.doesNotMatch(results(),/Frame 28/);
 assert.equal(get('retry').hidden,true);
 assert.doesNotMatch(status(),/private/);
 await click('latest');
 assert.match(results(),/Frame 28/);
});

test('authentication loss aborts pending refresh, clears rows and ignores late data',async()=>{
 const hold=deferred();
 await mount(async()=>calls.length===1?page():hold.promise);
 await click('latest');
 authLost();
 assert.ok(calls[1].options.signal?.aborted);
 hold.resolve(page('new',55));
 await wait();
 assert.doesNotMatch(results(),/Frame/);
 assert.equal(loc.search,saved);
});

test('disposed views cannot publish or accept clicks',async()=>{
 const hold=deferred();
 await mount(()=>hold.promise);
 disposeTraceScreen();
 assert.ok(calls[0].options.signal?.aborted);
 await click('latest');
 hold.resolve(page());
 await wait();
 assert.equal(calls.length,1);
 assert.doesNotMatch(results(),/Frame 28/);
});

test('pagehide removes protected evidence and cancels further polling',async()=>{
 await mount(standard,live);
 (globalThis.window as unknown as {emit:(type:string)=>void}).emit('pagehide');
 assert.doesNotMatch(d.root.textContent,/Frame 28/);
 assert.match(d.root.textContent,/Reopen this search/);
 assert.equal(timers.size,0);
});

test('old request rejection cannot override a newer successful retry',async()=>{
 const hold=deferred();
 await mount(async()=>calls.length===1?hold.promise:page());
 await click('interrupt');
 await click('retry');
 hold.reject(error('ACCESS_DENIED',403));
 await wait();
 assert.match(results(),/Frame 28/);
 assert.equal(get('retry').hidden,true);
});

test('a disconnected investigation never publishes a result to history',async()=>{
 const hold=deferred();
 await mount(()=>hold.promise,selected);
 get('investigation').remove();
 hold.resolve(page());
 await wait();
 assert.equal(loc.search,selected);
 assert.equal(timers.size,0);
});
