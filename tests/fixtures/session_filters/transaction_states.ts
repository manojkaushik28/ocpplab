import test from 'node:test';
import assert from 'node:assert/strict';
import {historyQuery,sessionHistory} from '../../../apps/api/session_history';
import {sessionHistoryScreen,bindSessionHistory,sessionDetailScreen} from '../../../apps/console/session_history';
import {DOM,Select} from './dom';
import {api,base,calls,setReply,guardReset,guards} from './ports';

const expected=['Start failed','Start rejected','Start unconfirmed','Start acknowledged','Stop failed',
 'Stop unconfirmed','Stop acknowledged','No retained stop acknowledgment'];
const runA='10000000-0000-4000-8000-000000000001';
const runB='10000000-0000-4000-8000-000000000002';
const at='2026-12-28T00:00:00.000Z';
const scope:any={principal:'operator',workspaceId:'owned',environmentId:'local',authority:'current-session',acr:'1'};
const query=(q:string)=>historyQuery(new URLSearchParams(q));
const state=(value:string)=>'transactionState='+encodeURIComponent(value);
const list=(db:any,q:string,s=scope)=>sessionHistory(db,s,new URL('http://owned/session-history?'+q));

function attempt(index:number,kind:string,runId=runA){
 const seq=index*10+1;
 const runState=kind==='Start acknowledged'?'Running':'Passed';
 const frame=(offset:number,action:string,wire:any[])=>({
  sequence:String(seq+offset),direction:wire[0]===2?'out':'in',action,wire,epoch:'epoch-one',
  schemaValid:true,redactionRevision:'local-redaction@2',captureOrdinal:String(seq+offset),capturedAt:at
 });
 const start='start-'+seq,stop='stop-'+seq;
 const frames=[frame(0,'StartTransaction',[2,start,'StartTransaction',{meterStart:1000}])];
 if(kind==='Start failed')frames.push(frame(1,'StartTransaction',[4,start,'InternalError','',{}]));
 else if(kind!=='Start unconfirmed')frames.push(frame(1,'StartTransaction',[3,start,{
  idTagInfo:{status:kind==='Start rejected'?'Invalid':'Accepted'},transactionId:seq
 }]));
 if(kind.startsWith('Stop')){
  frames.push(frame(2,'StopTransaction',[2,stop,'StopTransaction',{transactionId:seq,meterStop:1010}]));
  if(kind==='Stop acknowledged')frames.push(frame(3,'StopTransaction',[3,stop,{}]));
  if(kind==='Stop failed')frames.push(frame(3,'StopTransaction',[4,stop,'InternalError','',{}]));
 }
 return {runId,stationId:'owned-station',stationIdentity:'SIMULATED',runState,cleanup:'Complete',
  captureIntegrity:'Incomplete',createdAt:at,finishedAt:runState==='Running'?null:at,startSequence:String(seq),
  _cursorTime:at,startCapturedAt:at,frames};
}
type Attempt=ReturnType<typeof attempt>;
type Options={bounds?:{attemptCount?:number;frameCount?:number;frameBytes?:number};expired?:string;missing?:string;lateExpiry?:boolean;missingFrames?:boolean};
function database(input:Attempt[],options:Options={}){
 guardReset();
 const statements:{sql:string;params:any[]}[]=[];
 const db={query:async(sql:string,params:any[]=[])=>{
  statements.push({sql,params});
  if(sql.startsWith('WITH attempts')){
   assert.deepEqual(params.slice(0,2),['owned','local']);
   const rows=input.filter(row=>(!params[2]||row.stationId===params[2])&&(!params[3]||row.runId===params[3])
    &&(!params[11]||row.runState===params[11])).sort((a,b)=>Number(b.startSequence)-Number(a.startSequence));
   const after=(r:Attempt)=>!params[8] || r._cursorTime<params[8] || (r._cursorTime===params[8]&&BigInt(r.startSequence)<BigInt(params[9]));
   if(!sql.includes('candidates AS MATERIALIZED')){
    return {rows:[{total:rows.length,evaluatedAt:at,rows:rows.filter(after).slice(0,params[10]).map(row=>({...row,retainedFrameCount:row.frames.length}))}]};
   }
   assert.ok(sql.indexOf('AND($12::text IS NULL OR r.state=$12)')<sql.indexOf('candidates AS MATERIALIZED'));
   assert.match(sql,/f.workspace_id=\$1 AND f.environment_id=\$2 AND f.run_id IN \(SELECT "runId" FROM candidates\)/);
   assert.match(sql,/ORDER BY c\."_cursorTime"::timestamptz DESC,c\."startSequence"::bigint DESC/);
   assert.match(sql,/ORDER BY f\.sequence::bigint/);
   assert.match(sql,/b\."frameCount"<\$11 AND b\."frameBytes"<=\$13::bigint/);
   assert.equal(params[10],4097);
   assert.equal(params[12],16*1024*1024);
   const frames=rows.flatMap(row=>row.frames.map(f=>({...f,runId:row.runId}))).sort((a,b)=>Number(a.sequence)-Number(b.sequence));
   const candidates=rows.map(({frames,...row})=>({...row,afterCursor:after({...row,frames})}));
   return {rows:[{evaluatedAt:at,attemptCount:rows.length,frameCount:frames.length,frameBytes:1000,
    rows:candidates,frames:options.missingFrames?frames.slice(1):frames,...options.bounds}]};
  }
  if(sql.startsWith('SELECT r.id,')){
   return {rows:params[2].filter((id:string)=>id!==options.missing).map((id:string)=>({id,expired:id===options.expired}))};
  }
  if(sql.startsWith('SELECT 1 FROM evlab.runs') && options.lateExpiry)return {rows:[{}]};
  return {rows:[]};
 }};
 return {db:db as any,statements};
}

