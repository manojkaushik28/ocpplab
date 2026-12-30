import {onCurrentAuthUnavailable} from './auth.js';
import {safeConsoleReturn} from '../../packages/contracts/console_workflow.js';
import {base,api} from './context.js';
import {escapeHtml as e,statusBadge as badge} from '../website/src/bridge.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
type HealthView={data:any;error:string;historical:boolean;busy:boolean;generation:number;principal:string;role:string;denied:boolean};
let view:HealthView|undefined;
const statuses=['Unknown','Healthy','Stale','Degraded','Unavailable','Disconnected'];
const allowedId=(value:unknown)=>typeof value==='string' && /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(value);
const validTime=(value:unknown)=>typeof value==='string' && Number.isFinite(Date.parse(value));
const count=(value:unknown)=>Number.isSafeInteger(value) && Number(value)>=0?String(value):'Unknown';
const duration=(value:unknown)=>typeof value==='number' && Number.isFinite(value) && value>=0?value.toFixed(1):'Unknown';
const accessError=()=>Object.assign(new Error('Current health access is unavailable. Verify the original account and workspace.'),{status:403});
const currentRoute=()=>location.pathname.replace(/\/$/,'')===base+'/health';
const currentScope=(scope:any)=>'/v1/workspaces/'+scope?.workspaceId+'/environments/'+scope?.environmentId===api;
const link=(v:HealthView,path:string,label:string)=>v.historical || safeConsoleReturn(path)!==path?e(label):`<a href="${e(path)}">${e(label)}</a>`;

function checkHealth(data:any):void{
 if(data?.scope && !currentScope(data.scope))throw accessError();
 if(data?.revision!=='local-health-observation@1' || !validTime(data.observedAt) ||
    !Array.isArray(data.stations) || data.stationsLimit!==50 || data.stations.length>data.stationsLimit ||
    !Array.isArray(data.alerts) || data.alertsLimit!==20 || data.alerts.length>data.alertsLimit ||
    typeof data.stationsTruncated!=='boolean' || typeof data.alertsTruncated!=='boolean' ||
    [data.controlApi,data.database,data.runner,data.protocol].some(item=>!statuses.includes(item?.status)) ||
    data.stations.some((item:any)=>!allowedId(item?.id) || item.id==='new' ||
     typeof item.identity!=='string' || !statuses.includes(item.status) ||
     (item.runId!=null && !allowedId(item.runId))) ||
    new Set(data.stations.map((item:any)=>item.id)).size!==data.stations.length ||
    new Set(data.alerts.map((item:any)=>item?.runId)).size!==data.alerts.length){
  throw new Error('The health observation is incomplete. Refresh for a current snapshot.');
 }
 const prefix=api.slice('/v1/workspaces/'.length).replace('/environments/','/');
 for(const alert of data.alerts){
  if(!allowedId(alert?.runId) || alert.id!==alert.runId || alert.dedupKey!==prefix+'/'+alert.runId+'/run-problem'){
   throw accessError();
  }
 }
}

async function readHealth(request:Request,v:HealthView,own:number):Promise<void>{
 if(!currentRoute())throw accessError();
 if(!v.principal || v.denied){
  const [session,environment]=await Promise.all([request('/api/auth/session'),request(api)]);
  if(own!==v.generation)return;
  if(!session?.identity || !currentScope(environment) || !['Operator','Administrator','Viewer'].includes(environment.role) ||
     environment.supportsHealthObservations!==true || (v.principal && (v.principal!==session.identity || v.role!==environment.role))){
   throw accessError();
  }
  v.principal=session.identity;
  v.role=environment.role;
 }
 const data=await request(api+'/health');
 if(own!==v.generation)return;
 if(!currentRoute())throw accessError();
 checkHealth(data);
 v.data=data;
 v.error='';
 v.historical=false;
 v.denied=false;
}

