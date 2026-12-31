import {authorizationInput,authorizationSelection} from '../../packages/contracts/authorization_catalog.js';
import {onCurrentAuthUnavailable} from './auth.js';
import {api,base} from './context.js';
import {escapeHtml as e} from '../website/src/bridge.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
const denied=(error:any)=>[401,403].includes(Number(error?.status));
const revisionId=(value:unknown)=>typeof value==='string' && /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(value);
function checkRevision(item:any,expected?:any):void{
 if(!revisionId(item?.revisionId) || !revisionId(item.familyId) || !Number.isSafeInteger(item.revision) ||
    item.revision<1 || (item.revision===1?item.parentRevisionId!==null:!revisionId(item.parentRevisionId)) ||
    typeof item.fingerprint!=='string' || !/^[a-f0-9]{64}$/.test(item.fingerprint) ||
    (expected && (item.revisionId!==expected.revisionId || item.familyId!==expected.familyId ||
      item.revision!==expected.revision || item.fingerprint!==expected.fingerprint))){
  throw new Error('The exact catalog revision could not be verified. Refresh the query and review it again.');
 }
 const definition=authorizationInput(item.definition);
 if(expected && (item.parentRevisionId!==expected.parentRevisionId ||
    JSON.stringify(definition)!==JSON.stringify(authorizationInput(expected.definition)))){
  throw new Error('The selected catalog definition changed. Refresh the query and review it again.');
 }
 if(definition.entries.some((entry,index)=>entry.alias!==item.definition.entries[index].alias)){
  throw new Error('The original catalog aliases are inconsistent. Refresh the query.');
 }
}
function checkCatalog(page:any,params:URLSearchParams):void{
 const store=params.get('store')??'StationTest',available=store==='StationTest';
 if(page?.revision!=='local-authorization-catalog@1' || page.query?.store!==store ||
    page.query.q!==(params.get('q')??'').trim() || page.source?.store!==store ||
    page.source.status!==(available?'Available':'NotImplemented') || !Array.isArray(page.items) ||
    page.returnedCount!==page.items.length || page.items.length>200 ||
    (available ? !Number.isSafeInteger(page.matchedCount) || page.matchedCount<page.items.length ||
     page.truncated!==(page.matchedCount>page.items.length) || (page.truncated && page.items.length!==200)
     : page.matchedCount!==null || page.items.length!==0 || page.truncated!==false)){
  throw new Error('The catalog response is incomplete. Retry the exact query.');
 }
 for(const item of page.items)checkRevision(item);
 if(new Set(page.items.map((item:any)=>item.revisionId)).size!==page.items.length){
  throw new Error('The catalog returned duplicate revision identities. Retry the exact query.');
 }
}
const original=()=>({revision:'local-authorization-catalog@1',name:'Original station authorization',description:'Project test aliases for the internal virtual workflow.',store:'StationTest',protocol:'OCPP 1.6J',cacheEnabled:true,entries:[{alias:'LAB_MEMBER',status:'Accepted',concurrency:'single-active'}]});
export function authorizationScreen(viewer:boolean):string{
 return `<div class="console-page-heading"><div><h1>Test authorization</h1><p>Versioned synthetic identities for repeatable internal station tests.</p></div></div><div class="alert warn">Use project test aliases only. Keep real card identifiers, payment tokens and credentials out of this catalog.</div><section class="card authorization-panel"><h2>Saved authorization revisions</h2><form id="authorization-query"><div class="grid2"><div class="field"><label for="authorization-store">Test store</label><select id="authorization-store"><option>StationTest</option><option>ProxyTest</option><option>RoamingTest</option></select></div><div class="field"><label for="authorization-query-text">Title contains</label><input id="authorization-query-text" type="search" maxlength="100"></div></div><div class="actions"><button class="button" type="submit">Apply authorization query</button><button class="button" id="authorization-query-retry" type="button" hidden>Retry authorization query</button></div><p id="authorization-query-status" role="status" tabindex="-1">Loading saved revisions…</p></form><div id="authorization-results"></div><section id="authorization-detail" aria-label="Selected authorization revision"></section></section>${viewer?'<p class="alert">Viewer access is read-only. Select a revision to inspect its safe project aliases.</p>':`<form id="authorization-form" class="card authorization-panel"><h2>Author a synthetic catalog</h2><p id="authorization-parent-status">New catalog family</p><fieldset id="authorization-fields"><legend class="sr-only">Original authorization definition</legend><div class="grid2"><div class="field"><label for="authorization-name">Catalog title</label><input id="authorization-name" maxlength="100" required></div><div class="field"><label for="authorization-description">Description</label><input id="authorization-description" maxlength="500"></div></div><label><input id="authorization-cache" type="checkbox"> Record this run's synthetic authorization cache</label><p class="hint">StationTest · OCPP 1.6J · One active transaction per selected test alias. No physical local list is installed.</p><div class="table-scroll" role="region" tabindex="0" aria-label="Synthetic authorization aliases · Scrollable table"><table><caption class="sr-only">Synthetic authorization aliases</caption><thead><tr><th>Project alias</th><th>Base status</th><th>Accepted expiry (UTC)</th><th>Action</th></tr></thead><tbody id="authorization-entries"></tbody></table></div><div class="actions"><button class="button small" id="authorization-add" type="button">Add test alias</button><button class="button small" id="authorization-new" type="button">Start a new family from this draft</button></div><p class="hint">Use LAB_ plus up to 16 letters, digits or underscores. Case-insensitive duplicates are rejected. Expired is derived from the admitted synthetic clock, not today's wall time. ConcurrentTx requires a real already-active internal transaction.</p><div class="actions"><button class="button" id="authorization-validate" type="button">Validate draft</button><button class="button primary" id="authorization-save" type="submit">Save immutable catalog</button></div></fieldset><button class="button" id="authorization-resolve" type="button" hidden>Resolve original save</button><p id="authorization-save-status" role="status" tabindex="-1"></p><p id="authorization-storage-status" class="hint" role="status"></p><div id="authorization-receipt"></div></form>`}`;
}
export function bindAuthorizationCatalog(request:Request,viewer:boolean,principal:string):void{
 const query=document.getElementById('authorization-query') as HTMLFormElement|null;if(!query)return;
 const panel=query.closest<HTMLElement>('.authorization-panel')!;
 const onDenied=()=>{
  if(!query.isConnected)return;
  document.getElementById('authorization-form')?.remove();
  panel.innerHTML='<h2 tabindex="-1">Current authorization catalog access is unavailable</h2><p>Check access again after your workspace role is restored. A retained request must be resolved before editing.</p><a class="button" href="'+e(base)+'/test-authorizations">Check current access</a>';
  panel.querySelector('h2')!.focus();
 };
 const unsubscribe=onCurrentAuthUnavailable(onDenied);
 window.addEventListener('pagehide',unsubscribe,{once:true});
 const results=document.getElementById('authorization-results')!,detail=document.getElementById('authorization-detail')!,queryStatus=document.getElementById('authorization-query-status')!,queryRetry=document.getElementById('authorization-query-retry') as HTMLButtonElement;
 const store=document.getElementById('authorization-store') as HTMLSelectElement,search=document.getElementById('authorization-query-text') as HTMLInputElement;
 const form=document.getElementById('authorization-form') as HTMLFormElement|null,fields=document.getElementById('authorization-fields') as HTMLFieldSetElement|null,entries=document.getElementById('authorization-entries');
 const saveStatus=document.getElementById('authorization-save-status'),storageStatus=document.getElementById('authorization-storage-status'),save=document.getElementById('authorization-save') as HTMLButtonElement|null,resolve=document.getElementById('authorization-resolve') as HTMLButtonElement|null;
 let queryGeneration=0,detailGeneration=0,draftGeneration=0,parent='',busy=false,uncertain=false,dirty=true;
 let pending:{resource:string;body:string;key:string}|null=null,lastQuery=new URLSearchParams({store:'StationTest'}),hasResults=false;
 const storageKey=principal?'evlab-authorization-draft:'+encodeURIComponent(principal)+':'+base:'';
 const errorText=(error:any)=>(error instanceof Error?error.message:'Authorization action unavailable.')+Object.entries(error?.fieldErrors || {}).slice(0,8).map(([field,message])=>' '+field+': '+String(message).slice(0,200)).join('');
 const announce=(text:string)=>{if(saveStatus){saveStatus.textContent=text;saveStatus.focus();}};
 const read=():any=>({revision:'local-authorization-catalog@1',name:(document.getElementById('authorization-name') as HTMLInputElement).value,description:(document.getElementById('authorization-description') as HTMLInputElement).value,store:'StationTest',protocol:'OCPP 1.6J',cacheEnabled:(document.getElementById('authorization-cache') as HTMLInputElement).checked,entries:Array.from(entries!.querySelectorAll<HTMLTableRowElement>('tr')).map(row=>({alias:(row.querySelector('[data-alias]') as HTMLInputElement).value,status:(row.querySelector('[data-status]') as HTMLSelectElement).value,concurrency:'single-active',...((row.querySelector('[data-expiry]') as HTMLInputElement).value?{expiresAt:(row.querySelector('[data-expiry]') as HTMLInputElement).value}:{})}))});
 const persist=()=>{if(!storageKey || !form)return;try{const value=JSON.stringify({definition:read(),parent,pending});if(value.length>32768)throw new Error();sessionStorage.setItem(storageKey,value);storageStatus!.textContent='Draft retained in this account/workspace tab. No run has been dispatched.';}catch{storageStatus!.textContent='Tab draft storage unavailable. Keep this page open to retain edits and any original request key.';}};
 const controls=()=>{if(!fields || !save || !resolve)return;
  results.querySelectorAll<HTMLButtonElement>('[data-revise]').forEach(button=>button.disabled=busy || uncertain);
  fields.disabled=busy || uncertain;save.disabled=!dirty;resolve.hidden=!uncertain;resolve.disabled=busy;};
 const changed=()=>{draftGeneration++;dirty=true;controls();persist();};
 const rows=(values:any[])=>{
  entries!.innerHTML=values.map((entry:any,index:number)=>`<tr><td><label class="sr-only" for="test-alias-${index}">Project alias ${index+1}</label><input id="test-alias-${index}" data-alias maxlength="20" pattern="[Ll][Aa][Bb]_[A-Za-z0-9_]{1,16}" value="${e(entry.alias)}" required></td><td><label class="sr-only" for="test-status-${index}">Base status ${index+1}</label><select id="test-status-${index}" data-status>${['Accepted','Blocked','Invalid'].map(status=>`<option${entry.status===status?' selected':''}>${status}</option>`).join('')}</select></td><td><label class="sr-only" for="test-expiry-${index}">Accepted expiry ${index+1}</label><input id="test-expiry-${index}" data-expiry maxlength="24" placeholder="2026-01-01T00:00:04.000Z" value="${e(entry.expiresAt || '')}" ${entry.status!=='Accepted'?'disabled':''}></td><td><button class="button small" data-remove="${index}" type="button" ${values.length===1?'disabled':''}>Remove alias ${index+1}</button></td></tr>`).join('');
  entries!.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach(button=>button.addEventListener('click',()=>{const current=read(),index=Number(button.dataset.remove);
   if(current.entries.length<=1)return;
   current.entries.splice(index,1);
   rows(current.entries);
   changed();
   entries!.querySelectorAll<HTMLInputElement>('[data-alias]')[Math.min(index,current.entries.length-1)].focus();}));
  entries!.querySelectorAll<HTMLSelectElement>('[data-status]').forEach(select=>select.addEventListener('change',()=>{const expiry=select.closest('tr')!.querySelector<HTMLInputElement>('[data-expiry]')!;expiry.disabled=select.value!=='Accepted';if(expiry.disabled)expiry.value='';changed();}));
 };
 const fill=(definition:any,revision='')=>{parent=revision;(document.getElementById('authorization-name') as HTMLInputElement).value=definition.name;(document.getElementById('authorization-description') as HTMLInputElement).value=definition.description;(document.getElementById('authorization-cache') as HTMLInputElement).checked=definition.cacheEnabled;rows(definition.entries);document.getElementById('authorization-parent-status')!.textContent=revision?'New revision based on '+revision:'New catalog family';save!.textContent=revision?'Save next immutable revision':'Save immutable catalog';dirty=true;controls();};
 const clearDetail=()=>{
  detailGeneration++;
  detail.replaceChildren();
 };
 const inspect=async(expected:any,revise=false)=>{
  if(revise && (viewer || busy || uncertain))return;
  clearDetail();
  const own=detailGeneration,stamp=draftGeneration,id=expected.revisionId,trigger=document.activeElement;
  queryStatus.textContent='Checking exact revision '+id+'…';
  try{const item=await request(api+'/authorization-catalogs/'+encodeURIComponent(id));if(own!==detailGeneration || !query.isConnected)return;
   checkRevision(item,expected);
   detail.innerHTML=`<h3 tabindex="-1">${e(item.definition.name)} · Revision ${e(item.revision)}</h3><p>${e(item.definition.description)}</p><p class="mono">${e(item.revisionId)}</p><p>StationTest · OCPP 1.6J · ${item.definition.entries.length} synthetic alias(es)</p><pre tabindex="0" role="region" aria-label="Selected original authorization definition">${e(JSON.stringify(item.definition,null,2))}</pre>`;queryStatus.textContent='Exact catalog revision reviewed.';
   if(document.activeElement===trigger)detail.querySelector<HTMLElement>('h3')!.focus();
   if(revise){if(stamp!==draftGeneration || busy || uncertain || document.activeElement!==detail.querySelector('h3')){
    saveStatus!.textContent='The draft changed or review focus moved. Your edits and original request are retained.';
    return;
   }fill(item.definition,item.revisionId);changed();(document.getElementById('authorization-name') as HTMLInputElement).focus();}
  }catch(error){
   if(denied(error))return onDenied();
   if(own===detailGeneration && query.isConnected){
    queryStatus.textContent=errorText(error)+' No current detail is available. Review that revision again.';
    if(document.activeElement===trigger)queryStatus.focus();
   }
  }
 };
 const load=async(params:URLSearchParams,focus=false)=>{
  const trigger=document.activeElement;
  clearDetail();
  results.replaceChildren();
  const own=++queryGeneration;lastQuery=new URLSearchParams(params);store.disabled=true;search.disabled=true;query.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=true);queryStatus.textContent=hasResults?'Refreshing query. Previous revisions are stale.':'Loading authorization revisions…';if(hasResults)results.setAttribute('data-stale','true');
  try{const page=await request(api+'/authorization-catalogs?'+params.toString());if(own!==queryGeneration || !query.isConnected)return;checkCatalog(page,params);store.value=page.query.store;search.value=page.query.q;results.removeAttribute('data-stale');hasResults=true;queryRetry.hidden=true;
   results.innerHTML=`<p class="alert">${e(page.source.store)} · ${e(page.source.status)}. ${e(page.source.meaning)}</p><p>${page.returnedCount} loaded / ${page.matchedCount===null?'Unknown':page.matchedCount} matching revision(s).${page.truncated?' Newest 200 shown; narrow the title query.':''}</p>${page.items.length?`<div class="table-scroll" role="region" tabindex="0" aria-label="Saved authorization revisions · Scrollable table"><table><caption class="sr-only">Saved authorization revisions</caption><thead><tr><th>Title / description</th><th>Revision / aliases</th><th>Action</th></tr></thead><tbody>${page.items.map((item:any)=>`<tr><td>${e(item.definition.name)}<small>${e(item.definition.description)}</small></td><td>${e(item.revisionId)}<small>${item.definition.entries.length} alias(es) · Cache ${item.definition.cacheEnabled?'enabled':'disabled'}</small></td><td><button class="button small" data-review="${e(item.revisionId)}">Review revision ${e(item.revision)}</button>${viewer?'':`<button class="button small" data-revise="${e(item.revisionId)}">Revise ${e(item.revision)}</button>`}</td></tr>`).join('')}</tbody></table></div>`:'<p>No available revisions returned for this query. An unavailable store is not a complete empty inventory.</p>'}`;
   const revisions=new Map<string,any>(page.items.map((item:any)=>[item.revisionId,item]));
   results.querySelectorAll<HTMLButtonElement>('[data-review],[data-revise]').forEach(button=>{
    const revision=revisions.get(button.dataset.review??button.dataset.revise!);
    button.addEventListener('click',()=>void inspect(revision,!!button.dataset.revise));
   });
   controls();queryStatus.textContent='Authorization query loaded.';if(focus && (document.activeElement===trigger || document.activeElement===document.body))queryStatus.focus();
  }catch(error){if(denied(error))return onDenied();if(own!==queryGeneration || !query.isConnected)return;queryRetry.hidden=false;queryStatus.textContent=errorText(error)+' Store count is Unknown. Retry the exact query.';if(document.activeElement===trigger || document.activeElement===document.body)queryStatus.focus();}
  finally{if(own===queryGeneration){store.disabled=false;search.disabled=false;query.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=false);}}
 };
 query.addEventListener('submit',event=>{event.preventDefault();void load(new URLSearchParams({store:store.value,q:search.value}),true);});queryRetry.addEventListener('click',()=>void load(lastQuery,true));
 if(form && !viewer){
  fill(original());
  if(storageKey)try{const text=sessionStorage.getItem(storageKey);if(text && text.length<=32768){const restored=JSON.parse(text);if(restored.definition?.revision==='local-authorization-catalog@1' && Array.isArray(restored.definition.entries) && restored.definition.entries.length>=1 && restored.definition.entries.length<=64 && typeof restored.definition.name==='string' && typeof restored.definition.description==='string' && typeof restored.definition.cacheEnabled==='boolean' && typeof restored.parent==='string' && /^(?:[A-Za-z0-9][A-Za-z0-9@_.-]{0,127})?$/.test(restored.parent)){fill(restored.definition,restored.parent);if(restored.pending && /^authorization-catalogs(?:\/[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}\/revisions)?$/.test(restored.pending.resource) && typeof restored.pending.body==='string' && new TextEncoder().encode(restored.pending.body).byteLength<=16384 && /^[a-f0-9-]{36}$/.test(restored.pending.key)){pending=restored.pending;uncertain=true;}announce(uncertain?'Original unresolved save restored. Resolve that exact request before editing or saving other work.':'Tab draft restored. Nothing saved or dispatched.');controls();}}}catch{storageStatus!.textContent='Draft storage unavailable; keep this tab open.';}
  form.addEventListener('input',changed);form.addEventListener('change',changed);
  document.getElementById('authorization-add')!.addEventListener('click',()=>{const definition=read();if(definition.entries.length>=64){announce('The local bound is 64 synthetic aliases.');return;}const names=new Set(definition.entries.map((entry:any)=>entry.alias.toUpperCase()));
   let suffix=definition.entries.length;
   while(names.has('LAB_NEW_'+suffix))suffix++;
   definition.entries.push({alias:'LAB_NEW_'+suffix,status:'Accepted',concurrency:'single-active'});rows(definition.entries);changed();entries!.querySelector<HTMLInputElement>('tr:last-child [data-alias]')?.focus();});
  document.getElementById('authorization-new')!.addEventListener('click',()=>{fill(read());changed();announce('New family draft. Existing saved revisions are unchanged.');});
  document.getElementById('authorization-validate')!.addEventListener('click',async()=>{if(busy || uncertain || !form.reportValidity())return;busy=true;controls();try{await request(api+'/authorization-catalogs/validate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(read())});if(form.isConnected)announce('Valid original draft. Nothing saved or dispatched.');}catch(error){if(denied(error))return onDenied();if(form.isConnected)announce(errorText(error));}finally{busy=false;controls();}});
  const submit=async()=>{
   if(busy || !uncertain && !form.reportValidity())return;
   if(!pending){const body=JSON.stringify(read());if(new TextEncoder().encode(body).byteLength>16384){announce('Keep this original definition within the 16 KiB request bound.');return;}pending={resource:parent?'authorization-catalogs/'+parent+'/revisions':'authorization-catalogs',body,key:crypto.randomUUID()};}
   busy=true;controls();persist();announce(uncertain?'Resolving the exact original save…':'Saving immutable revision…');
   try{const saved=await request(api+'/'+pending.resource,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':pending.key},body:pending.body});if(!form.isConnected)return;
    checkRevision(saved);
    if(saved.parentRevisionId!==(parent||null) || JSON.stringify(authorizationInput(saved.definition))!==JSON.stringify(authorizationInput(JSON.parse(pending.body))))throw new Error('The save receipt does not confirm the original catalog parent.');
    pending=null;uncertain=false;fill(saved.definition,saved.revisionId);dirty=false;document.getElementById('authorization-receipt')!.innerHTML=`<p>Saved <strong class="mono">${e(saved.revisionId)}</strong>. Existing station/run references are unchanged.</p><a class="button" href="${base}/runs">Prepare a run with this revision</a>`;if(storageKey)try{sessionStorage.removeItem(storageKey);}catch{}announce('Immutable authorization revision saved. Edit it to prepare another revision, or explicitly start a new family.');void load(new URLSearchParams({store:'StationTest'}));}
   catch(error){if(denied(error))return onDenied();if(!form.isConnected)return;const status=Number((error as any)?.status || 0);uncertain=status===0 || status>=500;if(!uncertain)pending=null;announce(errorText(error)+(uncertain?' The outcome is uncertain. Resolve the original save with its retained body and request key.':' Keep this draft and review its fields, current parent or access.'));persist();}
   finally{busy=false;controls();}
  };
  form.addEventListener('submit',event=>{event.preventDefault();void submit();});resolve!.addEventListener('click',()=>void submit());controls();
 }
 void load(lastQuery);
}

export async function authorizationRunFields(request:Request,draft:any):Promise<string>{
 const page=await request(api+'/authorization-catalogs');
 checkCatalog(page,new URLSearchParams());
 const items=[...page.items];
 if(draft.authorizationSelection)authorizationSelection(draft.authorizationSelection);
 if(draft.authorizationSelection && !items.some((item:any)=>item.revisionId===draft.authorizationSelection.catalogRevisionId)){
  const id=draft.authorizationSelection.catalogRevisionId;
  const item=await request(api+'/authorization-catalogs/'+encodeURIComponent(id));
  checkRevision(item);
  if(item.revisionId!==id)throw new Error('The exact saved authorization revision is unavailable. No replacement was selected.');
  items.push(item);
 }
 if(draft.authorizationSelection && !items.find((item:any)=>item.revisionId===draft.authorizationSelection.catalogRevisionId)?.definition.entries.some((entry:any)=>entry.alias===draft.authorizationSelection.alias))throw new Error('The original synthetic authorization alias is unavailable. No replacement was selected.');
 return `<fieldset class="authorization-run-selection"><legend>Synthetic authorization (optional)</legend><div class="grid2"><div class="field"><label for="run-authorization-catalog">Exact catalog revision</label><select id="run-authorization-catalog"><option value="">Use saved legacy reference profile</option>${items.map((item:any)=>`<option value="${e(item.revisionId)}" data-aliases="${e(JSON.stringify(item.definition.entries.map((entry:any)=>entry.alias)))}" ${draft.authorizationSelection?.catalogRevisionId===item.revisionId?'selected':''}>${e(item.definition.name)} · ${e(item.revisionId)}</option>`).join('')}</select></div><div class="field"><label for="run-authorization-alias">Project test alias</label><select id="run-authorization-alias" required data-original="${e(draft.authorizationSelection?.alias || '')}"></select></div></div><p class="hint" id="run-authorization-hint">An explicit selection seals this exact definition and alias. It cannot claim unchanged original regression-case coverage. No wire identifier is entered here.</p><a href="${base}/test-authorizations">Inspect or author synthetic revisions</a></fieldset>`;
}
export function bindAuthorizationRunSelection():void{
 const catalog=document.getElementById('run-authorization-catalog') as HTMLSelectElement|null,alias=document.getElementById('run-authorization-alias') as HTMLSelectElement|null;if(!catalog || !alias)return;
 let initial=true;
 const sync=()=>{const chosen=catalog.selectedOptions[0],values:string[]=catalog.value?JSON.parse(chosen.dataset.aliases || '[]'):[];alias.innerHTML='<option value="">Select a project alias</option>'+values.map(value=>`<option ${initial && alias.dataset.original===value?'selected':''}>${e(value)}</option>`).join('');alias.disabled=!catalog.value;const caseSelect=document.getElementById('run-catalog-case') as HTMLSelectElement|null;if(caseSelect){if(catalog.value)caseSelect.value='';caseSelect.disabled=!!catalog.value;}initial=false;};
 catalog.addEventListener('change',sync);sync();
}
export function authorizationEvidencePanel(run:any,expired:boolean):string{
 const fixture=run.snapshot.testIdentityFixture;if(!fixture || typeof fixture!=='object')return '';
 const state=run.referenceState?.testIdentity,operations=run.fixtureOperations || [];
 return `<section class="card authorization-panel"><h2>Synthetic authorization and test cache</h2><p>Selected ${e(fixture.catalogRevisionId)} · ${e(fixture.alias)}. The original immutable definition remains bound to this run.</p>${expired?'<p>Runtime observations and reset evidence expired under the seven-day policy.</p>':state?`<p>Logical clock ${e(state.logicalAt)} · ${e(state.eventOrdinal)} fixture event(s) · ${e(state.resetRevision)} recorded reset(s).</p><p>${e(state.meaning)}</p><p>Cache recording ${state.cacheEnabled?'enabled':'disabled'} · ${state.cacheEntries.length} retained entry/entries.</p>${state.cacheEntries.length?`<div class="table-scroll" role="region" tabindex="0" aria-label="Run-owned synthetic cache · Scrollable table"><table><caption class="sr-only">Run-owned synthetic cache</caption><thead><tr><th>Alias</th><th>Current / observed status</th><th>Source / logical observation</th><th>Expiry / eligibility</th></tr></thead><tbody>${state.cacheEntries.map((entry:any)=>`<tr><td>${e(entry.alias)}</td><td>${e(entry.status)}<small>Observed ${e(entry.observedStatus)}</small></td><td>${e(entry.sourceAction)}<small>${e(entry.observedAt)}</small></td><td>${e(entry.expiryDate || 'No expiry supplied')}<small>${entry.eligible?'Eligible synthetic cache entry':'Ineligible synthetic cache entry'}</small></td></tr>`).join('')}</tbody></table></div>`:''}<h3>Fixture-control journal</h3>${operations.length?`<div class="table-scroll" role="region" tabindex="0" aria-label="Test cache reset journal · Scrollable table"><table><caption class="sr-only">Test cache reset journal</caption><thead><tr><th>Step / operation</th><th>Entries before → after</th><th>Logical / recorded time</th></tr></thead><tbody>${operations.map((op:any)=>`<tr><td>${op.stepIndex} · ${e(op.kind)}</td><td>${op.beforeCount} → ${op.afterCount}</td><td>${e(op.logicalAt)}<small>${e(op.recordedAt)}</small></td></tr>`).join('')}</tbody></table></div>`:'<p>No fixture-reset operation has been recorded. Required missing evidence blocks the current gate.</p>'}`:'<p>No retained run-owned authorization/cache observation is available yet. Missing state is not reconstructed.</p>'}<p class="hint">Fixture cache resets are separate internal operations. No OCPP ClearCache message, physical device cache or installed local list is claimed.</p><details><summary>Admitted original synthetic definition</summary><pre tabindex="0" role="region" aria-label="Admitted synthetic authorization definition">${e(JSON.stringify(fixture.definition,null,2))}</pre></details></section>`;
}