test('only exact projected labels are legal and absent filters retain the old shape',()=>{
 assert.deepEqual(query(''),{stationId:'',runId:'',from:'',to:'',limit:25,cursor:''});
 for(const label of expected)assert.equal(query(state(label)).transactionState,label);
 for(const label of ['', 'Active','Completed','Passed','stop acknowledged',' Stop failed','Start rejected ','Stop failed\n','Stop%20failed','x'.repeat(33)]){
  assert.throws(()=>query(state(label)),{code:'VALIDATION_FAILED'});
 }
 assert.throws(()=>query(state('Stop failed')+'&'+state('Stop failed')),{code:'VALIDATION_FAILED'});
});

test('detail and export reject list-only state before acquiring authority',async()=>{
 const {db,statements}=database([]);
 for(const exporting of [false,true])await assert.rejects(sessionHistory(db,scope,new URL('http://owned/history?'+state('Stop failed')),runA+'.1',exporting),{code:'VALIDATION_FAILED'});
 assert.equal(statements.length,0);
});

test('all eight states come from actual retained exchanges, not owning run labels',async()=>{
 for(const [i,label] of expected.entries()){
  const {db}=database([attempt(i,label)]);
  const value=await list(db,state(label));
  assert.equal(value.matchedCount,1);
  assert.equal(value.items[0].state,label);
  assert.equal(value.items[0].energyWh,label==='Stop acknowledged'?10:null);
  assert.equal(value.items[0].stopAcknowledged,label==='Stop acknowledged');
  assert.equal(value.items[0].source,'Simulated');
  assert.equal(value.physicalSessions,false);
  assert.equal(value.query.transactionState,label);
  assert.match(value.denominator.scope,/observed transaction state/);
  assert.deepEqual(guards,['scope','sessionhistory.list','sessionhistory.list']);
 }
});

test('unchanged legacy list uses its original SQL and DTO',async()=>{
 const {db,statements}=database([attempt(0,'Stop failed')]);
 const value=await list(db,'');
 assert.deepEqual(value.query,{stationId:'',runId:'',from:'',to:'',limit:25});
 assert.equal(value.revision,'local-session-history@1');
 assert.equal(value.items[0].state,'Stop failed');
 assert.equal(statements[1].params.length,12);
 assert.ok(statements[1].sql.includes('selected AS MATERIALIZED'));
});

