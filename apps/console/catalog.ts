import { authRequest,onCurrentAuthUnavailable } from './auth.js';
import { api,base } from './context.js';
import { escapeHtml as e } from '../website/src/bridge.js';
function modelInventory(data:any,viewer:boolean):string{
 const rows=data.items.map((m:any)=>`<tr><td>${e(m.name)}<small><code>${e(m.revisionId)}</code></small><details><summary>Revision definition</summary><p>${e(m.schemaRevision)} · ${e(m.lineageQuality)} lineage</p><p>${e(m.normalization || m.compatibilityReason)}</p><dl><div class="kv"><dt>Original catalog binding</dt><dd>${m.catalogProvenance?e(m.catalogProvenance.catalogRevision)+' / '+e(m.catalogProvenance.itemId)+' · Item revision '+e(m.catalogProvenance.itemRevision):'No saved catalog binding (authored or legacy definition)'}</dd></div><div class="kv"><dt>Parent</dt><dd>${e(m.parentRevisionId || 'No recorded parent')}</dd></div><div class="kv"><dt>Source</dt><dd>Simulated</dd></div><div class="kv"><dt>Runtime vendor</dt><dd>${e(m.runtimeConfiguration?.vendor || 'Unavailable')}</dd></div><div class="kv"><dt>Protocol model</dt><dd>${e(m.runtimeConfiguration?.wireModel || 'Unavailable')}</dd></div><div class="kv"><dt>Firmware</dt><dd>${e(m.runtimeConfiguration?.firmwareVersion || 'Not supplied')}</dd></div><div class="kv"><dt>Mapping</dt><dd>${m.runtimeCompatible?'EVSE 1 → connector 1 → OCPP connector 1':'Unavailable for execution'}</dd></div></dl><small class="mono" style="overflow-wrap:anywhere">${e(m.fingerprint || 'No approved fingerprint')}</small></details></td><td>${m.revision}</td><td>${e(m.kind)} · ${e(m.configuration.connectorType || 'Legacy Type2')}<small>${m.runtimeCompatible?'Local simulator compatible':'Not approved for execution'}</small></td><td>${e(m.configuration.maxPowerKw ?? 'Unknown')} kW</td><td>${viewer?'':`${m.runtimeCompatible?`<a class="button small" href="${base}/stations/new?modelRevisionId=${encodeURIComponent(m.revisionId)}">Use this model</a>`:''}<button class="button small revise-model" data-revision="${e(m.revisionId)}">Create revision</button>`}</td></tr>`).join('');
 return data.items.length?`<div class="table-scroll" role="region" tabindex="0" aria-label="Saved immutable station model revisions"><table><caption class="sr-only">Immutable station models and simulator compatibility</caption><thead><tr><th>Model and definition</th><th>Revision</th><th>Kind / connector</th><th>Power bound</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty-state"><h3>No station models</h3><p>This successful inventory is empty. Create an original model revision before creating a station.</p></div>';
}
export async function modelScreen(viewer:boolean):Promise<string>{
 let inventory:string,unavailable=false;
 try{inventory=modelInventory(await authRequest(api+'/models'),viewer);}catch{unavailable=true;inventory='<p>Saved revisions are unavailable. Their count and compatibility are unknown. Your editable draft remains separate.</p>';}
 return `<div id="model-workspace" data-viewer="${viewer}"><div class="console-page-heading"><div><h1>Station models</h1><p>Original simulated AC/DC/custom revisions. Existing stations keep their selected revision. Local execution uses one EVSE, one connector and the internal OCPP 1.6J subset.</p></div></div><section class="card"><h2>Saved model revisions</h2><div class="actions"><button class="button" id="model-refresh" type="button">Refresh saved revisions</button><button class="button" id="model-retry" type="button" ${unavailable?'':'hidden'}>Retry saved revisions</button></div><p id="model-inventory-status" role="status" tabindex="-1">${unavailable?'Service unavailable. Retry explicitly; no save was dispatched.':'Saved revisions loaded. Definition availability does not establish a live connection.'}</p><div id="model-inventory" ${unavailable?'data-stale="true"':''}>${inventory}</div></section>${viewer?'':`<section class="card" style="margin-top:24px"><h2>Create model revision</h2><form id="model-form" aria-describedby="model-context model-recovery-hint"><fieldset id="model-fields" style="border:0;padding:0;margin:0"><legend class="sr-only">Original model definition</legend><input type="hidden" id="model-parent"><p class="muted" id="model-context">New model family</p><div class="grid2"><div class="field"><label for="model-name">Model name</label><input id="model-name" name="name" aria-describedby="model-error-name" required maxlength="100"><span id="model-error-name" class="hint"></span></div><div class="field"><label for="model-kind">Kind</label><select id="model-kind" name="kind" aria-describedby="model-error-kind"><option>AC</option><option>DC</option><option>Custom</option></select><span id="model-error-kind" class="hint"></span></div><div class="field"><label for="model-power">Maximum power (kW)</label><input id="model-power" name="maxPowerKw" aria-describedby="model-error-maxPowerKw" type="number" min="0" max="1000" step="any" value="22" required><span id="model-error-maxPowerKw" class="hint"></span></div><div class="field"><label for="model-connector">Connector type</label><select id="model-connector" name="connectorType" aria-describedby="model-error-connectorType"><option>Type2</option><option>CCS2</option><option>CHAdeMO</option><option>Custom</option></select><span id="model-error-connectorType" class="hint"></span></div><div class="field"><label for="model-vendor">Simulated vendor (optional)</label><input id="model-vendor" pattern="[ -~]+" name="vendor" aria-describedby="model-error-vendor" maxlength="20" value="EV Lab"><span id="model-error-vendor" class="hint"></span></div><div class="field"><label for="model-wire">Protocol model name (optional)</label><input id="model-wire" pattern="[ -~]+" name="wireModel" aria-describedby="model-error-wireModel" maxlength="20"><span id="model-error-wireModel" class="hint"></span></div><div class="field"><label for="model-firmware">Simulated firmware version (optional)</label><input id="model-firmware" pattern="[ -~]+" name="firmwareVersion" aria-describedby="model-error-firmwareVersion" maxlength="50"><span id="model-error-firmwareVersion" class="hint"></span></div></div><p class="hint">Local mapping: EVSE 1 → connector 1 → OCPP connector 1. Power uses kW. AC accepts Type2/Custom; DC accepts CCS2/CHAdeMO/Custom; Custom accepts any listed connector. These are simulator profiles.</p></fieldset><p class="hint" id="model-recovery-hint">Protocol metadata uses printable ASCII. Blank optional fields use the model defaults; firmware stays omitted. If a save is uncertain, keep this page open and resolve its original request. Fields stay locked until a confirmed receipt or an explicit rejection. Nothing is retried automatically.</p><div class="actions"><button class="button primary" id="model-save" type="submit">Save immutable revision</button><button class="button" type="button" id="model-reset">Start new family</button><button class="button" type="button" id="model-resolve" hidden>Resolve original save</button></div><div id="model-errors" role="alert" tabindex="-1" hidden></div><p role="status" tabindex="-1" id="model-status"></p><div id="model-receipt"></div></form></section>`}</div>`;
}
export async function siteScreen(viewer:boolean):Promise<string>{
 const data=await authRequest(api+'/sites');
 const located=data.items.filter((s:any)=>s.latitude!==null);
 const plot=located.length?`<svg viewBox="0 0 720 320" role="img" aria-label="Site coordinates on a simple geographic coordinate grid" style="width:100%;background:var(--bg);border:1px solid var(--border);border-radius:8px"><path d="M0 160H720M360 0V320" stroke="var(--border)"/>${located.map((s:any)=>`<g><circle cx="${(s.longitude+180)*2}" cy="${(90-s.latitude)*320/180}" r="5" fill="var(--accent)"><title>${e(s.name)}: ${s.latitude}, ${s.longitude}</title></circle><text x="${Math.min(640,(s.longitude+180)*2+8)}" y="${Math.max(15,(90-s.latitude)*320/180-8)}" font-size="12" fill="var(--ink)">${e(s.name.slice(0,20))}</text></g>`).join('')}</svg><p class="muted">Coordinate grid only; no third-party map tiles or location data leave this installation.</p>`:'<div class="empty-state"><h3>No site coordinates yet</h3><p>Add an optional latitude/longitude pair to show the site on the local grid.</p></div>';
 return `<div class="console-page-heading"><div><h1>Sites and locations</h1><p>Group virtual stations by a private test site. Site location is optional.</p></div></div><section class="card">${plot}</section><section class="card" style="margin-top:24px"><h2>Your sites</h2>${data.items.length?`<div class="table-scroll"><table><thead><tr><th>Site</th><th>Location</th><th>Stations</th></tr></thead><tbody>${data.items.map((s:any)=>`<tr><td>${e(s.name)}</td><td>${s.latitude===null?'Not supplied':`${s.latitude}, ${s.longitude}`}</td><td>${s.stationCount}</td></tr>`).join('')}</tbody></table></div>`:'<p>No sites have been created.</p>'}</section>${viewer?'':`<section class="card" style="margin-top:24px"><h2>Create site</h2><form id="site-form"><div class="field"><label for="site-name">Site name</label><input id="site-name" name="name" required maxlength="120"></div><div class="grid2"><div class="field"><label for="site-latitude">Latitude (optional)</label><input id="site-latitude" name="latitude" type="number" min="-90" max="90" step="any"></div><div class="field"><label for="site-longitude">Longitude (optional)</label><input id="site-longitude" name="longitude" type="number" min="-180" max="180" step="any"></div></div><button class="button primary">Create site</button><p role="status" id="site-status"></p></form></section>`}`;
}
export async function metadataForm(station:any,viewer:boolean):Promise<string>{
 const data=await authRequest(api+'/sites');
 return `<section class="card" style="margin-top:24px"><h2>Site, tags and lifecycle</h2><p>Revision ${station.revision} · ${station.archivedAt?'Archived':'Active configuration'}</p>${viewer?'<p>Viewer access is read-only.</p>':`<form id="station-metadata" data-id="${e(station.id)}" data-revision="${station.revision}"><div class="field"><label for="station-site">Site</label><select id="station-site" name="siteId"><option value="">No site</option>${data.items.map((s:any)=>`<option value="${e(s.id)}" ${s.id===station.siteId?'selected':''}>${e(s.name)}</option>`).join('')}</select></div><div class="field"><label for="station-tags">Tags (comma separated)</label><input id="station-tags" name="tags" value="${e(station.tags.join(', '))}"></div><label><input style="width:auto" type="checkbox" name="archived" ${station.archivedAt?'checked':''}> Archive configuration (blocked while a run is admitted)</label><button class="button primary" style="margin-top:16px">Save station metadata</button><p role="status" id="station-metadata-status"></p></form>`}</section>`;
}
let disposeModels:(()=>void)|undefined;
/** UI ownership is local to this mounted scope, never an authorization receipt. */
function bindModelRecovery():void{
 disposeModels?.();disposeModels=undefined;
 const host=document.getElementById('model-workspace');if(!host)return;
 const find=<T extends HTMLElement=HTMLElement>(id:string)=>host.querySelector<T>('#'+id)!;
 const form=find<HTMLFormElement>('model-form'),status=find('model-status')||find('model-inventory-status'),inventory=find('model-inventory'),inventoryStatus=find('model-inventory-status');
 const viewer=host.dataset.viewer==='true',scope=base,collection=api+'/models';
 const fields=[['name','model-name'],['kind','model-kind'],['maxPowerKw','model-power'],['connectorType','model-connector'],['vendor','model-vendor'],['wireModel','model-wire'],['firmwareVersion','model-firmware']] as const;
 const events=new AbortController(),on={signal:events.signal};
 let disposed=false,busy=false,draft=0,selection=0,query=0,failedRevision='',pending:Readonly<{resource:string;body:string;key:string;parent:string}>|null=null;
 const active=()=>!disposed&&host.isConnected&&(scope===''||location.pathname===scope||location.pathname.startsWith(scope+'/'));
 const say=(message:string,focus=true)=>{if(!active())return;status.textContent=message;if(focus)status.focus();};
 const sync=()=>{if(!form||!active())return;find<HTMLFieldSetElement>('model-fields').disabled=busy||!!pending;find<HTMLButtonElement>('model-save').disabled=busy||!!pending;find<HTMLButtonElement>('model-reset').disabled=busy||!!pending;const resolve=find<HTMLButtonElement>('model-resolve');resolve.hidden=!pending;resolve.disabled=busy;form.setAttribute('aria-busy',String(busy));host.dataset.recoveryPending=String(!!pending);};
 const clearErrors=()=>{if(!form)return;find('model-errors').hidden=true;find('model-errors').textContent='';for(const [key,id]of fields){find(id).removeAttribute('aria-invalid');find('model-error-'+key).textContent='';}};
 const feedback=(errors:Record<string,string>,message:string)=>{clearErrors();const summary=find('model-errors');summary.textContent=message;summary.hidden=false;let first:HTMLElement|undefined;for(const[key,id]of fields)if(errors[key]){find(id).setAttribute('aria-invalid','true');find('model-error-'+key).textContent=errors[key];first??=find(id);}say(message,false);(first||summary).focus();};
 const explain=(error:unknown,action:string)=>{const code=(error as {status?:number})?.status;return code===401||code===403?'Current access is unavailable. Sign in or restore the required access, then retry explicitly.':code===404?'The exact revision is unavailable in this environment. Refresh saved revisions and choose explicitly.':code===409?'The original request conflicts with current saved state. Review saved revisions; do not change an unresolved request.':'The service could not '+action+'. Check that the local backend is running, then retry explicitly.';};
 const stop=()=>{disposed=true;selection++;query++;events.abort();};
 const unlisten=onCurrentAuthUnavailable(()=>{if(!host.isConnected){stop();return;}selection++;query++;inventory.textContent='Current model access is unavailable. Sign in again before reading saved revisions.';inventoryStatus.textContent='Current access unavailable; previous rows were cleared.';if(form){form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(control=>control.disabled=true);say('Access changed. No request is replayed. Keep this tab until an unresolved save can be reviewed under the original account.');}stop();});
 disposeModels=()=>{stop();unlisten();};
 async function load(){
  const own=++query;inventory.setAttribute('data-stale','true');inventoryStatus.textContent='Refreshing saved revisions. Prior rows are stale; your draft is unchanged.';find<HTMLButtonElement>('model-refresh').disabled=true;find<HTMLButtonElement>('model-retry').disabled=true;
  try{const data=await authRequest(collection);if(!active()||query!==own)return;inventory.innerHTML=modelInventory(data,viewer);inventory.removeAttribute('data-stale');find('model-retry').hidden=true;inventoryStatus.textContent='Saved revisions refreshed. Your draft and any original save are unchanged.';inventoryStatus.focus();}
  catch(error){if(!active()||query!==own)return;find('model-retry').hidden=false;if([401,403].includes((error as {status:number})?.status))inventory.textContent='Current saved revisions are unavailable.';inventoryStatus.textContent=explain(error,'load saved revisions')+' Previous rows and counts remain stale.';inventoryStatus.focus();}
  finally{if(active()&&query===own){find<HTMLButtonElement>('model-refresh').disabled=false;find<HTMLButtonElement>('model-retry').disabled=false;}}
 }
 for(const id of ['model-refresh','model-retry'])find(id).addEventListener('click',()=>void load(),on);
 if(!form)return;
 const reset=find<HTMLButtonElement>('model-reset');
 reset.addEventListener('click',()=>{if(busy||pending)return;selection++;draft++;form.reset();find<HTMLInputElement>('model-parent').value='';find('model-context').textContent='New model family';failedRevision='';find('model-detail-retry')?.remove();find('model-receipt').textContent='';clearErrors();say('New family selected. No existing revision was changed.',false);find('model-name').focus();},on);
 const changed=()=>{if(busy||pending)return;draft++;clearErrors();find('model-receipt').textContent='';say('Draft changed. No save has been dispatched.',false);};
 form.addEventListener('input',changed,on);form.addEventListener('change',changed,on);
 form.addEventListener('invalid',event=>{const field=event.target as HTMLInputElement;field.setAttribute('aria-invalid','true');say('Review the highlighted model field. Your draft is retained.',false);},{...on,capture:true});
 async function revise(id:string){
  if(busy||pending){say('Resolve the exact original save before replacing this draft.');return;}
  const own=++selection,stamp=draft;failedRevision=id;say('Loading the selected exact revision…',false);
  try{
   const model=await authRequest(collection+'/'+encodeURIComponent(id));if(!active()||own!==selection)return;
   if(stamp!==draft||busy||pending){say('The draft changed while the revision was loading. Your current input was kept. Select the revision again to replace it explicitly.');return;}
   if(model.revisionId!==id)throw new Error('MODEL_SELECTION_CHANGED');
   const c=model.runtimeConfiguration||model.configuration;
   const values=[model.name,model.kind,c.maxPowerKw,c.connectorType||'Type2',c.vendor||'EV Lab',c.wireModel||'',c.firmwareVersion||''];
   fields.forEach(([,field],index)=>find<HTMLInputElement>(field).value=values[index]===undefined?'':String(values[index]));
   find<HTMLInputElement>('model-parent').value=model.revisionId;find('model-context').textContent='New immutable revision based on '+model.revisionId+' · existing stations retain their revision. This authored definition does not inherit an original catalog binding.';
   draft++;failedRevision='';find('model-detail-retry')?.remove();clearErrors();find('model-receipt').textContent='';say('Selected exact revision loaded. Review the definition before saving.',false);find('model-name').focus();
  }catch(error){if(!active()||own!==selection)return;say(explain(error,'load this exact revision')+' Your draft and expected parent were retained.');if(!find('model-detail-retry')){const button=document.createElement('button');button.id='model-detail-retry';button.type='button';button.className='button';button.textContent='Retry selected revision';button.addEventListener('click',()=>{if(failedRevision)void revise(failedRevision);},on);status.after(button);}}
 }
 inventory.addEventListener('click',event=>{const button=(event.target as Element).closest<HTMLButtonElement>('.revise-model');if(button&&inventory.contains(button)&&button.dataset.revision)void revise(button.dataset.revision);},on);
 async function save(){
  if(busy||!active())return;clearErrors();
  if(!pending){
   if(!form.reportValidity())return;
   const value:Record<string,string|number>={};for(const[key,id]of fields){const v=find<HTMLInputElement>(id).value;if(!['vendor','wireModel','firmwareVersion'].includes(key)||v!=='')value[key]=v;}
   value.maxPowerKw=Number(value.maxPowerKw);const errors:Record<string,string>={};
   if(!String(value.name).trim())errors.name='Enter a model name.';
   if(!Number.isFinite(value.maxPowerKw)||value.maxPowerKw<=0||value.maxPowerKw>1000)errors.maxPowerKw='Enter a positive kW bound up to 1000.';
   if(value.kind==='AC'&&!['Type2','Custom'].includes(String(value.connectorType))||value.kind==='DC'&&!['CCS2','CHAdeMO','Custom'].includes(String(value.connectorType)))errors.connectorType='Choose a connector compatible with this simulator kind.';
   if(Object.keys(errors).length){feedback(errors,'Review the highlighted model fields. Nothing was saved.');return;}
   const parent=find<HTMLInputElement>('model-parent').value;pending=Object.freeze({resource:collection+(parent?'/'+encodeURIComponent(parent)+'/revisions':''),body:JSON.stringify(value),key:crypto.randomUUID(),parent});
  }
  const original=pending,resolving=find('model-resolve').hidden===false;busy=true;selection++;sync();say(resolving?'Resolving the same original body, parent and request key…':'Saving the immutable model revision…',false);
  try{
   const saved=await authRequest(original.resource,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':original.key},body:original.body});if(!active())return;
   if(typeof saved.revisionId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(saved.revisionId)||saved.parentRevisionId!==(original.parent||null))throw new Error('MODEL_RECEIPT_UNCONFIRMED');
   pending=null;draft++;find<HTMLInputElement>('model-parent').value=saved.revisionId;find('model-context').textContent='Confirmed revision '+saved.revisionId+' · the next save creates a new immutable revision.';
   find('model-receipt').innerHTML=`<p>Confirmed saved revision <strong>${e(saved.revisionId)}</strong>. Existing stations and earlier runs are unchanged.</p>${saved.runtimeCompatible===true?`<a class="button" href="${base}/stations/new?modelRevisionId=${encodeURIComponent(saved.revisionId)}">Use this exact model</a>`:''}`;
   say('Immutable model receipt confirmed. No station was connected or protocol action executed.');void load();
  }catch(error){
   if(!active())return;
   // An explicit first-attempt rejection cannot commit. A replay denial does
   // not disprove that the earlier lost response committed successfully.
   const known=!resolving&&[400,401,403,404,422].includes((error as {status:number})?.status);
   if(known){pending=null;busy=false;sync();}
   const raw=(error as {fieldErrors?:Record<string,unknown>})?.fieldErrors,errors:Record<string,string>={};for(const[key]of fields)if(typeof raw?.[key]==='string')errors[key]=String(raw[key]).slice(0,200);
   const message=explain(error,'confirm this save')+(pending?' Outcome unconfirmed. Keep this page open; resolve only the original request or inspect saved revisions.':' The request was rejected. Your draft and expected parent are retained.');
   if(Object.keys(errors).length)feedback(errors,message);else say(message);
  }finally{if(active()){busy=false;sync();}}
 }
 form.addEventListener('submit',event=>{event.preventDefault();void save();},on);find('model-resolve').addEventListener('click',()=>void save(),on);sync();
}
export function bindCatalog(refresh:()=>Promise<void>):void{
 bindModelRecovery();
 const siteKey=crypto.randomUUID();
 document.getElementById('site-form')?.addEventListener('submit',async event=>{
  event.preventDefault();const form=event.target as HTMLFormElement;const value:any=Object.fromEntries(new FormData(form).entries());const button=form.querySelector('button')!;button.disabled=true;
  try{for(const key of ['latitude','longitude']){if(value[key]==='')delete value[key];else value[key]=Number(value[key]);}await authRequest(api+'/sites',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':siteKey},body:JSON.stringify(value)});await refresh();}catch(error){document.getElementById('site-status')!.textContent=error instanceof Error?error.message:'Site save failed.';button.disabled=false;}
 });
 document.getElementById('station-metadata')?.addEventListener('submit',async event=>{
  event.preventDefault();const form=event.target as HTMLFormElement;const value=new FormData(form);const button=form.querySelector('button')!;button.disabled=true;
  try{await authRequest(api+'/stations/'+form.dataset.id,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:value.get('siteId') || null,tags:String(value.get('tags') || '').split(',').map(s=>s.trim()).filter(Boolean),archived:value.has('archived'),revision:Number(form.dataset.revision)})});await refresh();}catch(error){document.getElementById('station-metadata-status')!.textContent=error instanceof Error?error.message:'Station save failed.';button.disabled=false;}
 });
 void base;
}

/** Verify the selected revisions independently. A failed lookup never authorizes a fallback. */
export function bindStationChoices(form: HTMLFormElement, request: (path: string) => Promise<any>) {
  const submit = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const status = form.querySelector<HTMLElement>('#station-form-status')!;
  const model = form.querySelector<HTMLSelectElement>('#station-model')!;
  const target = form.querySelector<HTMLSelectElement>('#station-target')!;
  const modelHint = form.querySelector<HTMLElement>('#model-revision-hint')!;
  const targetHint = form.querySelector<HTMLElement>('#target-revision-hint')!;
  const retry = form.querySelector<HTMLButtonElement>('#retry-station-revisions')!;
  const prefill = new URLSearchParams(location.search).getAll('modelRevisionId');
  let modelVersion = 0, targetVersion = 0, listVersion = 0;
  let modelReady = false, targetReady = false, loading = false, loaded = false;
  let requested = prefill[0] || '';
  let invalid = prefill.length > 1 || (prefill.length === 1 && !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(requested));
  const active = () => form.isConnected;
  const sync = () => {
    if (!active()) return;
    submit.disabled = loading || !modelReady || !targetReady;
    retry.disabled = loading;
    retry.hidden = loading || (modelReady && targetReady);
  };
  const checkModel = async () => {
    const version = ++modelVersion;
    const id = model.value || requested;
    modelReady = false;
    sync();
    if (invalid || !id) {
      modelHint.textContent = invalid ? 'Choose an authorized model revision explicitly.' : 'Create a compatible revision in Station models.';
      return;
    }
    modelHint.textContent = 'Checking immutable model revision…';
    try {
      const value = await request(api + '/models/' + encodeURIComponent(id));
      if (!active() || version !== modelVersion) return;
      if (value.revisionId !== id || value.runtimeCompatible !== true) {
        modelHint.textContent = 'Choose a compatible saved model revision.';
        return;
      }
      if (!model.value) {
        model.add(new Option(value.name + ' · Revision ' + value.revision, id));
        model.value = id;
      }
      modelHint.textContent = value.name + ' · ' + id + '. Simulated EVSE 1 / connector 1, ' + value.configuration.maxPowerKw + ' kW. Existing stations keep this revision.';
      modelReady = true;
    } catch {
      if (active() && version === modelVersion) modelHint.textContent = 'Model revision unavailable. Retry this selection or choose another revision.';
    } finally {
      if (version === modelVersion) sync();
    }
  };
  const checkTarget = async () => {
    const version = ++targetVersion;
    const id = target.value;
    targetReady = false;
    sync();
    if (!id) {
      targetHint.textContent = 'No approved internal target is available in this environment.';
      return;
    }
    targetHint.textContent = 'Checking saved target revision…';
    try {
      const value = await request(api + '/targets/' + encodeURIComponent(id));
      if (!active() || version !== targetVersion) return;
      if (value.revisionId !== id || value.kind !== 'internal') {
        targetHint.textContent = 'Choose an approved internal target.';
        return;
      }
      targetHint.textContent = value.name + ' · ' + id + '. OCPP 1.6J internal reference only. This revision is preserved with each admitted run.';
      targetReady = true;
    } catch {
      if (active() && version === targetVersion) targetHint.textContent = 'Target revision unavailable. Retry this selection or choose another target.';
    } finally {
      if (version === targetVersion) sync();
    }
  };
  const load = async () => {
    const version = ++listVersion;
    loading = true;
    modelReady = targetReady = false;
    model.disabled = target.disabled = true;
    sync();
    status.textContent = 'Loading saved revisions…';
    try {
      const [models, targets] = await Promise.all([request(api + '/models'), request(api + '/targets')]);
      if (!active() || version !== listVersion) return;
      const options = models.items.filter((m: any) => m.runtimeCompatible === true)
        .map((m: any) => new Option(m.name + ' · Revision ' + (m.revision || 1), m.revisionId));
      model.replaceChildren(...options);
      target.replaceChildren(...targets.items.map((t: any) => new Option(t.name, t.revisionId)));
      if (invalid || (requested && !options.some((option: HTMLOptionElement) => option.value === requested))) {
        model.add(new Option('Choose a saved model revision', ''));
        model.value = '';
      } else if (requested) model.value = requested;
      loaded = true;
      model.disabled = target.disabled = false;
      status.textContent = '';
      await Promise.all([checkModel(), checkTarget()]);
    } catch {
      if (active() && version === listVersion) status.textContent = 'Saved revisions unavailable. Retry to keep the current station draft.';
    } finally {
      if (version === listVersion) {
        loading = false;
        sync();
      }
    }
  };
  model.addEventListener('change', () => {
    requested = model.value;
    invalid = false;
    void checkModel();
  });
  target.addEventListener('change', () => void checkTarget());
  retry.addEventListener('click', () => {
    if (!loaded) void load();
    else {
      if (!modelReady) void checkModel();
      if (!targetReady) void checkTarget();
    }
  });
  const unsubscribe = onCurrentAuthUnavailable(() => {
    listVersion++;
    modelVersion++;
    targetVersion++;
    loading = true;
    modelReady = targetReady = false;
    model.disabled = target.disabled = true;
    model.replaceChildren();
    target.replaceChildren();
    modelHint.textContent = targetHint.textContent = '';
    status.textContent = 'Sign in again to check saved revisions.';
    sync();
  });
  window.addEventListener('pagehide', unsubscribe, {once:true});
  void load();
}
