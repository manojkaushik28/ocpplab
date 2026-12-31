import {energyPanel, bindFleetEnergy} from './fleet_energy.js';
import {deploymentPanel, bindDeployment} from './fleet_deployment.js';
import {base,api} from './context.js';
import {escapeHtml as e,statusBadge as badge} from '../website/src/bridge.js';
import {fleetQuery,FLEET_REVISION,FLEET_SOURCES,FLEET_CONNECTIONS} from '../../packages/contracts/fleet_inventory.js';
import {safeConsoleReturn} from '../../packages/contracts/console_workflow.js';
import {formSubmission} from '../../packages/ui/form_submission.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
const fields=['source','q','connection','modelRevisionId','targetRevisionId','siteId','tag','sort','limit'];
const defaults:Record<string,string>={source:'Simulated',q:'',connection:'',modelRevisionId:'',targetRevisionId:'',siteId:'',tag:'',sort:'created-desc',limit:'25'};
const options=(values:Array<[string,string]>,selected:string)=>(values.some(([value])=>value===selected)?values:[...values,[selected,'Saved value: '+selected] as [string,string]]).map(([value,label])=>`<option value="${e(value)}"${value===selected?' selected':''}>${e(label)}</option>`).join('');
export function fleetScreen(viewer:boolean):string{
 const params=new URLSearchParams(location.search),values=Object.fromEntries(fields.map(name=>[name,params.get(name)??defaults[name]]));
 return (viewer ? '' : deploymentPanel() + energyPanel()) + `<div class="console-page-heading"><div><h1>Fleet inventory</h1><p>Query current station records and separate their source, connection and evidence.</p></div>${viewer?'':`<a class="button primary" href="${base}/stations/new">Create virtual station</a>`}</div><div class="alert warn console-alert">Local internal virtual stations only. Physical and proxy sources are not implemented.</div><section class="card console-panel fleet-inventory" aria-label="Fleet inventory query"><form id="fleet-query-form"><div class="fleet-query-grid"><div class="field"><label for="fleet-q">Station identity contains</label><input type="search" id="fleet-q" name="q" maxlength="64" value="${e(values.q)}"></div><div class="field"><label for="fleet-source">Source</label><select id="fleet-source" name="source">${options([['Simulated','Virtual / Simulated'],['All','All sources'],['Physical','Physical · Unavailable'],['Proxy','Proxy · Unavailable']],values.source)}</select></div><div class="field"><label for="fleet-connection">Observed connection</label><select id="fleet-connection" name="connection">${options([['','Any observation'],...['NeverConnected','Connected','Connecting','BootPending','BootRejected','Ready','Disconnected','Unknown'].map(value=>[value,value==='NeverConnected'?'Never connected':value] as [string,string])],values.connection)}</select></div><div class="field"><label for="fleet-sort">Order</label><select id="fleet-sort" name="sort">${options([['created-desc','Newest first'],['created-asc','Oldest first'],['identity-asc','Identity A–Z'],['identity-desc','Identity Z–A']],values.sort)}</select></div><div class="field"><label for="fleet-limit">Rows per page</label><select id="fleet-limit" name="limit">${options([['25','25'],['50','50'],['100','100'],['200','200']],values.limit)}</select></div></div><details><summary>Model, target, site and tag filters</summary><div class="fleet-query-grid">${[['modelRevisionId','Model revision ID',128],['targetRevisionId','Target revision ID',128],['siteId','Site ID, or unassigned',128],['tag','Tag',32]].map(([name,label,max])=>`<div class="field"><label for="fleet-${name}">${label}</label><input id="fleet-${name}" name="${name}" maxlength="${max}" value="${e(values[String(name)])}"></div>`).join('')}</div></details><div class="fleet-query-actions"><button class="button primary" type="submit">Apply inventory query</button><button class="button" type="button" id="fleet-reset">Reset filters</button><button class="button" type="button" id="fleet-retry" hidden>Retry current page</button></div><p class="hint">Edits apply only when you select Apply. Paging is unavailable while filters have unapplied changes.</p><p id="fleet-query-status" role="status" tabindex="-1">Preparing current inventory…</p></form><div id="fleet-source-status" aria-live="polite"></div><div id="fleet-results"><p role="status">Loading current inventory…</p></div><div class="fleet-query-actions"><button class="button" id="fleet-previous" type="button" disabled>Previous page</button><button class="button" id="fleet-next" type="button" disabled>Next page</button></div></section>`;
}
function checkInventory(value:any,params:URLSearchParams):void{
 const scope='/v1/workspaces/'+value?.scope?.workspaceId+'/environments/'+value?.scope?.environmentId;
 if(scope!==api)throw Object.assign(new Error('This inventory is outside the current workspace.'),{status:403});
 const query=fleetQuery(params);
 const expectedSources=query.source==='All'?FLEET_SOURCES:[query.source];
 if(value.revision!==FLEET_REVISION || !value.query || Object.keys(value.query).length!==fields.length ||
    fields.some(name=>value.query[name]!==query[name as keyof typeof query]) ||
    !Array.isArray(value.sources) || value.sources.length!==expectedSources.length ||
    !Array.isArray(value.items) || value.returnedCount!==value.items.length || value.items.length>query.limit ||
    (value.nextCursor!==null && (typeof value.nextCursor!=='string' || !value.nextCursor ||
      value.nextCursor.length>64 || value.items.length!==query.limit))){
  throw new Error('The inventory is incomplete or belongs to another query. Retry the current page.');
 }
 for(const name of expectedSources){
  const source=value.sources.find((item:any)=>item?.source===name);
  if(!source || !['Available','Unavailable','NotImplemented'].includes(source.status) ||
     (source.status==='Available' ?
      name!=='Simulated' || !Number.isSafeInteger(source.matchedCount) || source.matchedCount<value.items.length :
      source.matchedCount!==null)){
   throw new Error('The requested source availability could not be verified.');
  }
 }
 const virtual=value.sources.find((source:any)=>source.source==='Simulated');
 const complete=value.sources.every((source:any)=>source.status==='Available');
 const total=virtual?.matchedCount;
 if(value.completeness!==(complete?'Complete':'Partial') || value.matchedCount!==(complete?total:null) ||
    (virtual?.status!=='Available' && (value.items.length || value.nextCursor!==null)) ||
    (virtual?.status==='Available' && ((!query.cursor && value.nextCursor===null && total!==value.items.length) ||
     (value.nextCursor!==null && total<=value.items.length)))){
  throw new Error('The fleet totals or source availability are inconsistent. Retry the current page.');
 }
 const ids=new Set<string>();
 for(const row of value.items){
  if(typeof row?.id!=='string' || !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(row.id) ||
     row.id==='new' || ids.has(row.id) || row.source!=='Simulated' || row.archivedAt ||
     typeof row.identity!=='string' || !row.identity || !Array.isArray(row.tags) ||
     !row.tags.every((tag:any)=>typeof tag==='string') || !FLEET_CONNECTIONS.includes(row.connectionState) ||
     !['SavedDefinition','Unavailable'].includes(row.topology?.state) ||
     (query.q && !row.identity.toLowerCase().includes(query.q.toLowerCase())) ||
     (query.connection && row.connectionState!==query.connection) ||
     (query.modelRevisionId && row.modelRevisionId!==query.modelRevisionId) ||
     (query.targetRevisionId && row.targetRevisionId!==query.targetRevisionId) ||
     (query.tag && !row.tags.includes(query.tag)) ||
     (query.siteId && (query.siteId==='unassigned'?row.siteId!==null:row.siteId!==query.siteId))){
   throw new Error('A station does not match the current source and filters. Retry the current page.');
  }
  ids.add(row.id);
 }
}

