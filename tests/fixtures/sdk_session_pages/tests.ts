import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '../../../packages/clients/typescript/src/index';
const RUN='00000000-0000-4000-8000-000000000001';
const selected={runId:RUN,stationId:'station-one',transactionState:'Start unconfirmed' as const,runState:'Failed' as const,from:'2026-12-28T00:00:00Z',to:'2026-12-28T00:01:00.1Z',limit:1};
const config={baseUrl:'http://127.0.0.1:1',workspaceId:'owned',environmentId:'local',token:'synthetic-only'};
function page(cursor:string|null=null,ordinal=1,filter=selected,total=3){
 const query={...filter,from:new Date(filter.from).toISOString(),to:new Date(filter.to).toISOString()};
 const row={id:filter.runId+'.'+ordinal,runId:filter.runId,stationId:filter.stationId,state:filter.transactionState,runState:filter.runState,source:'Simulated',energyWh:null,captureIntegrity:'Incomplete',startCapturedAt:'2026-12-28T00:00:30.000Z'};
 return {revision:'local-session-history@1',scope:{workspaceId:'owned',environmentId:'local'},source:'Simulated',physicalSessions:false,query,items:[row],nextCursor:cursor,matchedCount:total,returnedCount:1,denominator:{matched:total,loaded:1}};
}
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
async function transport(fn:typeof fetch,run:()=>Promise<void>){const original=fetch;globalThis.fetch=fn;try{await run();}finally{globalThis.fetch=original;}}

test('three pages keep original range/query/cursor despite caller edits and changing current counts',async()=>{
 const values=[page('one',1,selected,3),page('two',2,selected,4),page(null,3,selected,3)];const paths:string[]=[];
 await transport(async path=>{paths.push(String(path));return json(values.shift());},async()=>{
  const query={...selected};const iterator=new Client(config).sessionHistory.pages(query);query.from='2020-01-01T00:00:00Z';query.runId='caller-edit';
  const first=(await iterator.next()).value;first.query.from='caller-edit';first.nextCursor='caller-edit';const rows=[first];for await(const value of iterator)rows.push(value);
  assert.deepEqual(rows.map(row=>row.items[0].id),[RUN+'.1',RUN+'.2',RUN+'.3']);assert.deepEqual(rows.map(row=>row.matchedCount),[3,4,3]);assert.equal(rows[0].items[0].energyWh,null);
 });paths.forEach((path,index)=>{const query=new URL(path).searchParams;for(const[key,value]of Object.entries(selected))assert.equal(query.get(key),String(value));assert.equal(query.get('cursor'),[null,'one','two'][index]);});
});

test('changed/missing normalized query range is rejected before page yield',async()=>{
 for(const mutate of [(v:any)=>v.query.from='2020-01-01T00:00:00.000Z',(v:any)=>v.query.to=null,(v:any)=>delete v.query.from]){const value=page();mutate(value);let calls=0;
  await transport(async()=>{calls++;return json(value);},async()=>{await assert.rejects(new Client(config).sessionHistory.pages(selected).next(),{code:'INVALID_RESPONSE'});});assert.equal(calls,1);
 }
});

test('each row start capture must stay in the selected list capture range',async()=>{
 for(const capture of ['2026-12-27T23:59:59.999Z','2026-12-28T00:01:00.101Z',null,'malformed']){const value=page()as any;value.items[0].startCapturedAt=capture;let calls=0;
  await transport(async()=>{calls++;return json(value);},async()=>{await assert.rejects(new Client(config).sessionHistory.pages(selected).next(),{code:'INVALID_RESPONSE'});});assert.equal(calls,1);
 }
});

test('oversized selected page and empty continuation cannot claim query progress',async()=>{
 for(const empty of [false,true]){const value=page('next');value.items=empty?[]:[value.items[0],{...value.items[0]}];value.returnedCount=value.items.length;value.denominator.loaded=value.items.length;let calls=0;
  await transport(async()=>{calls++;return json(value);},async()=>{await assert.rejects(new Client(config).sessionHistory.pages(selected).next(),{code:'INVALID_RESPONSE'});});assert.equal(calls,1);
 }
});

