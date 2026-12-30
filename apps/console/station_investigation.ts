import {onCurrentAuthUnavailable} from './auth.js';
import {api,base} from './context.js';
import {escapeHtml as e,statusBadge as badge} from '../website/src/bridge.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;

export function investigationShell(id:string):string{
 return `<section class="card console-panel" id="station-investigation" data-station-id="${e(id)}" aria-labelledby="station-investigation-title"><div class="split"><h2 id="station-investigation-title">Station investigation</h2><button class="button" id="investigation-refresh" type="button">Refresh investigation</button></div><p>Saved virtual configuration, current connection observations and retained evidence have separate sources.</p><p id="investigation-status" role="status" tabindex="-1">Loading station investigation…</p><button class="button" id="investigation-retry" type="button" hidden>Retry station investigation</button><div id="investigation-results"></div></section>`;
}
const RETENTION_MS=7*24*60*60*1000;
const value=(v:unknown)=>v===null || v===undefined?'Not observed':e(String(v));
const kv=(label:string,v:unknown)=>`<div class="kv"><dt>${e(label)}</dt><dd>${value(v)}</dd></div>`;
function checkObservation(data:any,id:string):void{
 const scope='/v1/workspaces/'+data?.scope?.workspaceId+'/environments/'+data?.scope?.environmentId;
 if(scope!==api || data?.station?.id!==id || data.source!=='Simulated' ||
    data.revision!=='local-station-investigation@1' || !Number.isFinite(Date.parse(data.evaluatedAt))){
  throw new Error('The investigation does not match this station and workspace. Retry the exact station.');
 }
 const h=data.history;
 if(!data.configuration || !data.network || !data.sessions || !Array.isArray(data.unavailable) ||
    data.unavailable.some((item:any)=>typeof item?.title!=='string' || typeof item.meaning!=='string') ||
    !data.commands || data.commands.state!=='NotImplemented' || data.commands.actionIds?.length!==0 ||
    !Array.isArray(h?.items) || h.limit!==10 || !Number.isSafeInteger(h.matchedCount) || h.matchedCount<0 ||
    h.returnedCount!==h.items.length || h.items.length!==Math.min(10,h.matchedCount) ||
    h.truncated!==(h.matchedCount>h.items.length) ||
    h.items.some((row:any)=>typeof row?.id!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(row.id)) ||
    new Set(h.items.map((row:any)=>row.id)).size!==h.items.length){
  throw new Error('The station investigation is incomplete. Refresh the exact station.');
 }
}

function supportedConfiguration(c:any):boolean{
 const evse=c.evses?.[0],port=evse?.connectors?.[0];
 return c.state==='Available' && c.protocol==='OCPP 1.6J' &&
  Array.isArray(c.evses) && c.evses.length===1 && evse.evseId===1 &&
  Array.isArray(evse.connectors) && evse.connectors.length===1 && port?.connectorId===1 &&
  port.ocpp16ConnectorId===1 && ['Type2','CCS2','CHAdeMO','Custom'].includes(port.connectorType) &&
  port.powerUnit==='kW' && Number.isFinite(port.maxPowerKw) && port.maxPowerKw>0 && port.maxPowerKw<=1000;
}
function configurationMarkup(c:any):string{
 const supported=supportedConfiguration(c);
 const port=c.evses?.[0]?.connectors?.[0];
 const definition=supported?c:{};
 const topology=supported
  ?'Declared EVSE 1 / connector 1 · OCPP 1.6 connector 1 · '+e(port.connectorType)+' · '+e(port.maxPowerKw)+' kW configured maximum'
  :'No compatible connector definition available.';
 const meaning=c.state==='Unavailable' || supported?c.meaning:'A compatible internal OCPP 1.6J definition is unavailable.';
 return `<section><h3>Saved configuration · ${supported?'Available':'Unavailable'}</h3>
  <dl>${kv('Model revision',c.modelRevisionId)}${kv('Protocol',definition.protocol)}${kv('Model',definition.name)}
  ${kv('Kind',definition.kind)}${kv('Definition normalization',definition.normalization)}${kv('Declared firmware',definition.firmwareVersion)}</dl>
  <ul><li>${topology}</li></ul><p class="hint">${e(meaning)}</p><a href="${base}/models">Inspect saved model revisions</a></section>`;
}

