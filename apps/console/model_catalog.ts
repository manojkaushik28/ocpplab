import {authRequest as request,onCurrentAuthUnavailable} from './auth.js';
import {api,base} from './context.js';
import {escapeHtml as e} from '../website/src/bridge.js';
import {modelScreen as authoredModels} from './catalog.js';
import {MODEL_CATALOG_REVISION,MODEL_CATALOG_SOURCE,ORIGINAL_MODEL_TEMPLATES} from '../../packages/contracts/model_catalog.js';

const filters=['q','kind','connectorType','publisher'];
const fields=[['model-name','name'],['model-kind','kind'],['model-power','maxPowerKw'],['model-connector','connectorType'],['model-vendor','vendor'],['model-wire','wireModel'],['model-firmware','firmwareVersion']] as const;
const canonical=(value:unknown):string=>JSON.stringify(value,(_,item)=>item && typeof item==='object' && !Array.isArray(item)
 ? Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])) : item);

function checkTemplate(item:any,expectedId:string):void{
 const original=ORIGINAL_MODEL_TEMPLATES.find(template=>template.id===expectedId);
 if(!original || item?.id!==expectedId || item.catalogRevision!==MODEL_CATALOG_REVISION ||
    item.revision!==original.revision || item.title!==original.title || item.description!==original.description ||
    item.protocol!=='OCPP 1.6J' || canonical(item.source)!==canonical(MODEL_CATALOG_SOURCE) ||
    canonical(item.definition)!==canonical(original.definition) || !/^[a-f0-9]{64}$/.test(item.definitionSha256) ||
    item.claims?.physicalCapability!=='Unverified' || item.claims.vendorEndorsement!=='Not claimed' ||
    typeof item.claims.runtime!=='string' || typeof item.claims.topology!=='string'){
  throw new Error('The original template does not match the reviewed catalog. Refresh the filters and review it again.');
 }
}

function checkPage(page:any,params:URLSearchParams):void{
 const query=Object.fromEntries([...filters,'protocol'].map(name=>[name,(params.get(name)??'').trim()]));
 const expected=ORIGINAL_MODEL_TEMPLATES.filter(item=>
  (!query.kind || item.definition.kind===query.kind) &&
  (!query.connectorType || item.definition.connectorType===query.connectorType) &&
  (!query.publisher || MODEL_CATALOG_SOURCE.publisher.toLowerCase().includes(query.publisher.toLowerCase())) &&
  (!query.q || (item.title+' '+item.description+' '+item.definition.name).toLowerCase().includes(query.q.toLowerCase())));
 if(page?.revision!==MODEL_CATALOG_REVISION || canonical(page.source)!==canonical(MODEL_CATALOG_SOURCE) ||
    canonical(page.query)!==canonical(query) || !Array.isArray(page.items) || page.total!==page.items.length ||
    page.items.length!==expected.length || expected.some((item,index)=>page.items[index]?.id!==item.id)){
  throw new Error('The catalog response is incomplete or belongs to another query.');
 }
 for(const item of page.items)checkTemplate(item,item?.id);
}

async function verifySelection(item:any,expected:any):Promise<void>{
 checkTemplate(item,expected.id);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(item.definition)));
 const fingerprint=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 if(item.definitionSha256!==fingerprint || canonical(item)!==canonical(expected)){
  throw new Error('The reviewed template or its definition fingerprint changed. Refresh and review the exact revision again.');
 }
}