test('resumed cursor self-loop refuses before yield and refetch',async()=>{let calls=0;
 await transport(async()=>{calls++;return json(page('original-resume'));},async()=>{await assert.rejects(new Client(config).sessionHistory.pages({...selected,cursor:'original-resume'}).next(),{code:'CURSOR_LOOP'});});assert.equal(calls,1);
});

test('third-page authority/expiry/stale/bound failure closes iterator and makes no further request',async()=>{
 for(const[status,code]of[[403,'ACCESS_DENIED'],[410,'EVIDENCE_EXPIRED'],[400,'VALIDATION_FAILED'],[503,'EVIDENCE_LIMIT']]as const){let calls=0;
  await transport(async()=>{calls++;return calls<3?json(page(calls===1?'one':'two',calls)):json({error:{code,requestId:'third-page'}},status);},async()=>{
   const iterator=new Client(config).sessionHistory.pages(selected);await iterator.next();await iterator.next();await assert.rejects(iterator.next(),{code,status,requestId:'third-page'});assert.equal((await iterator.next()).done,true);
  });assert.equal(calls,3);
 }
});

test('consumer return stops without another page read',async()=>{let calls=0;
 await transport(async()=>{calls++;return json(page('next'));},async()=>{const iterator=new Client(config).sessionHistory.pages(selected);await iterator.next();await iterator.return(undefined);});assert.equal(calls,1);
});

test('interleaved iterators keep independent run filters and original cursor chains',async()=>{
 const alternate={...selected,runId:'00000000-0000-4000-8000-000000000002'};const paths:string[]=[];
 await transport(async path=>{paths.push(String(path));const query=new URL(String(path)).searchParams;const filter=query.get('runId')===RUN?selected:alternate;return json(page(query.has('cursor')?null:filter===selected?'cursor-a':'cursor-b',1,filter));},async()=>{
  const client=new Client(config);const a=client.sessionHistory.pages(selected),b=client.sessionHistory.pages(alternate);await a.next();await b.next();await a.next();await b.next();assert.equal((await a.next()).done,true);assert.equal((await b.next()).done,true);
 });assert.deepEqual(paths.map(path=>new URL(path).searchParams.get('cursor')),[null,null,'cursor-a','cursor-b']);
});


test('inclusive and empty boundaries retain API semantics; an added unrequested bound refuses',async()=>{
 const point='2026-12-28T00:00:30.000Z';
 for(const query of [{...selected,from:'2026-12-28T00:00:30Z',to:'2026-12-28T00:00:30Z'},{...selected,from:'',to:''}]){const value=page()as any;value.query.from=query.from?point:'';value.query.to=query.to?point:'';if(!query.from)delete value.items[0].startCapturedAt;
  await transport(async()=>json(value),async()=>{assert.equal((await new Client(config).sessionHistory.list(query)).returnedCount,1);});
 }
 const {to,...oneSided}=selected;
 const value=page();value.query.to='';
 await transport(async()=>json(value),async()=>{assert.equal((await new Client(config).sessionHistory.list(oneSided)).returnedCount,1);});
 await transport(async()=>json(page()),async()=>{await assert.rejects(new Client(config).sessionHistory.list(oneSided),{code:'INVALID_RESPONSE'});});
 const tail={...page(),items:[],returnedCount:0,denominator:{matched:3,loaded:0}};let calls=0;
 await transport(async()=>{calls++;return json(tail);},async()=>{const iterator=new Client(config).sessionHistory.pages({...selected,cursor:'end'});assert.equal((await iterator.next()).value.matchedCount,3);assert.equal((await iterator.next()).done,true);});assert.equal(calls,1);
});