function inventoryPath(params:URLSearchParams):string{
 const clean=new URLSearchParams();
 for(const name of fields){
  const value=params.get(name);
  if(value && value!==defaults[name])clean.set(name,value);
 }
 return base+'/stations'+(clean.size?'?'+clean.toString():'');
}
function stationLink(row:any,back:string):string{
 const href=base+'/stations/'+encodeURIComponent(row.id)+'?inventoryReturn='+encodeURIComponent(back);
 return safeConsoleReturn(href)===href?`<a href="${e(href)}">${e(row.identity)}</a>`:e(row.identity);
}
function resultsMarkup(value:any):string{
 if(!value.items.length)return `<div class="empty-state"><h2 style="font-size:18px">${value.completeness==='Partial'?'Selected source observations unavailable':'No matching virtual stations'}</h2><p>${value.completeness==='Partial'?'Read source availability above. An unavailable source is not a complete empty fleet.':'Change the query or create an authorized virtual configuration.'}</p></div>`;
 const back=inventoryPath(new URLSearchParams(value.query));
 return `<div class="table-scroll" role="region" tabindex="0" aria-label="Current fleet inventory · Scrollable table"><table><caption class="sr-only">Current fleet inventory</caption><thead><tr><th>Station / source</th><th>Model / target / topology</th><th>Site / tags</th><th>Connection / last seen</th><th>Fault observation</th></tr></thead><tbody>${value.items.map((row:any)=>`<tr><td>${stationLink(row,back)}<small>${e(row.source)} · ${e(row.id)}</small></td><td>${e(row.protocol || 'Protocol unavailable')}<small>${e(row.modelName || 'Model definition unavailable')} · ${e(row.modelRevisionId)}</small><small>${e(row.targetName || 'Target definition unavailable')} · ${e(row.targetRevisionId)}</small><small>${row.topology.state==='SavedDefinition'?'Saved EVSE 1 / connector 1':'Topology unavailable'}</small></td><td>${e(row.siteName || (row.siteId?'Site name unavailable':'Unassigned'))}<small>${row.tags.length?row.tags.map(e).join(' · '):'No tags'}</small></td><td>${badge(row.connectionState==='NeverConnected'?'Never connected':row.connectionState)}<small>${row.lastSeenAt?e(row.lastSeenAt):'No boot/heartbeat observed'}</small></td><td>${badge('Unknown','warn')}<small>No observed fault count available</small></td></tr>`).join('')}</tbody></table></div>`;
}
export function bindFleet(request:Request,principal:string):void{
 bindDeployment(request);
 bindFleetEnergy(request,principal);
 const form=document.getElementById('fleet-query-form') as HTMLFormElement|null;if(!form)return;
 const apply=form.querySelector<HTMLButtonElement>('button[type=submit]')!,status=document.getElementById('fleet-query-status')!,results=document.getElementById('fleet-results')!,sources=document.getElementById('fleet-source-status')!,previous=document.getElementById('fleet-previous') as HTMLButtonElement,next=document.getElementById('fleet-next') as HTMLButtonElement,retry=document.getElementById('fleet-retry') as HTMLButtonElement;
 const pending=formSubmission(form,apply);
 const mountedRole=document.getElementById('current-role')?.textContent;
 let accessLost=false;
 const verifyAccess=async()=>{
  const [session,environment]=await Promise.all([request('/api/auth/session'),request(api)]);
  const scope='/v1/workspaces/'+environment?.workspaceId+'/environments/'+environment?.environmentId;
  if(!principal || session?.identity!==principal || scope!==api || !mountedRole ||
     environment?.role!==mountedRole || environment.supportsFleetInventory!==true){
   throw Object.assign(new Error('The current account, workspace or role changed. Reopen Fleet inventory for the current account.'),{status:403});
  }
 };
 let generation=0,page=0,history:Array<string|null>=[null],nextCursor:string|null=null,last:any=null,applied=new URLSearchParams(),summary='',busy=false;
 let failed:{query:URLSearchParams;cursor:string|null;page:number;updateURL:boolean}|null=null;
 const control=(name:string)=>form.elements.namedItem(name) as HTMLInputElement|HTMLSelectElement;
 const read=()=>{const params=new URLSearchParams();for(const name of fields)params.set(name,control(name).value);return params;};
 const fill=(params:URLSearchParams)=>{for(const name of fields){const input=control(name),value=params.get(name)??defaults[name];if(input instanceof HTMLSelectElement && !Array.from(input.options).some(option=>option.value===value))input.add(new Option('Saved value: '+value,value));input.value=value;}};
 const dirty=()=>last && fields.some(name=>control(name).value!==String(last.query[name]));
 const paging=()=>{previous.disabled=busy || !!failed || !!dirty() || page===0;next.disabled=busy || !!failed || !!dirty() || !nextCursor;};
 const historyURL=(params:URLSearchParams,push:boolean)=>{const path=inventoryPath(params);if(push && path!==location.pathname+location.search)window.history.pushState(null,'',path);else window.history.replaceState(null,'',path);};
 const suspendLinks=()=>{
  for(const link of results.querySelectorAll('a')){
   link.removeAttribute('href');
   link.setAttribute('aria-disabled','true');
   link.setAttribute('tabindex','-1');
  }
 };
 const load=async(params:URLSearchParams,cursor:string|null,targetPage:number,updateURL=false,focus=false)=>{
  const own=++generation,args=new URLSearchParams(params);if(cursor)args.set('cursor',cursor);if(!busy)pending.begin();busy=true;paging();status.textContent='Loading current inventory…';
  if(last){suspendLinks();results.setAttribute('data-stale','true');sources.setAttribute('data-stale','true');status.textContent='Refreshing inventory. Previous rows and source summaries remain stale until this query succeeds.';}
  try{
   if(accessLost){
    await verifyAccess();
    if(own!==generation || !form.isConnected)return;
   }
   const value=await request(api+'/inventory/stations?'+args.toString());if(own!==generation || !form.isConnected)return;
   checkInventory(value,params);
   accessLost=false;
   last=value;
   applied=new URLSearchParams();
   for(const name of fields)applied.set(name,String(value.query[name]));page=targetPage;nextCursor=value.nextCursor;failed=null;retry.hidden=true;
   if(updateURL)history=[null];if(updateURL || targetPage===0){fill(applied);historyURL(applied,updateURL);}
   results.removeAttribute('data-stale');sources.removeAttribute('data-stale');
   sources.innerHTML=`<h2 style="font-size:18px">Source availability · ${e(value.completeness)}</h2>${value.sources.map((source:any)=>`<div class="alert ${source.status==='Available'?'':'warn'}"><strong>${e(source.source)} · ${e(source.status)}</strong><p>${e(source.meaning)}${source.matchedCount===null?' Count unknown.':' '+e(source.matchedCount)+' matching record(s) in this source.'}</p></div>`).join('')}<p class="hint">Observed ${e(value.evaluatedAt)}. ${e(value.pagingMeaning)}</p>`;
   results.innerHTML=resultsMarkup(value);summary=`Page ${page+1} · ${value.returnedCount} returned row(s). ${value.matchedCount===null?'Complete fleet total unavailable.':value.matchedCount+' matching virtual record(s).'}${value.completeness==='Partial'?' Some requested sources are unavailable.':''}`;status.textContent=summary;if(focus)status.focus();
  }catch(error){
   if(own!==generation || !form.isConnected)return;
   const failure=error as {status?:number;code?:string;fieldErrors?:Record<string,string>};
   const rejectedCursor=!!cursor && failure?.status===400 && failure.code==='VALIDATION_FAILED' && !!failure.fieldErrors?.cursor;
   const denied=[401,403,404,410].includes(Number(failure?.status));
   if(denied){
    accessLost=true;
    last=null;nextCursor=null;history=[null];page=0;
    results.textContent='';
    sources.textContent='';
    results.removeAttribute('data-stale');
    sources.removeAttribute('data-stale');
   }
   const restart=accessLost || rejectedCursor;
   failed={query:new URLSearchParams(params),cursor:restart?null:cursor,page:restart?0:targetPage,updateURL};
   retry.textContent=accessLost?'Check access and restart':restart?'Restart from first page':'Retry current page';
   retry.hidden=false;
   const feedback=Object.entries((error as any)?.fieldErrors || {}).slice(0,12).map(([field,message])=>field+': '+String(message).slice(0,200)).join(' · ');
   status.textContent=(error instanceof Error?error.message:'Inventory unavailable.')+(feedback?' '+feedback:'')+
    (last?' Previous rows and source summaries are stale and do not describe the failed query.':' No inventory observation is available.')+
    (rejectedCursor?' Restart from the first page with the same filters.':'');
   status.focus();
  }finally{if(own===generation){pending.finish();busy=false;if(form.isConnected)paging();}}
 };
 form.addEventListener('submit',event=>{event.preventDefault();void load(read(),null,0,true,true);});
 document.getElementById('fleet-reset')!.addEventListener('click',()=>{fill(new URLSearchParams());void load(read(),null,0,true,true);});
 retry.addEventListener('click',()=>{if(failed)void load(failed.query,failed.cursor,failed.page,failed.updateURL,true);});
 next.addEventListener('click',()=>{if(nextCursor && !busy && !dirty() && !failed){history[page+1]=nextCursor;void load(applied,nextCursor,page+1,false,true);}});
 previous.addEventListener('click',()=>{if(page>0 && !busy && !dirty() && !failed)void load(applied,history[page-1],page-1,false,true);});
 const edited=()=>{
  if(busy || !last || failed)return;
  if(dirty()){
   suspendLinks();
   status.textContent='Unapplied filter changes. Displayed rows belong to the previous successful query. Apply the filters before opening a station.';
  }else{
   results.innerHTML=resultsMarkup(last);
   status.textContent=summary;
  }
  paging();
 };form.addEventListener('input',edited);form.addEventListener('change',edited);
 window.addEventListener('popstate',()=>{if(form.isConnected){const params=new URLSearchParams(location.search);fill(params);history=[null];void load(params,null,0,false,true);}});
 const initial=new URLSearchParams(location.search);fill(initial);void load(initial,null,0);
}
