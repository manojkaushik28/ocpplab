import {observedHealthScreen,bindObservedHealth} from './health_view.js';
import {snapshotTraceScreen,bindTraceScreen,disposeTraceScreen} from './trace_view.js';
export {disposeTraceScreen};
import { base, api } from './context.js';
import {onCurrentAuthUnavailable} from './auth.js';
import { escapeHtml as e, statusBadge as badge } from '../website/src/bridge.js';

type Request = (path: string, options?: RequestInit) => Promise<any>;
const heading = (title: string, description: string) => `<div class="console-page-heading"><div><h1>${title}</h1><p>${description}</p></div><button class="button" id="refresh-operations">Refresh</button></div>`;
const status = (value: string) => badge(value, value === 'Healthy' ? 'good' : ['Unavailable','Degraded'].includes(value) ? 'bad' : value === 'Stale' ? 'warn' : '');
const time = (value: unknown) => value ? e(String(value)) : 'No observation';

export async function traceScreen(request:Request,snapshots=false):Promise<string>{return snapshots?snapshotTraceScreen(request):legacyTraceScreen(request);}

async function legacyTraceScreen(request: Request): Promise<string> {
  const page = await request(api + '/traces' + location.search);
  const params = new URLSearchParams(location.search);
  const input = (key: string, title: string, hint = '') => `<div class="field"><label for="ops-${key}">${title}</label><input id="ops-${key}" name="${key}" value="${e(params.get(key) || '')}" ${hint ? `placeholder="${hint}"` : ''}></div>`;
  const option = (key: string, value: string, label: string) => `<option value="${value}" ${params.get(key) === value ? 'selected' : ''}>${label}</option>`;
  const next = new URLSearchParams(params);
  next.delete('cursor');
  if (page.nextCursor) next.set('cursor', page.nextCursor);
  const link = (frame: any, sequence: string) => `${base}/runs/${encodeURIComponent(frame.runId)}?trace=${encodeURIComponent(location.search)}#frame-${encodeURIComponent(sequence)}`;
  return heading('Protocol traces', 'Search captured local evidence by run, station, action, direction, time or correlation.') +
    `<form class="card form-card" method="get" action="${base}/traces"><div class="grid2">${input('action','Action','e.g. MeterValues')}${input('runId','Run identifier')}${input('stationId','Station identifier')}${input('messageId','Message identifier')}${input('epoch','Connection epoch')}<div class="field"><label for="ops-direction">Direction</label><select name="direction" id="ops-direction"><option value="">Both directions</option>${option('direction','out','Station → CSMS')}${option('direction','in','CSMS → Station')}</select></div>${input('from','Captured from (UTC)','2026-12-23T00:00:00Z')}${input('to','Captured through (UTC)','2026-12-23T23:59:59Z')}<div class="field"><label for="ops-valid">Schema verdict</label><select name="schemaValid" id="ops-valid"><option value="">All verdicts</option>${option('schemaValid','true','Valid')}${option('schemaValid','false','Invalid')}</select></div></div><div class="actions"><button class="button primary" type="submit">Search evidence</button><a class="button" href="${base}/traces">Clear filters</a></div></form>` +
    `<p class="muted">${e(page.retentionNote)} Payloads are redacted. Latency is measured from captured request/response wall times within the same connection epoch.</p><section class="card console-panel"><div class="panel-heading"><h2>Captured frames</h2></div>${!page.items.length ? '<div class="empty-state"><h3>No matching retained evidence</h3><p>Clear filters or execute a test run. Expired frames are excluded.</p></div>' : `<div class="table-scroll"><table><caption class="sr-only">Filtered captured protocol evidence</caption><thead><tr><th>Captured at</th><th>Action / message</th><th>Direction</th><th>Schema</th><th>Response latency</th><th>Evidence</th></tr></thead><tbody>${page.items.map((f: any) => `<tr><td>${time(f.capturedAt)}${f.sourceTimestamp ? `<small>Source: ${e(f.sourceTimestamp)}</small>` : ''}</td><td>${e(f.action)}<small class="mono">${e(f.messageId)}</small><small>Capture ${e(f.captureOrdinal || 'order not recorded')}</small></td><td>${f.direction === 'out' ? 'Station → CSMS' : 'CSMS → Station'}</td><td>${badge(validationLabel(f),f.schemaValid ? 'good' : 'bad')}</td><td>${f.latencyMs === null ? 'Not available' : `${Number(f.latencyMs).toFixed(1)} ms`}</td><td><a href="${link(f,String(f.sequence))}">Frame ${e(f.sequence)}</a>${f.requestSequence ? `<small><a href="${link(f,String(f.requestSequence))}">Related request ${e(f.requestSequence)}</a></small>` : ''}</td></tr>`).join('')}</tbody></table></div>`}</section>` +
    `<div class="actions" style="margin-top:20px">${params.has('cursor') ? `<a class="button" href="${base}/traces?${e(new URLSearchParams(Array.from(params.entries()).filter(([key]) => key !== 'cursor')).toString())}">First page</a>` : ''}${page.nextCursor ? `<a class="button" href="${base}/traces?${e(next.toString())}">Next page</a>` : ''}</div>`;
}