function networkMarkup(n:any):string{
 return `<section><h3>Network observations</h3>
  <p>${badge(n.state??'Not observed')} · Recorded ${value(n.recordedState)}</p>
  <dl>${kv('Boot result',n.registrationStatus)}${kv('Connection epoch',n.epoch)}${kv('Last boot capture',n.lastBootAt)}
  ${kv('Last heartbeat reply',n.lastHeartbeatAt)}${kv('Response freshness deadline',n.freshUntil)}
  ${kv('Negotiated heartbeat interval (seconds)',n.heartbeatIntervalSeconds)}${kv('Observation recorded at',n.observedAt)}
  ${kv('Uptime (seconds)',null)}</dl><p class="hint">${e(n.meaning)}</p></section>`;
}

function runMarkup(run:any,stationId:string,observed:number):string{
 const runId=encodeURIComponent(run.id);
 const runPath=base+'/runs/'+runId;
 const logPath=base+'/traces?runId='+runId+'&stationId='+encodeURIComponent(stationId);
 const deadline=run.finishedAt===null?null:Date.parse(run.finishedAt)+RETENTION_MS;
 const expired=run.evidenceState==='Expired' || (deadline!==null && deadline<=observed);
 const available=['Available','Pending'].includes(run.evidenceState) && (deadline===null || Number.isFinite(deadline));
 const log=expired?'Evidence expired':available && run.logsHref===logPath
  ?`<a href="${e(logPath)}">Inspect protocol logs</a>`:'Protocol logs unavailable';
 const runLabel=run.runHref===runPath?`<a href="${e(runPath)}">${e(run.id)}</a>`:e(run.id);
 const expiry=deadline!==null && deadline>observed && !expired?` data-evidence-until="${deadline}"`:'';
 return `<tr${expiry}><td>${runLabel}<small>${e(run.createdAt)}</small></td><td>${e(run.state)}<small>${e(run.cleanup)}</small></td>
  <td><span data-current-gate>${expired?'Blocked':e(run.gate)}</span><small>Recorded ${e(run.recordedGate)}</small></td>
  <td>${e(run.captureIntegrity)}<small data-evidence-state>${expired?'Expired':value(run.evidenceState)}</small></td><td data-evidence-link>${log}</td></tr>`;
}

function markup(data:any):string{
 const h=data.history,id=data.station.id,observed=Date.parse(data.evaluatedAt);
 const rows=h.items.map((run:any)=>runMarkup(run,id,observed)).join('');
 const sessions=base+'/sessions?stationId='+encodeURIComponent(id);
 const runAdmission=base+'/runs?station='+encodeURIComponent(id);
 const role=document.getElementById('current-role')?.textContent;
 const canAdmit=data.commands.runAdmissionHref===runAdmission && data.station.archivedAt===null &&
  supportedConfiguration(data.configuration) &&
  (role==='Operator' || role==='Administrator');
 return `<p class="hint">Observed ${e(data.evaluatedAt)} · ${e(data.revision)} · Virtual / Simulated</p>
  <div class="grid2">${configurationMarkup(data.configuration)}${networkMarkup(data.network)}</div>
  <section><h3>Runs and protocol logs</h3>
   <p>${h.returnedCount} loaded / ${h.matchedCount} matching retained run record(s).${h.truncated?' Only the newest ten are shown.':''}</p>
   <p class="hint">${e(h.meaning)}</p>
   ${rows?`<div class="table-scroll" role="region" tabindex="0" aria-label="Station investigation runs · Scrollable table">
    <table><caption class="sr-only">Station investigation runs</caption><thead><tr><th>Run / created</th><th>Execution / cleanup</th>
    <th>Current / recorded gate</th><th>Capture / evidence</th><th>Logs</th></tr></thead><tbody>${rows}</tbody></table></div>`:
    '<p>No run metadata exists for this station. No connection or charging outcome is inferred.</p>'}
   <p>${data.sessions.href===sessions?`<a href="${e(sessions)}">Inspect station session history</a>`:'Station session history unavailable.'}</p>
   <p class="hint">${e(data.sessions.meaning)}</p>
  </section>
  <details><summary>Unavailable device observations and prerequisites</summary>
   ${data.unavailable.map((item:any)=>`<section><h3>${e(item.title)} · Unavailable</h3><p>${e(item.meaning)}</p></section>`).join('')}
  </details>
  <section><h3>Station commands · Unavailable</h3>
   <p>Additional station commands are unavailable for this protocol and target. Use the separate internal test-run workflow when your access permits it.</p>
   ${canAdmit?`<a class="button" href="${e(runAdmission)}">Open internal test-run workflow</a>`:
    '<p class="hint">Internal run admission requires an active compatible virtual configuration and current Operator access.</p>'}
  </section>`;
}

