import test from 'node:test';
import assert from 'node:assert/strict';
import {sitePage} from '../../../apps/api/site_query';
import {siteManagementScreen,bindSiteManagement} from '../../../apps/console/site_management';
import {api,base,calls,setReply,guardReset} from '../session_filters/ports';
import {DOM,Select} from '../session_filters/dom';

const scope={role:'Operator' as const,principal:'operator',workspaceId:'owned',environmentId:'local',authority:'current',acr:'1'};
const observed='2026-12-28T00:00:00.000Z';
const site=(id:string)=>({
 id,name:'North '+id,latitude:12,longitude:78,revision:1,countryCode:'IN',operatorLabel:null,
 archivedAt:null,createdAt:observed,_cursorTime:observed,source:'Simulated',favorite:false,
 favoriteRevision:0,stationCount:0,archivedStationCount:0,connectionCounts:{}
});
const filters='source=All&q=North&countryCode=IN&sort=name-asc&limit=1';
function fixture(){
 guardReset();
 const statements:{sql:string;params:any[]}[]=[];
 const client={query:async(sql:string,params:any[]=[]):Promise<any>=>{
  statements.push({sql,params});
  if(sql==='BEGIN'||sql==='COMMIT'||sql==='ROLLBACK')return {};
  assert.match(sql,/^WITH observations AS MATERIALIZED/);
  assert.deepEqual(params.slice(0,4),['owned','local',true,'operator']);
  assert.equal(params[5],'All');
  assert.equal(params[6],'North');
  assert.equal(params[7],'IN');
  assert.equal(params[15],2);
  const rows=params[13]?[site('b')]:[site('a'),site('b')];
  return {rows:[{rows,total:2,evaluatedAt:observed}]};
 }};
 const get=(query=filters,context=scope)=>sitePage(client as any,context,new URL('http://owned/sites?'+query));
 return {get,statements};
}

test('a cursor expires at exactly one hour before a database read',async t=>{
 const clock=t.mock.method(Date,'now',()=>1000);
 const {get,statements}=fixture();
 const first=await get();
 const query=filters+'&cursor='+first.nextCursor;
 clock.mock.mockImplementation(()=>1000+3599999);
 assert.equal((await get(query)).items[0].id,'b');
 clock.mock.mockImplementation(()=>1000+3600000);
 const before=statements.length;
 await assert.rejects(get(query),{status:400,code:'VALIDATION_FAILED'});
 assert.equal(statements.length,before);
});

test('capacity evicts the oldest cursor while retaining the latest matching page',async t=>{
 t.mock.method(Date,'now',()=>Date.parse(observed)+7200000);
 const {get,statements}=fixture();
 const first=await get();
 let newest=first;
 for(let n=0;n<1000;n++)newest=await get();
 const before=statements.length;
 await assert.rejects(get(filters+'&cursor='+first.nextCursor),{status:400});
 assert.equal(statements.length,before);
 const next=await get(filters+'&cursor='+newest.nextCursor);
 assert.equal(next.items[0].id,'b');
 assert.equal(next.completeness,'Partial');
 assert.equal(next.matchedCount,null);
 assert.equal(next.sources[0].matchedCount,2);
});

test('a different principal, workspace, authority or query cannot use the original cursor',async()=>{
 const {get,statements}=fixture();
 const first=await get();
 const before=statements.length;
 for(const changed of [{principal:'other'},{workspaceId:'other'},{environmentId:'other'},{authority:'new'}]){
  await assert.rejects(get(filters+'&cursor='+first.nextCursor,{...scope,...changed}),{status:400});
 }
 await assert.rejects(get(filters.replace('North','West')+'&cursor='+first.nextCursor),{status:400});
 assert.equal(statements.length,before);
});

const location={origin:'http://owned',pathname:base+'/sites',search:'?'+filters};
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
const globals={location,HTMLSelectElement:Select,history:{replaceState(){}},
 Option:class{constructor(text:string,value:string){
  const node=new DOM().createElement('option');node.textContent=text;node.setAttribute('value',value);return node;
 }}};
