import {base,api} from './context.js';
import {onCurrentAuthUnavailable} from './auth.js';
import {escapeHtml as e,statusBadge as badge} from '../website/src/bridge.js';
import {validationLabel} from './evidence_view.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
type View={
 params:URLSearchParams;
 page:any;
 events:string;
 live:boolean;
 error:string;
 timer?:ReturnType<typeof setTimeout>;
 operation?:AbortController;
 release?:()=>void;
 failures:number;
 pending:boolean;
 observed:string;
 retry:boolean;
 unavailable:boolean;
};
let current:View|undefined;
const filters=(params:URLSearchParams)=>{const copy=new URLSearchParams(params);copy.delete('mode');return copy;};
const href=(params:URLSearchParams)=>`${base}/traces?${e(params.toString())}`;
const denied=(error:any)=>['ACCESS_DENIED','NOT_FOUND','MEMBERSHIP_REVOKED','WORKSPACE_NOT_FOUND','ENVIRONMENT_NOT_FOUND','UNAUTHORIZED','AUTH_REQUIRED'].includes(error?.code) || [401,403,404].includes(error?.status);
const path=(params:URLSearchParams)=>api+'/traces?'+filters(params).toString();
const feed=(v:View,query:string)=>{const p=new URLSearchParams(query),run=v.params.get('runId');if(run)p.set('runId',run);return api+'/events?'+p.toString();};
function remember(v:View){
 if(!v.page?.pageCursor)return;
 v.params.set('cursor',v.page.pageCursor);
 v.params.set('mode',v.live?'live':'paused');
 try{history.replaceState(null,'',base+'/traces?'+v.params.toString());}
 catch{v.error='The address could not be updated. Use the frame and page links to keep this observation.';}
}
function resetParams(v:View){const p=new URLSearchParams(v.params);p.delete('cursor');p.set('mode','paused');return p;}
function table(v:View):string{
 const page=v.page;
 if(!page)return '<div class="empty-state"><h3>Loading retained evidence</h3><p>Keep these filters and stop the read if it takes too long.</p></div>';
 const meta=page.querySnapshot;
 const back=new URLSearchParams(v.params);back.set('mode','paused');
 const link=(f:any,sequence:string)=>`${base}/runs/${encodeURIComponent(f.runId)}?trace=${encodeURIComponent('?'+back.toString())}#frame-${encodeURIComponent(sequence)}`;
 const pageLink=(cursor:string,label:string)=>{const p=new URLSearchParams(back);p.set('cursor',cursor);return `<a class="button" href="${href(p)}">${label}</a>`;};
 return `<p class="muted">${e(page.retentionNote)} Payloads are redacted. Capture times and source times are separate. Latency requires one original correlated request; an error response is not a successful acknowledgment.</p>`+
  (meta?`<p class="muted">Search observed ${e(meta.createdAt)} · Expires ${e(meta.expiresAt)} · ${e(meta.selectedCount)} selected · Position ${e(meta.pageOffset)}.</p>${meta.truncated?'<div class="alert warn">Only the newest 4,096 matching identities were selected. Narrow the filters to investigate older evidence.</div>':''}${meta.gap?`<div class="alert warn" role="status">Evidence gap: ${e(meta.missingOnPage)} saved entries on this page are no longer retained. Remaining pages keep their original membership. <a href="${href(resetParams(v))}">Start a new search with these filters</a>.</div>`:''}`:'')+
 `<section class="card console-panel"><div class="panel-heading"><h2>Captured frames</h2></div>${!page.items.length?`<div class="empty-state"><h3>${meta?.gap?'No retained entries on this saved page':'No matching retained evidence'}</h3><p>${meta?.selectedCount?'The saved identity set is preserved; later commits require a new search.':'Adjust the filters or execute a test run. Expired frames are excluded.'}</p></div>`:`<div class="table-scroll" tabindex="0" role="region" aria-label="Filtered captured protocol evidence · Scrollable table"><table><caption class="sr-only">Filtered captured protocol evidence</caption><thead><tr><th>Captured at</th><th>Action / message</th><th>Direction</th><th>Schema</th><th>Response latency</th><th>Evidence</th></tr></thead><tbody>${page.items.map((f:any)=>`<tr><td>${e(f.capturedAt)}${f.sourceTimestamp?`<small>Source: ${e(f.sourceTimestamp)}</small>`:''}</td><td>${e(f.action)}<small class="mono">${e(f.messageId)}</small><small>Epoch ${e(f.epoch)}</small><small>Capture ${e(f.captureOrdinal || 'order not recorded')}</small></td><td>${f.direction==='out'?'Station → CSMS':'CSMS → Station'}</td><td>${badge(validationLabel(f),f.schemaValid?'good':'bad')}</td><td>${f.latencyMs==null?'Not available':`${Number(f.latencyMs).toFixed(1)} ms`}<small>${e(f.correlationState || 'Unverified correlation')}</small>${f.wire?.[0]===4?'<small>Error exchange</small>':''}</td><td><a href="${link(f,String(f.sequence))}">Frame ${e(f.sequence)}</a>${f.requestSequence?`<small><a href="${link(f,String(f.requestSequence))}">Related request ${e(f.requestSequence)}</a></small>`:''}</td></tr>`).join('')}</tbody></table></div>`}</section>`+
 `<nav class="actions" aria-label="Trace result pages" style="margin-top:20px">${page.previousCursor?pageLink(page.firstCursor,'First page')+pageLink(page.previousCursor,'Previous page'):''}${page.nextCursor?pageLink(page.nextCursor,'Next page'):''}</nav>`;
}
function controls(v:View):string{
 return `<div class="actions">
  <button class="button" id="trace-toggle" aria-pressed="${v.live}">${v.live?'Pause updates':'Resume live'}</button>
  <button class="button" id="trace-latest">Refresh latest</button>
  <button class="button" id="trace-retry" hidden>Retry same page</button>
  <button class="button" id="trace-interrupt" hidden>Stop read</button>
 </div>
 <p role="status" aria-live="polite" id="trace-update-status">Loading retained evidence with the selected filters.</p>`;
}
export function disposeTraceScreen(){
 const v=current;
 if(!v)return;
 current=undefined;
 clearTimeout(v.timer);
 v.operation?.abort();
 v.release?.();
}
export async function snapshotTraceScreen(_request:Request):Promise<string>{
 disposeTraceScreen();
 const params=new URLSearchParams(location.search);
 const v:View={params,page:null,events:'',live:params.get('mode')==='live' && !params.has('cursor'),
  error:'',failures:0,pending:false,observed:'',retry:false,unavailable:false};
 current=v;
 const input=(key:string,title:string,hint='')=>`<div class="field"><label for="trace-${key}">${title}</label><input id="trace-${key}" name="${key}" value="${e(params.get(key)||'')}" placeholder="${e(hint)}"></div>`;
 const select=(key:string,title:string,options:[string,string][])=>`<div class="field"><label for="trace-${key}">${title}</label><select id="trace-${key}" name="${key}">${options.map(([value,label])=>`<option value="${value}" ${params.get(key)===value?'selected':''}>${label}</option>`).join('')}</select></div>`;
 return `<section id="trace-investigation"><div class="console-page-heading"><div><h1>Protocol traces</h1><p>Investigate original retained evidence. Pause a search, inspect its frames and return to the same observation.</p></div></div><form class="card form-card trace-search" method="get" action="${base}/traces"><input type="hidden" name="mode" value="paused"><div class="grid2">${input('action','Action','e.g. MeterValues')}${input('runId','Run identifier')}${input('stationId','Station identifier')}</div><details class="trace-advanced"><summary>Other filters · Message, connection, time, schema and page size</summary><div class="grid2">${input('messageId','Message identifier')}${input('epoch','Connection epoch')}${select('direction','Direction',[['','Both directions'],['out','Station → CSMS'],['in','CSMS → Station']])}${input('from','Captured from (UTC)','2026-12-23T00:00:00Z')}${input('to','Captured through (UTC)','2026-12-23T23:59:59Z')}${select('schemaValid','Schema verdict',[['','All verdicts'],['true','Valid'],['false','Invalid']])}${select('limit','Frames per page',[['50','50'],['25','25'],['100','100'],['200','200'],...(!['','25','50','100','200'].includes(params.get('limit')||'')?[[params.get('limit')!,params.get('limit')!] as [string,string]]:[])])}</div></details><div class="actions"><button class="button primary" type="submit">Search evidence</button><a class="button" href="${base}/traces">Clear filters</a></div></form><div id="trace-controls" style="margin:20px 0">${controls(v)}</div><div id="trace-results">${table(v)}</div><p><a href="${href(resetParams(v))}" id="trace-reset">Start a new search with the same filters</a></p></section>`;
}
export function bindTraceScreen(request:Request){
 const root=document.querySelector<HTMLElement>('#trace-investigation');
 if(!current || !root || current.release)return;
 const v:View=current;
 const route=location.pathname;
 const active=()=>current===v && root.isConnected && location.pathname===route;
 const results=root.querySelector<HTMLElement>('#trace-results')!;
 const status=root.querySelector<HTMLElement>('#trace-update-status')!;
 const toggle=root.querySelector<HTMLButtonElement>('#trace-toggle')!;
 const latest=root.querySelector<HTMLButtonElement>('#trace-latest')!;
 const retry=root.querySelector<HTMLButtonElement>('#trace-retry')!;
 const interrupt=root.querySelector<HTMLButtonElement>('#trace-interrupt')!;
 const lifetime=new AbortController();
 const listen={signal:lifetime.signal};

 function announce(){
  if(!active())return;
  const busy=!!v.operation;
  toggle.textContent=v.live?'Pause updates':'Resume live';
  toggle.setAttribute('aria-pressed',String(v.live));
  toggle.setAttribute('aria-disabled',String(v.unavailable || (busy && !v.live)));
  latest.textContent=v.pending?'Show new evidence':'Refresh latest';
  latest.setAttribute('aria-disabled',String(busy));
  if(v.retry)retry.hidden=false;
  if((!v.retry && document.activeElement===retry) || (!busy && document.activeElement===interrupt)){
   (v.retry?retry:latest).focus();
  }
  retry.hidden=!v.retry;
  retry.textContent=v.params.has('cursor')?'Retry same page':'Retry search';
  retry.setAttribute('aria-disabled',String(busy));
  interrupt.hidden=!busy;
  results.setAttribute('aria-busy',String(busy));
  const text=busy?'Reading retained evidence. Stop the read to retry with these filters.'
   :v.error || (v.pending?'New recorded evidence is available. Show new evidence when you are ready; the inspected table is preserved.'
   :v.live?'Live updates · Polling recorded workspace events.':'Paused · This saved observation is fixed.');
  status.textContent=text+(v.observed?' Last checked '+v.observed+'.':'')+' UI update state does not describe charger health.';
 }

 function pause(){
  clearTimeout(v.timer);
  v.live=false;
  v.events='';
  v.params.set('mode','paused');
  remember(v);
 }
 function unavailable(){
  pause();
  v.unavailable=true;
  v.retry=false;
  v.pending=false;
  v.page=null;
  v.observed='';
  v.error='Trace access is unavailable. Protected evidence has been removed. Refresh latest after access is restored.';
  results.innerHTML='<div class="alert bad" role="alert">Trace access is unavailable. <a href="/platform">Choose a permitted workspace</a>.</div>';
 }
 function fail(error:any){
  if(denied(error)){unavailable();return;}
  pause();
  if(['TRACE_CURSOR_UNAVAILABLE','INVALID_CURSOR'].includes(error?.code)){
   v.page=null;
   v.pending=false;
   v.observed='';
   v.unavailable=true;
   v.retry=false;
   v.error='This saved page is unavailable or expired. Start a new search with the same filters.';
   results.innerHTML='<div class="alert warn" role="alert">The saved observation cannot be restored.</div>';
   return;
  }
  v.retry=!v.unavailable;
  v.error=v.unavailable?'The read failed. Refresh latest after access is restored.':v.page?'The read failed. The previous observation remains visible. Retry the same page or refresh latest.'
   :'The search could not be read. Retry with these filters.';
  if(!v.page)results.innerHTML='<div class="empty-state"><h3>Search unavailable</h3></div>';
 }
 function stop(){
  if(!active())return;
  const interrupted=!!v.operation;
  v.operation?.abort();
  v.operation=undefined;
  pause();
  if(interrupted && !v.unavailable){
   v.retry=true;
   v.error='Read stopped. Retry with these filters or refresh latest.';
   if(!v.page)results.innerHTML='<div class="empty-state"><h3>Read stopped</h3></div>';
  }
  announce();
 }
 const inspecting=()=>v.pending || results.contains(document.activeElement) || !!document.getSelection()?.toString();
 const valid=(operation:AbortController)=>active() && v.operation===operation && !operation.signal.aborted;

 async function readPage(params:URLSearchParams,operation:AbortController,background=false){
  const page=await request(path(params),{signal:operation.signal});
  if(!valid(operation))return;
  const runId=params.get('runId');
  if(!Array.isArray(page?.items) || page.items.some((frame:any)=>!frame?.runId || (runId && frame.runId!==runId))
   || typeof page.pageCursor!=='string' || !page.pageCursor || page.querySnapshot?.revision!=='local-trace-query@1'
   || (params.has('cursor') && page.pageCursor!==params.get('cursor')))throw Error('Invalid trace page');
  if(background && inspecting()){v.pending=true;return;}
  v.page=page;
  v.params=params;
  v.observed=new Date().toISOString();
  v.pending=false;
  v.retry=false;
  v.unavailable=false;
  v.error='';
  if(page.querySnapshot.gap)pause();
  else remember(v);
  results.innerHTML=table(v);
 }
 async function checkpoint(operation:AbortController){
  const batch=await request(feed(v,'after=now&limit=200'),{signal:operation.signal});
  if(!valid(operation))return;
  if(typeof batch?.nextCursor!=='string' || !batch.nextCursor)throw Error('Missing event checkpoint');
  v.events=batch.nextCursor;
 }
 async function poll(operation:AbortController){
  const batch=await request(feed(v,'limit=200&cursor='+encodeURIComponent(v.events)),{signal:operation.signal});
  if(!valid(operation))return;
  if(typeof batch?.nextCursor!=='string' || !batch.nextCursor || !Array.isArray(batch.items))throw Error('Invalid event batch');
  if(batch.gap){
   pause();
   v.error='Event history has a gap. Refresh latest with these filters to establish a new observation.';
   return;
  }
  if(batch.items.length){
   if(inspecting())v.pending=true;
   else{
    try{await readPage(resetParams(v),operation,true);}
    catch(error){
     if(valid(operation)){
      fail(error);
      if(!v.unavailable)v.pending=true;
     }
     return;
    }
   }
  }
  if(!valid(operation) || !v.live)return;
  v.events=batch.nextCursor;
  v.observed=new Date().toISOString();
  v.failures=0;
  v.error='';
 }
 async function run(kind:'initial'|'retry'|'latest'|'resume'|'poll'){
  if(!active() || v.operation)return;
  clearTimeout(v.timer);
  const operation=new AbortController();
  v.operation=operation;
  if(kind==='resume')v.live=true;
  announce();
  try{
   if(kind==='poll')await poll(operation);
   else{
    const fresh=kind==='latest'||kind==='resume';
    const params=fresh?resetParams(v):new URLSearchParams(v.params);
    if(v.live)await checkpoint(operation);
    if(!valid(operation))return;
    await readPage(params,operation);
    if(valid(operation))v.failures=0;
   }
  }catch(error:any){
   if(!valid(operation))return;
   if(kind==='poll' && !denied(error)){
    v.failures++;
    if(v.failures>=3 || ['INVALID_CURSOR','EVENT_CURSOR_REQUIRED'].includes(error?.code)){
     pause();
     v.error='Automatic updates stopped. Refresh latest with these filters to reconnect.';
    }else v.error='Updates are unavailable. The saved observation remains visible while the event read retries.';
   }else fail(error);
  }finally{
   if(valid(operation)){
    v.operation=undefined;
    announce();
    if(v.live)v.timer=setTimeout(()=>void run('poll'),Math.min(8000,2000*2**v.failures));
   }
  }
 }

 toggle.addEventListener('click',()=>{
  if(v.live)stop();
  else if(!v.unavailable)void run('resume');
 },listen);
 latest.addEventListener('click',()=>void run('latest'),listen);
 retry.addEventListener('click',()=>{if(v.retry)void run('retry');},listen);
 interrupt.addEventListener('click',stop,listen);
 const unsubscribe=onCurrentAuthUnavailable(()=>{
  if(!active())return;
  stop();
  unavailable();
  announce();
 });
 v.release=()=>{lifetime.abort();unsubscribe();};
 window.addEventListener('pagehide',()=>{
  if(current!==v)return;
  disposeTraceScreen();
  root.innerHTML='<p>Trace investigation closed. <a href="'+href(v.params)+'">Reopen this search</a>.</p>';
 },{...listen,once:true});
 void run('initial');
}
