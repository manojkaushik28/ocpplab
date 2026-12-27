import type {Ocpp201Capability} from '../../packages/contracts/ocpp201_capability.js';
import {MODEL201_FORMAT,model201Input} from '../../packages/contracts/ocpp201_resources.js';
import type {Model201Input,FamilyResource201,ResourceList201} from '../../packages/contracts/ocpp201_resources.js';
import {OCPP201_INTERNAL_PROTOCOL as protocol,OCPP201_INTERNAL_BASELINE as baselineId,OCPP201_INTERNAL_PROFILE as profile} from '../../packages/contracts/ocpp201_runtime.js';

// Keep module import/render free of bridge initialization and global DOM/IO.
export function escapeOriginal201Html(value:unknown):string{return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));}
const e=escapeOriginal201Html;
/** Explicitly mounted only after the caller qualifies the actual capability.
 * namespace is an opaque, nonsecret actor/session tag, never an authority token.
 */
export type OriginalCapability201=Ocpp201Capability;
export type Ocpp201AuthoringContext={apiBase:string;principal:string;role:string;namespace:string;capability?:OriginalCapability201};
export type Ocpp201AuthoringRequest=(path:string,options?:RequestInit)=>Promise<unknown>;
export type Ocpp201AuthoringBinding={dispose():void};
type Definition={name:string;description:string;protocol:string;baselineId:string;profile:string};
type Pending={resource:string;body:string;key:string;parent:string};
export type OriginalResourceEditor201<D extends Definition>={
 kind:'models'|'suites';title:string;description:string;resourceFormat:string;listFormat:string;
 fields(namespace:string):string;initialDraft():string;readDraft(host:HTMLElement):string;
 fillDraft(host:HTMLElement,draft:string):void;parseDraft(draft:string):D;
 normalize(value:unknown):D;focusDraft(host:HTMLElement):void;validate:boolean;
};
const actions201=['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'];
const operations201=['models201.list','models201.get','models201.create','models201.revise','targets201.list','stations201.list','stations201.get','stations201.create','stations201.rebind','stations201.archive','suites201.list','suites201.get','suites201.create','suites201.revise','runs201.list','runs201.get','runs201.create','runs201.cancel','runs201.frames','runs201.report','runs201.journal','protocol201.validate'];
export function availableCapability201(context:Ocpp201AuthoringContext,raw:unknown=context.capability,now=Date.now()):raw is OriginalCapability201{
 const value=raw as OriginalCapability201,scope=/^\/v1\/workspaces\/([^/]+)\/environments\/([^/]+)$/.exec(context.apiBase),at=Date.parse(value?.evaluatedAt);
 return !!scope&&!!value&&['local-ocpp201-capability@1','local-ocpp201-capability@2'].includes(value.format)&&value.protocol===protocol&&value.baselineId===baselineId&&value.profile===profile&&value.workspaceId===scope[1]&&value.environmentId===scope[2]&&value.validForMs===30000&&Number.isFinite(at)&&at<=now&&now-at<30000&&value.source?.state==='Available'&&value.source.reasonCode===null&&value.qualification==='InternalFiveActionSubset'&&value.formats?.model===MODEL201_FORMAT&&value.formats.suite==='local-ocpp201-suite@1'&&typeof value.runnerEnabled==='boolean'&&typeof value.canExport==='boolean'&&Array.isArray(value.actions)&&value.actions.length===5&&new Set(value.actions).size===5&&actions201.every(action=>value.actions.includes(action))&&Array.isArray(value.allowedOperations)&&value.allowedOperations.length<=(value.format==='local-ocpp201-capability@2'?22:21)&&new Set(value.allowedOperations).size===value.allowedOperations.length&&value.allowedOperations.every(operation=>operations201.includes(operation)&&(value.format==='local-ocpp201-capability@2'||operation!=='runs201.journal'));
}
export function permitted201(context:Ocpp201AuthoringContext,operation:string):boolean{return availableCapability201(context)&&context.capability!.allowedOperations.includes(operation)&&(operation!=='runs201.report'||context.capability!.canExport);}
function operation201(context:Ocpp201AuthoringContext,path:string,method:string):string{
 if(!path.startsWith(context.apiBase+'/ocpp201/')||/[?#]/.test(path))return '';
 let part:string;try{const segments=path.slice((context.apiBase+'/ocpp201/').length).split('/').map(segment=>decodeURIComponent(segment));if(segments.some(segment=>/[\/\\?#]/.test(segment)))return '';part=segments.join('/');}catch{return '';}
 const match=/^(models|suites|stations|runs|targets)(?:\/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127}))?(?:\/(revisions|rebind|archive|cancel|frames|report|journal))?$/.exec(part);
 if(!match)return '';
 const [,kind,id,action]=match;
 if(method==='GET')return kind+'201.'+(action==='frames'||action==='report'||action==='journal'?action:!action?(id?'get':'list'):'');
 if(method!=='POST'||kind==='targets')return '';
 return kind+'201.'+(!id&&!action?'create':id&&action==='revisions'&&(kind==='models'||kind==='suites')?'revise':id&&kind==='stations'&&['rebind','archive'].includes(action)?action:id&&kind==='runs'&&action==='cancel'?'cancel':'');
}
/** Caller supplies safe scoped paths. Refresh before every write, never replay
 * a competing mutation or substitute a legacy operation when access changes. */
export function capabilityRequest201(context:Ocpp201AuthoringContext,request:Ocpp201AuthoringRequest):Ocpp201AuthoringRequest{
 return async(path,options={})=>{
  const method=(options.method||'GET').toUpperCase(),operation=operation201(context,path,method);
  if(!operations201.includes(operation))throw Object.assign(new Error('This exact OCPP 2.0.1 operation is unavailable.'),{status:403,code:'ACCESS_DENIED'});
  if(!availableCapability201(context)||method==='POST'){
   const raw=await request(context.apiBase),next=(raw as any)?.ocpp201;
   context.capability=next;
   if(!availableCapability201(context))throw Object.assign(new Error('Current scoped OCPP 2.0.1 capability is unavailable or stale. Refresh access before continuing.'),{status:503,code:'CAPABILITY_UNAVAILABLE'});
  }
  if(method==='POST'&&!['Administrator','Operator'].includes(context.role)||!permitted201(context,operation))throw Object.assign(new Error('The current grant does not permit this exact action.'),{status:403,code:'ACCESS_DENIED'});
  if(operation==='runs201.create'&&!context.capability!.runnerEnabled)throw Object.assign(new Error('Local execution is disabled. Keep any original request retained until execution becomes available.'),{status:503,code:'EXECUTION_UNAVAILABLE'});
  return request(path,options);
 };
}

const bytes=(value:string)=>new TextEncoder().encode(value).byteLength;
const maxBody=16384,maxDraft=32768;
const revisionPattern=/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/;
const object=(value:unknown):value is Record<string,unknown>=>value!==null && typeof value==='object' && !Array.isArray(value);
const writer=(context:Ocpp201AuthoringContext)=>['Administrator','Operator'].includes(context.role) && !!context.principal;
function checkContext(context:Ocpp201AuthoringContext):void{
 if(!/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(context.namespace) || !/^\/v1\/workspaces\/[A-Za-z0-9-]{1,64}\/environments\/[A-Za-z0-9_-]{1,64}$/.test(context.apiBase) || context.principal.length>512)throw new Error('A scoped authoring context and unique namespace are required.');
}
function exactContext(value:Record<string,unknown>):boolean{return value.protocol===protocol && value.baselineId===baselineId && value.profile===profile;}
function diagnostic(error:unknown):string{
 const value=error as {message?:unknown;fieldErrors?:unknown};
 const message=typeof value?.message==='string'?value.message.slice(0,500):'The original definition source is unavailable.';
 const fields=object(value?.fieldErrors)?Object.entries(value.fieldErrors).slice(0,8).map(([key,text])=>key.slice(0,120)+': '+String(text).slice(0,200)).join(' '):'';
 return message+(fields?' '+fields:'');
}
function statusCode(error:unknown):number{return Number((error as {status?:unknown})?.status)||0;}
function denied(error:unknown):boolean{return [401,403].includes(statusCode(error));}
function knownRollback(error:unknown):boolean{
 const value=error as {code?:unknown},status=statusCode(error);
 return status===400 && value?.code==='VALIDATION_FAILED' || status===409 && ['REVISION_CONFLICT','REVISION_LIMIT'].includes(String(value?.code));
}
function resource201<D extends Definition>(raw:unknown,editor:OriginalResourceEditor201<D>):FamilyResource201<D>{
 if(!object(raw) || !exactContext(raw) || raw.format!==editor.resourceFormat || typeof raw.revisionId!=='string' || !revisionPattern.test(raw.revisionId) || typeof raw.familyId!=='string' || !revisionPattern.test(raw.familyId) || !Number.isSafeInteger(raw.revision) || Number(raw.revision)<1 || Number(raw.revision)>10000 || raw.revisionId!==raw.familyId+'@'+raw.revision || !(raw.parentRevisionId===null || typeof raw.parentRevisionId==='string' && revisionPattern.test(raw.parentRevisionId)) || typeof raw.name!=='string' || raw.name.length>100 || raw.source!=='Simulated' || !(raw.createdAt===null || typeof raw.createdAt==='string') || !object(raw.availability) || !['Available','Unavailable'].includes(String(raw.availability.state)) || !(raw.availability.reason===null || typeof raw.availability.reason==='string') || typeof raw.runtimeCompatible!=='boolean')throw new Error('Resource identity or version context changed. No replacement was adopted.');
 if(raw.availability.state==='Available'){
  const definition=editor.normalize(raw.definition);
  if(!raw.runtimeCompatible || raw.name!==definition.name || typeof raw.fingerprint!=='string' || !/^[a-f0-9]{64}$/.test(raw.fingerprint))throw new Error('The original resource definition is unavailable.');
 }else if(raw.definition!==null || raw.fingerprint!==null || raw.runtimeCompatible!==false)throw new Error('Unavailable resource fields were inconsistent.');
 return raw as unknown as FamilyResource201<D>;
}
function page201<D extends Definition>(raw:unknown,editor:OriginalResourceEditor201<D>):ResourceList201<FamilyResource201<D>>{
 if(!object(raw) || !exactContext(raw) || raw.format!==editor.listFormat || !Array.isArray(raw.items) || raw.items.length>200 || !Number.isSafeInteger(raw.matchedCount) || Number(raw.matchedCount)<0 || raw.returnedCount!==raw.items.length || Number(raw.matchedCount)<raw.items.length || raw.truncated!==(Number(raw.matchedCount)>raw.items.length))throw new Error('The version-qualified inventory observation is inconsistent. Counts are unavailable.');
 const items=raw.items.map(item=>resource201(item,editor));if(new Set(items.map(item=>item.revisionId)).size!==items.length)throw new Error('The inventory contains repeated revision identities.');
 return {...raw,items} as unknown as ResourceList201<FamilyResource201<D>>;
}
export function originalResourceScreen201<D extends Definition>(context:Ocpp201AuthoringContext,editor:OriginalResourceEditor201<D>):string{
 checkContext(context);const ns=context.namespace,write=writer(context)&&(!context.capability||permitted201(context,editor.kind+'201.create')||permitted201(context,editor.kind+'201.revise'));
 if(context.capability&&!availableCapability201(context))return `<section><h1>${e(editor.title)}</h1><p role="status">Current version-qualified capability is unavailable or stale. Refresh the workspace before opening this editor.</p></section>`;
 return `<section data-ocpp201-authoring="${e(ns)}"><div class="console-page-heading"><div><h1>${e(editor.title)}</h1><p>${e(editor.description)}</p></div></div><p class="hint">${e(protocol)} · <code>${e(baselineId)}</code> · <code>${e(profile)}</code>. Original simulated definitions only. Saving does not open a connection or execute a protocol action.</p><section class="card"><h2>Saved immutable revisions</h2><div class="actions"><button type="button" class="button" data-refresh>Refresh revisions</button><button type="button" class="button" data-retry hidden>Retry exact inventory</button></div><p data-query-status role="status" tabindex="-1">Inventory not loaded.</p><div data-results></div><div data-detail></div><button type="button" class="button small" data-detail-retry hidden>Retry exact revision</button></section>${write?`<form class="card form-card" data-editor style="margin-top:24px"><h2>Author an immutable revision</h2><p data-parent class="hint" style="overflow-wrap:anywhere">New family</p><fieldset data-fields><legend class="sr-only">Original ${e(editor.kind)} definition</legend>${editor.fields(ns)}</fieldset><p data-storage role="status"></p><div class="actions">${editor.validate?'<button type="button" class="button" data-validate>Check draft locally</button>':''}<button type="submit" class="button primary" data-save>Save immutable revision</button><button type="button" class="button" data-new>Start new family from this draft</button><button type="button" class="button" data-storage-retry>Retry draft storage</button></div><button type="button" class="button" data-resolve hidden>Resolve exact original save</button><p data-save-status role="status" tabindex="-1"></p><div data-receipt></div></form>`:'<p class="hint">Read-only access. Authoring requires a current permitted Administrator or Operator.</p>'}</section>`;
}
export function bindOriginalResource201<D extends Definition>(root:HTMLElement,context:Ocpp201AuthoringContext,request:Ocpp201AuthoringRequest,editor:OriginalResourceEditor201<D>):Ocpp201AuthoringBinding{
 checkContext(context);
 if(context.capability&&!availableCapability201(context))return {dispose(){}};
 const originalRequest=request;
 const guarded:Ocpp201AuthoringRequest=async(path,options)=>{if(!active())throw new Error('This original editor was disposed.');const value=await originalRequest(path,{...options,signal:events.signal});if(!active())throw new Error('This original editor was disposed; retained request identity remains unchanged.');return value;};
 request=context.capability?capabilityRequest201(context,guarded):guarded;
 const host=(root.matches(`[data-ocpp201-authoring="${context.namespace}"]`)?root:root.querySelector<HTMLElement>(`[data-ocpp201-authoring="${context.namespace}"]`));
 if(!host)throw new Error('Mount the matching original authoring screen before binding.');
 const events=new AbortController(),on={signal:events.signal};let disposed=false;
 const active=()=>!disposed && host.isConnected;
 const find=<T extends Element=HTMLElement>(selector:string)=>{const element=host.querySelector<T>(selector);if(!element)throw new Error('Authoring control is unavailable.');return element;};
 const collection=context.apiBase+'/ocpp201/'+editor.kind,storageKey='evlab:ocpp201:'+context.namespace+':'+encodeURIComponent(context.principal)+':'+context.apiBase+':'+editor.kind;
 const results=find('[data-results]'),detail=find('[data-detail]'),queryStatus=find('[data-query-status]'),retry=find<HTMLButtonElement>('[data-retry]'),refresh=find<HTMLButtonElement>('[data-refresh]'),detailRetry=find<HTMLButtonElement>('[data-detail-retry]');
 const form=host.querySelector<HTMLFormElement>('[data-editor]');let parent='',draftGeneration=0,queryGeneration=0,detailGeneration=0,busy=false,loading=false,storageReady=false,storageBlocked=false,accessDenied=false,hasResults=false,pending:Pending|null=null,failedDetail:string|null=null;
 const say=(text:string,focus=true)=>{if(!active())return;const target=host.querySelector<HTMLElement>('[data-save-status]')||queryStatus;target.textContent=text;if(focus)target.focus();};
 const storageMessage=(text:string)=>{const target=host.querySelector('[data-storage]');if(target)target.textContent=text;};
 const controls=()=>{
  if(!form || !active())return;
  find<HTMLFieldSetElement>('[data-fields]').disabled=busy || !!pending || storageBlocked || accessDenied;
  for(const selector of ['[data-save]','[data-new]','[data-validate]']){const control=host.querySelector<HTMLButtonElement>(selector);if(control)control.disabled=busy || !!pending || storageBlocked || accessDenied || !storageReady;}
  const save=find<HTMLButtonElement>('[data-save]');if(context.capability)save.disabled=save.disabled||!permitted201(context,editor.kind+'201.'+(parent?'revise':'create'));
  const resolve=find<HTMLButtonElement>('[data-resolve]');resolve.hidden=!pending;resolve.disabled=busy || storageBlocked || accessDenied || !storageReady;
  find<HTMLButtonElement>('[data-storage-retry]').disabled=busy || storageBlocked;
  form.setAttribute('aria-busy',String(busy));
  find('[data-parent]').textContent=parent?'Next revision based on '+parent+' · Current parent is rechecked when saving.':'New family · No saved revision is changed.';
 };
 const persist=():boolean=>{
  if(!form || storageBlocked)return false;
  try{
   const draft=editor.readDraft(host);if(bytes(draft)>maxDraft)throw new Error();
   const text=JSON.stringify({version:1,namespace:context.namespace,apiBase:context.apiBase,principal:context.principal,kind:editor.kind,draft,parent,pending});
   if(bytes(text)>131072)throw new Error();sessionStorage.setItem(storageKey,text);if(sessionStorage.getItem(storageKey)!==text)throw new Error();
   storageReady=true;storageMessage(pending?'Original save resource, body and key retained in this account/environment tab. Resolve before editing.':'Draft retained in this account/environment tab. Nothing dispatched.');return true;
  }catch{storageReady=false;storageMessage(pending?'Recovery storage unavailable. Keep this page open; the exact original request remains in memory. Retry storage before resolution.':'Draft storage unavailable. Saving is blocked until this draft can be retained.');return false;}
 };
 const fill=(draft:string,nextParent:string)=>{editor.fillDraft(host,draft);parent=nextParent;draftGeneration++;controls();};
 const reviewMarkup=(item:FamilyResource201<D>)=>`<h3 tabindex="-1" style="overflow-wrap:anywhere">${e(item.name)} · Revision ${item.revision}</h3><p style="overflow-wrap:anywhere"><code>${e(item.revisionId)}</code> · ${e(item.availability.state)}</p>${item.definition?`<p>${e(item.definition.description)}</p>`:''}<p>${e(protocol)} · ${e(profile)}. ${editor.kind==='models'?'Physical capability unverified.':''} Definition availability is not a completed execution.</p><dl><div class="kv"><dt>Parent revision</dt><dd style="overflow-wrap:anywhere">${e(item.parentRevisionId??'No parent')}</dd></div><div class="kv"><dt>Original fingerprint</dt><dd class="mono" style="overflow-wrap:anywhere">${e(item.fingerprint??'Unavailable')}</dd></div></dl>${item.definition?`<details><summary>Inspect original saved definition</summary><pre tabindex="0" role="region" aria-label="Original ${e(editor.kind)} definition JSON">${e(JSON.stringify(item.definition,null,2))}</pre></details>`:`<p class="alert warn">Original definition unavailable: ${e(item.availability.reason??'Unknown reason')}. No replacement was selected.</p>`}`;
 const inspect=async(id:string,revise=false)=>{
  if(!revisionPattern.test(id))return;
  if(revise && (!form || busy || pending || storageBlocked || accessDenied)){say('Keep the current draft and resolve its original save before replacing it.');return;}
  const own=++detailGeneration,stamp=draftGeneration;failedDetail=id;detail.setAttribute('data-stale','true');queryStatus.textContent='Loading exact revision '+id+'…';
  try{
   const item=resource201(await request(collection+'/'+encodeURIComponent(id)),editor);if(!active() || own!==detailGeneration)return;if(item.revisionId!==id)throw new Error('The selected exact revision identity changed.');
   detail.innerHTML=reviewMarkup(item);detail.removeAttribute('data-stale');failedDetail=null;detailRetry.hidden=true;queryStatus.textContent='Exact revision loaded.';detail.querySelector<HTMLElement>('h3')?.focus();
   if(revise){if(stamp!==draftGeneration || busy || pending){say('The draft changed or a save began during review. Your draft and original request are retained.');return;}if(!item.definition || !item.runtimeCompatible){say('This original revision is unavailable. No draft was adopted.');return;}fill(JSON.stringify(item.definition,null,2),item.revisionId);persist();controls();editor.focusDraft(host);say('Exact revision adopted as the parent. Review your new immutable draft.',false);}
  }catch(error){if(!active() || own!==detailGeneration)return;detailRetry.hidden=false;queryStatus.textContent=diagnostic(error)+' Prior revision observation remains stale.';if(denied(error)){accessDenied=true;detail.textContent='Revision access unavailable.';results.textContent='Current inventory access unavailable. Counts Unknown.';hasResults=false;controls();}queryStatus.focus();}
 };
 const load=async(focus=false)=>{
  const own=++queryGeneration;loading=true;refresh.disabled=true;retry.disabled=true;host.setAttribute('aria-busy','true');if(hasResults)results.setAttribute('data-stale','true');queryStatus.textContent=hasResults?'Refreshing exact inventory. Prior rows and counts are stale.':'Loading exact version-qualified inventory; counts Unknown…';
  try{
   const page=page201(await request(collection),editor);if(!active() || own!==queryGeneration)return;
   accessDenied=false;hasResults=true;results.removeAttribute('data-stale');retry.hidden=true;
   results.innerHTML=`<p><strong>${page.returnedCount} loaded / ${page.matchedCount} matching immutable revisions</strong>. ${page.truncated?'Newest 200 shown; this is not the whole inventory.':'All matching revisions returned.'}</p>${page.items.length?`<div class="table-scroll" tabindex="0" role="region" aria-label="${e(editor.title)} · Scrollable table"><table><caption class="sr-only">${e(editor.title)} immutable revisions</caption><thead><tr><th>Title / description</th><th>Exact revision / availability</th><th>Actions</th></tr></thead><tbody>${page.items.map(item=>`<tr><td>${e(item.name)}<small>${e(item.definition?.description??'Definition unavailable')}</small></td><td><code>${e(item.revisionId)}</code><small>${e(item.availability.state)}</small></td><td><button type="button" class="button small" data-review="${e(item.revisionId)}">Review revision ${item.revision}</button>${form && item.runtimeCompatible&&(!context.capability||permitted201(context,editor.kind+'201.revise'))?`<button type="button" class="button small" data-revise="${e(item.revisionId)}">Revise ${item.revision}</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty-state"><h3>No saved revisions</h3><p>This successful scoped inventory is empty. '+(form?'Author a separate original definition below.':'An authorized writer can create an original definition.')+'</p></div>'}`;
   results.querySelectorAll<HTMLButtonElement>('[data-review]').forEach(button=>button.addEventListener('click',()=>void inspect(button.dataset.review!),on));results.querySelectorAll<HTMLButtonElement>('[data-revise]').forEach(button=>button.addEventListener('click',()=>void inspect(button.dataset.revise!,true),on));
   queryStatus.textContent='Current exact inventory loaded. Definition availability does not qualify protocol execution.';if(focus)queryStatus.focus();controls();
  }catch(error){if(!active() || own!==queryGeneration)return;retry.hidden=false;queryStatus.textContent=diagnostic(error)+(hasResults?' Prior rows and counts remain stale.':' No current source observation. Counts Unknown.');if(denied(error)){accessDenied=true;results.textContent='Inventory access unavailable. Counts Unknown.';detail.textContent='';hasResults=false;controls();}queryStatus.focus();}
  finally{if(active() && own===queryGeneration){loading=false;refresh.disabled=false;retry.disabled=false;host.removeAttribute('aria-busy');}}
 };
 refresh.addEventListener('click',()=>{if(!loading)void load(true);},on);retry.addEventListener('click',()=>{if(!loading)void load(true);},on);detailRetry.addEventListener('click',()=>{if(failedDetail)void inspect(failedDetail);},on);
 if(form && !writer(context)){for(const control of form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement|HTMLButtonElement>('input,textarea,select,button'))control.disabled=true;}
 if(form && writer(context)){
  fill(editor.initialDraft(),'');
  try{
   const text=sessionStorage.getItem(storageKey);
   if(text){
    if(bytes(text)>131072)throw new Error();const saved:unknown=JSON.parse(text);
    if(!object(saved) || saved.version!==1 || saved.namespace!==context.namespace || saved.apiBase!==context.apiBase || saved.principal!==context.principal || saved.kind!==editor.kind || typeof saved.draft!=='string' || bytes(saved.draft)>maxDraft || typeof saved.parent!=='string' || saved.parent!=='' && !revisionPattern.test(saved.parent))throw new Error();
    if(saved.pending!==null){
     const value=saved.pending;
     if(!object(value) || typeof value.resource!=='string' || typeof value.body!=='string' || bytes(value.body)>maxBody || typeof value.key!=='string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value.key) || typeof value.parent!=='string' || value.parent!==saved.parent || value.resource!==(value.parent?collection+'/'+encodeURIComponent(value.parent)+'/revisions':collection))throw new Error();
     editor.normalize(JSON.parse(value.body));pending={resource:value.resource,body:value.body,key:value.key,parent:value.parent};
    }
    fill(saved.draft,saved.parent);say(pending?'Original unresolved save restored. Resolve its exact body/resource/key before editing.':'Scoped tab draft restored. Nothing saved or dispatched.',false);
   }
  }catch{storageBlocked=true;storageMessage('Stored recovery data is unavailable or inconsistent. New writes are blocked to protect a possible original request. Keep the saved record and review exact server revisions.');}
  if(!storageBlocked)persist();controls();
  const changed=()=>{if(busy || pending || storageBlocked)return;draftGeneration++;host.querySelector('[data-receipt]')!.textContent='';say('Draft changed. Previous validation no longer applies.',false);persist();controls();};
  form.addEventListener('input',changed,on);form.addEventListener('change',changed,on);
  find<HTMLButtonElement>('[data-new]').addEventListener('click',()=>{if(busy || pending || storageBlocked)return;parent='';draftGeneration++;persist();controls();editor.focusDraft(host);say('New family selected from this draft. Existing revisions are unchanged.',false);},on);
  find<HTMLButtonElement>('[data-storage-retry]').addEventListener('click',()=>{if(busy || storageBlocked)return;persist();controls();},on);
  host.querySelector<HTMLButtonElement>('[data-validate]')?.addEventListener('click',()=>{
   if(busy || pending || accessDenied || storageBlocked || !form.reportValidity())return;
   try{const body=JSON.stringify(editor.parseDraft(editor.readDraft(host)));if(bytes(body)>maxBody)throw new Error('Keep this editor definition within 16 KiB.');say('Local typed definition check passed. No server validation, save or protocol execution occurred. Current sources and admission are checked by the service when requested.');}
   catch(error){say(diagnostic(error));}
  },on);
  const save=async()=>{
   if(busy || accessDenied || storageBlocked || !storageReady)return;const resolving=!!pending;
   if(!pending){
    if(!form.reportValidity())return;
    try{const body=JSON.stringify(editor.parseDraft(editor.readDraft(host)));if(bytes(body)>maxBody)throw new Error('Keep the definition within 16 KiB.');pending={resource:parent?collection+'/'+encodeURIComponent(parent)+'/revisions':collection,body,key:crypto.randomUUID(),parent};}
    catch(error){say(diagnostic(error));return;}
   }
   if(!persist()){controls();say('The original request could not be retained. No save was dispatched; retry storage with this page open.');return;}
   const original=pending;busy=true;controls();say(resolving?'Resolving the exact original save…':'Saving the immutable original definition…');
   try{
    const saved=resource201(await request(original.resource,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':original.key},body:original.body}),editor);
    if(!active())return;
    const parentParts=original.parent?original.parent.match(/^(.*)@([0-9]+)$/):null;
    if(original.parent && (!parentParts || saved.familyId!==parentParts[1] || saved.revision!==Number(parentParts[2])+1))throw new Error('The revision receipt does not continue the original parent identity.');
    if(!saved.definition || !saved.runtimeCompatible || saved.parentRevisionId!==(original.parent||null) || JSON.stringify(editor.normalize(saved.definition))!==JSON.stringify(editor.normalize(JSON.parse(original.body))))throw new Error('The save receipt did not match the original request. Resolve the original request again.');
    pending=null;fill(JSON.stringify(saved.definition,null,2),saved.revisionId);persist();
    find('[data-receipt]').innerHTML=`<p>Confirmed original receipt: <strong class="mono" style="overflow-wrap:anywhere">${e(saved.revisionId)}</strong>. Earlier references are unchanged. Refresh the scoped inventory to observe current availability.</p>`;
    say('Immutable revision receipt confirmed. No protocol action was executed.');void load();
   }catch(error){
    if(!active())return;const uncertain=resolving || !knownRollback(error);
    if(!uncertain)pending=null;if(denied(error))accessDenied=true;persist();
    say(diagnostic(error)+(uncertain?' Outcome remains unconfirmed. Keep the original body/resource/key and resolve only that request.':' The request was rejected. Draft and expected parent remain; review fields, access or the current parent explicitly.'));
   }finally{if(active()){busy=false;controls();}}
  };
  form.addEventListener('submit',event=>{event.preventDefault();void save();},on);find<HTMLButtonElement>('[data-resolve]').addEventListener('click',()=>void save(),on);
 }
 void load();
 return {dispose(){disposed=true;queryGeneration++;detailGeneration++;draftGeneration++;events.abort();}};
}

function modelDraft(value:unknown):string{
 const definition=model201Input(value);return JSON.stringify({...definition,maxPowerKw:String(definition.maxPowerKw),firmwareVersion:definition.firmwareVersion??''});
}
const initialModel:Model201Input={format:MODEL201_FORMAT,protocol,baselineId,profile,name:'Original 2.0.1 lab model',description:'Project-authored single EVSE / connector simulator definition.',kind:'AC',maxPowerKw:7.4,connectorType:'Type2',vendorName:'EV Charging Lab',wireModel:'Original AC 7.4',firmwareVersion:null};
const modelFields=['name','description','kind','maxPowerKw','connectorType','vendorName','wireModel','firmwareVersion'] as const;
const modelEditor:OriginalResourceEditor201<Model201Input>={
 kind:'models',title:'OCPP 2.0.1 station models',description:'Author and inspect separate immutable simulator definitions for the selected local profile.',resourceFormat:'local-ocpp201-model-resource@1',listFormat:'local-ocpp201-model-list@1',validate:false,
 initialDraft:()=>modelDraft(initialModel),normalize:model201Input,
 fields(ns){
  const input=(name:string,label:string,attributes:string)=>`<div class="field"><label for="${ns}-${name}">${label}</label><input id="${ns}-${name}" data-model-field="${name}" ${attributes}></div>`;
  const select=(name:string,label:string,values:string[])=>`<div class="field"><label for="${ns}-${name}">${label}</label><select id="${ns}-${name}" data-model-field="${name}">${values.map(value=>`<option>${value}</option>`).join('')}</select></div>`;
  return `<div class="grid2">${input('name','Title','required maxlength="100"')}${select('kind','Simulator kind',['AC','DC','Custom'])}${input('maxPowerKw','Declared power bound (kW)','type="number" required min="0" max="1000" step="any"')}${select('connectorType','Connector type',['Type2','CCS2','CHAdeMO','Custom'])}${input('vendorName','Simulated vendor','required maxlength="50" pattern="[ -~]+"')}${input('wireModel','Protocol model name','required maxlength="20" pattern="[ -~]+"')}${input('firmwareVersion','Firmware version (optional)','maxlength="50" pattern="[ -~]+"')}</div><div class="field"><label for="${ns}-description">Description</label><textarea id="${ns}-description" data-model-field="description" maxlength="500"></textarea></div><p class="hint">One virtual EVSE 1 / connector 1. AC uses Type2/Custom; DC uses CCS2/CHAdeMO/Custom. Blank firmware is saved as null. Protocol metadata is printable ASCII. Declared power is not measured power; physical capability is unverified.</p>`;
 },
 readDraft(host){const value:Record<string,string>={};for(const key of modelFields)value[key]=host.querySelector<HTMLInputElement>(`[data-model-field="${key}"]`)!.value;return JSON.stringify(value);},
 fillDraft(host,draft){
  const value:unknown=JSON.parse(draft);if(!object(value))throw new Error('The model draft is unavailable.');
  for(const key of modelFields){const raw=value[key];if(!(typeof raw==='string' || key==='maxPowerKw' && typeof raw==='number' || key==='firmwareVersion' && raw===null))throw new Error('The retained model field is unavailable.');host.querySelector<HTMLInputElement>(`[data-model-field="${key}"]`)!.value=raw===null?'':String(raw);}
 },
 parseDraft(draft){const value=JSON.parse(draft);if(!object(value))throw new Error('Enter an original model draft.');return model201Input({...value,format:MODEL201_FORMAT,protocol,baselineId,profile,maxPowerKw:Number(value.maxPowerKw),firmwareVersion:value.firmwareVersion===''?null:value.firmwareVersion});},
 focusDraft(host){host.querySelector<HTMLInputElement>('[data-model-field="name"]')?.focus();}
};
export const ocpp201ModelsScreen=(context:Ocpp201AuthoringContext):string=>originalResourceScreen201(context,modelEditor);
export const bindOcpp201Models=(root:HTMLElement,context:Ocpp201AuthoringContext,request:Ocpp201AuthoringRequest):Ocpp201AuthoringBinding=>bindOriginalResource201(root,context,request,modelEditor);