function checkReceipt(result:any,item:any):void{
 const provenance={catalogRevision:item.catalogRevision,itemId:item.id,itemRevision:item.revision,
  definitionSha256:item.definitionSha256,sourceKind:item.source.kind,publisher:item.source.publisher};
 if(typeof result?.revisionId!=='string' || !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(result.revisionId) ||
    result.name!==item.definition.name || result.runtimeCompatible!==true || canonical(result.catalogProvenance)!==canonical(provenance)){
  throw new Error('The service did not confirm the selected catalog provenance.');
 }
}
function diagram(title:string):string{return `<svg class="model-topology-diagram" viewBox="0 0 240 96" role="img" aria-label="${e(title)} · declared virtual EVSE 1 to connector 1; no physical observation"><rect x="12" y="18" width="80" height="60" rx="8" fill="var(--bg)" stroke="var(--border)"/><text x="52" y="43" text-anchor="middle" fill="var(--ink)" font-size="13">EVSE 1</text><text x="52" y="61" text-anchor="middle" fill="var(--muted)" font-size="10">Virtual definition</text><path d="M92 48H145" stroke="var(--accent)"/><rect x="145" y="24" width="83" height="48" rx="8" fill="var(--bg)" stroke="var(--border)"/><text x="186" y="46" text-anchor="middle" fill="var(--ink)" font-size="12">Connector 1</text><text x="186" y="61" text-anchor="middle" fill="var(--muted)" font-size="10">OCPP ID 1</text></svg>`;}
export async function modelCatalogScreen(viewer:boolean):Promise<string>{
 const models=await authoredModels(viewer);const catalog=`<section class="card original-model-catalog" id="original-model-catalog"><h2>Original simulator catalog</h2><p>Project-authored templates for the approved internal OCPP 1.6J station workflow. Declared topology and power bounds do not establish physical hardware capability, OEM endorsement or complete protocol conformance.</p><form id="model-catalog-query"><div class="fleet-query-grid"><div class="field"><label for="catalog-q">Find an original template</label><input id="catalog-q" name="q" maxlength="120" type="search"></div><div class="field"><label for="catalog-kind">Kind</label><select id="catalog-kind" name="kind"><option value="">All kinds</option><option>AC</option><option>DC</option><option>Custom</option></select></div><div class="field"><label for="catalog-connector">Connector type</label><select id="catalog-connector" name="connectorType"><option value="">All declared connectors</option><option>Type2</option><option>CCS2</option><option>CHAdeMO</option><option>Custom</option></select></div><div class="field"><label for="catalog-publisher">Original publisher contains</label><input id="catalog-publisher" name="publisher" maxlength="120"></div></div><div class="site-actions"><button class="button primary" type="submit">Apply catalog filters</button><button class="button" type="button" id="model-catalog-reset">Reset catalog filters</button><button class="button" type="button" id="model-catalog-retry" hidden>Retry catalog query</button></div><p id="model-catalog-status" role="status" tabindex="-1">Loading original templates…</p></form><div id="model-catalog-results"></div><section id="model-catalog-detail" hidden aria-labelledby="catalog-detail-title"></section></section>`;return models.replace('<section class="card">',()=>catalog+'<section class="card">');
}
export function bindModelCatalog(viewer:boolean,refresh:()=>Promise<void>):void{
 const container=document.getElementById('original-model-catalog');if(!container)return;const root:HTMLElement=container,form=document.getElementById('model-catalog-query') as HTMLFormElement,status=document.getElementById('model-catalog-status')!,results=document.getElementById('model-catalog-results')!,detail=document.getElementById('model-catalog-detail')!,retry=document.getElementById('model-catalog-retry') as HTMLButtonElement;
 let busy=false,selected:any=null,failed:URLSearchParams|null=null,principal='',denied=false,generation=0;
 let pendingReplacement:string|null=null;
 const keys=new Map<string,string>(),templates=new Map<string,any>();
 const draft=document.getElementById('model-form');
 const inventory=document.getElementById('model-inventory')?.closest('section');
 const clearSelection=()=>{
  selected=null;
  pendingReplacement=null;
  detail.hidden=true;
  detail.textContent='';
 };
 const invalidate=()=>{
  clearSelection();
  templates.clear();
  results.setAttribute('data-stale','true');
  results.querySelectorAll<HTMLButtonElement>('button').forEach(button=>button.disabled=true);
 };
 const onDenied=()=>{
  if(!root.isConnected || denied)return;
  generation++;
  denied=true;
  invalidate();
  results.textContent='';
  form.hidden=true;
  if(draft)draft.hidden=true;
  if(inventory)inventory.hidden=true;
  status.textContent='Current catalog access is unavailable. Keep this tab open to retain your draft.';
  root.insertBefore(status,results);
  results.innerHTML='<button class="button" type="button" id="catalog-recheck">Check current access</button>';
  status.focus();
 };
 const unsubscribe=onCurrentAuthUnavailable(()=>{
  principal='';
  onDenied();
 });
 globalThis.addEventListener?.('pagehide',unsubscribe,{once:true});
 const controls=()=>[...root.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button')];
 const execute=async(action:()=>Promise<void>,creation=false)=>{
  if(busy || denied)return;
  busy=true;
  const old=controls(),disabled=new Map(old.map(field=>[field,field.disabled]));
  old.forEach(field=>field.disabled=true);
  root.setAttribute('aria-busy','true');
  try{await action();}
  catch(error){
   if(!root.isConnected || denied)return;
   const code=(error as {status?:number})?.status;
   if(code===401 || code===403)return onDenied();
   const message=error instanceof Error?error.message:'Original template unavailable.';
   if(creation && code && code<500)clearSelection();
   status.textContent=message+(creation ?
    (code && code<500?' Review the current template revision and access before submitting again.':
     ' Creation outcome is uncertain. Retry the same selected template with its original request or inspect saved revisions.') :
    (failed?' The prior results are stale. Retry the same catalog query.':' Review the selected original template when service access is available.'));
   status.focus();
  }finally{
   busy=false;
   if(root.isConnected){
    old.forEach(field=>{
     if(field.isConnected)field.disabled=disabled.get(field)===true || (results.contains(field) && !templates.size);
    });
    root.setAttribute('aria-busy','false');
   }
  }
 };
 const query=()=>new URLSearchParams(filters.map(name=>[name,(form.elements.namedItem(name) as HTMLInputElement).value]));
 const fill=(params:URLSearchParams)=>{for(const name of filters)(form.elements.namedItem(name) as HTMLInputElement).value=params.get(name) || '';};
 async function load(params:URLSearchParams){
  invalidate();
  const own=generation;
  status.textContent='Refreshing original catalog. Previous results are stale.';
  try{
   if(!principal){
    const session=await request('/api/auth/session');
    if(!root.isConnected || own!==generation)return;
    if(!session?.identity)return onDenied();
    principal=session.identity;
   }
   const value=await request(api+'/model-catalog?'+params);
   if(!root.isConnected || own!==generation)return;
   checkPage(value,params);
   for(const item of value.items)templates.set(item.id,item);
   fill(new URLSearchParams(value.query));results.innerHTML=`<p><strong>${value.total} matching original template(s)</strong> · ${e(value.revision)}</p><p class="hint">${e(value.inventoryMeaning)} ${e(value.source.attribution)}</p>${value.items.length?`<div class="grid3">${value.items.map((item:any)=>`<article class="card model-template-card">${diagram(item.title)}<h3>${e(item.title)}</h3><p>${e(item.description)}</p><p><strong>${e(item.definition.kind)} · ${e(item.definition.connectorType)} · ${e(item.definition.maxPowerKw)} kW declared bound</strong></p><p class="hint">${e(item.protocol)} selected internal subset · Physical capability unverified</p><button class="button" type="button" data-review-template="${e(item.id)}">Review ${e(item.title)}</button></article>`).join('')}</div>`:'<div class="empty-state"><h3>No matching original templates</h3><p>Change the filters. Other OEM/protocol listings are not inferred.</p></div>'}`;results.removeAttribute('data-stale');failed=null;retry.hidden=true;status.textContent=`${value.total} original template(s) loaded. Selecting a template does not create a model or station.`;status.focus();
  }catch(error){if(own===generation){failed=new URLSearchParams(params);retry.hidden=false;}throw error;}
 }
 async function recheck(){
  if(!denied || busy)return;
  const own=++generation,button=document.getElementById('catalog-recheck') as HTMLButtonElement;
  button.disabled=true;
  status.textContent='Checking current account and workspace access…';
  try{
   const [session,environment]=await Promise.all([request('/api/auth/session'),request(api)]);
   if(!root.isConnected || own!==generation)return;
   const scope='/v1/workspaces/'+environment?.workspaceId+'/environments/'+environment?.environmentId;
   const allowed=viewer?environment?.role==='Viewer':['Operator','Administrator'].includes(environment?.role);
   if(!principal || session?.identity!==principal || scope!==api || !allowed || environment.supportsModelCatalog!==true){
    status.textContent='Current account or role differs. Reopen Station models for the current workspace. The prior draft remains hidden.';
    status.focus();
    return;
   }
   denied=false;
   form.hidden=false;
   form.append(status);
   if(draft)draft.hidden=false;
   if(inventory)inventory.hidden=false;
   results.textContent='';
   await execute(()=>load(query()));
  }catch{
   if(own===generation && root.isConnected){status.textContent='Current access could not be verified. Check access again.';status.focus();}
  }finally{button.disabled=false;}
 }
 function show(item:any){
  selected=item;detail.hidden=false;detail.innerHTML=`<h3 id="catalog-detail-title">${e(item.title)} · Original revision ${item.revision}</h3><p>${e(item.description)}</p>${diagram(item.title)}<dl><div class="kv"><dt>Source</dt><dd>${e(item.source.publisher)} · ${e(item.catalogRevision)}</dd></div><div class="kv"><dt>Runtime qualification</dt><dd>${e(item.claims.runtime)}</dd></div><div class="kv"><dt>Physical capability / endorsement</dt><dd>${e(item.claims.physicalCapability)} / ${e(item.claims.vendorEndorsement)}</dd></div></dl><p class="hint">${e(item.source.media.attribution)}</p><details><summary>Original definition and provenance</summary><pre role="region" tabindex="0" aria-label="Original model template JSON"><code>${e(JSON.stringify({id:item.id,catalogRevision:item.catalogRevision,itemRevision:item.revision,definitionSha256:item.definitionSha256,definition:item.definition},null,2))}</code></pre></details>${viewer?'<p>Viewer access can inspect templates and saved revisions; creating a model or station requires operational write access.</p>':'<div class="site-actions"><button class="button primary" type="button" id="catalog-create-model">Create unchanged model revision</button><button class="button" type="button" id="catalog-customize">Customize as authored model</button></div>'}<p id="catalog-materialization-status" role="status" tabindex="-1"></p><div id="catalog-materialization-actions"></div>`;const heading=document.getElementById('catalog-detail-title')!;heading.tabIndex=-1;heading.focus();
 }
 const currentDraft=()=>JSON.stringify(['model-parent',...fields.map(([id])=>id)].map(id=>(document.getElementById(id) as HTMLInputElement).value));
 const initialDraft=draft?currentDraft():'';
 const customize=(confirmed:boolean)=>{
  if(!draft || !selected || denied)return;
  const reset=document.getElementById('model-reset') as HTMLButtonElement;
  if(reset.disabled){
   status.textContent='Resolve the original authored save before replacing its draft with a template.';
   status.focus();
   return;
  }
  const current=currentDraft();
  const actions=document.getElementById('catalog-materialization-actions')!;
  const message=document.getElementById('catalog-materialization-status')!;
  if(current!==initialDraft && (!confirmed || pendingReplacement!==current)){
   pendingReplacement=current;
   message.textContent='Replacing the current authored draft discards its fields and parent. Confirm only if you want to use this template instead.';
   actions.innerHTML='<button class="button" type="button" id="catalog-confirm-replacement">Replace draft with this template</button><button class="button" type="button" id="catalog-keep-draft">Keep my draft</button>';
   message.focus();
   return;
  }
  pendingReplacement=null;
  actions.textContent='';
  message.textContent='';
  reset.click();
  for(const [id,name] of fields)(document.getElementById(id) as HTMLInputElement).value=String(selected.definition[name]??'');
  draft.dispatchEvent(new Event('input',{bubbles:true}));
  document.getElementById('model-context')!.textContent='Authored draft copied from '+selected.catalogRevision+' / '+selected.id+'. Saving here creates an authored definition without an original-catalog binding.';
  document.getElementById('model-status')!.textContent='Review/edit the authored draft before saving. No model or station has been created by this prefill.';
  document.getElementById('model-name')!.focus();
 };
 form.addEventListener('submit',event=>{event.preventDefault();void execute(()=>load(query()));});document.getElementById('model-catalog-reset')!.addEventListener('click',()=>{fill(new URLSearchParams());void execute(()=>load(query()));});retry.addEventListener('click',()=>{if(failed)void execute(()=>load(failed!));});form.addEventListener('input',()=>{
  if(busy || denied)return;
  invalidate();
  failed=null;
  retry.hidden=true;
  status.textContent='Unapplied filters. Apply the catalog query before reviewing a template.';
 });
 root.addEventListener('click',event=>{const target=(event.target as Element).closest<HTMLButtonElement>('button');if(!target || busy)return;
  if(target.id==='catalog-recheck')void recheck();
  if(target.dataset.reviewTemplate && templates.has(target.dataset.reviewTemplate))void execute(async()=>{
   const expected=templates.get(target.dataset.reviewTemplate!);
   clearSelection();
   status.textContent='Reviewing the original template and its definition fingerprint…';
   const item=await request(api+'/model-catalog/'+encodeURIComponent(expected.id));
   if(!root.isConnected || denied)return;
   await verifySelection(item,expected);
   if(root.isConnected && !denied && templates.get(expected.id)===expected){
    show(item);
    status.textContent='Exact original template reviewed. The authored draft is unchanged.';
   }
  });
  if(target.id==='catalog-create-model' && !viewer && selected)void execute(async()=>{const item=selected,identity=item.catalogRevision+'\n'+item.id+'\n'+item.revision;let key=keys.get(identity);if(!key){key=crypto.randomUUID();keys.set(identity,key);}const result=await request(api+'/model-catalog/'+encodeURIComponent(item.id)+'/models',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({catalogRevision:item.catalogRevision,itemRevision:item.revision})});if(!root.isConnected || denied || item!==selected)return;checkReceipt(result,item);const message=document.getElementById('catalog-materialization-status')!;message.textContent=`Original model creation recorded: ${result.name} · ${result.revisionId}. This receipt does not start a connection; station creation checks the current saved revision separately.`;document.getElementById('catalog-materialization-actions')!.innerHTML=`<a class="button primary" href="${base}/stations/new?modelRevisionId=${encodeURIComponent(result.revisionId)}">Create station with this exact model</a><button class="button" type="button" id="catalog-refresh-models">Refresh saved revisions</button>`;message.focus();},true);
  if(target.id==='catalog-refresh-models')document.getElementById('model-refresh')?.click();
  if(target.id==='catalog-customize' && !viewer)customize(false);
  if(target.id==='catalog-confirm-replacement' && !viewer && pendingReplacement!==null)customize(true);
  if(target.id==='catalog-keep-draft'){
   pendingReplacement=null;
   document.getElementById('catalog-materialization-actions')!.textContent='';
   document.getElementById('catalog-materialization-status')!.textContent='The current authored draft was kept.';
   document.getElementById('catalog-customize')!.focus();
  }
 });
 void execute(()=>load(new URLSearchParams()));
}