test('count includes all matching attempts before page slicing and keeps equal-time order',async()=>{
 const {db}=database(['Stop failed','Start rejected','Stop failed','Stop failed','Start unconfirmed'].map((kind,i)=>attempt(i,kind)));
 const q=state('Stop failed')+'&limit=1';
 let cursor='',seen:string[]=[];
 do{
  const value=await list(db,q+cursor);
  assert.equal(value.matchedCount,3);
  assert.equal(value.denominator.matched,3);
  assert.equal(value.returnedCount,1);
  assert.equal(value.denominator.loaded,1);
  seen.push(value.items[0].startRequestSequence);
  cursor=value.nextCursor?'&cursor='+value.nextCursor:'';
 }while(cursor);
 assert.deepEqual(seen,['31','21','1']);
});

test('same run with multiple starts projects each separately and excludes unrelated starts',async()=>{
 const {db}=database([attempt(0,'Stop acknowledged'),attempt(1,'Stop failed'),attempt(2,'Start rejected')]);
 const value=await list(db,state('Stop acknowledged'));
 assert.equal(value.matchedCount,1);
 assert.equal(value.items[0].id,runA+'.1');
 assert.equal(value.items[0].stopResponseSequence,'4');
});

test('different runs cannot pair exchanges even when aliases are shared',async()=>{
 const a=attempt(0,'Start unconfirmed'),b=attempt(1,'Stop failed',runB);
 b.frames[1].wire[1]=a.frames[0].wire[1];
 const {db}=database([a,b]);
 const value=await list(db,state('Start unconfirmed'));
 assert.deepEqual(value.items.map((item:any)=>item.id),[runB+'.11',runA+'.1']);
});

test('ambiguous and legacy starts cannot become accepted transactions',async()=>{
 const a=attempt(0,'Stop acknowledged'),b=attempt(1,'Stop acknowledged');
 a.frames.push({...a.frames[1],sequence:'5'});
 b.frames[0].redactionRevision='local-redaction@1';
 const {db}=database([a,b]);
 const value=await list(db,state('Start unconfirmed'));
 assert.equal(value.matchedCount,2);
 assert.ok(value.items.every((item:any)=>item.transactionId===null && item.energyWh===null));
});

test('invalid stop register stays unconfirmed even with a normal response',async()=>{
 const row=attempt(0,'Stop acknowledged');
 (row.frames[2].wire[3] as any).meterStop=100;
 const {db}=database([row]);
 const value=await list(db,state('Stop unconfirmed'));
 assert.equal(value.matchedCount,1);
 assert.equal(value.items[0].stopAcknowledged,false);
 assert.equal(value.items[0].energyWh,null);
});

test('run and station filters compose before observed state and do not interpolate labels',async()=>{
 const {db,statements}=database([attempt(0,'Stop failed'),attempt(1,'Stop failed',runB)]);
 const value=await list(db,state('Stop failed')+'&runState=Passed&stationId=owned-station&runId='+runA);
 assert.equal(value.matchedCount,1);
 assert.equal(value.items[0].runId,runA);
 const source=statements[1];
 assert.equal(source.params[11],'Passed');
 assert.equal(source.sql.includes('Stop failed'),false);
});

test('zero matches is a complete observation with no page token',async()=>{
 const {db}=database([attempt(0,'Stop failed')]);
 const value=await list(db,state('Stop acknowledged'));
 assert.deepEqual(value.items,[]);
 assert.equal(value.matchedCount,0);
 assert.equal(value.nextCursor,null);
});

