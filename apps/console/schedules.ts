import {authRequest,onCurrentAuthUnavailable} from './auth.js';
import {api,base} from './context.js';
import {escapeHtml as e} from '../website/src/bridge.js';
type Inventory={available:boolean;items:any[]};
type Sources={stations:Inventory;suites:Inventory;credentials:Inventory};
type Authority={principal:string;role:string};
const validId=(value:unknown):value is string=>typeof value==='string' && /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(value);
const unavailable=():Inventory=>({available:false,items:[]});
const inventory=(value:any):Inventory=>{if(!value||!Array.isArray(value.items))throw new Error('INVENTORY_UNAVAILABLE');return{available:true,items:value.items};};
const eligible=(c:any)=>!c.revokedAt&&c.roleCeiling==='Operator'&&typeof c.expiresAt==='string'&&Number.isFinite(Date.parse(c.expiresAt))&&Date.parse(c.expiresAt)>Date.now()&&Array.isArray(c.scopes)&&c.scopes.includes('write')&&Array.isArray(c.allowedOperations)&&c.allowedOperations.includes('runs.create');
async function readAuthority():Promise<Authority>{
 const [session,environment]=await Promise.all([authRequest('/api/auth/session'),authRequest(api)]);
 const scoped='/v1/workspaces/'+environment?.workspaceId+'/environments/'+environment?.environmentId;
 if(typeof session?.identity!=='string'||!session.identity||scoped!==api||!['Administrator','Operator'].includes(environment?.role)){
  throw Object.assign(new Error('Current schedule access changed.'),{status:403});
 }
 return {principal:session.identity,role:environment.role};
}
async function readSources():Promise<Sources>{
 const paths=['/stations','/suites?limit=200','/credentials'],values=await Promise.allSettled(paths.map(path=>authRequest(api+path).then(inventory)));
 const source=(index:number)=>values[index].status==='fulfilled'?(values[index] as PromiseFulfilledResult<Inventory>).value:unavailable();return{stations:source(0),suites:source(1),credentials:source(2)};
}
function options(items:any[],id:(v:any)=>string,label:(v:any)=>string,selected=''):string{
 return `<option value="">Choose explicitly</option>${selected&&!items.some(item=>id(item)===selected)?`<option value="${e(selected)}" selected>Selected original unavailable · ${e(selected)}</option>`:''}${items.map(item=>`<option value="${e(id(item))}" ${id(item)===selected?'selected':''}>${e(label(item))}</option>`).join('')}`;
}
function tables(data:any,viewer:boolean):string{
 const schedules=new Map<string,string>(data.items.map((item:any)=>[item.id,item.name]));
 const scheduleLabel=(id:string)=>schedules.get(id) ?? 'Outside the latest 100 schedules';
 return `<section class="card"><h2>Schedules</h2>${data.items.length?`<div class="table-scroll" role="region" tabindex="0" aria-label="Saved schedules"><table><caption class="sr-only">Saved local schedules</caption><thead><tr><th>Name</th><th>Interval</th><th>Next due</th><th>Last tick</th><th>State</th><th>Action</th></tr></thead><tbody>${data.items.map((s:any)=>`<tr><td>${e(s.name)}</td><td>${e(s.intervalSeconds)}s</td><td>${e(new Date(s.nextAt).toLocaleString())}</td><td>${e(s.lastState||'Not run')}<small>${e(s.lastReason||'')}</small></td><td>${s.enabled?'Enabled':'Disabled'}</td><td>${viewer?'':`<button class="button small schedule-toggle" type="button" data-id="${e(s.id)}" data-revision="${s.revision}" data-enabled="${s.enabled}">${s.enabled?'Disable':'Enable'}</button>`}</td></tr>`).join('')}</tbody></table></div>`:'<p>No schedules in this successful current observation.</p>'}</section><section class="card" style="margin-top:24px"><h2>Recent ticks</h2>${data.ticks.length?`<div class="table-scroll" role="region" tabindex="0" aria-label="Retained schedule ticks"><table><caption class="sr-only">Retained schedule admissions</caption><thead><tr><th>Schedule</th><th>Scheduled time</th><th>Admission</th><th>Reason</th><th>Run</th></tr></thead><tbody>${data.ticks.map((t:any)=>`<tr><td>${e(scheduleLabel(t.scheduleId))}<small>${e(t.scheduleId)}</small></td><td>${e(new Date(t.tickAt).toLocaleString())}</td><td>${e(t.state)}</td><td>${e(t.reason||'—')}</td><td>${t.state==='Admitted'&&t.runId&&schedules.has(t.scheduleId)?`<a href="${base}/runs/${e(t.runId)}" aria-label="Inspect result for ${e(schedules.get(t.scheduleId))} · ${e(t.runId)}">Inspect result →</a>`:t.runId?'Schedule outside this list':'—'}</td></tr>`).join('')}</tbody></table></div>`:'<p>No ticks recorded in this observation.</p>'}${data.ticks.length===100?'<p>Showing the latest 100 ticks. Earlier ticks may exist.</p>':''}<p class="muted">An admitted tick is not a passing test. Inspect its run for outcome, evidence and cleanup.</p></section>`;
}
function validList(data:any){
 const invalid=()=>{throw new Error('SCHEDULE_LIST_UNAVAILABLE');};
 if(!Array.isArray(data?.items)||!Array.isArray(data.ticks)||data.items.length>100||data.ticks.length>100)invalid();
 const ids=new Set<string>(),ticks=new Set<string>();
 for(const row of data.items){
  if(!validId(row?.id)||ids.has(row.id)||typeof row.name!=='string'||typeof row.enabled!=='boolean'||
     !Number.isSafeInteger(row.revision)||row.revision<1||!Number.isFinite(Date.parse(row.nextAt)))invalid();
  ids.add(row.id);
 }
 for(const tick of data.ticks){
  const key=tick?.scheduleId+'|'+tick?.tickAt;
  // The schedule and tick lists have independent limits. An older parent can
  // be absent from a full schedule page, but cannot supply a verified link.
  if(!validId(tick?.scheduleId)||(!ids.has(tick.scheduleId)&&data.items.length<100)||ticks.has(key)||!Number.isFinite(Date.parse(tick.tickAt))||
     !['Pending','Admitted','Skipped','Failed'].includes(tick.state)||
     (tick.state==='Admitted'?!validId(tick.runId):tick.runId!=null))invalid();
  ticks.add(key);
 }
 return data;
}
export async function schedulesScreen(viewer:boolean):Promise<string>{
 const [read,scope]=await Promise.allSettled([authRequest(api+'/schedules').then(validList),viewer?Promise.resolve(null):readAuthority()]);
 const authority=scope.status==='fulfilled'?scope.value:null;
 const data=read.status==='fulfilled'&&(viewer||authority)?read.value:null,sources=authority?await readSources():null;
 return `<div id="schedule-workspace" data-viewer="${viewer}" data-authority="${e(JSON.stringify(authority))}" data-sources="${e(JSON.stringify(sources))}" data-list-available="${!!data}"><div class="console-page-heading"><div><h1>Scheduled runs</h1><p>Durable local schedules using an explicit service grant. Missed intervals and overlaps are skipped; no catch-up burst runs after downtime.</p></div><button class="button" type="button" id="refresh-schedules">Refresh schedules and choices</button></div><p id="schedule-list-status" role="status" tabindex="-1">${data?'Current schedules and ticks loaded.':'Schedules unavailable. Their count and last admissions are unknown. Retry explicitly.'}</p><button class="button" type="button" id="schedule-list-retry" ${data?'hidden':''}>Retry schedule read</button>${viewer?'':`<form id="schedule-form" class="card" aria-describedby="schedule-policy"><h2>Create schedule</h2><fieldset id="schedule-fields" style="border:0;padding:0;margin:0"><legend class="sr-only">New enabled local schedule</legend><div class="grid2"><div class="field"><label for="schedule-name">Schedule name</label><input id="schedule-name" name="name" required maxlength="100" aria-describedby="schedule-error-name"><span class="hint" id="schedule-error-name"></span></div><div class="field"><label for="schedule-interval">Interval (seconds)</label><input id="schedule-interval" name="intervalSeconds" type="number" min="60" max="86400" step="1" value="3600" required aria-describedby="schedule-error-intervalSeconds"><span class="hint" id="schedule-error-intervalSeconds"></span></div><div class="field"><label for="schedule-station">Station</label><select id="schedule-station" name="stationId" required aria-describedby="schedule-error-stationId"></select><span class="hint" id="schedule-error-stationId"></span></div><div class="field"><label for="schedule-suite">Immutable suite revision</label><select id="schedule-suite" name="suiteRevisionId" required aria-describedby="schedule-error-suiteRevisionId"></select><span class="hint" id="schedule-error-suiteRevisionId"></span></div><div class="field"><label for="schedule-grant">Your scoped service credential</label><select id="schedule-grant" name="credentialId" required aria-describedby="schedule-error-credentialId"></select><span class="hint" id="schedule-error-credentialId"></span></div><div class="field"><label for="schedule-seed">Seed</label><input id="schedule-seed" name="seed" type="number" min="0" max="2147483647" step="1" value="123" required aria-describedby="schedule-error-seed"><span class="hint" id="schedule-error-seed"></span></div></div></fieldset><p id="schedule-inventory-status" role="status" tabindex="-1"></p><button class="button" type="button" id="schedule-inventory-retry">Refresh authoring choices</button><p class="muted" id="schedule-policy">Creation enables future local admissions; the first run is due after the selected interval. The service checks your own current environment credential with Operator ceiling, write scope and exact runs.create operation. Rotation, revocation or expiry prevents dispatch. Disabling stops future admissions; an already admitted run requires explicit cancellation. A receipt is not an executed or passing run.</p><p class="hint">Keep this tab open after an uncertain save. Its exact input and request key remain in memory. Refreshing choices preserves selected IDs and never substitutes a different credential.</p><p><a href="${base}/developer-access">Review your scoped service credentials</a></p><div class="actions"><button class="button primary" id="schedule-create" type="submit">Create schedule</button><button class="button" id="schedule-resolve" type="button" hidden>Resolve original schedule request</button><button class="button" id="schedule-new" type="button" hidden>Start another schedule draft</button></div><div id="schedule-errors" role="alert" tabindex="-1" hidden></div><p role="status" tabindex="-1" id="schedule-status"></p><div id="schedule-receipt"></div></form>`}<p role="status" tabindex="-1" id="schedule-change-status"></p><div id="schedule-list" ${data?'':'data-stale="true"'}>${data?tables(data,viewer):'<p>No current schedule observation. Unknown is not an empty schedule list.</p>'}</div></div>`;
}
let disposeSchedule:(()=>void)|undefined;
export function bindSchedules(_refresh:()=>Promise<void>):void{
 disposeSchedule?.();disposeSchedule=undefined;const root=document.getElementById('schedule-workspace');if(!root)return;
 const find=<T extends HTMLElement=HTMLElement>(id:string)=>root.querySelector<T>('#'+id)!;
 const viewer=root.dataset.viewer==='true',form=find<HTMLFormElement>('schedule-form'),list=find('schedule-list'),listStatus=find('schedule-list-status'),changeStatus=find('schedule-change-status'),scope=base,route=location.pathname,collection=api+'/schedules',events=new AbortController(),on={signal:events.signal};
 let sources:Sources|null=JSON.parse(root.dataset.sources||'null');
 let authority:Authority|null=JSON.parse(root.dataset.authority||'null');
 root.removeAttribute('data-authority');
 root.removeAttribute('data-sources');
 const fields=[['name','schedule-name'],['intervalSeconds','schedule-interval'],['stationId','schedule-station'],['suiteRevisionId','schedule-suite'],['credentialId','schedule-grant'],['seed','schedule-seed']]as const;
 let disposed=false,reading=0,sourceReading=0,listAvailable=root.dataset.listAvailable==='true',busy=false,changing=false,toggleUncertain=false,toggleDenied=false,confirmed=false,pending:Readonly<{body:string;key:string}>|null=null;
 const active=()=>!disposed&&root.isConnected&&location.pathname===route&&(scope===''||location.pathname===scope||location.pathname.startsWith(scope+'/'));
 const say=(message:string,focus=true)=>{if(!active()||!form)return;const status=find('schedule-status');status.textContent=message;if(focus)status.focus();};
 let checkingChoices=false;
 const ready=()=>!!authority&&!checkingChoices&&!!sources&&Object.values(sources).every(source=>source.available);
 const choices=()=>({stations:(sources?.stations.items||[]).filter(s=>!s.archivedAt),suites:sources?.suites.items||[],grants:(sources?.credentials.items||[]).filter(eligible)});
 const sync=()=>{if(!active())return;list.querySelectorAll<HTMLButtonElement>('.schedule-toggle').forEach(b=>b.disabled=changing||toggleUncertain||!listAvailable||!authority||checkingChoices);if(!form)return;find<HTMLFieldSetElement>('schedule-fields').disabled=busy||!!pending||confirmed;find<HTMLButtonElement>('schedule-create').disabled=busy||!!pending||confirmed||!ready()||!choices().stations.length||!choices().suites.length||!choices().grants.length;const resolve=find<HTMLButtonElement>('schedule-resolve');resolve.hidden=!pending;resolve.disabled=busy||checkingChoices;find<HTMLButtonElement>('schedule-new').hidden=!confirmed;find<HTMLButtonElement>('schedule-new').disabled=busy||!!pending;form.setAttribute('aria-busy',String(busy));};
 let selectedGeneration:number|undefined;
 const fillChoices=()=>{
  if(!form)return;
  const selected=Object.fromEntries(fields.map(([key,id])=>[key,find<HTMLInputElement>(id).value]));
  const c=choices();
  const grant=c.grants.find(g=>g.id===selected.credentialId);
  const rotated=grant && selectedGeneration!==undefined && selectedGeneration!==grant.generation;
  if(rotated && !pending && !confirmed){
   selected.credentialId='';
   find<HTMLSelectElement>('schedule-grant').value='';
   selectedGeneration=undefined;
  }
  find('schedule-station').innerHTML=options(c.stations,s=>s.id,s=>s.identity,selected.stationId);
  find('schedule-suite').innerHTML=options(c.suites,s=>s.revisionId,s=>s.name+' · '+s.revisionId,selected.suiteRevisionId);
  find('schedule-grant').innerHTML=options(c.grants,g=>g.id,g=>g.name+(g.generation?' · Generation '+g.generation:'')+' · Expires '+new Date(g.expiresAt).toLocaleString(),selected.credentialId);
  const missing=sources?Object.entries(sources).filter(([,v])=>!v.available).map(([key])=>key):['stations','suites','credentials'];
  const summary=missing.length?'Unavailable authoring inventories: '+missing.join(', ')+'. Names, intervals and original selected IDs are retained. Retry explicitly.':
   `Choices refreshed: ${c.stations.length} unarchived station(s), ${c.suites.length} returned immutable suite revision(s), ${c.grants.length} eligible credential(s). These are bounded inventories; metadata is not current dispatch authority.`;
  find('schedule-inventory-status').textContent=rotated && !pending && !confirmed?'The selected credential rotated. Review the new generation and choose explicitly. '+summary:summary;
  sync();
 };
 const clearErrors=()=>{if(!form)return;find('schedule-errors').hidden=true;find('schedule-errors').textContent='';for(const[key,id]of fields){find(id).removeAttribute('aria-invalid');find('schedule-error-'+key).textContent='';}};
 const feedback=(errors:Record<string,string>,message:string)=>{clearErrors();find('schedule-errors').hidden=false;find('schedule-errors').textContent=message;let first:HTMLElement|undefined;for(const[key,id]of fields)if(errors[key]){find(id).setAttribute('aria-invalid','true');find('schedule-error-'+key).textContent=errors[key];first??=find(id);}say(message,false);(first||find('schedule-errors')).focus();};
 const explain=(error:unknown)=>{const status=(error as {status:number})?.status;return status===401||status===403?'Current access or the selected service grant is unavailable. Restore the required account and exact environment access, then retry explicitly.':status===404?'The original scoped resource is unavailable. Refresh inventories and review the original selection.':status===409?'The original request or schedule revision conflicts with current state. Read schedules before taking a new action.':'The local service could not confirm this operation. Check that the backend is running and retry explicitly.';};
 const stop=()=>{disposed=true;reading++;sourceReading++;events.abort();};
 function deny(){
  if(!active())return;
  authority=null;sources=null;pending=null;
  list.textContent='Current schedule access unavailable.';
  listStatus.textContent='Access changed; prior schedule/tick observations cleared. Reload this workspace to check current access.';
  changeStatus.textContent='';
  if(form){
   for(const [,id]of fields)find<HTMLInputElement>(id).value='';
   for(const id of ['schedule-station','schedule-suite','schedule-grant','schedule-receipt','schedule-inventory-status'])find(id).textContent='';
   clearErrors();
   say('Current access changed. No original request is replayed automatically.',false);
  }
  root!.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(c=>c.disabled=true);
  listStatus.focus();
  stop();
 }
 const unlisten=onCurrentAuthUnavailable(deny);
 disposeSchedule=()=>{stop();unlisten();};
 const denied=(error:any)=>[401,403,404].includes(error?.status);
 async function checkAuthority(currentRead=active){
  if(viewer)return;
  try{
   const current=await readAuthority();
   if(!currentRead())return;
   if(authority && (current.principal!==authority.principal || current.role!==authority.role)){
    deny();
    return;
   }
   authority=current;
  }catch(error){
   if(currentRead() && denied(error))deny();
   throw error;
  }
 }
 function staleList(){
  listAvailable=false;
  list.setAttribute('data-stale','true');
  list.querySelectorAll('a').forEach(link=>{
   link.removeAttribute('href');
   link.removeAttribute('aria-label');
   link.textContent='Refresh to inspect';
  });
 }
 async function readList(){
  if(!active())return;
  const own=++reading;
  staleList();
  listStatus.textContent='Refreshing schedules and ticks. Previous observations remain stale.';
  sync();
  try{
   await checkAuthority(()=>active()&&own===reading);
   if(!active()||own!==reading)return;
   const data=validList(await authRequest(collection));
   if(!active()||own!==reading)return;
   list.innerHTML=tables(data,viewer);
   list.removeAttribute('data-stale');
   listAvailable=true;
   find('schedule-list-retry').hidden=true;
   listStatus.textContent='Current schedules/ticks loaded. An admission is separate from execution, evidence and cleanup.';
   if(toggleUncertain)changeStatus.textContent=toggleDenied?'The earlier change was rejected. Fresh current state is now visible; review it before any new change.':'Fresh current state is now visible. The earlier response remains unconfirmed; review this state before any new change.';
   toggleUncertain=false;toggleDenied=false;
   listStatus.focus();
  }catch(error){
   if(!active()||own!==reading)return;
   find('schedule-list-retry').hidden=false;
   if(denied(error))list.textContent='Current schedules/ticks unavailable for this identity.';
   listStatus.textContent=explain(error)+' Prior counts/state remain stale.';
   listStatus.focus();
  }finally{if(active()&&own===reading)sync();}
 }
 async function refreshChoices(){
  if(viewer||!active())return;
  const own=++sourceReading;
  checkingChoices=true;
  sync();
  find('schedule-inventory-status').textContent='Refreshing scoped stations, immutable suites and your service credential metadata…';
  try{
   await checkAuthority(()=>active()&&own===sourceReading);
   if(!active()||own!==sourceReading)return;
   const next=await readSources();
   if(!active()||own!==sourceReading)return;
   sources=next;
  }catch(error){
   if(!active()||own!==sourceReading)return;
   sources=null;
  }finally{
   if(active()&&own===sourceReading){
    checkingChoices=false;
    fillChoices();
    find('schedule-inventory-status').focus();
   }
  }
 }
 find('refresh-schedules').addEventListener('click',()=>{void readList();if(!viewer)void refreshChoices();},on);find('schedule-list-retry').addEventListener('click',()=>void readList(),on);
 list.addEventListener('click',event=>{const button=(event.target as Element).closest<HTMLButtonElement>('.schedule-toggle');if(!active()||!button||!list.contains(button)||viewer||changing||toggleUncertain||!listAvailable||!authority||checkingChoices)return;const original={id:button.dataset.id!,revision:Number(button.dataset.revision),enabled:button.dataset.enabled!=='true'};changing=true;sync();changeStatus.textContent='Requesting an explicit schedule state change…';void(async()=>{try{await checkAuthority();if(!active())return;const value=await authRequest(collection+'/'+encodeURIComponent(original.id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled:original.enabled,revision:original.revision})});if(!active())return;if(value.id!==original.id||value.revision!==original.revision+1||value.enabled!==original.enabled)throw Error('UNCONFIRMED_SCHEDULE_CHANGE');changeStatus.textContent='Schedule state-change receipt confirmed. Already admitted work is unchanged.';void readList();}catch(error){if(!active())return;toggleUncertain=true;staleList();find('schedule-list-retry').hidden=false;toggleDenied=[400,401,403,404,409,422].includes((error as {status:number})?.status);changeStatus.textContent=explain(error)+(toggleDenied?' The change was rejected.':' Outcome unconfirmed.')+' Refresh schedules before any further change; no PATCH is automatically retried.';changeStatus.focus();}finally{if(active()){changing=false;sync();}}})();},on);
 if(viewer)return;
 const grantField=find<HTMLSelectElement>('schedule-grant');
 grantField.addEventListener('change',()=>{
  selectedGeneration=choices().grants.find(grant=>grant.id===grantField.value)?.generation;
 },on);
 fillChoices();find('schedule-inventory-retry').addEventListener('click',()=>void refreshChoices(),on);
 form.addEventListener('input',()=>{if(!busy&&!pending&&!confirmed){clearErrors();say('Draft changed. No schedule has been created.',false);}},on);
 find('schedule-new').addEventListener('click',()=>{if(busy||pending)return;confirmed=false;fillChoices();find('schedule-receipt').textContent='';clearErrors();sync();say('Separate new schedule draft selected. A later save uses a new request key.',false);find('schedule-name').focus();},on);
 async function save(){
  if(busy||confirmed||!active()||checkingChoices||!authority)return;clearErrors();const resolving=!!pending;
  if(!pending){if(!form.reportValidity())return;const value:any=Object.fromEntries(fields.map(([key,id])=>[key,find<HTMLInputElement>(id).value])),c=choices(),errors:Record<string,string>={};value.intervalSeconds=Number(value.intervalSeconds);value.seed=Number(value.seed);
   if(!value.name.trim())errors.name='Enter a schedule name.';if(!Number.isInteger(value.intervalSeconds)||value.intervalSeconds<60||value.intervalSeconds>86400)errors.intervalSeconds='Use an integer interval from 60 to 86400 seconds.';if(!Number.isInteger(value.seed)||value.seed<0||value.seed>2147483647)errors.seed='Use an integer seed from 0 to 2147483647.';
   if(!ready()||!c.stations.some(s=>s.id===value.stationId))errors.stationId='Refresh and explicitly choose an available unarchived scoped station.';if(!ready()||!c.suites.some(s=>s.revisionId===value.suiteRevisionId))errors.suiteRevisionId='Refresh and explicitly choose a returned immutable suite revision.';if(!ready()||!c.grants.some(g=>g.id===value.credentialId && (selectedGeneration===undefined || selectedGeneration===g.generation)))errors.credentialId='Choose your own unexpired Operator write credential containing runs.create in this environment.';
   if(Object.keys(errors).length){feedback(errors,'Review the highlighted schedule fields. Nothing was dispatched.');return;}pending=Object.freeze({body:JSON.stringify(value),key:crypto.randomUUID()});
  }
  const original=pending;busy=true;sync();say(resolving?'Resolving the exact original schedule input and request key…':'Creating the enabled local schedule…',false);
  try{await checkAuthority();if(!active())return;const value=await authRequest(collection,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':original.key},body:original.body});if(!active())return;const expected=JSON.parse(original.body);if(!validId(value?.id)||value.stationId!==expected.stationId||value.suiteRevisionId!==expected.suiteRevisionId||value.credentialId!==expected.credentialId||value.intervalSeconds!==expected.intervalSeconds||value.name!==expected.name.trim()||typeof value.enabled!=='boolean'||value.revision!==1||(!resolving&&!value.enabled))throw Error('UNCONFIRMED_SCHEDULE_RECEIPT');pending=null;confirmed=true;find('schedule-receipt').textContent='Confirmed schedule '+value.id+' · '+(value.enabled?'Enabled':'Disabled')+'. This is not a run outcome.';say('Schedule creation receipt confirmed. Use Start another schedule draft only for a separate new record.');void readList();}
  catch(error){if(!active())return;const known=!resolving&&[400,401,403,404,422].includes((error as {status:number})?.status);if(known){pending=null;busy=false;sync();}const raw=(error as {fieldErrors?:Record<string,unknown>})?.fieldErrors,errors:Record<string,string>={};for(const[key]of fields)if(typeof raw?.[key]==='string')errors[key]=String(raw[key]).slice(0,200);const message=explain(error)+(pending?' Outcome unconfirmed. Keep this tab open and resolve only the original request.':' The draft is retained; no confirmed schedule was created by this response.');if(Object.keys(errors).length&&known)feedback(errors,message);else say(message);}
  finally{if(active()){busy=false;sync();}}
 }
 form.addEventListener('submit',event=>{event.preventDefault();void save();},on);find('schedule-resolve').addEventListener('click',()=>void save(),on);sync();
}