export async function healthScreen(request:Request,observations=false):Promise<string>{return observations?observedHealthScreen(request):legacyHealthScreen(request);}

async function legacyHealthScreen(request: Request): Promise<string> {
  const snapshot = await request(api + '/health');
  const capacity=snapshot.capacity;
  const capacityView=capacity?`<section class="card console-panel" style="margin-top:20px"><div class="panel-heading"><h2>Workspace capacity</h2></div><div style="padding:0 24px 24px"><p>Executing reservations: <strong>${capacity.workspaceReservations.executing} / ${capacity.limits.executing}</strong> · Online reservations: <strong>${capacity.workspaceReservations.online} / ${capacity.limits.online}</strong></p><p>Waiting for cleanup reconciliation: ${capacity.workspaceReservations.quarantined}. Queued runs: ${capacity.workspaceReservations.queued}.</p><p class="muted">This environment: ${Number(capacity.environmentUsage.executingSeconds).toFixed(1)} executing seconds; ${Number(capacity.environmentUsage.onlineReservedSeconds).toFixed(1)} online reservation seconds. ${capacity.environmentUsage.uncertainRecords} records have uncertain or legacy observations.</p><p class="muted">${e(capacity.meaning)}</p></div></section>`:'';

  const row = (title: string, item: any, description: string) => `<div class="health-row"><span><strong>${title}</strong><small>${description}<br>Observed: ${time(item.observedAt)}${item.staleAfterSeconds ? `<br>Freshness window: ${item.staleAfterSeconds} seconds` : ''}</small></span>${status(item.status)}</div>`;
  return heading('Internal health', 'Availability and freshness from actual local observations. Refresh to request a new snapshot.') +
    `<p class="muted">Snapshot: ${time(snapshot.observedAt)} · UI updates: ${e(snapshot.uiStream)}</p><section class="card console-panel"><div class="panel-heading"><h2>Observed services</h2></div>${row('Control API',snapshot.controlApi,'This authorized health request completed.')}${row('PostgreSQL',snapshot.database,'This health snapshot queried the database.')}${row('Local runner',snapshot.runner,snapshot.runner.enabled ? 'Durable worker observation; independent of protocol health.' : 'Runner execution is explicitly disabled.')}${row('Last internal protocol exchange',snapshot.protocol,e(snapshot.protocol.meaning))}</section>` +
    `<div class="grid3" style="margin-top:20px"><div class="card"><small>Queued</small><h2>${snapshot.workloads.queued}</h2></div><div class="card"><small>Active leased runs</small><h2>${snapshot.workloads.running}</h2></div><div class="card"><small>Awaiting lease recovery</small><h2>${snapshot.workloads.recovering}</h2></div></div>` +
    capacityView+`<section class="card console-panel" style="margin-top:20px"><div class="panel-heading"><h2>Recent local alerts</h2></div><p style="padding:0 24px" class="muted">At most ${snapshot.alertsLimit} recent problem runs. Each run appears once. Notification delivery: ${e(snapshot.alertDelivery)}.</p>${!snapshot.alerts.length ? '<div class="empty-state"><h3>No recorded problem runs</h3><p>This does not assert continuous charger uptime.</p></div>' : `<div class="table-scroll"><table><caption class="sr-only">Recent scoped run alerts</caption><thead><tr><th>Run</th><th>Outcome</th><th>Reason</th><th>Observed</th></tr></thead><tbody>${snapshot.alerts.map((a: any) => `<tr><td><a href="${base}/runs/${encodeURIComponent(a.runId)}">${e(a.runId.slice(0,8))}</a></td><td>${e(a.state)}</td><td>${e(a.code)}</td><td>${time(a.observedAt)}</td></tr>`).join('')}</tbody></table></div>`}</section><p class="muted">External CSMS and OCPI paths are not enabled. A stale or unknown observation is never presented as a healthy live connection.</p>`;
}