test('cursor cannot adopt different filters, page size or effective scope',async()=>{
 const {db}=database([attempt(0,'Stop failed'),attempt(1,'Stop failed')]);
 const q=state('Stop failed')+'&limit=1';
 const first=await list(db,q);
 assert.ok(first.nextCursor);
 for(const [changed,s] of [[state('Stop unconfirmed')+'&limit=1',scope],['limit=1',scope],[q+'&runState=Passed',scope],
  [state('Stop failed')+'&limit=2',scope],[q+'&runId='+runA,scope],[q,{...scope,principal:'other'}],
  [q,{...scope,workspaceId:'foreign'}],[q,{...scope,environmentId:'foreign'}],[q,{...scope,authority:'different'}]] as const){
  const other=database([]);
  await assert.rejects(list(other.db,changed+'&cursor='+first.nextCursor,s),{code:'VALIDATION_FAILED'});
  assert.equal(other.statements.length,0);
 }
});

test('old cursor cannot adopt a transaction filter',async()=>{
 const {db}=database([attempt(0,'Stop failed'),attempt(1,'Stop failed')]);
 const first=await list(db,'limit=1');
 await assert.rejects(list(db,state('Stop failed')+'&limit=1&cursor='+first.nextCursor),{code:'VALIDATION_FAILED'});
});

test('candidate, frame or byte capacity never returns an incomplete count',async()=>{
 for(const bounds of [{attemptCount:4097},{frameCount:4097},{frameBytes:16*1024*1024+1}]){
  const {db,statements}=database([attempt(0,'Stop failed')],{bounds});
  await assert.rejects(list(db,state('Stop failed')),{code:'EVIDENCE_LIMIT'});
  assert.equal(statements.at(-1)!.sql,'ROLLBACK');
 }
});

test('cursor is usable just before expiry and rejected at exactly one hour before database access',async t=>{
 const clock=t.mock.method(Date,'now',()=>1000);
 const {db,statements}=database([attempt(0,'Stop failed'),attempt(1,'Stop failed')]);
 const q=state('Stop failed')+'&limit=1';
 const first=await list(db,q);
 const next=q+'&cursor='+first.nextCursor;
 clock.mock.mockImplementation(()=>1000+3599999);
 assert.equal((await list(db,next)).returnedCount,1);
 clock.mock.mockImplementation(()=>1000+3600000);
 const before=statements.length;
 await assert.rejects(list(db,next),{status:400,code:'VALIDATION_FAILED',fieldErrors:{cursor:'Cursor expired or changed context. Apply the first-page query.'}});
 assert.equal(statements.length,before);
});

test('capacity eviction invalidates the oldest cursor without silently widening the query',async t=>{
 t.mock.method(Date,'now',()=>Date.parse(at)+7200000);
 const {db,statements}=database([attempt(0,'Stop failed'),attempt(1,'Stop failed')]);
 const q=state('Stop failed')+'&limit=1';
 const first=await list(db,q);
 let newest=first;
 for(let n=0;n<1000;n++)newest=await list(db,q);
 const before=statements.length;
 await assert.rejects(list(db,q+'&cursor='+first.nextCursor),{status:400,code:'VALIDATION_FAILED'});
 assert.equal(statements.length,before);
 const kept=await list(db,q+'&cursor='+newest.nextCursor);
 assert.equal(kept.matchedCount,2);
 assert.equal(kept.returnedCount,1);
 assert.notEqual(kept.items[0].id,newest.items[0].id);
});

test('missing original material cannot become a partial result',async()=>{
 const {db}=database([attempt(0,'Stop failed')],{missingFrames:true});
 await assert.rejects(list(db,state('Stop failed')),{code:'EVIDENCE_UNAVAILABLE'});
});

test('count requires every retained parent even if its attempt did not match',async()=>{
 for(const options of [{expired:runB},{missing:runB},{lateExpiry:true}]){
  const {db,statements}=database([attempt(0,'Stop failed'),attempt(1,'Start rejected',runB)],options);
  await assert.rejects(list(db,state('Stop failed')),{code:options.missing?'NOT_FOUND':'EVIDENCE_EXPIRED'});
  assert.equal(statements.at(-1)!.sql,'ROLLBACK');
 }
});