function fail(v:HealthView,error:any):void{
 v.denied=[401,403,404,410].includes(Number(error?.status));
 if(v.denied)v.data=null;
 v.historical=!!v.data;
 v.error=v.denied?'Current health access is unavailable. Check the original account and workspace before refreshing.':
  error instanceof Error?error.message:'The observation source is unavailable.';
}

const stamp=(value:any)=>validTime(value)?e(String(value)):'No retained observation';
const source=(status:string,historical:boolean)=>badge((historical?'Last observed: ':'')+status,historical?'':status==='Healthy'?'good':['Unavailable','Degraded'].includes(status)?'bad':status==='Stale'?'warn':'');
function panels(v:HealthView):string{
 const d=v.data;if(!d)return '<div class="empty-state"><h2>No health observation available</h2><p>The source request failed. Retry to obtain an authorized snapshot; no target status is inferred.</p></div>';
 const stationStatus=(s:any)=>{
  if(s.status!=='Healthy')return s.status;
  if(s.currentConnectionState!=='Ready' || s.ownerLive!==true || s.registrationStatus!=='Accepted' ||
     !s.epoch || !s.runId || !validTime(s.lastBootAt) || !validTime(s.freshUntil))return 'Unknown';
  return Date.parse(s.freshUntil)<=Date.parse(d.observedAt)?'Stale':'Healthy';
 };
 const protocol=d.protocol;
 const retained=protocol.evidenceState==='Retained original capture' && validTime(protocol.observedAt) &&
  allowedId(protocol.runId) && typeof protocol.frameSequence==='string' && /^[1-9][0-9]{0,19}$/.test(protocol.frameSequence) &&
  typeof protocol.schemaValid==='boolean' && ['CALLRESULT','CALLERROR'].includes(protocol.responseKind) && !!protocol.epoch;
 const negative=protocol.responseKind==='CALLERROR' || protocol.schemaValid===false;
 const reference=retained?{...protocol,
  status:negative && protocol.status==='Healthy'?'Degraded':protocol.status,
  observedStatus:negative?'Degraded':protocol.observedStatus
 }:{...protocol,status:'Unknown',observedStatus:'Unknown',schemaValid:null,responseKind:null,
  evidenceState:protocol.evidenceState==='No retained observation'?'No retained observation':'Unavailable or unverified'};
 const row=(title:string,item:any)=>`<div class="health-row"><span><strong>${title}</strong><small>${e(item.meaning || '')}${item.status==='Stale' && item.observedStatus?`<br>Last retained signal: ${e(item.observedStatus)}`:''}<br>Observed: ${stamp(item.observedAt)}${item.staleAfterSeconds?`<br>Freshness window: ${e(item.staleAfterSeconds)} seconds`:''}</small></span>${source(item.status==='Healthy' && !validTime(item.observedAt)?'Unknown':item.status,v.historical)}</div>`;
 const frame=retained?link(v,base+'/runs/'+encodeURIComponent(protocol.runId)+'?health=1#frame-'+protocol.frameSequence,'Original frame '+protocol.frameSequence):'No qualified retained frame link';
 return `${v.historical?`<div class="alert warn">Current observation source: ${v.busy?'Refreshing':'Unavailable'}. The following values are historical; they do not establish current health.</div>`:''}<p class="muted">Snapshot evaluated ${stamp(d.observedAt)} · ${e(d.revision)} · Manual refresh. A completed API/database request proves that observation only.</p><section class="card console-panel"><div class="panel-heading"><h2>Independent observations</h2></div>${row('Control API',d.controlApi)}${row('PostgreSQL',d.database)}${row('Local runner',d.runner.enabled===false?{...d.runner,status:'Unavailable'}:d.runner)}${row('Most recent reference response',reference)}<p style="padding:0 24px 20px">${frame} · ${e(reference.evidenceState)}${reference.responseKind?` · ${e(reference.responseKind)}`:''}${typeof reference.schemaValid==='boolean'?` · Original validation: ${reference.schemaValid?'valid':'invalid'}`:''}${reference.heartbeatIntervalSeconds?` · Original heartbeat interval ${e(reference.heartbeatIntervalSeconds)} seconds`:''}${reference.runState?` · Observed run ${e(reference.runState)}`:''}</p></section>`+
 `<section class="card console-panel" style="margin-top:20px"><div class="panel-heading"><h2>Station observations</h2>${link(v,base+'/stations','All virtual stations')}</div>${d.stationsTruncated?`<p style="padding:0 24px">Showing the first ${d.stationsLimit} active station configurations. Use the full station list for the rest.</p>`:''}${!d.stations.length?'<div class="empty-state"><h3>No active station configurations</h3><p>Create a virtual station to obtain original connection observations.</p></div>':`<div class="table-scroll" tabindex="0" role="region" aria-label="Station health observations · Scrollable table"><table><caption class="sr-only">Station health observations</caption><thead><tr><th>Station</th><th>${v.historical?'Last observation':'Current observation'}</th><th>Original boot / heartbeat</th><th>Freshness</th><th>Evidence</th></tr></thead><tbody>${d.stations.map((s:any)=>`<tr><td>${link(v,base+'/stations/'+encodeURIComponent(s.id),s.identity)}<small>Recorded: ${e(s.recordedConnectionState??'Unknown')}</small></td><td>${source(stationStatus(s),v.historical)}<small>${e(s.meaning)}</small><small>Registration: ${e(s.registrationStatus || 'Unknown')}</small></td><td>${stamp(s.lastBootAt)}<small>Heartbeat: ${stamp(s.lastHeartbeatAt)}</small></td><td>${s.staleAfterSeconds?`${e(s.staleAfterSeconds)} seconds`:'No negotiated interval'}<small>Expires: ${stamp(s.freshUntil)}</small></td><td>${s.runId?link(v,base+'/runs/'+encodeURIComponent(s.runId)+'?health=1','Observed run'):'No observed run'}<small class="mono">${e(s.epoch || 'No epoch')}</small></td></tr>`).join('')}</tbody></table></div>`}</section>`+
 `<div class="grid3" style="margin-top:20px"><div class="card"><small>Queued</small><h2>${count(d?.workloads?.queued)}</h2></div><div class="card"><small>Active leased runs</small><h2>${count(d?.workloads?.running)}</h2></div><div class="card"><small>Awaiting lease recovery</small><h2>${count(d?.workloads?.recovering)}</h2></div></div>`+
 `<section class="card console-panel" style="margin-top:20px"><div class="panel-heading"><h2>Workspace capacity</h2></div><div style="padding:0 24px 20px"><p>Executing reservations: ${count(d?.capacity?.workspaceReservations?.executing)} / ${count(d?.capacity?.limits?.executing)} · Online reservations: ${count(d?.capacity?.workspaceReservations?.online)} / ${count(d?.capacity?.limits?.online)} · Waiting for reconciliation: ${count(d?.capacity?.workspaceReservations?.quarantined)}.</p><p class="muted">${e(d.capacity?.meaning??'Reservation observations are unavailable.')}</p><p class="muted">Environment usage: ${duration(d.capacity?.environmentUsage?.executingSeconds)} executing seconds · ${duration(d.capacity?.environmentUsage?.onlineReservedSeconds)} online reservation seconds · ${count(d?.capacity?.environmentUsage?.uncertainRecords)} uncertain or legacy records.</p></div></section>`+
 `<section class="card console-panel" style="margin-top:20px"><div class="panel-heading"><h2>Local problem history</h2></div><p style="padding:0 24px" class="muted">At most ${d.alertsLimit} original scoped run problems. Delivery: ${e(d.delivery?.state==='NotConfigured'?'Not configured':'Unknown')} · ${count(d.delivery?.attempts)} attempts. ${e(d.delivery?.meaning??'')}</p>${!d.alerts.length?'<div class="empty-state"><h3>No recorded problem runs</h3><p>This does not establish continuous charger uptime.</p></div>':`<div class="table-scroll" tabindex="0" role="region" aria-label="Scoped local problem history · Scrollable table"><table><caption class="sr-only">Scoped local problem history</caption><thead><tr><th>Run / observed time</th><th>Original cause</th><th>Cleanup / recovery</th><th>Delivery</th></tr></thead><tbody>${d.alerts.map((a:any)=>`<tr><td>${link(v,base+'/runs/'+encodeURIComponent(a.runId)+'?health=1',a.runId.slice(0,8))}<small>${stamp(a.observedAt)}</small></td><td>${e(a.code)}<small>${e(a.state)}</small></td><td>${e(a.cleanup)}<small>${e(a.cleanupReason || 'No separate cleanup reason')}</small><small>${e(a.recoveryReason || 'No worker-loss recovery')}</small></td><td>${e(a.delivery?.state==='NotConfigured'?'Not configured':'Unknown')}<small>${count(a.delivery?.attempts)} attempts</small></td></tr>`).join('')}</tbody></table></div>`}${d.alertsTruncated?'<p style="padding:0 24px">More historical problems exist. Inspect the full test-run list.</p>':''}</section>`+
 `<p class="muted">External CSMS: ${e(d.externalCsms?.status??'Unknown')} · OCPI: ${e(d.ocpi?.status??'Unknown')}. Internal observations do not qualify an external or physical path.</p>`;
}
export async function observedHealthScreen(request:Request):Promise<string>{
 const v:HealthView={data:null,error:'',historical:false,busy:false,generation:0,principal:'',role:'',denied:false};
 view=v;
 try{await readHealth(request,v,v.generation);}catch(error){fail(v,error);}
 return `<section id="health-observations"><div class="console-page-heading"><div><h1>Internal health</h1><p>Inspect separate source, station and reference observations. Interface availability is independent of charger health.</p></div><button class="button" id="refresh-health">Refresh observations</button></div><p role="status" aria-live="polite" id="health-update-status" tabindex="-1">${e(v.error || 'Manual refresh · Recorded snapshot; no continuous monitoring claim.')}</p><div id="health-observation-panels">${panels(v)}</div></section>`;
}
export function bindObservedHealth(request:Request){
 const root=document.querySelector<HTMLElement>('#health-observations'),v=view;if(!root || !v)return false;
 const button=root.querySelector<HTMLButtonElement>('#refresh-health')!,message=root.querySelector<HTMLElement>('#health-update-status')!;
 const content=root.querySelector<HTMLElement>('#health-observation-panels')!;
 const render=()=>{content.innerHTML=panels(v);};
 const clear=()=>{
  v.generation++;
  v.busy=false;
  fail(v,accessError());
  button.setAttribute('aria-disabled','false');
  content.removeAttribute('aria-busy');
  message.textContent=v.error;
  render();
 };
 const unsubscribe=onCurrentAuthUnavailable(clear);
 window.addEventListener('pagehide',()=>{unsubscribe();clear();},{once:true});
 button.addEventListener('click',async()=>{
  if(v.busy || !root.isConnected)return;
  const own=++v.generation;
  v.busy=true;
  button.setAttribute('aria-disabled','true');
  content.setAttribute('aria-busy','true');
  v.historical=!!v.data;
  message.textContent='Requesting a fresh authorized health observation…';
  render();
  try{
   await readHealth(request,v,own);
   if(!root.isConnected || own!==v.generation)return;
   message.textContent='New observation received. Manual refresh; no continuous monitoring claim.';
  }catch(error){
   if(!root.isConnected || own!==v.generation)return;
   fail(v,error);
   message.textContent=v.error+' No new target health is inferred.';
  }finally{
   if(own===v.generation && root.isConnected){
    v.busy=false;
    button.setAttribute('aria-disabled','false');
    content.removeAttribute('aria-busy');
    render();
   }
  }
 });
 return true;
}