const policyFields = [
  ['Online station ceiling','onlineStations'],['Concurrent runs','concurrentRuns'],
  ['Run budget (seconds)','runSeconds'],['Step budget (seconds)','stepSeconds'],
  ['Queue wait (seconds)','queueSeconds'],['Cleanup budget (seconds)','cleanupSeconds'],
  ['Evidence retention (days)','evidenceDays'],['Audit retention (days)','auditDays'],
  ['OCPP text frame bound (bytes)','frameBytes'],['Outstanding-call safety bound','outstandingRequests']
] as const;
const count = (value:unknown):value is number => typeof value==='number' && Number.isSafeInteger(value) && value>=0;
const unavailable = () => new Error('Retention observation unavailable.');
const categories = ['runsExpired','framesRemoved','auditRemoved'] as const;
const extraCounts = [
  ['derivedRemoved','expired AI evidence copy','expired AI evidence copies'],['eventsRemoved','event'],
  ['caseReviewPayloadsPurged','case review payload'],['traceImportsPurged','trace import'],
  ['testCostPayloadsPurged','test cost payload']
] as const;
function validateSweep(value:any){
  if(!value || typeof value.completedAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(value.completedAt)
    || !Number.isFinite(Date.parse(value.completedAt))||!categories.every(key=>count(value[key]))) throw unavailable();
  for(const [key] of extraCounts)if(Object.hasOwn(value,key)&&!count(value[key]))throw unavailable();
  return value;
}
async function readRetention(request:Request,signal?:AbortSignal){
  const data=await request(api+'/retention',{cache:'no-store',signal});
  const p=data?.policy,c=data?.eligible;
  if(!p||!c||typeof p.revision!=='string'||!p.revision||!policyFields.every(([,key])=>count(p[key]))
    ||typeof data.automaticSweepEnabled!=='boolean'||!count(data.sweepIntervalSeconds)
    ||typeof data.retainedSummary!=='string'||!count(c.eligibleRuns)||!count(c.eligibleDerived)||!count(c.eligibleAudit))throw unavailable();
  if(data.lastSweep!==null)validateSweep(data.lastSweep);
  const eligible=c.eligibleRuns>0||c.eligibleDerived>0||c.eligibleAudit>0;
  const policy=`<h2>Pilot policy</h2><p class="muted">Revision ${e(p.revision)} · Read-only approved values</p>
    <dl>${policyFields.map(([name,key])=>`<div class="kv"><dt>${name}</dt><dd>${p[key]}</dd></div>`).join('')}</dl>
    <p class="muted">The runner uses connections owned by individual runs. Policy editing remains unavailable.</p>`;
  const last=data.lastSweep;
  const observation=`<p>${e(data.retainedSummary)}</p><dl>
    <div class="kv"><dt>Automatic sweep</dt><dd>${data.automaticSweepEnabled?'Enabled':'Disabled'}</dd></div>
    <div class="kv"><dt>Sweep interval</dt><dd>${data.sweepIntervalSeconds} seconds</dd></div>
    <div class="kv"><dt>Eligible run evidence</dt><dd>${c.eligibleRuns}</dd></div>
    <div class="kv"><dt>Expired AI evidence copies</dt><dd>${c.eligibleDerived}</dd></div>
    <div class="kv"><dt>Eligible old audit records</dt><dd>${c.eligibleAudit}</dd></div>
    <div class="kv"><dt>Last completed sweep</dt><dd>${time(last?.completedAt)}</dd></div>
    </dl>${last?`<p class="muted">Last sweep: ${last.runsExpired} run evidence sets expired, ${last.framesRemoved} frames and ${last.auditRemoved} audit records removed.</p>`:''}`;
  return {policy,observation,eligible};
}