test('both operation-authority boundaries reject before returning any evidence',async()=>{
 for(const deny of [2,3]){
  const {db,statements}=database([attempt(0,'Stop failed')]);
  guardReset(deny);
  await assert.rejects(list(db,state('Stop failed')),{status:403});
  assert.equal(statements.at(-1)!.sql,'ROLLBACK');
 }
 guardReset();
});

const location={pathname:base+'/sessions',search:'',origin:'http://owned'};
const history={pushState(_a:any,_b:any,path:string){const uri=new URL(path,location.origin);location.pathname=uri.pathname;location.search=uri.search;},
 replaceState(_a:any,_b:any,path:string){this.pushState(null,null,path);}};
const globals={location,window:{history,addEventListener(){}},HTMLSelectElement:Select,
 Option:class{constructor(text:string,value:string){const node=new DOM().createElement('option');node.textContent=text;node.setAttribute('value',value);return node;}}};
for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true});
const tick=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
const page=async(label='',cursor:string|null=null)=>{
 const {db}=database([attempt(0,'Stop failed')]);
 const value=await list(db,label?'runState=Passed&'+state(label):'');
 return {...value,nextCursor:cursor};
};
async function mount(search='',label='',cursor:string|null=null){
 location.pathname=base+'/sessions';
 location.search=search;
 const value=await page(label,cursor);
 setReply(async()=>value);
 const dom=new DOM().install(sessionHistoryScreen());
 bindSessionHistory();
 await tick();
 return dom;
}
const requested=(i=0)=>new URL(calls[i].path,location.origin).searchParams;
const saved='?runState=Passed&'+state('Stop failed');

test('label, hint and exact selector choices distinguish observed evidence from run state',async()=>{
 const dom=await mount();
 const control=dom.get('history-transactionState') as Select;
 assert.equal(control.getAttribute('aria-describedby'),'history-transactionState-hint');
 assert.deepEqual(control.options.map(o=>o.value||o.textContent),['All transaction states',...expected]);
 assert.match(dom.get('history-transactionState-hint').textContent,/does not establish current charging/);
 assert.equal(requested().has('transactionState'),false);
});

test('applying both filters keeps the URL and detail return context',async()=>{
 const dom=await mount();
 dom.edit('history-runState','Passed');
 dom.edit('history-transactionState','Stop failed');
 setReply(()=>page('Stop failed'));
 dom.get('history-query').emit('submit');
 await tick();
 assert.equal(requested().get('transactionState'),'Stop failed');
 assert.equal(new URLSearchParams(location.search).get('runState'),'Passed');
 const link=dom.get('history-results').querySelectorAll('a').find(a=>a.textContent==='Inspect session')!;
 const back=new URL(link.getAttribute('href')!,location.origin).searchParams.get('sessionReturn')!;
 assert.equal(new URL(back,location.origin).searchParams.get('transactionState'),'Stop failed');
});

test('unapplied edits disable continuation until the exact filter is restored',async()=>{
 const dom=await mount(saved,'Stop failed','c1');
 assert.equal(dom.get('history-next').disabled,false);
 dom.edit('history-transactionState','Start rejected');
 assert.equal(dom.get('history-next').disabled,true);
 dom.edit('history-transactionState','Stop failed');
 assert.equal(dom.get('history-next').disabled,false);
});

test('paging and retry retain the same filters and cursor',async()=>{
 const dom=await mount(saved,'Stop failed','c1');
 setReply(async()=>{throw Error('Temporarily unavailable');});
 dom.get('history-next').click();
 await tick();
 assert.equal(requested().get('cursor'),'c1');
 assert.equal(dom.get('history-denominator').getAttribute('data-stale'),'true');
 const original=calls[0].path;
 setReply(()=>page('Stop failed'));
 dom.get('history-retry').click();
 await tick();
 assert.equal(calls[0].path,original);
 dom.get('history-previous').click();
 await tick();
 assert.equal(requested(1).has('cursor'),false);
 assert.equal(requested(1).get('transactionState'),'Stop failed');
});