export function bindInvestigation(request:Request):void{
 const host=document.getElementById('station-investigation');if(!host)return;
 const id=host.dataset.stationId!,status=host.querySelector<HTMLElement>('#investigation-status')!,results=host.querySelector<HTMLElement>('#investigation-results')!,refresh=host.querySelector<HTMLButtonElement>('#investigation-refresh')!,retry=host.querySelector<HTMLButtonElement>('#investigation-retry')!;
 let busy=false,generation=0,loaded=false,timer:number|undefined;
 const active=(own:number)=>own===generation && host.isConnected && host.dataset.stationId===id;
 const clear=()=>{
  window.clearTimeout(timer);
  loaded=false;
  results.replaceChildren();
  results.removeAttribute('data-stale');
 };
 const deny=()=>{
  generation++;
  busy=false;
  clear();
  host.removeAttribute('aria-busy');
  refresh.disabled=false;
  retry.disabled=false;
  retry.hidden=false;
  status.textContent='Current station investigation access is unavailable. Retry this station after access is restored.';
  status.focus();
 };
 const unsubscribe=onCurrentAuthUnavailable(deny);
 window.addEventListener('pagehide',()=>{generation++;clear();unsubscribe();},{once:true});
 const expire=(own:number,observed:number,started:number)=>{
  if(!active(own))return;
  const now=observed+(performance.now()-started);
  let due=Infinity;
  for(const row of results.querySelectorAll<HTMLElement>('[data-evidence-until]')){
   const deadline=Number(row.dataset.evidenceUntil);
   if(deadline>now){due=Math.min(due,deadline);continue;}
   const link=row.querySelector<HTMLElement>('[data-evidence-link]')!;
   const focused=link.contains(document.activeElement);
   row.querySelector('[data-current-gate]')!.textContent='Blocked';
   row.querySelector('[data-evidence-state]')!.textContent='Expired';
   link.textContent='Evidence expired';
   row.removeAttribute('data-evidence-until');
   status.textContent='Run evidence expired. The recorded gate and run metadata remain available.';
   if(focused)status.focus();
  }
  if(Number.isFinite(due))timer=window.setTimeout(()=>expire(own,observed,started),Math.max(1,due-now));
 };
 const load=async(focus=false)=>{
  if(busy)return;
  busy=true;
  const own=++generation;
  const started=performance.now();
  window.clearTimeout(timer);
  refresh.disabled=true;
  retry.disabled=true;
  host.setAttribute('aria-busy','true');
  if(loaded){
   results.setAttribute('data-stale','true');
   for(const link of results.querySelectorAll('a'))link.replaceWith(document.createTextNode(link.textContent??''));
  }
  status.textContent=loaded?'Refreshing investigation. Previous observations are stale.':'Loading station investigation…';
  try{
   const path=base+'/stations/'+encodeURIComponent(id);
   if(location.pathname.replace(/\/$/,'')!==path){clear();throw new Error('The current station route changed.');}
   const data=await request(api+'/stations/'+encodeURIComponent(id)+'/investigation');
   if(!active(own))return;
   if(location.pathname.replace(/\/$/,'')!==path){clear();throw new Error('The current station route changed.');}
   try{checkObservation(data,id);}
   catch(error){clear();throw error;}
   results.innerHTML=markup(data);
   results.removeAttribute('data-stale');
   loaded=true;
   retry.hidden=true;
   status.textContent='Station investigation loaded. Configuration and connection evidence remain separate.';
   if(focus)status.focus();
   expire(own,Date.parse(data.evaluatedAt),started);
  }catch(error){
   if(!active(own))return;
   if([401,403,404,410].includes(Number((error as any)?.status))){deny();return;}
   retry.hidden=false;
   status.textContent=(error instanceof Error?error.message:'Station investigation unavailable.')+
    (loaded?' Previous observations remain stale. Navigation is unavailable until a successful refresh.':' No investigation observation is available.');
   status.focus();
  }finally{
   if(own===generation){
    busy=false;
    refresh.disabled=false;
    retry.disabled=false;
    host.removeAttribute('aria-busy');
   }
  }
 };
 refresh.addEventListener('click',()=>void load(true));
 retry.addEventListener('click',()=>void load(true));
 void load();
}