for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{value:v,configurable:true});
async function mount(){
 const {get}=fixture();
 const first=await get();
 setReply(async()=>first);
 const dom=new DOM().install(await siteManagementScreen(false));
 bindSiteManagement(false);
 await tick();
 return {dom,first,get};
}

test('an expired site page retains a stale map and list until explicit restart with the same filters',async()=>{
 const {dom,first,get}=await mount();
 const next=dom.get('site-page-next');
 assert(!next.disabled);
 setReply(async()=>{throw Object.assign(Error('Expired cursor'),{status:400,code:'VALIDATION_FAILED',fieldErrors:{cursor:'Apply first page'}});});
 next.click();await tick();
 assert.equal(calls.length,1);
 const stale=new URL(calls[0].path,location.origin).searchParams;
 assert.equal(stale.get('cursor'),first.nextCursor);
 for(const id of ['site-list','site-map','site-source-status'])assert.equal(dom.get(id).getAttribute('data-stale'),'true');
 assert(dom.get('site-list').querySelector('[data-site-favorite]')!.disabled);
 assert.equal(dom.get('site-query-retry').textContent,'Restart from first page');
 assert.equal(dom.activeElement,dom.get('site-query-status'));
 stale.delete('cursor');
 const current=await get();
 setReply(async()=>current);
 dom.get('site-query-retry').click();await tick();
 assert.equal(calls.length,1);
 assert.equal(new URL(calls[0].path,location.origin).searchParams.toString(),stale.toString());
 assert.equal(dom.get('site-page-previous').disabled,true);
 assert.equal(dom.get('site-query-retry').hidden,true);
 assert(!dom.get('site-map').hasAttribute('data-stale'));
 assert(!dom.get('site-list').hasAttribute('data-stale'));
 assert(!dom.get('site-list').querySelector('[data-site-favorite]')!.disabled);
 assert.match(dom.get('site-query-status').textContent,/Complete source total unavailable/);
});

test('ordinary temporary read failure preserves the original cursor for retry',async()=>{
 const {dom,first,get}=await mount();
 setReply(async()=>{throw Object.assign(Error('Service unavailable'),{status:503});});
 dom.get('site-page-next').click();await tick();
 const original=calls[0].path;
 assert.equal(dom.get('site-query-retry').textContent,'Retry site query');
 const result=await get(filters+'&cursor='+first.nextCursor);
 setReply(async()=>result);
 dom.get('site-query-retry').click();await tick();
 assert.equal(calls[0].path,original);
 assert.match(dom.get('site-query-status').textContent,/Site page 2/);
 assert.match(dom.get('site-list').textContent,/North b/);
});

test('a confirmed favorite survives an interrupted list read without repeating the mutation',async()=>{
 const {dom,first}=await mount();
 setReply(async(_path,options)=>{
  if(options.method==='POST')return {id:'a',favorite:true,revision:1};
  throw Object.assign(Error('Read failed'),{status:503});
 });
 const favorite=dom.get('site-list').querySelector('[data-site-favorite]')!;
 favorite.click();await tick();
 assert.equal(calls[0].options.method,'POST');
 assert.match(dom.get('site-query-status').textContent,/Personal favorite recorded/);
 assert.match(dom.get('site-query-status').textContent,/remain stale/);
 assert(favorite.disabled);
 favorite.click();await tick();assert.equal(calls.length,2);
 setReply(async()=>({...first,items:[{...first.items[0],favorite:true,favoriteRevision:1}]}));
 dom.get('site-query-retry').click();await tick();
 assert.equal(calls.length,1);
 assert.equal(calls[0].options.method,undefined);
 assert.equal(dom.get('site-list').querySelector('[data-site-favorite]')!.getAttribute('aria-pressed'),'true');
});