test('expired page explicitly restarts with the same query and a fresh denominator',async()=>{
 const dom=await mount(saved,'Stop failed','c1');
 const stale=Object.assign(Error('Cursor expired'),{status:400,code:'VALIDATION_FAILED',fieldErrors:{cursor:'Restart the query'}});
 setReply(async()=>{throw stale;});
 dom.get('history-next').click();
 await tick();
 assert.equal(calls.length,1);
 const original=requested();
 assert.equal(original.get('cursor'),'c1');
 assert.equal(dom.get('history-denominator').getAttribute('data-stale'),'true');
 assert.equal(dom.get('history-next').disabled,true);
 assert.equal(dom.get('history-retry').textContent,'Restart from first page');
 assert.match(dom.get('history-status').textContent,/same filters/);
 original.delete('cursor');
 setReply(()=>page('Stop failed','new-cursor'));
 dom.get('history-retry').click();
 await tick();
 assert.equal(calls.length,1);
 assert.equal(requested().toString(),original.toString());
 assert.equal(dom.get('history-denominator').hasAttribute('data-stale'),false);
 assert.equal(dom.get('history-previous').disabled,true);
 assert.equal(dom.get('history-retry').hidden,true);
 assert.match(dom.get('history-status').textContent,/Session page 1/);
});

test('non-cursor validation failures keep the exact original request for explicit retry',async()=>{
 const dom=await mount(saved,'Stop failed','c1');
 setReply(async()=>{throw Object.assign(Error('Invalid range'),{status:400,code:'VALIDATION_FAILED',fieldErrors:{from:'Check the date'}});});
 dom.get('history-next').click();
 await tick();
 assert.equal(dom.get('history-retry').textContent,'Retry session query');
 const original=calls[0].path;
 setReply(()=>page('Stop failed'));
 dom.get('history-retry').click();
 await tick();
 assert.equal(calls[0].path,original);
});

test('reset drops both optional filters and cursor',async()=>{
 const dom=await mount(saved,'Stop failed','c1');
 setReply(()=>page());
 dom.get('history-reset').click();
 await tick();
 for(const name of ['runState','transactionState','cursor'])assert.equal(requested().has(name),false);
 assert.equal(dom.get('history-transactionState').value,'');
});

test('unsupported saved value stays visible and cannot silently widen',async()=>{
 const dom=await mount();
 location.search='?transactionState=Active';
 setReply(async()=>{throw Error('Choose an exact observed transaction state.');});
 const next=new DOM().install(sessionHistoryScreen());
 bindSessionHistory();
 await tick();
 assert.equal(next.get('history-transactionState').value,'Active');
 assert.equal(requested().get('transactionState'),'Active');
 assert.equal(next.get('history-retry').hidden,false);
 assert.equal(dom.get('history-query').getAttribute('aria-busy'),'false');
});

test('detail requests omit list state while preserving the return link',async()=>{
 location.pathname=base+'/sessions/'+runA+'.1';
 location.search='?sessionReturn='+encodeURIComponent(base+'/sessions'+saved)+'&from='+encodeURIComponent(at);
 setReply(async()=>({id:runA+'.1'}));
 const html=await sessionDetailScreen(runA+'.1',false);
 assert.match(html,/transactionState=Stop(?:%20|\+)failed/);
 assert.equal(requested().has('transactionState'),false);
 assert.equal(requested().get('from'),at);
});

test('denial clears prior filtered rows and count',async()=>{
 const dom=await mount(saved,'Stop failed','c1');
 setReply(async()=>{throw Object.assign(Error('Access unavailable'),{status:403});});
 dom.get('history-next').click();
 await tick();
 assert.equal(dom.get('history-denominator').textContent,'');
 assert.equal(dom.get('history-results').textContent,'Session access is unavailable.');
});
