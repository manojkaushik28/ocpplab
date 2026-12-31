import {authRequest as request} from './auth.js';
import {api,base} from './context.js';
import {escapeHtml as e} from '../website/src/bridge.js';
import {siteScreen as legacySiteScreen} from './catalog.js';
import {siteClusters} from '../../packages/ui/site_map.js';
const inScope=(scope:any)=>'/v1/workspaces/'+scope?.workspaceId+'/environments/'+scope?.environmentId===api;
const validRevision=(value:unknown)=>Number.isSafeInteger(value) && Number(value)>0;
const validId=(value:unknown)=>typeof value==='string' && /^[A-Za-z0-9-]{1,64}$/.test(value);
function checkSite(site:any,id:string):void{
 if(!inScope(site?.scope) || !validId(id) || site.id!==id || site.source!=='Simulated' ||
    !validRevision(site.revision) || typeof site.name!=='string' || !Number.isSafeInteger(site.stationCount) ||
    site.stationCount<0 || (site.archivedAt!==null && typeof site.archivedAt!=='string')){
  throw new Error('The exact current virtual site is unavailable. Refresh the site list and select it again.');
 }
}
function checkChoices(page:any,params:URLSearchParams):void{
 const source=Array.isArray(page?.sources) && page.sources.length===1?page.sources[0]:null;
 const siteId=params.get('siteId')??'',q=(params.get('q')??'').trim();
 if(page?.revision!=='local-fleet-inventory@1' || !inScope(page.scope) || page.completeness!=='Complete' ||
    source?.source!=='Simulated' || source.status!=='Available' || source.matchedCount!==page.matchedCount ||
    page.query?.source!=='Simulated' || page.query.q!==q || page.query.siteId!==siteId || page.query.limit!==100 ||
    page.query.sort!=='created-desc' || ['connection','modelRevisionId','targetRevisionId','tag'].some(key=>page.query[key]) ||
    !Array.isArray(page.items) || page.returnedCount!==page.items.length || page.items.length>100 ||
    !Number.isSafeInteger(page.matchedCount) || page.matchedCount<page.items.length ||
    (page.nextCursor===null ? page.matchedCount!==page.items.length :
     typeof page.nextCursor!=='string' || !page.nextCursor || page.matchedCount<=page.items.length || page.items.length!==100) ||
    page.items.some((row:any)=>!validId(row?.id) || row.source!=='Simulated' || row.archivedAt!==null ||
     !validRevision(row.revision) || typeof row.identity!=='string' ||
     (row.siteId!==null && !validId(row.siteId)) || (siteId && row.siteId!==(siteId==='unassigned'?null:siteId))) ||
    new Set(page.items.map((row:any)=>row.id)).size!==page.items.length){
  throw new Error('Station choices are incomplete or outside the selected site query. Retry the current choices.');
 }
}
const filterNames=['source','q','countryCode','operatorLabel','hasCoordinates','favoritesOnly','connection','includeArchived','sort','limit'];
const defaults:Record<string,string>={source:'Simulated',q:'',countryCode:'',operatorLabel:'',hasCoordinates:'',favoritesOnly:'false',connection:'',includeArchived:'false',sort:'created-asc',limit:'50'};
const select=(name:string,label:string,values:Array<[string,string]>)=>`<div class="field"><label for="sites-${name}">${label}</label><select id="sites-${name}" name="${name}">${values.map(([value,text])=>`<option value="${e(value)}"${value===defaults[name]?' selected':''}>${e(text)}</option>`).join('')}</select></div>`;
export async function siteManagementScreen(viewer:boolean):Promise<string>{
 const initial=await request(api+'/sites');if(initial.revision!=='local-virtual-sites@1')return legacySiteScreen(viewer);
 return `<div class="console-page-heading"><div><h1>Sites and locations</h1><p>Private virtual sites, supplied locations and explicit configuration assignments.</p></div>${viewer?'':'<button class="button primary" type="button" id="site-new">Create virtual site</button>'}</div><section class="card site-management" id="site-management" data-initial="${e(JSON.stringify(initial))}"><div id="site-access" hidden><p id="site-access-status" role="status" tabindex="-1"></p><button class="button" type="button" id="site-recheck-access">Check current access</button></div><form id="site-query-form"><div class="site-query-grid"><div class="field"><label for="sites-q">Site name contains</label><input id="sites-q" name="q" maxlength="120" type="search"></div>${select('source','Source',[['Simulated','Private virtual sites'],['All','All sources'],['Managed','Managed · Unavailable']])}${select('hasCoordinates','Supplied coordinates',[['','Any'],['true','With coordinates'],['false','Without coordinates']])}${select('favoritesOnly','Personal favorites',[['false','All sites'],['true','My favorites']])}${select('includeArchived','Lifecycle',[['false','Active sites'],['true','Include archived sites']])}${select('sort','Order',[['created-asc','Oldest first'],['created-desc','Newest first'],['name-asc','Name A–Z'],['name-desc','Name Z–A']])}${select('limit','Rows per page',[['25','25'],['50','50'],['100','100'],['200','200']])}</div><details><summary>Supplied grouping and station observations</summary><div class="site-query-grid"><div class="field"><label for="sites-countryCode">Country code, or unknown</label><input id="sites-countryCode" name="countryCode" maxlength="12"></div><div class="field"><label for="sites-operatorLabel">Private operator label contains</label><input id="sites-operatorLabel" name="operatorLabel" maxlength="120"></div>${select('connection','Has a station observation',[['','Any / no assignments'],...['NeverConnected','Connected','Connecting','BootPending','BootRejected','Ready','Disconnected','Unknown'].map(value=>[value,value] as [string,string])])}</div></details><div class="site-actions"><button class="button primary" type="submit">Apply site query</button><button class="button" type="button" id="site-query-reset">Reset filters</button><button class="button" type="button" id="site-query-retry" hidden>Retry site query</button></div><p id="site-query-status" role="status" tabindex="-1"></p></form><div id="site-source-status"></div><div id="site-map"></div><div id="site-cluster-detail" aria-live="polite"></div><div id="site-list"></div><div class="site-actions"><button class="button" type="button" id="site-page-previous" disabled>Previous sites</button><button class="button" type="button" id="site-page-next" disabled>Next sites</button></div>
 <section id="site-editor" hidden aria-labelledby="site-editor-title"><h2 id="site-editor-title">Site configuration</h2><form id="site-editor-form"><div class="site-query-grid"><div class="field"><label for="site-edit-name">Site name</label><input id="site-edit-name" required maxlength="120"></div><div class="field"><label for="site-edit-latitude">Latitude (optional)</label><input id="site-edit-latitude" type="number" min="-90" max="90" step="any"></div><div class="field"><label for="site-edit-longitude">Longitude (optional)</label><input id="site-edit-longitude" type="number" min="-180" max="180" step="any"></div><div class="field"><label for="site-edit-country">Supplied country code (optional)</label><input id="site-edit-country" maxlength="2" pattern="[A-Za-z]{2}"></div><div class="field"><label for="site-edit-operator">Private operator label (optional)</label><input id="site-edit-operator" maxlength="120"></div></div><p class="hint">Supply both coordinates or leave both blank. Country and operator labels are private grouping metadata; the grid does not geocode them or verify a business party.</p><label><input type="checkbox" id="site-edit-archived"> Archived site</label><p id="site-edit-revision" class="hint"></p><div class="site-actions"><button class="button primary" type="submit" id="site-edit-save">Save site configuration</button><button class="button" type="button" id="site-edit-reload">Load current values (discard edits)</button><button class="button" type="button" id="site-edit-close">Close site editor</button></div><p id="site-edit-status" role="status" tabindex="-1"></p></form></section>
 <section id="site-assignment" hidden aria-labelledby="site-assignment-title"><h2 id="site-assignment-title">Explicit station assignment</h2><p id="site-assignment-target"></p><form id="site-assignment-query"><div class="site-query-grid"><div class="field"><label for="site-assignment-mode">Assignment action</label><select id="site-assignment-mode"><option value="assign">Assign selected configurations here</option><option value="unassign">Unassign selected configurations</option></select></div><div class="field"><label for="site-assignment-scope">Load configurations</label><select id="site-assignment-scope"><option value="unassigned">Currently unassigned</option><option value="here">Assigned to this site</option><option value="all">All virtual configurations</option></select></div><div class="field"><label for="site-assignment-search">Station identity contains</label><input id="site-assignment-search" maxlength="64" type="search"></div></div><button class="button" type="submit">Load station choices</button></form><p class="hint">Loading choices clears the selection. Up to 100 explicit current records are offered; narrow the search when more matches exist.</p><div id="site-assignment-choices"></div><form id="site-assignment-form"><p id="site-assignment-selection" role="status">No station selected.</p><div class="site-actions"><button class="button primary" type="submit" id="site-assignment-apply" disabled>Apply explicit assignment</button><button class="button" type="button" id="site-assignment-close">Close assignment</button></div><p id="site-assignment-status" role="status" tabindex="-1"></p></form></section></section>`;
}
function mapMarkup(page:any):string{
 const clusters=siteClusters(page.items);if(!clusters.length)return '<div class="empty-state"><h2 style="font-size:18px">No supplied coordinates on this page</h2><p>All matching sites remain available in the list. Location is optional.</p></div>';
 return `<h2>Current-page coordinate grid</h2><svg viewBox="0 0 720 320" role="img" aria-label="Supplied virtual-site coordinates; use the cluster index or site list for navigation"><path d="M0 160H720M360 0V320" stroke="var(--border)"/>${clusters.map((cluster,index)=>`<g data-site-cluster="${e(cluster.key)}"><circle cx="${cluster.x}" cy="${cluster.y}" r="${cluster.sites.length>1?12:8}" fill="var(--accent)"><title>Grid cluster ${index+1}: ${cluster.sites.length} site(s)</title></circle><text x="${cluster.x}" y="${cluster.y+4}" font-size="10" text-anchor="middle" fill="var(--bg)" pointer-events="none">${cluster.sites.length}</text></g>`).join('')}</svg><p class="hint">Original offline grid · Current page only · Visual clusters do not measure geographic distance. Supplied locations stay in this installation; no map tiles or geocoder are contacted.</p><details><summary>Keyboard cluster index (${clusters.length})</summary><div class="site-actions">${clusters.map((cluster,index)=>`<button class="button small" type="button" data-site-cluster="${e(cluster.key)}">Cluster ${index+1} · ${cluster.sites.length} site(s)</button>`).join('')}</div></details>`;
}
function listMarkup(page:any,viewer:boolean):string{
 if(!page.items.length)return `<div class="empty-state"><h2 style="font-size:18px">${page.completeness==='Partial'?'Selected site source unavailable':'No matching sites'}</h2><p>${page.completeness==='Partial'?'Read source availability above. An omitted source is not a complete empty inventory.':'Change the query or create a private virtual site.'}</p></div>`;
 return `<div class="table-scroll" role="region" tabindex="0" aria-label="Current virtual sites · Scrollable table"><table><caption class="sr-only">Current virtual sites</caption><thead><tr><th>Site / source</th><th>Supplied grouping / location</th><th>Assignments / observations</th><th>Actions</th></tr></thead><tbody>${page.items.map((site:any)=>`<tr id="site-row-${e(site.id)}"><td><strong>${e(site.name)}</strong><small>${e(site.source)} · Revision ${e(site.revision)} · ${site.archivedAt?'Archived':'Active'}</small></td><td>${e(site.countryCode || 'Country unspecified')} · ${e(site.operatorLabel || 'Operator label unspecified')}<small>${site.latitude===null?'No coordinates supplied':e(site.latitude)+', '+e(site.longitude)}</small></td><td>${e(site.stationCount)} active configuration(s)<small>${e(site.archivedStationCount)} archived reference(s)</small><small>${Object.keys(site.connectionCounts).length?Object.entries(site.connectionCounts).map(([state,count])=>e(state)+': '+e(count)).join(' · '):'No assigned station observation'}</small></td><td>${page.personalPreferences==='Available'?`<button class="button small" type="button" data-site-favorite="${e(site.id)}" aria-pressed="${site.favorite?'true':'false'}" aria-label="${site.favorite?'Remove':'Add'} ${e(site.name)} ${site.favorite?'from':'to'} favorites">${site.favorite?'★ Favorited':'☆ Favorite'}</button>`:'<small>Personal favorites unavailable for this identity</small>'}${viewer?'':`<button class="button small" type="button" data-site-edit="${e(site.id)}">Edit ${e(site.name)}</button>${site.archivedAt?'':`<button class="button small" type="button" data-site-assign="${e(site.id)}">Manage assignments</button>`}`}</td></tr>`).join('')}</tbody></table></div>`;
}
export function bindSiteManagement(viewer:boolean):void{
 const container=document.getElementById('site-management');if(!container)return;const root:HTMLElement=container;
 const queryForm=document.getElementById('site-query-form') as HTMLFormElement,queryStatus=document.getElementById('site-query-status')!,sourceBox=document.getElementById('site-source-status')!,mapBox=document.getElementById('site-map')!,listBox=document.getElementById('site-list')!,clusterBox=document.getElementById('site-cluster-detail')!;
 const previous=document.getElementById('site-page-previous') as HTMLButtonElement,next=document.getElementById('site-page-next') as HTMLButtonElement,retry=document.getElementById('site-query-retry') as HTMLButtonElement;
 let page:any=JSON.parse(root.dataset.initial!),busy=false,pageIndex=0,cursorHistory:Array<string|null>=[null],applied=new URLSearchParams(),nextCursor:string|null=null,failedQuery:{params:URLSearchParams;cursor:string|null;index:number;updateURL:boolean}|null=null;
 let editor:any=null,assignment:any=null,choices:any[]=[],focusEditor=false;
 let editorStale=false,denied=false,principal='',draftStart='',draftVisible=false;
 const editorBox=document.getElementById('site-editor')!,assignmentBox=document.getElementById('site-assignment')!;
 const editorStatus=document.getElementById('site-edit-status')!,assignmentStatus=document.getElementById('site-assignment-status')!;
 const choicesBox=document.getElementById('site-assignment-choices')!,selectionStatus=document.getElementById('site-assignment-selection')!;
 const apply=document.getElementById('site-assignment-apply') as HTMLButtonElement,save=document.getElementById('site-edit-save') as HTMLButtonElement;
 const access=document.getElementById('site-access')!,accessStatus=document.getElementById('site-access-status')!;
 const recheck=document.getElementById('site-recheck-access') as HTMLButtonElement;
 const create=document.getElementById('site-new') as HTMLButtonElement|null;
 const keys=new Map<string,string>();
 const input=(id:string)=>document.getElementById(id) as HTMLInputElement;
 const selection=(id:string)=>document.getElementById(id) as HTMLSelectElement;
 const control=(name:string)=>queryForm.elements.namedItem(name) as HTMLInputElement|HTMLSelectElement;
 const formQuery=()=>{const params=new URLSearchParams();for(const name of filterNames)params.set(name,control(name).value);return params;};
 const fillQuery=(params:URLSearchParams)=>{for(const name of filterNames){const field=control(name),value=params.get(name)??defaults[name];if(field instanceof HTMLSelectElement && ![...field.options].some(option=>option.value===value))field.add(new Option('Saved value: '+value,value));field.value=value;}};
 const draftSnapshot=()=>JSON.stringify(['name','latitude','longitude','country','operator'].map(name=>input('site-edit-'+name).value).concat(String(input('site-edit-archived').checked)));
 const clearChoices=(message:string)=>{
  choices=[];
  choicesBox.textContent=message;
  selectionStatus.textContent='No station selected.';
  apply.disabled=true;
 };
 const checkAuthority=async()=>{
  const [session,environment]=await Promise.all([request('/api/auth/session'),request(api)]);
  const roleOK=viewer?environment?.role==='Viewer':['Operator','Administrator'].includes(environment?.role);
  if(!session?.identity || (principal && session.identity!==principal) || !inScope(environment) || !roleOK){
   throw Object.assign(new Error('Current account, scope or role cannot use this site workspace.'),{status:403});
  }
  principal=session.identity;
 };
 const onDenied=()=>{
  if(!denied)draftVisible=!editorBox.hidden;
  denied=true;
  clearChoices('');
  assignment=null;
  assignmentBox.hidden=true;
  editorBox.hidden=true;
  queryForm.hidden=true;
  if(create)create.disabled=true;
  for(const box of [listBox,mapBox,clusterBox,sourceBox])box.textContent='';
  access.hidden=false;
  accessStatus.textContent='Current site access is unavailable. Keep this tab open to retain your draft and check access again.';
  accessStatus.focus();
 };
 const filtersDirty=()=>filterNames.some(name=>control(name).value!==String(page.query[name]??''));
 const paging=()=>{
  const dirty=filtersDirty();
  previous.disabled=busy || denied || !!failedQuery || dirty || pageIndex===0;
  next.disabled=busy || denied || !!failedQuery || dirty || !nextCursor;
  listBox.querySelectorAll<HTMLButtonElement>('button').forEach(button=>{button.disabled=busy || denied || !!failedQuery || dirty;});
  mapBox.querySelectorAll<HTMLButtonElement>('button').forEach(button=>{button.disabled=busy || denied || !!failedQuery || dirty;});
  const choose=assignmentBox.querySelector<HTMLButtonElement>('#site-assignment-query button');
  if(choose)choose.disabled=busy || denied || dirty || !!failedQuery || !assignment;
  apply.disabled=busy || denied || dirty || !!failedQuery || !assignment || !choices.length || !choicesBox.querySelector('[data-assignment-station]:checked');
  save.disabled=busy || denied || editorStale || !!failedQuery;
  selection('site-assignment-scope').disabled=busy || selection('site-assignment-mode').value==='unassign';
  if(create)create.disabled=busy || denied;
 };
 const feedback=(error:any)=>{const fields=Object.entries(error?.fieldErrors || {}).slice(0,12).map(([name,value])=>name+': '+String(value).slice(0,200)).join(' · ');return (error instanceof Error?error.message:'Site operation unavailable.')+(fields?' '+fields:'');};
 async function execute(status:HTMLElement,action:()=>Promise<void>){
  if(busy || denied)return;
  busy=true;
  status.textContent='Checking the current site and workspace…';const controls=[...root.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|HTMLButtonElement>('input,select,textarea,button'),...document.querySelectorAll<HTMLButtonElement>('#site-new')],baseline=new Map(controls.map(field=>[field,field.disabled]));controls.forEach(field=>field.disabled=true);root.setAttribute('aria-busy','true');paging();
  try{await action();}
  catch(error){
   if([401,403].includes((error as any)?.status))return onDenied();
   status.textContent=feedback(error);
   status.focus();
  }
  finally{if(root.isConnected){controls.forEach(field=>{if(field.isConnected)field.disabled=baseline.get(field)===true;});busy=false;input('site-edit-archived').disabled=!editor;(document.getElementById('site-edit-reload') as HTMLButtonElement).disabled=!editor;root.setAttribute('aria-busy','false');paging();if(focusEditor && !document.getElementById('site-editor')!.hidden)input('site-edit-name').focus();focusEditor=false;}}
 }
 const command=async(path:string,method:string,body:any)=>{const raw=JSON.stringify(body),identity=path+'\n'+method+'\n'+raw;let key=keys.get(identity);if(!key){key=crypto.randomUUID();keys.set(identity,key);}return request(path,{method,headers:{'Content-Type':'application/json','Idempotency-Key':key},body:raw});};
 function render(value:any,index:number){
  if(editor && !editorBox.hidden){
   const current=value.items.find((site:any)=>site.id===editor.id);
   if(!current || current.revision!==editor.revision){
    editorStale=true;
    editorStatus.textContent='The site is no longer current on this page. Your edits are retained. Load current values to replace the draft.';
   }
  }
  if(!assignmentBox.hidden){
   const current=value.items.find((site:any)=>site.id===assignment?.id);
   if(!current || current.revision!==assignment.revision || current.archivedAt){
    assignment=null;
    assignmentBox.hidden=true;
   }
  }
  page=value;pageIndex=index;nextCursor=value.nextCursor;applied=new URLSearchParams();for(const [name,field] of Object.entries(value.query))applied.set(name,field===null?'':String(field));fillQuery(applied);sourceBox.innerHTML=`<h2 style="font-size:18px">Source availability · ${e(value.completeness)}</h2>${value.sources.map((source:any)=>`<p><strong>${e(source.source)} · ${e(source.status)}</strong> · ${e(source.meaning)} ${source.matchedCount===null?'Count unknown.':e(source.matchedCount)+' matching site(s).'}</p>`).join('')}<p class="hint">Observed ${e(value.evaluatedAt)}. ${e(value.pagingMeaning)}</p>`;
  try{mapBox.innerHTML=mapMarkup(value);}catch{mapBox.innerHTML='<p role="alert">Coordinate grid unavailable. Use the complete current-page list below.</p>';}
  listBox.innerHTML=listMarkup(value,viewer);clusterBox.innerHTML='';queryStatus.textContent=`Site page ${index+1} · ${value.items.length} returned. ${value.matchedCount===null?'Complete source total unavailable.':value.matchedCount+' matching virtual site(s).'}`;for(const box of [listBox,mapBox,sourceBox])box.removeAttribute('data-stale');failedQuery=null;retry.hidden=true;paging();
 }
 async function load(params:URLSearchParams,cursor:string|null,index:number,updateURL=false){
  if(assignment)clearChoices('Reload station choices after refreshing the site list.');
  clusterBox.textContent='';for(const box of [listBox,mapBox,sourceBox])box.setAttribute('data-stale','true');queryStatus.textContent='Refreshing sites. Previous list, map and source summaries are stale.';const args=new URLSearchParams(params);if(cursor)args.set('cursor',cursor);
  try{
   const value=await request(api+'/sites?'+args.toString());
   if(!root.isConnected)return;
   if(value?.revision!=='local-virtual-sites@1' || !inScope(value.scope) || !Array.isArray(value.items) ||
      value.items.some((site:any)=>!validId(site?.id) || site.source!=='Simulated' || !validRevision(site.revision)) ||
      new Set(value.items.map((site:any)=>site.id)).size!==value.items.length){
    throw new Error('The current site list is incomplete or outside the selected workspace.');
   }
   render(value,index);if(index===0)cursorHistory=[null];if(updateURL){const clean=new URLSearchParams();for(const [name,value] of applied)if(value!==defaults[name] && value!=='')clean.set(name,value);history.replaceState(null,'',base+'/sites'+(clean.size?'?'+clean.toString():''));}queryStatus.focus();}
  catch(error){
   if(!root.isConnected)return;
   const failure=error as {status?:number;code?:string;fieldErrors?:Record<string,string>};
   const rejectedCursor=!!cursor && failure?.status===400 && failure.code==='VALIDATION_FAILED' && !!failure.fieldErrors?.cursor;
   failedQuery={params:new URLSearchParams(params),cursor:rejectedCursor?null:cursor,index:rejectedCursor?0:index,updateURL};
   retry.textContent=rejectedCursor?'Restart from first page':'Retry site query';
   retry.hidden=false;
   queryStatus.textContent=feedback(error)+' Previous list, map and source summaries remain stale. '+
    (rejectedCursor?'Restart from the first page with the same filters.':'Retry the original query or apply a new one.');
   queryStatus.focus();
   if([401,403].includes(failure?.status??0))throw error;
  }
 }
 function populate(site:any,moveFocus=true){
  editor=site;
  editorStale=false;
  editorBox.hidden=false;
  assignmentBox.hidden=true;
  assignment=null;
  clearChoices('');
  input('site-edit-name').value=site?.name || '';input('site-edit-latitude').value=site?.latitude===null || site?.latitude===undefined?'':String(site.latitude);input('site-edit-longitude').value=site?.longitude===null || site?.longitude===undefined?'':String(site.longitude);input('site-edit-country').value=site?.countryCode || '';input('site-edit-operator').value=site?.operatorLabel || '';input('site-edit-archived').checked=!!site?.archivedAt;input('site-edit-archived').disabled=!site;
  draftStart=draftSnapshot();
  document.getElementById('site-edit-revision')!.textContent=site?`Current revision ${site.revision} · ${site.stationCount} active assignment(s). Archive requires explicit unassignment first.`:'New private virtual site. Optional location/grouping remains unspecified unless supplied.';(document.getElementById('site-edit-reload') as HTMLButtonElement).disabled=!site;document.getElementById('site-edit-status')!.textContent='';if(moveFocus){if(busy)focusEditor=true;else input('site-edit-name').focus();}
 }
 async function readSite(id:string){
  const site=await request(api+'/sites/'+encodeURIComponent(id));
  checkSite(site,id);
  return site;
 }
 async function inspect(id:string){
  await checkAuthority();
  const site=await readSite(id);
  if(root.isConnected)populate(site);
 }
 const protectDraft=()=>{
  if(editorBox.hidden || draftSnapshot()===draftStart)return false;
  editorStatus.textContent='Your site draft has unsaved changes. Save or close the editor before opening another site.';
  editorStatus.focus();
  return true;
 };
 recheck.addEventListener('click',async()=>{
  if(!denied || busy || recheck.disabled)return;
  recheck.disabled=true;
  accessStatus.textContent='Checking current workspace access…';
  try{
   await checkAuthority();
   if(!root.isConnected)return;
   denied=false;
   access.hidden=true;
   queryForm.hidden=false;
   editorBox.hidden=!draftVisible;
   if(draftVisible && editor)editorStale=true;
   await execute(queryStatus,()=>load(applied,null,0));
  }catch{
   accessStatus.textContent='Current account or role differs, or access is unavailable. Check again with the original account.';
   accessStatus.focus();
  }finally{recheck.disabled=false;}
 });
 queryForm.addEventListener('submit',event=>{event.preventDefault();void execute(queryStatus,()=>load(formQuery(),null,0,true));});
 document.getElementById('site-query-reset')!.addEventListener('click',()=>{fillQuery(new URLSearchParams());void execute(queryStatus,()=>load(formQuery(),null,0,true));});
 retry.addEventListener('click',()=>{if(failedQuery)void execute(queryStatus,()=>load(failedQuery!.params,failedQuery!.cursor,failedQuery!.index,failedQuery!.updateURL));});
 next.addEventListener('click',()=>{if(nextCursor){cursorHistory[pageIndex+1]=nextCursor;void execute(queryStatus,()=>load(applied,nextCursor,pageIndex+1));}});previous.addEventListener('click',()=>{if(pageIndex>0)void execute(queryStatus,()=>load(applied,cursorHistory[pageIndex-1],pageIndex-1));});
 queryForm.addEventListener('input',()=>{
  queryStatus.textContent='Unapplied site filters. Apply the query before using the list or map.';
  if(assignment)clearChoices('Reload station choices after applying the site filters.');
  paging();
 });queryForm.addEventListener('change',paging);
 create?.addEventListener('click',()=>{
  if(!busy && !denied && !protectDraft())void execute(queryStatus,async()=>{
   await checkAuthority();
   for(const key of keys.keys())if(key.startsWith(api+'/sites\nPOST\n'))keys.delete(key);
   populate(null);
  });
 });document.getElementById('site-edit-close')!.addEventListener('click',()=>{
  editorBox.hidden=true;
  queryStatus.focus();
 });
 document.getElementById('site-edit-reload')!.addEventListener('click',()=>{if(editor)void execute(document.getElementById('site-edit-status')!,()=>inspect(editor.id));});
 document.getElementById('site-editor-form')!.addEventListener('submit',event=>{event.preventDefault();if(viewer || denied || editorBox.hidden || editorStale || !!failedQuery)return;const status=editorStatus;void execute(status,async()=>{
  const lat=input('site-edit-latitude').value,lon=input('site-edit-longitude').value;if((lat==='')!==(lon===''))throw new Error('Supply or clear both coordinates together.');const values:any={name:input('site-edit-name').value,countryCode:input('site-edit-country').value.trim()?input('site-edit-country').value.trim().toUpperCase():null,operatorLabel:input('site-edit-operator').value.trim() || null};
  if(editor){values.revision=editor.revision;values.latitude=lat===''?null:Number(lat);values.longitude=lon===''?null:Number(lon);values.archived=input('site-edit-archived').checked;}else if(lat!==''){values.latitude=Number(lat);values.longitude=Number(lon);}
  await checkAuthority();
  status.textContent='Saving the original site command…';const result=await command(api+'/sites'+(editor?'/'+encodeURIComponent(editor.id):''),editor?'PATCH':'POST',values);if(!validId(result?.id) || (editor && result.id!==editor.id) || !validRevision(result.revision))throw new Error('The original site receipt is incomplete. Retry the same command.');
  editorStale=true;
  status.textContent='Site command recorded. Reloading the current revision…';
  let fresh;
  try{fresh=await readSite(result.id);}
  catch(error){
   if([401,403].includes((error as any)?.status))throw error;
   status.textContent='Site command recorded. Current values are unavailable. Reload the site before editing again.';
   status.focus();
   return;
  }
  populate(fresh,false);await load(applied,null,0);status.textContent=failedQuery?'Site command recorded. Refresh the stale site list and map.':'Site command recorded. Current configuration reloaded.';status.focus();
 });});
 async function currentAssignment(){
  if(!assignment || assignmentBox.hidden || filtersDirty() || failedQuery)throw new Error('Inspect a current target site first.');
  const site=await readSite(assignment.id);
  if(site.archivedAt || site.revision!==assignment.revision){
   clearChoices('The target site changed. Review the site list and select the target again.');
   assignment=null;
   throw new Error('The target site changed or was archived. Refresh the site list and review a current target.');
  }
 }
 async function stationChoices(){
  clearChoices('Checking current target and station choices…');
  assignmentStatus.textContent='';
  await checkAuthority();
  await currentAssignment();
  const params=new URLSearchParams({source:'Simulated',limit:'100',q:input('site-assignment-search').value});
  const scope=selection('site-assignment-scope').value;
  if(selection('site-assignment-mode').value==='unassign' && scope!=='here')throw new Error('Unassignment requires stations currently assigned to this site.');
  if(scope==='here')params.set('siteId',assignment.id);
  if(scope==='unassigned')params.set('siteId','unassigned');
  const value=await request(api+'/inventory/stations?'+params);
  checkChoices(value,params);
  await currentAssignment();
  choices=value.items;
  document.getElementById('site-assignment-choices')!.innerHTML=choices.length?`<div class="table-scroll" role="region" tabindex="0" aria-label="Explicit station assignment choices · Scrollable table"><table><caption class="sr-only">Explicit station assignment choices</caption><thead><tr><th>Select</th><th>Station</th><th>Current site / revision</th></tr></thead><tbody>${choices.map(row=>`<tr><td><input type="checkbox" data-assignment-station="${e(row.id)}" aria-label="Select ${e(row.identity)}"></td><td>${e(row.identity)}<small>${e(row.source)}</small></td><td>${e(row.siteName || 'Unassigned')} · Revision ${e(row.revision)}</td></tr>`).join('')}</tbody></table></div>${value.nextCursor?'<p>More matches exist. Narrow the identity/site query; only these 100 records are offered.</p>':''}`:'<p>No current virtual configurations match these choices.</p>';selectionStatus.textContent='No station selected.';
  assignmentStatus.textContent=choices.length?'Current station choices loaded. Select explicit configurations.':'No matching current stations.';
  assignmentStatus.focus();
 }
 document.getElementById('site-assignment-query')!.addEventListener('submit',event=>{event.preventDefault();void execute(document.getElementById('site-assignment-status')!,stationChoices);});
 const invalidateChoices=()=>{
  clearChoices('Load choices for the changed query before selecting configurations.');
  assignmentStatus.textContent='';
  paging();
 };
 selection('site-assignment-mode').addEventListener('change',()=>{
  selection('site-assignment-scope').value=selection('site-assignment-mode').value==='unassign'?'here':'unassigned';
  invalidateChoices();
 });
 selection('site-assignment-scope').addEventListener('change',invalidateChoices);
 input('site-assignment-search').addEventListener('input',invalidateChoices);
 document.getElementById('site-assignment-close')!.addEventListener('click',()=>{
  clearChoices('');
  assignmentBox.hidden=true;
  assignment=null;
  queryStatus.focus();
 });
 choicesBox.addEventListener('change',()=>{
  const count=choicesBox.querySelectorAll('[data-assignment-station]:checked').length;
  selectionStatus.textContent=count?count+' explicit station(s) selected.':'No station selected.';
  paging();
 });
 document.getElementById('site-assignment-form')!.addEventListener('submit',event=>{
  event.preventDefault();
  if(viewer || denied || assignmentBox.hidden || !assignment || apply.disabled)return;
  const status=assignmentStatus;
  void execute(status,async()=>{
  const selected=[...root.querySelectorAll<HTMLInputElement>('[data-assignment-station]:checked')].map(field=>choices.find(row=>row.id===field.dataset.assignmentStation)).filter(Boolean);if(!selected.length)throw new Error('Select at least one explicit current station.');const unassign=selection('site-assignment-mode').value==='unassign';
  if(unassign && selected.some(row=>row.siteId!==assignment.id))throw new Error('Only stations assigned to the selected site can be unassigned.');
  await checkAuthority();
  await currentAssignment();
  const body={siteId:unassign?null:assignment.id,siteRevision:unassign?null:assignment.revision,
   stations:selected.map(row=>({id:row.id,revision:row.revision})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)};
  let result;
  try{result=await command(api+'/stations/site-assignment','POST',body);}
  catch(error){
   const status=(error as any)?.status;
   if(status===409 || status===404)clearChoices('The target or stations changed. Reload current choices before selecting again.');
   throw error;
  }
  if(result?.siteId!==body.siteId || result.siteRevision!==body.siteRevision || result.count!==body.stations.length ||
     !Number.isSafeInteger(result.changedCount) || result.changedCount<0 || result.changedCount>result.count){
   throw new Error('The original assignment receipt is incomplete. Review the same command before retrying.');
  }
  clearChoices('Assignment recorded. Reload choices before another command.');
  const receipt='Original assignment recorded: '+result.changedCount+' changed of '+result.count+' explicit configurations.';
  status.textContent=receipt;
  await load(applied,null,0);
  if(!assignment || assignmentBox.hidden || failedQuery){
   queryStatus.textContent=receipt+' '+queryStatus.textContent;
   queryStatus.focus();
   return;
  }
  try{await stationChoices();}catch(error){
   if([401,403].includes((error as any)?.status))throw error;
   status.textContent=receipt+' '+feedback(error);
   status.focus();
   return;
  }
  status.textContent=receipt+' Current choices reloaded.';status.focus();
 });});
 root.addEventListener('click',event=>{
  const target=(event.target as Element).closest<HTMLElement>('[data-site-edit],[data-site-favorite],[data-site-assign],[data-site-cluster]');if(!target || busy || denied || failedQuery || filtersDirty())return;
  if(target.dataset.siteEdit && !viewer && !protectDraft())void execute(queryStatus,()=>inspect(target.dataset.siteEdit!));
  if(target.dataset.siteFavorite){const site=page.items.find((row:any)=>row.id===target.dataset.siteFavorite);if(site && page.personalPreferences==='Available')void execute(queryStatus,async()=>{await command(api+'/sites/'+encodeURIComponent(site.id)+'/favorite','POST',{revision:site.favoriteRevision,favorite:!site.favorite});await load(applied,cursorHistory[pageIndex],pageIndex);queryStatus.textContent=failedQuery?'Personal favorite recorded. '+queryStatus.textContent:'Personal favorite recorded; current site observations reloaded.';queryStatus.focus();});}
  if(target.dataset.siteAssign && !viewer && !protectDraft())void execute(queryStatus,async()=>{
   const id=target.dataset.siteAssign!;
   const listed=page.items.find((site:any)=>site.id===id);
   clearChoices('');
   assignment=null;
   assignmentBox.hidden=true;
   await checkAuthority();
   const site=await readSite(id);
   if(!listed || listed.revision!==site.revision || site.archivedAt)throw new Error('The selected site changed. Refresh the site list before managing assignments.');
   assignment=site;
   selection('site-assignment-mode').value='assign';
   selection('site-assignment-scope').value='unassigned';
   input('site-assignment-search').value='';
   assignmentBox.hidden=false;
   editorBox.hidden=true;
   document.getElementById('site-assignment-target')!.textContent='Target: '+site.name+' · Revision '+site.revision+'. Select explicit virtual configurations.';
   await stationChoices();
  });
  if(target.dataset.siteCluster){const cluster=siteClusters(page.items).find(row=>row.key===target.dataset.siteCluster);if(cluster){clusterBox.innerHTML=`<h3>Current-page cluster · ${cluster.sites.length} site(s)</h3><ul>${cluster.sites.map(site=>`<li><a href="#site-row-${e(site.id)}">${e(site.name)}</a> · ${e(site.latitude)}, ${e(site.longitude)}</li>`).join('')}</ul>`;clusterBox.tabIndex=-1;clusterBox.focus();}}
 });
 render(page,0);const params=new URLSearchParams(location.search);fillQuery(params);if(params.size)void execute(queryStatus,()=>load(params,null,0));else{fillQuery(new URLSearchParams());void execute(queryStatus,()=>load(formQuery(),null,0));}
}