const emptyRetention='No eligible run evidence, AI copies or audit records in this observation.';
const accessDenied=(error:unknown)=>[401,403,404].includes((error as {status?:number})?.status??0)||(error as {code?:string})?.code==='MFA_REQUIRED';
export async function settingsScreen(request: Request, role: string): Promise<string> {
  let snapshot:Awaited<ReturnType<typeof readRetention>>|undefined,denied=false;
  try{snapshot=await readRetention(request);}catch(error){denied=accessDenied(error);}
  const message=denied?'Current access unavailable. Sign in again and refresh the workspace.'
    :!snapshot?'Retention status unavailable. Refresh retention to read the current counts.'
    :snapshot.eligible?'Current eligible counts loaded.':emptyRetention;
  const action=role==='Administrator'
    ? '<button class="button" type="button" id="sweep-retention" disabled>Apply approved retention now</button>'
    : '<p class="muted">Only an Administrator may request an immediate sweep. Scheduled retention runs independently.</p>';
  return heading('Workspace settings','Approved local policy and actual retention activity.')+
    `<div class="grid2" id="retention-panel" data-eligible="${!!snapshot?.eligible}" data-denied="${denied}">
      <section class="card" id="retention-policy">${snapshot?.policy??'<h2>Pilot policy</h2><p>Policy unavailable.</p>'}</section>
      <section class="card">
        <h2>Evidence retention</h2>
        <div id="retention-observation">${snapshot?.observation??''}</div>
        <div class="alert warn">Expired payloads and audit records are removed under the approved policy. Download copies already saved outside the platform are not controlled by this service.</div>
        <div class="actions" style="margin-top:16px">${action}
          <button class="button" type="button" id="read-retention" ${denied?'disabled':''}>Refresh retention</button>
        </div>
        <p role="status" tabindex="-1" id="retention-status">${message}</p>
      </section>
    </div>`;
}
function receiptText(value:any){
  const result=validateSweep(value);
  const label=(value:number,unit:string,plural=unit+'s')=>value+' '+(value===1?unit:plural);
  const items=[label(result.runsExpired,'run evidence set')+' expired',label(result.framesRemoved,'frame')+' removed',label(result.auditRemoved,'audit record')+' removed'];
  for(const [key,name,plural] of extraCounts)if(Object.hasOwn(result,key))items.push(label(result[key],name,plural)+' removed');
  const empty=categories.every(key=>result[key]===0)&&extraCounts.every(([key])=>!Object.hasOwn(result,key)||result[key]===0);
  return 'Sweep completed at '+result.completedAt+'. '+(empty?'All reported removal counts are zero. ':items.join(', ')+'. ');
}
let disposeRetention:(()=>void)|undefined;
function bindRetention(request:Request,panel:HTMLElement){
  const roleButton=panel.querySelector<HTMLButtonElement>('#sweep-retention');
  const read=panel.querySelector<HTMLButtonElement>('#read-retention')!;
  const refresh=document.querySelector<HTMLButtonElement>('#refresh-operations');
  const message=panel.querySelector<HTMLElement>('#retention-status')!;
  const observation=panel.querySelector<HTMLElement>('#retention-observation')!;
  const policy=panel.querySelector<HTMLElement>('#retention-policy')!;
  const route=location.pathname,controller=new AbortController(),options={signal:controller.signal};
  let eligible=panel.dataset.eligible==='true',busy=false,denied=panel.dataset.denied==='true',receipt='';
  const active=()=>!controller.signal.aborted&&panel.isConnected&&location.pathname===route;
  const sync=()=>{
    if(roleButton)roleButton.disabled=busy||denied||!eligible;
    read.disabled=busy||denied;
    if(refresh)refresh.disabled=busy;
    panel.setAttribute('aria-busy',String(busy));
  };
  function say(text:string,focus=true){
    message.textContent=receipt+text;
    if(focus)message.focus();
  }
  function invalidate(){
    eligible=false;
    observation.replaceChildren();
  }
  function revoke(){
    denied=true;busy=false;receipt='';invalidate();policy.replaceChildren();
    say('Current access unavailable. Sign in again and refresh the workspace.');sync();
  }
  const clearAccess=()=>{if(active())revoke();dispose();};
  const unlisten=onCurrentAuthUnavailable(clearAccess);
  function dispose(){
    controller.abort();unlisten();
    if(disposeRetention===dispose)disposeRetention=undefined;
  }
  disposeRetention=dispose;
  panel.ownerDocument.defaultView?.addEventListener('pagehide',clearAccess,options);
  async function load(){
    const snapshot=await readRetention(request,controller.signal);
    if(!active()||denied)return;
    policy.innerHTML=snapshot.policy;observation.innerHTML=snapshot.observation;
    eligible=snapshot.eligible;
    say(eligible?'Eligible counts refreshed. Review the current counts before starting another batch.':emptyRetention);
  }
  async function perform(sweep:boolean){
    if(!active()||busy||denied||(sweep&&(!roleButton||!eligible)))return;
    busy=true;invalidate();sync();
    if(sweep)receipt='';
    say(sweep?'Applying the approved age limits…':'Reading current retention counts…',false);
    try{
      if(sweep){
        const result=await request(api+'/retention/sweep',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:controller.signal});
        if(!active()||denied)return;
        receipt=receiptText(result);
        say('Checking remaining eligible counts…',false);
      }
      await load();
    }catch(error){
      if(!active()||denied)return;
      if(accessDenied(error)){revoke();return;}
      if(sweep&&!receipt){
        const code=(error as {status?:number})?.status;
        receipt=code===400||code===422?'Sweep request rejected. ':'Sweep outcome unconfirmed. ';
      }
      say('Current counts are unavailable. Use Refresh retention to read them before taking another action.');
    }finally{if(active()){busy=false;sync();}}
  }
  read.addEventListener('click',()=>void perform(false),options);
  roleButton?.addEventListener('click',()=>void perform(true),options);
  sync();
}

export function bindOperations(request: Request, refresh: () => Promise<void>): void {
  disposeRetention?.();
  if(bindObservedHealth(request))return;
  if(document.querySelector('#trace-investigation')){bindTraceScreen(request);return;}
  document.querySelector('#refresh-operations')?.addEventListener('click',refresh);
  const retention=document.querySelector<HTMLElement>('#retention-panel');
  if(retention)bindRetention(request,retention);
}
import {validationLabel} from './evidence_view.js';
