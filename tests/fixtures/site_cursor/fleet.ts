import test from 'node:test';
import assert from 'node:assert/strict';
import {fleetInventory} from '../../../apps/api/fleet_inventory';
import {fleetScreen,bindFleet} from '../../../apps/console/fleet_inventory';
import {safeConsoleReturn} from '../../../packages/contracts/console_workflow';
import {api,base,calls,setReply,guardReset,authRequest} from '../session_filters/ports';
import {DOM,Select} from '../session_filters/dom';

const scope={role:'Viewer' as const,principal:'viewer',workspaceId:'owned',environmentId:'local',authority:'current',acr:'1'};
const observed='2026-12-29T00:00:00.000Z';
const row=(id:string)=>({
 id,identity:'North-'+id,source:'Simulated',modelRevisionId:'original@1',targetRevisionId:'reference@1',
 tags:['night'],siteId:'one',siteName:'North',connectionState:'Ready',_model:null,_cursorTime:observed
});
const filters='source=All&q=North&siteId=one&tag=night&sort=identity-asc&limit=1';
function fixture(){
 guardReset();
 const statements:string[]=[];
 const client={query:async(sql:string,params:any[]=[]):Promise<any>=>{
  statements.push(sql);
  if(sql==='BEGIN'||sql==='COMMIT'||sql==='ROLLBACK')return {};
  assert.match(sql,/^WITH observed AS MATERIALIZED/);
  assert.deepEqual(params.slice(0,2),['owned','local']);
  const rows=params.includes('North-a')?[row('b')]:[row('a'),row('b')];
  return {rows:[{rows,total:2,evaluatedAt:observed}]};
 }};
 const get=(query=filters,context=scope)=>fleetInventory(client as any,context,new URL('http://owned/inventory/stations?'+query));
 return {get,statements};
}

test('an expired inventory cursor is rejected before database access',async t=>{
 const clock=t.mock.method(Date,'now',()=>1000);
 const {get,statements}=fixture();
 const first=await get();
 const next=filters+'&cursor='+first.nextCursor;
 clock.mock.mockImplementation(()=>1000+3599999);
 assert.equal((await get(next)).items[0].id,'b');
 clock.mock.mockImplementation(()=>1000+3600000);
 const before=statements.length;
 await assert.rejects(get(next),{status:400,code:'VALIDATION_FAILED'});
 assert.equal(statements.length,before);
});

test('capacity eviction preserves the current filter and rejects foreign use',async t=>{
 t.mock.method(Date,'now',()=>Date.parse(observed)+7200000);
 const {get,statements}=fixture();
 const first=await get();
 let latest=first;
 for(let i=0;i<1000;i++)latest=await get();
 const before=statements.length;
 const page=filters+'&cursor='+latest.nextCursor;
 await assert.rejects(get(filters+'&cursor='+first.nextCursor),{status:400});
 await assert.rejects(get(page,{...scope,authority:'other'}),{status:400});
 await assert.rejects(get(page.replace('night','day')),{status:400});
 assert.equal(statements.length,before);
 const next=await get(page);
 assert.equal(next.items[0].id,'b');
 assert.equal(next.matchedCount,null);
 assert.equal(next.completeness,'Partial');
});

const location={origin:'http://owned',pathname:base+'/stations',search:'?'+filters};
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
const history={pushState(_a:any,_b:any,path:string){location.search=new URL(path,location.origin).search;},
 replaceState(a:any,b:any,path:string){this.pushState(a,b,path);}};
const globals={location,HTMLSelectElement:Select,window:{history,addEventListener(){}},
 Option:class{constructor(text:string,value:string){
  const node=new DOM().createElement('option');node.textContent=text;node.setAttribute('value',value);return node;
 }}};
for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true});
async function mount(){
 location.search='?'+filters;
 const {get}=fixture();
 const first=await get();
 setReply(async()=>first);
 const dom=new DOM().install(fleetScreen(true));
 bindFleet(authRequest,scope.principal);
 await tick();
 return {dom,first,get};
}

test('the original station link and exact inventory return survive sign-in',async()=>{
 const {dom}=await mount();
 const target=dom.get('fleet-results').querySelector('a')!.getAttribute('href')!;
 assert.equal(safeConsoleReturn(target),target);
 const back=new URL(target,location.origin).searchParams.get('inventoryReturn')!;
 assert.equal(safeConsoleReturn(back),back);
 assert.equal(new URL(back,location.origin).searchParams.get('tag'),'night');
});

test('a rejected cursor offers an explicit first-page restart with the same filters',async()=>{
 const {dom,get}=await mount();
 setReply(async()=>{throw Object.assign(Error('Expired cursor'),{status:400,code:'VALIDATION_FAILED',fieldErrors:{cursor:'Apply first-page query'}});});
 dom.get('fleet-next').click();await tick();
 assert.equal(calls.length,1);
 const before=new URL(calls[0].path,location.origin).searchParams;
 assert(before.has('cursor'));
 assert.equal(dom.get('fleet-retry').textContent,'Restart from first page');
 assert.equal(dom.get('fleet-results').getAttribute('data-stale'),'true');
 assert.equal(dom.get('fleet-source-status').getAttribute('data-stale'),'true');
 before.delete('cursor');
 const result=await get();
 setReply(async()=>result);
 dom.get('fleet-retry').click();await tick();
 assert.equal(calls.length,1);
 assert.equal(new URL(calls[0].path,location.origin).searchParams.toString(),before.toString());
 assert.equal(dom.get('fleet-previous').disabled,true);
 assert(!dom.get('fleet-results').hasAttribute('data-stale'));
 assert.match(dom.get('fleet-query-status').textContent,/Complete fleet total unavailable/);
});

test('access loss clears the prior rows and source summaries without automatic retry',async()=>{
 const {dom}=await mount();
 setReply(async()=>{throw Object.assign(Error('Access denied'),{status:403});});
 dom.get('fleet-next').click();await tick();
 assert.equal(dom.get('fleet-results').textContent,'');
 assert.equal(dom.get('fleet-source-status').textContent,'');
 assert.equal(dom.get('fleet-previous').disabled,true);
 assert.equal(dom.get('fleet-next').disabled,true);
 assert.equal(calls.length,1);
});
