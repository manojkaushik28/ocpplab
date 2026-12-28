import {mountTraceWorkspace,type TraceWorkspaceView} from './offline_trace_workspace.js';
import {deviceWorkflowScreen,bindDeviceWorkflow} from './device_workflow.js';
import {deviceJournalParentScreen,bindDeviceJournalParent,type DeviceJournalParent} from './device_journal_parent.js';
import {testTariffsScreen,bindTestTariffs} from './test_tariffs.js';
import {authorizationScreen,bindAuthorizationCatalog} from './authorization_catalog.js';
import {investigationShell,bindInvestigation} from './station_investigation.js';
import {modelCatalogScreen,bindModelCatalog} from './model_catalog.js';
import {sessionHistoryScreen,bindSessionHistory,sessionDetailScreen,bindSessionDetail} from './session_history.js';
import {siteManagementScreen,bindSiteManagement} from './site_management.js';
import {fleetScreen,bindFleet} from './fleet_inventory.js';
import {webhooksScreen,bindWebhooks} from './webhooks.js';
import {formSubmission} from '../../packages/ui/form_submission.js';
import {offlineScreen,bindOffline} from './playground.js';
import {schedulesScreen,bindSchedules} from './schedules.js';
import {analyticsScreen,sessionsScreen,bindInsights} from './insights.js';
import { modelScreen, siteScreen, metadataForm, bindCatalog } from './catalog.js';
import { developerScreen, bindDevelopers } from './developers.js';
import { teamScreen, bindTeam } from './team.js';
import { authRequest, signOut, accountSecurity } from './auth.js';
import { base, api } from './context.js';
import { escapeHtml as e, statusBadge as badge, openFrame } from '../website/src/bridge.js';
import { sampleFrames } from '../../packages/test-fixtures/charging.js';
import { suiteScreen, runsScreen, runScreen, bindRuns } from './runs.js';
import { traceScreen, healthScreen, settingsScreen, bindOperations, disposeTraceScreen } from './operations.js';
import {environmentSwitcher,workspaceSettings,bindWorkspaceSettings} from './workspaces.js';
import {assistantScreen,bindAssistant,disposeAssistant} from './assistant.js';
import {ocpp201ModelsScreen,bindOcpp201Models,availableCapability201,type Ocpp201AuthoringContext} from './ocpp201_models.js';
import {ocpp201SuitesScreen,bindOcpp201Suites} from './ocpp201_suites.js';
import {ocpp201WorkspaceScreen,bindOcpp201Workspace} from './ocpp201_workspace.js';
import type {Ocpp201Capability} from '../../packages/contracts/ocpp201_capability.js';

interface Station { id: string; name: string; protocol: string; state: string; created_at?: string;modelRevisionId?:string;targetRevisionId?:string;connectionEpoch?:string|null;registrationStatus?:string|null;lastBootAt?:string|null;lastHeartbeatAt?:string|null;heartbeatIntervalSeconds?:number|null;recordedConnectionState?:string;connectionFreshUntil?:string|null;connectionRunId?:string|null; }
interface Environment { principal?: string; identity: string; role: string; workspace: string; environment: string; stations: Station[]; nextCursor?: string | null; canExport?: boolean; supportsCaseCatalog?:boolean;supportsFleetInventory?:boolean;supportsSessionHistory?:boolean;supportsModelCatalog?:boolean;supportsStationInvestigation?:boolean;supportsAuthorizationCatalog?:boolean;supportsTestTariffs?:boolean;supportsEmptySelection?:boolean; supportsTraceSnapshots?:boolean; supportsHealthObservations?:boolean; supportsReportManifests?:boolean;supportsOfflineForms?:boolean;supportsTracePayloadValidation?:boolean; }
const main = document.querySelector<HTMLElement>('[data-console-screen]');
const preview = location.pathname.startsWith('/demo/workspace/');
let state: Environment;
let mounted201:{dispose():void}|undefined;
let mountedOffline:TraceWorkspaceView|undefined;
let mountedDeviceJournal:DeviceJournalParent|undefined;
let deviceMountGeneration=0;
let mountedDeviceWorkflow:{dispose():void}|undefined;
window.addEventListener('pagehide',()=>{mountedOffline?.dispose();mountedOffline=undefined;mountedDeviceWorkflow?.dispose();mountedDeviceWorkflow=undefined;mountedDeviceJournal?.dispose();mountedDeviceJournal=undefined;mounted201?.dispose();mounted201=undefined;});
let stationDraft='';
document.addEventListener('input',event=>{const input=event.target;if(input instanceof HTMLInputElement && input.id==='station-name')stationDraft=input.value.slice(0,64);});
const sampleStations: Station[] = [{ id: 'LAB-AC-001', name: 'LAB-AC-001', protocol: 'OCPP 1.6J', state: 'Configuration only' }];
const link = (path: string, label: string, primary = false,current=false) => `<a class="button${primary ? ' primary' : ''}" href="${base}/${path}"${current?' aria-current="page"':''}>${label}</a>`;
const heading = (title: string, description: string, action = '') => `<div class="console-page-heading"><div><h1>${title}</h1><p>${description}</p></div>${action}</div>`;
const warning = `<div class="alert warn console-alert">${preview ? 'Workspace UI preview · Synthetic data · No sign-in or private API access.' : 'Local development · Virtual stations and selected internal OCPP subsets. Full protocol acceptance pending.'} <a href="/protocols">Qualification status</a></div>`;
const empty = (title: string, description: string, action = '') => `<div class="empty-state"><h3>${title}</h3><p>${description}</p>${action}</div>`;
const panel = (title: string, content: string, action = '') => `<section class="card console-panel"><div class="panel-heading split"><h2>${title}</h2>${action}</div>${content}</section>`;
const isViewer = () => state.role === 'Viewer';

const request:typeof authRequest=(path,options={})=>{const headers=new Headers(options.headers);if(path.startsWith('/v1/'))headers.set('X-EVLab-API-Revision','local-v1.32');return authRequest(path,{...options,headers});};

function stationRecord(value: any): Station {
  return { id: value.id, name: value.identity, protocol: 'OCPP 1.6J',
    state: value.connectionState === 'NeverConnected' ? 'Never connected' : value.connectionState,
    created_at: value.createdAt,modelRevisionId:value.modelRevisionId,targetRevisionId:value.targetRevisionId,connectionEpoch:value.connectionEpoch,registrationStatus:value.registrationStatus,lastBootAt:value.lastBootAt,lastHeartbeatAt:value.lastHeartbeatAt,heartbeatIntervalSeconds:value.heartbeatIntervalSeconds,recordedConnectionState:value.recordedConnectionState,connectionFreshUntil:value.connectionFreshUntil,connectionRunId:value.connectionRunId };
}

function stationTable(stations: Station[]): string {
  if (!stations.length) return empty('No virtual stations yet', 'Create a configuration for the first internal-target station.', isViewer() ? 'Viewer access is read-only.' : link('stations/new', 'Create virtual station', true));
  return `<div class="table-scroll"><table><caption class="sr-only">Virtual station configurations</caption><thead><tr><th>Station</th><th>Protocol target</th><th>Source</th><th>Connection</th><th></th></tr></thead><tbody>${stations.map(s => `<tr><td><a href="${base}/stations/${encodeURIComponent(s.id)}">${e(s.name)}</a><small class="mono">${e(s.id)}</small></td><td>${e(s.protocol)}</td><td>${badge('Simulated')}</td><td>${badge(s.state)}</td><td><a href="${base}/stations/${encodeURIComponent(s.id)}" aria-label="Open ${e(s.name)}">View →</a></td></tr>`).join('')}</tbody></table></div>`;
}

function overview(): string {
  if (!preview) return heading('Your local engineering workspace.', 'Station configurations are persisted in PostgreSQL.') + warning +
    `<div class="summary-grid"><div class="card summary-card"><small>Loaded station configurations</small><div class="number">${state.stations.length}</div><a href="${base}/stations">View stations →</a></div><div class="card summary-card"><small>Test execution</small><div class="number">Local</div><a href="${base}/runs">Open actual test runs →</a></div></div>` +
    panel('Virtual stations', stationTable(state.stations), isViewer() ? '' : link('stations/new', 'Create station')) +
    panel('Charging workflow', empty('Run the internal charging lifecycle', 'Connect a virtual station, execute the saved suite and inspect captured protocol evidence.', link('runs', 'Open test runs', true)));
  return heading('Your charging test workspace.', 'Start with a station, then follow a sample result to its evidence.')+warning+`<div class="summary-grid"><div class="card summary-card"><small>Virtual station configurations</small><div class="number">${state.stations.length}</div><a href="${base}/stations">View stations →</a></div><div class="card summary-card"><small>Live connections</small><div class="number">0</div><small>Protocol execution pending</small></div><div class="card summary-card"><small>Runtime test runs</small><div class="number">0</div><a href="${base}/runs">Explore a sample result →</a></div></div><div class="next-action"><div class="next-icon">↗</div><div><h2>Follow the station-to-evidence workflow.</h2><p>The sample links a completed session to its checks and protocol frames.</p></div>${link('runs/sample-41', 'Inspect sample run', true)}</div>`+panel('Virtual stations',stationTable(state.stations),isViewer()?'':link('stations/new','Create station'))+panel('Test execution',empty('No runtime runs yet','The official protocol baseline must be pinned before the live runner is enabled.',link('runs/sample-41','Explore synthetic evidence')));
}

function stations(): string {
  return heading('Virtual stations', 'Inspect configurations and the internal target before any connection.',isViewer()?'':link('stations/new','Create virtual station',true))+warning+`<div class="toolbar"><div class="field"><label for="station-search">${preview ? 'Find a station' : 'Filter loaded stations'}</label><input id="station-search" type="search" placeholder="Search name or identifier"></div></div><div class="card console-panel" id="station-table">${stationTable(state.stations)}</div>${!preview && state.nextCursor ? '<button class="button" id="load-stations" style="margin-top:16px">Load more stations</button><p role="status" id="station-page-status"></p>' : ''}`;
}

function createStation(): string {
  if (isViewer()) return heading('Create virtual station','Viewer access is read-only.')+`<div class="alert">Ask an Administrator or Operator to create a station. ${link('stations','Return to stations')}</div>`;
  return heading('Create a virtual station','Create a local configuration. This action does not open a protocol connection.')+warning+`<form class="card form-card" id="station-form" novalidate><div class="field"><label for="station-name">Station name</label><input id="station-name" name="name" required maxlength="64" placeholder="e.g. Lab AC station 01" aria-describedby="station-name-hint station-name-error"><div class="hint" id="station-name-hint">1–64 letters, numbers, dots, underscores or hyphens. Use the station protocol identity.</div><div class="field-error" id="station-name-error"></div></div><div class="field"><label for="station-model">Station model</label><select id="station-model" aria-describedby="model-revision-hint">${preview?'<option>Generic AC · One connector</option>':'<option value="">Loading model revisions…</option>'}</select><p class="hint" role="status" id="model-revision-hint">${preview?'':'Loading saved model revisions…'}</p></div><div class="grid2"><div class="field"><label for="station-protocol">Protocol target</label><select id="station-protocol"><option>${preview?'OCPP 1.6J · Qualification pending':'OCPP 1.6J · Internal subset'}</option></select></div><div class="field"><label for="station-target">Test target</label><select id="station-target" aria-describedby="target-revision-hint">${preview?'<option>Internal reference CSMS</option>':'<option value="">Loading target revisions…</option>'}</select><p class="hint" role="status" id="target-revision-hint">${preview?'':'Loading saved target revisions…'}</p></div></div><div class="alert" style="margin-bottom:20px">No external target or physical charger will be connected.${preview ? ' This preview stores the example only in this browser session.' : ''}</div><div role="status" aria-live="polite" id="station-form-status"></div><div class="actions"><button class="button primary" type="submit" ${preview?'':'disabled'}>Create configuration</button>${link('stations','Cancel')}</div></form>`;
}

function detail(id: string): string {
  const station = state.stations.find(s => s.id === id);
  if (!station) return heading('Station not found','This station is not present in the current environment.')+link('stations','Return to stations');
  if (!preview) return `<div class="console-breadcrumb"><a href="${base}/stations">Virtual stations</a> / ${e(station.name)}</div>` + heading(e(station.name), 'Virtual station · Internal reference target', badge('Simulated', 'accent')) + warning +
    `<section class="card"><h2>Connection and identity</h2><dl><div class="kv"><dt>Station identity</dt><dd class="mono">${e(station.name)}</dd></div><div class="kv"><dt>Internal identifier</dt><dd class="mono">${e(station.id)}</dd></div><div class="kv"><dt>Station model revision</dt><dd class="mono" style="overflow-wrap:anywhere"><a href="${base}/models">${e(station.modelRevisionId || 'Unavailable')}</a></dd></div><div class="kv"><dt>Saved target revision</dt><dd class="mono" style="overflow-wrap:anywhere">${e(station.targetRevisionId || 'Unavailable')}</dd></div><div class="kv"><dt>Protocol subset</dt><dd>OCPP 1.6J · Internal lifecycle</dd></div><div class="kv"><dt>Last connection observation</dt><dd>${badge(station.state)}</dd></div><div class="kv"><dt>Recorded connection state</dt><dd>${e(station.recordedConnectionState || 'Unavailable')}</dd></div><div class="kv"><dt>Last boot outcome</dt><dd>${e(station.registrationStatus || 'Not observed')}</dd></div><div class="kv"><dt>Connection epoch</dt><dd class="mono" style="overflow-wrap:anywhere">${e(station.connectionEpoch || 'Not recorded')}</dd></div><div class="kv"><dt>Boot observed at</dt><dd>${e(station.lastBootAt || 'Not observed')}</dd></div><div class="kv"><dt>Last heartbeat reply</dt><dd>${e(station.lastHeartbeatAt || 'Not observed')}</dd></div><div class="kv"><dt>Negotiated heartbeat interval</dt><dd>${station.heartbeatIntervalSeconds?e(station.heartbeatIntervalSeconds)+' seconds':'Not observed'}</dd></div><div class="kv"><dt>Response freshness deadline</dt><dd>${e(station.connectionFreshUntil || 'Not active')}</dd></div>${station.connectionRunId?`<div class="kv"><dt>Observed run</dt><dd><a href="${base}/runs/${e(station.connectionRunId)}">Open run evidence</a></dd></div>`:''}</dl><p class="muted">Ready requires accepted boot, a matching live run owner and fresh responses. Recorded boot status is historical and does not prove a current connection.</p><p class="muted">A saved configuration does not connect automatically. Each admitted run owns its internal connection and cleanup.</p>${isViewer()?'':link('runs?station='+encodeURIComponent(station.id), 'Start test run', true)}</section>`;
  return `<div class="console-breadcrumb"><a href="${base}/stations">Virtual stations</a> / ${e(station.name)}</div>`+heading(e(station.name),'Station configuration · Internal reference target',badge('Simulated','accent'))+warning+`<div class="station-detail-grid"><section class="card"><h2 style="font-size:17px">Connection and identity</h2><dl><div class="kv"><dt>Station identity</dt><dd class="mono">${e(station.name)}</dd></div><div class="kv"><dt>Internal identifier</dt><dd class="mono">${e(station.id)}</dd></div><div class="kv"><dt>Protocol target</dt><dd>${e(station.protocol)} · Planned</dd></div><div class="kv"><dt>Counterpart</dt><dd>Internal reference CSMS</dd></div><div class="kv"><dt>Connection</dt><dd>${badge('Not connected')}</dd></div><div class="kv"><dt>Model</dt><dd>Generic AC · Connector 1</dd></div></dl><div class="alert">This separate preview uses illustrative data.</div></section><section class="card"><h2 style="font-size:17px">Session</h2>${empty('No active session','No transaction has been executed for this configuration.','<a class="button" href="/demo/workspace/runs/sample-41">Inspect a separate synthetic session</a>')}</section></div>`+panel('Protocol evidence',empty('No captured frames','Explore the sample message log to review the evidence interface.','<a class="button" href="/demo/workspace/traces">Open synthetic sample traces</a>'));
}

function suites(): string {
  return heading('Test suites','Versioned scenarios will define the steps and assertions for each run.')+warning+panel('Seeded workflow design',`<div style="padding:24px"><div class="split"><div><h3 style="font-size:17px">Full charging lifecycle</h3><p class="muted" style="font-size:12px">Boot → Authorize → Start → Meter → Stop</p></div>${badge('Sample · Revision 1','accent')}</div><p class="muted" style="font-size:12px">The preview illustrates three assertions. Suite publication and execution are not enabled until the protocol and runtime contracts are qualified.</p>${link('runs/sample-41','Inspect sample result',true)}</div>`);
}

function runs(): string {
  return heading('Test runs','Keep runtime outcomes separate from illustrative examples.')+warning+panel('Runtime runs',empty('No runtime runs yet','The local runner is not enabled. No passing execution is claimed.'))+panel('Sample evidence',`<div class="table-scroll"><table><caption class="sr-only">Synthetic sample runs</caption><thead><tr><th>Run</th><th>Station</th><th>Scope</th><th>Outcome</th><th></th></tr></thead><tbody><tr><td><a href="${base}/runs/sample-41">Full charging lifecycle</a><small>Illustrative · Revision 1</small></td><td>LAB-AC-001</td><td>OCPP 1.6J sample</td><td>${badge('3 illustrative passes','good')}</td><td><a href="${base}/runs/sample-41">Inspect →</a></td></tr></tbody></table></div>`);
}

function runDetail(): string {
  return `<div class="console-breadcrumb"><a href="${base}/runs">Test runs</a> / Synthetic sample 41</div>`+heading('Full charging lifecycle','Sample station LAB-AC-001 · Transaction 41 · Revision 1',badge('Synthetic example','accent'))+warning+`<div class="grid3"><div class="card"><small>Illustrative verdict</small><h3 style="margin:10px 0 0">3 sample checks</h3></div><div class="card"><small>Cleanup</small><h3 style="margin:10px 0 0">Not executed</h3></div><div class="card"><small>Evidence source</small><h3 style="margin:10px 0 0">Bundled fixture</h3></div></div><div class="card" style="margin-top:20px"><div class="split" style="margin-bottom:20px"><h2 style="font-size:17px;margin:0">Cases and assertions</h2><label class="failure-toggle"><input type="checkbox" data-failure-toggle>Show a failed check</label></div><div class="sample-findings"><button class="finding" data-open-frame="boot-result">${badge('✓ Pass','good')}<span><strong>Station boot accepted</strong><small>Expected Accepted · Observed Accepted</small></span>→</button><button class="finding" data-open-frame="meter" data-meter-finding>${badge('✓ Pass','good')}<span><strong>Energy matches the expected sample</strong><small>Expected 123 Wh · Observed 123 Wh</small></span>→</button><button class="finding" data-open-frame="stop-result">${badge('✓ Pass','good')}<span><strong>Transaction stop acknowledged</strong><small>Illustrative result · No live capture</small></span>→</button></div></div><div class="actions" style="margin-top:20px">${link('traces?run=sample-41','Inspect sample trace',true)}<a class="button" href="/sample-report" data-sample-report>Printable sample report</a><a class="button" href="/demo">Replay synthetic workflow</a></div>`;
}

function traceTable(action = '', direction = ''): string {
  const frames = sampleFrames.filter(f => (!action || `${f.action} ${f.summary}`.toLowerCase().includes(action.toLowerCase())) && (!direction || f.direction === direction));
  if (!frames.length) return empty('No matching sample frames','Clear the filters to see the complete sample trace.');
  return `<div class="table-scroll"><table><caption class="sr-only">Synthetic protocol message trace</caption><thead><tr><th>Logical time</th><th>Direction</th><th>Action</th><th>Summary</th><th></th></tr></thead><tbody>${frames.map(f => `<tr><td class="mono">${f.time}</td><td>${f.direction}</td><td class="mono">${f.action}</td><td>${e(f.summary)}</td><td><button class="button small" data-open-frame="${f.id}" aria-label="Inspect ${f.action} at ${f.time}">Inspect</button></td></tr>`).join('')}</tbody></table></div>`;
}

function traces(): string {
  return heading('Protocol traces','Correlated sample frames for transaction 41. No live capture.')+warning+`<div class="toolbar"><div class="field"><label for="trace-search">Action or message</label><input type="search" id="trace-search" placeholder="e.g. MeterValues"></div><div class="field"><label for="trace-direction">Direction</label><select id="trace-direction"><option value="">Both directions</option><option>Station → CSMS</option><option>CSMS → Station</option></select></div></div><div class="card console-panel" id="trace-table">${traceTable()}</div><p class="trace-stats">Bundled synthetic fixture · 12 illustrative frames · No schema verdict</p>`;
}

function playground(): string {
  return heading('Offline playground','Inspect and check JSON without sending a protocol message.')+warning+`<div class="card"><div class="split" style="margin-bottom:16px"><div><label for="json-example">Sample frame</label><select id="json-example">${sampleFrames.filter(f => f.wire[0] === 2).map(f => `<option value="${f.id}">${f.action}</option>`).join('')}</select></div>${badge('Offline only','accent')}</div><label for="json-editor">JSON payload</label><textarea id="json-editor" spellcheck="false" aria-describedby="json-hint json-result">${e(JSON.stringify(sampleFrames[0].wire,null,2))}</textarea><p id="json-hint" class="muted" style="font-size:11px;margin:10px 0 16px">Checks JSON syntax and envelope shape only. Official protocol schema validation remains pending.</p><div class="actions"><button class="button primary" id="check-json">Check JSON</button><button class="button" id="save-json">Download JSON</button></div><div role="status" aria-live="polite" id="json-result" style="margin-top:16px"></div></div>`;
}

function health(): string {
  return heading('Internal health','Distinguish service availability from unobserved protocol paths.')+warning+panel('Local paths',`<div class="health-row"><span><strong>Control API</strong><small>${preview ? 'Not contacted in the public preview' : 'Responded to this workspace read'}</small></span>${badge(preview?'Unknown':'Available',preview?'':'good')}</div><div class="health-row"><span><strong>PostgreSQL</strong><small>${preview ? 'No live database access' : 'Environment and station records loaded'}</small></span>${badge(preview?'Unknown':'Available',preview?'':'good')}</div><div class="health-row"><span><strong>Station → Reference CSMS</strong><small>No runtime protocol observation exists</small></span>${badge('Unknown')}</div><div class="health-row"><span><strong>Evidence stream</strong><small>No live capture is enabled</small></span>${badge('Not started')}</div>`);
}

function settings(): string {
  const values=[['Online stations / workspace','10'],['Concurrent runs / workspace','2'],['Maximum run duration','5 minutes'],['Default step timeout','30 seconds'],['Maximum queue wait','2 minutes'],['Cleanup deadline','30 seconds'],['Evidence retention','7 days'],['Audit retention','90 days']];
  return heading('Workspace settings','Approved pilot defaults and local access boundaries.')+warning+`<div class="grid2"><section class="card"><h2 style="font-size:17px">Pilot policy</h2><dl>${values.map(([name,value])=>`<div class="kv"><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl><p class="muted" style="font-size:11px">These are the approved initial values. Policy editing is not enabled in this foundation.</p></section><section class="card"><h2 style="font-size:17px">Access and targets</h2><dl><div class="kv"><dt>Access mode</dt><dd>${preview?'Public synthetic preview':'Local development identities'}</dd></div><div class="kv"><dt>Current role</dt><dd>${e(state.role)}</dd></div><div class="kv"><dt>Target</dt><dd>Internal reference CSMS only</dd></div><div class="kv"><dt>External destinations</dt><dd>Not enabled</dd></div><div class="kv"><dt>Hosted identity</dt><dd>Not configured</dd></div></dl><div class="alert">Remote deployment requires real authentication. No SSO, hosted service or external-target approval is implied.</div></section></div>`;
}

function bind(): void {
  document.querySelector<HTMLButtonElement>('#load-stations')?.addEventListener('click', async event => {
    const button = event.currentTarget as HTMLButtonElement;
    const message = document.querySelector<HTMLElement>('#station-page-status')!;
    button.disabled = true;
    message.textContent = 'Loading stations…';
    try {
      const page = await request(api + '/stations?cursor=' + encodeURIComponent(state.nextCursor || ''));
      state.stations.push(...page.items.map(stationRecord));
      state.nextCursor = page.nextCursor;
      document.querySelector('#station-table')!.innerHTML = stationTable(state.stations);
      if (!state.nextCursor) button.remove();
      message.textContent = `${state.stations.length} configurations loaded.`;
    } catch (error) { message.textContent = error instanceof Error ? error.message : 'Unable to load more stations.'; }
    finally { button.disabled = false; }
  });
  document.querySelector<HTMLInputElement>('#station-search')?.addEventListener('input',event=>{
    const q=(event.target as HTMLInputElement).value.toLowerCase();
    document.querySelector('#station-table')!.innerHTML=stationTable(state.stations.filter(s=>`${s.name} ${s.id}`.toLowerCase().includes(q)));
  });
  const traceSearch = document.querySelector<HTMLInputElement>('#trace-search');
  const traceDirection = document.querySelector<HTMLSelectElement>('#trace-direction');
  if (traceSearch && traceDirection) {
    const params = new URLSearchParams(location.search);
    traceSearch.value = params.get('q') || '';
    const direction = params.get('direction') || '';
    if (['', 'Station → CSMS', 'CSMS → Station'].includes(direction)) traceDirection.value = direction;
    document.querySelector('#trace-table')!.innerHTML = traceTable(traceSearch.value, traceDirection.value);
  }
  const filterTraces=()=>{
    document.querySelector('#trace-table')!.innerHTML=traceTable(traceSearch!.value,traceDirection!.value);
    const url = new URL(location.href);
    for (const [key,value] of [['q',traceSearch!.value],['direction',traceDirection!.value]]) { if(value)url.searchParams.set(key,value);else url.searchParams.delete(key); }
    history.replaceState(null,'',url);
  };
  document.querySelector('#trace-search')?.addEventListener('input',filterTraces);
  document.querySelector('#trace-direction')?.addEventListener('change',filterTraces);
  let pendingName = '';
  let pendingKey = '';
  const stationForm=document.querySelector<HTMLFormElement>('#station-form');
  const stationSubmit=stationForm?.querySelector<HTMLButtonElement>('[type=submit]');
  const stationFlight=stationForm && stationSubmit?formSubmission(stationForm,stationSubmit):null;
  let uncertainStation=false;
  stationForm?.addEventListener('submit',async event=>{
    event.preventDefault();if(stationSubmit?.disabled)return;
    const name=document.querySelector<HTMLInputElement>('#station-name')!;
    const error=document.querySelector<HTMLElement>('#station-name-error')!;
    if(preview && state.stations.length >= 10) { error.textContent='This preview is limited to 10 station configurations. Start a new browser session to reset it.';name.focus();return; }
    if (!name.value.trim() || name.value.trim().length>64) { error.textContent='Enter a station name between 1 and 64 characters.';name.setAttribute('aria-invalid','true');name.focus();return; }
    if (!preview && !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(name.value.trim())) { error.textContent='Use letters, digits, underscores, dots or hyphens for the station identity.';name.setAttribute('aria-invalid','true');name.focus();return; }
    error.textContent='';name.removeAttribute('aria-invalid');
    const status=document.querySelector<HTMLElement>('#station-form-status')!;
    const submit=document.querySelector<HTMLButtonElement>('#station-form button[type=submit]')!;
    stationFlight!.begin();status.textContent=uncertainStation?'Retrying the original configuration…':'Creating configuration…';
    try {
      let station: Station;
      if (preview) {
        station={id:`preview-${Date.now()}`,name:name.value.trim(),protocol:'OCPP 1.6J',state:'Configuration only'};
        state.stations.push(station);sessionStorage.setItem('evlab-preview-stations',JSON.stringify(state.stations));
      } else {
        const selectedModel=document.querySelector<HTMLSelectElement>('#station-model')!.value;
        const selectedTarget=document.querySelector<HTMLSelectElement>('#station-target')!.value;
        const canonical=JSON.stringify([name.value.trim(),selectedModel,selectedTarget]);
        if(!uncertainStation && pendingName!==canonical){pendingName=canonical;pendingKey=crypto.randomUUID();}
        const original=JSON.parse(pendingName) as string[];
        const created = await request(api+'/stations',{method:'POST',headers:{'Content-Type':'application/json', 'Idempotency-Key':pendingKey},body:JSON.stringify({identity:original[0],modelRevisionId:original[1],targetRevisionId:original[2]})});
        station = stationRecord(created);
      }
      location.assign(`${base}/stations/${encodeURIComponent(station.id)}`);
    } catch(err) {
      const rejected=preview || (err as {status?:number})?.status===400;
      uncertainStation=!rejected;
      if(rejected){pendingName='';pendingKey='';}
      status.className='alert bad';status.textContent=(err instanceof Error?err.message:'Unable to create the configuration.')+(uncertainStation?' Creation was not confirmed. Keep this page open and retry the original configuration with the same key. Check the station list before starting another.':'');
      if(uncertainStation)submit.textContent='Retry original configuration';
      stationFlight!.finish({keepLocked:uncertainStation});
    }

  });
  document.querySelector<HTMLSelectElement>('#json-example')?.addEventListener('change',event=>{
    const f=sampleFrames.find(f=>f.id===(event.target as HTMLSelectElement).value)!;
    document.querySelector<HTMLTextAreaElement>('#json-editor')!.value=JSON.stringify(f.wire,null,2);
    document.querySelector('#json-result')!.textContent='';
  });
  const check=():unknown=>{
    const result=document.querySelector<HTMLElement>('#json-result')!;
    try {
      const parsed: unknown=JSON.parse(document.querySelector<HTMLTextAreaElement>('#json-editor')!.value);
      if(!Array.isArray(parsed)||parsed.length!==4||parsed[0]!==2||typeof parsed[1]!=='string'||typeof parsed[2]!=='string'||typeof parsed[3]!=='object'||parsed[3]===null||Array.isArray(parsed[3])) throw new Error('Use a CALL envelope: [2, "id", "Action", { payload }].');
      result.className='alert';result.textContent='JSON syntax and CALL envelope shape are valid. Protocol schema and behavior have not been validated.';return parsed;
    } catch(err) {result.className='alert bad';result.textContent=err instanceof Error?err.message:'Invalid JSON';return undefined;}
  };
  document.querySelector('#check-json')?.addEventListener('click', async () => {
    if (preview) { check(); return; }
    const result = document.querySelector<HTMLElement>('#json-result')!;
    const button = document.querySelector<HTMLButtonElement>('#check-json')!;
    button.disabled = true;
    try {
      const frame = JSON.parse(document.querySelector<HTMLTextAreaElement>('#json-editor')!.value);
      const validation = await request(api + '/protocol/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ frame }) });
      result.className = validation.valid ? 'alert' : 'alert bad';
      result.textContent = validation.valid ? 'Envelope and pinned OCPP 1.6 action schema are valid. Offline check only; behavior has not been qualified.' : validation.errors.join('; ');
    } catch (error) { result.className = 'alert bad'; result.textContent = error instanceof Error ? error.message : 'Validation unavailable.'; }
    finally { button.disabled = false; }
  });
  document.querySelector('#save-json')?.addEventListener('click',()=>{
    const parsed=check();if(parsed===undefined)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(parsed,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='synthetic-frame.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
}

async function boot(focusResult=false): Promise<void> {
  disposeAssistant();
  if(!main)return;
  mountedOffline?.dispose();mountedOffline=undefined;
  mountedDeviceWorkflow?.dispose();mountedDeviceWorkflow=undefined;
  const deviceBoot=++deviceMountGeneration;mountedDeviceJournal?.dispose();mountedDeviceJournal=undefined;
  mounted201?.dispose();mounted201=undefined;
  let authoring201:Ocpp201AuthoringContext|undefined,selected201:Ocpp201Capability|undefined;
  const screen201=location.pathname.slice(base.length+1).replace(/\/$/,'');
  const is201=screen201==='ocpp201'||screen201.startsWith('ocpp201/');
  const isDeviceJournal=screen201==='device-journal',isDeviceWorkflow=screen201==='device-commands';
  const trigger=document.activeElement;main.setAttribute('aria-busy','true');
  disposeTraceScreen();
  try {
    if(preview){
      let stations=sampleStations;
      try {const saved=JSON.parse(sessionStorage.getItem('evlab-preview-stations')||'null');if(Array.isArray(saved)&&saved.every(s=>typeof s.id==='string'&&typeof s.name==='string'&&typeof s.protocol==='string'&&typeof s.state==='string'))stations=saved;}catch{/* Seeded fallback if storage is unavailable. */}
      state={identity:'Preview Engineer',role:'Operator',workspace:'Pilot workspace',environment:'Local',stations};
    }else {
      const session = await request('/api/auth/session');
      const environment = await request(api);
      // Version-specific screens resolve their own inventory. Never pass a
      // 201 resource through the historical 1.6 station mapper or list request.
      const page = is201||isDeviceJournal||isDeviceWorkflow||screen201==='trace-replay'?{items:[],nextCursor:null}:await request(api + '/stations');
      state = { principal:session.identity, identity: session.name || session.identity, role: environment.role, workspace: environment.workspaceName || environment.workspaceId,
        environment: environment.environmentName || environment.environmentId, stations: page.items.map(stationRecord), nextCursor: page.nextCursor, canExport: environment.canExport === true,supportsCaseCatalog:environment.supportsCaseCatalog===true,supportsFleetInventory:environment.supportsFleetInventory===true,supportsSessionHistory:environment.supportsSessionHistory===true,supportsModelCatalog:environment.supportsModelCatalog===true,supportsStationInvestigation:environment.supportsStationInvestigation===true,supportsAuthorizationCatalog:environment.supportsAuthorizationCatalog===true,supportsTestTariffs:environment.supportsTestTariffs===true,supportsEmptySelection:environment.supportsEmptySelection===true,supportsTraceSnapshots:environment.supportsTraceSnapshots===true,supportsHealthObservations:environment.supportsHealthObservations===true,supportsReportManifests:environment.supportsReportManifests===true,supportsOfflineForms:environment.supportsOfflineForms===true,supportsTracePayloadValidation:environment.supportsTracePayloadValidation===true };
      if(is201){
        selected201=environment.ocpp201;
        authoring201={apiBase:api,principal:session.identity,role:environment.role,namespace:screen201==='ocpp201/models'?'ev201models':screen201==='ocpp201/suites'?'ev201suites':'ev201workspace',capability:selected201};
        if(!availableCapability201(authoring201))
          throw new Error('The selected OCPP 2.0.1 source or access observation is unavailable. Retry this exact workspace after checking access and local services.');
      }
      const detailId = location.pathname.startsWith(base + '/stations/') && !location.pathname.endsWith('/new') ? decodeURIComponent(location.pathname.slice((base + '/stations/').length)) : '';
      if (detailId && !state.stations.some(item => item.id === detailId)) state.stations.push(stationRecord(await request(api + '/stations/' + encodeURIComponent(detailId))));
    }
    document.querySelectorAll('[data-workspace-name]').forEach(el => el.textContent = state.workspace);
    document.querySelectorAll('[data-environment-name]').forEach(el => el.textContent = state.environment);
    if(!preview)await environmentSwitcher(request);
    const createShortcut=document.querySelector<HTMLAnchorElement>('.sidebar-new');if(createShortcut)createShortcut.hidden=isViewer()||is201||isDeviceJournal||isDeviceWorkflow;
    document.querySelector('#current-identity')!.textContent=`${state.identity} · ${state.role}`;
    document.querySelectorAll('[data-account-avatar]').forEach(el=>el.textContent=state.identity.trim().slice(0,1).toLocaleUpperCase() || 'E');
    const path=location.pathname.slice(base.length+1).replace(/\/$/,'');
    let content='';
    if(is201){
      if(preview)content=heading('OCPP 2.0.1 internal lab','Open a private workspace to inspect its current selected source and permitted operations. The public preview does not execute this protocol.');
      else if(path==='ocpp201/models')content=ocpp201ModelsScreen(authoring201!);
      else if(path==='ocpp201/suites')content=ocpp201SuitesScreen(authoring201!);
      else if(path==='ocpp201')content=ocpp201WorkspaceScreen({...authoring201!,capability:selected201!});
      else content=heading('Page not found','This version-specific screen is unavailable.');
      if(!preview)content=`<nav class="actions" aria-label="OCPP 2.0.1 lab sections">${link('ocpp201','Stations and runs',false,path==='ocpp201')}${link('ocpp201/models','Models',false,path==='ocpp201/models')}${link('ocpp201/suites','Test suites',false,path==='ocpp201/suites')}</nav>`+content;
    }
    else if(path==='device-commands')content=preview?heading('Local device commands','Sign in to use the original local device workflow. No preview command is dispatched.'):deviceWorkflowScreen();
    else if(path==='device-journal')content=preview?heading('Retained device journal','Sign in to inspect genuinely retained device evidence. No preview journal is substituted.'):deviceJournalParentScreen();
    else if(path==='overview'||!path)content=overview();
    else if(path==='stations')content=!preview && state.supportsFleetInventory?fleetScreen(isViewer()):stations();
    else if(path==='stations/new')content=createStation();
    else if(path.startsWith('stations/'))content=detail(decodeURIComponent(path.slice(9)));
    else if(path==='suites')content=preview ? suites() : await suiteScreen(request, isViewer(),state.supportsCaseCatalog===true);
    else if(path==='runs')content=preview ? runs() : await runsScreen(request, isViewer(), state.stations,state.supportsEmptySelection===true,state.supportsCaseCatalog===true,state.supportsAuthorizationCatalog===true);
    else if(preview && path==='runs/sample-41')content=runDetail();
    else if(!preview && path.startsWith('runs/'))content=await runScreen(request, decodeURIComponent(path.slice(5)), state.principal || state.identity, state.role, state.canExport === true,state.supportsReportManifests===true);
    else if(path==='traces')content=preview ? traces() : await traceScreen(request,state.supportsTraceSnapshots===true);
    else if(path==='trace-replay')content=preview?heading('Offline trace replay','Open your signed-in workspace to review your own trace.'):heading('Offline trace replay','Review locally, save sanitized envelopes, or opt in to selected payload checks on your local server. Playback sends no protocol traffic.')+'<section class="card" data-offline-review></section>';
    else if(path==='playground')content=!preview && state.supportsOfflineForms?await offlineScreen(request):playground();
    else if(path==='health')content=preview ? health() : await healthScreen(request,state.supportsHealthObservations===true);
    else if(path==='webhooks')content=preview?heading('Result delivery','Approved destinations and actual delivery history are available after sign-in.'):state.role==='Administrator'?await webhooksScreen():heading('Result delivery administration','Use an Administrator account with MFA to manage approved result notifications.');
    else if(path==='schedules')content=preview?heading('Schedules','Durable schedules are available in your signed-in workspace.'):await schedulesScreen(isViewer());
    else if(path==='analytics')content=preview?heading('Analytics','Analytics uses your actual workspace records after sign-in.'):await analyticsScreen();
    else if(path==='assistant')content=preview?heading('Fleet insight','Sign in to ask about permitted evidence. The public preview does not call an AI model.'):await assistantScreen(request);
    else if(path==='sessions')content=preview?heading('Sessions','Retained session evidence is available in your private workspace.'):state.supportsSessionHistory?sessionHistoryScreen():await sessionsScreen();
    else if(!preview && state.supportsSessionHistory && path.startsWith('sessions/'))content=await sessionDetailScreen(decodeURIComponent(path.slice(9)),state.canExport===true,state.supportsTestTariffs===true,isViewer());
    else if(path==='models')content=preview?heading('Station models','Model authoring is available in your private workspace.'):state.supportsModelCatalog?await modelCatalogScreen(isViewer()):await modelScreen(isViewer());
    else if(path==='test-tariffs')content=!preview && state.supportsTestTariffs?testTariffsScreen(isViewer()):heading('Test tariffs','Original tariff and retained cost tools require a compatible private workspace.');
    else if(path==='test-authorizations')content=!preview && state.supportsAuthorizationCatalog?authorizationScreen(isViewer()):heading('Test authorization','Synthetic authorization authoring is available in a compatible private workspace.');
    else if(path==='sites')content=preview?heading('Sites','Site management is available in your private workspace.'):await siteManagementScreen(isViewer());
    else if(path==='developer-access')content=preview ? heading('Developer access','Sign in to create scoped API credentials.') : await developerScreen();
    else if(path==='team')content=preview ? heading('Team','Team access is available in your signed-in workspace.') : state.role === 'Administrator' ? await teamScreen() : heading('Team administration','Ask your workspace Administrator to manage memberships.');
    else if(path==='settings')content=preview ? settings() : await settingsScreen(request, state.role)+await workspaceSettings(request);
    else content=heading('Page not found','This screen is not part of the current workspace.')+link('overview','Return to overview');
    if(!preview && path.startsWith('stations/') && path!=='stations/new'){const station=await request(api+'/stations/'+encodeURIComponent(path.slice(9)));content+=await metadataForm(station,isViewer());if(state.supportsStationInvestigation)content+=investigationShell(station.id);}
    if(!preview && path.startsWith('stations/') && path!=='stations/new'){
      const value=new URLSearchParams(location.search).get('inventoryReturn');
      if(value){try{const target=new URL(value,location.origin);if(target.origin===location.origin && target.pathname===base+'/stations' && !target.hash)content=`<p><a class="button" href="${e(target.pathname+target.search)}">Return to inventory query</a></p>`+content;}catch{}}
    }
    if((isDeviceJournal||isDeviceWorkflow)&&deviceBoot!==deviceMountGeneration)return;
    main.innerHTML=content;main.dataset.loadState='ready';
    if(!preview&&isDeviceWorkflow){const principal=state.principal;if(!principal)throw new Error('Current account is unavailable.');mountedDeviceWorkflow=bindDeviceWorkflow(main,{apiBase:api,principal,role:state.role,currentPrincipal:()=>state.principal||''},request);}
    if(!preview&&isDeviceJournal){const principal=state.principal;if(!principal)throw new Error('Current account is unavailable.');mountedDeviceJournal=bindDeviceJournalParent(main,{apiBase:api,principal,currentPrincipal:()=>state.principal||''},request);}
    if(!preview&&path==='trace-replay'){const captured=state,host=main.querySelector<HTMLElement>('[data-offline-review]')!;const parts=/^\/v1\/workspaces\/([^/]+)\/environments\/([^/]+)$/.exec(api);if(!parts)throw Error('Trace workspace unavailable.');mountedOffline=mountTraceWorkspace(host,{apiBase:api,workspaceId:decodeURIComponent(parts[1]),environmentId:decodeURIComponent(parts[2]),role:captured.role,canExport:captured.canExport===true},request,()=>{if(state!==captured||!main.isConnected||location.pathname!==base+'/trace-replay')throw Error('Unavailable');},{localPayloadValidation:captured.supportsTracePayloadValidation===true,destination:new URL(api+'/trace-imports/validated',location.origin).href});}
    if(!preview&&is201){
      if(path==='ocpp201/models')mounted201=bindOcpp201Models(main,authoring201!,request);
      else if(path==='ocpp201/suites')mounted201=bindOcpp201Suites(main,authoring201!,request);
      else if(path==='ocpp201')mounted201=bindOcpp201Workspace(main,{...authoring201!,capability:selected201!},request);
    }
    main.querySelectorAll<HTMLElement>('.table-scroll').forEach(region=>{
      region.tabIndex=0;region.setAttribute('role','region');
      region.setAttribute('aria-label',(region.querySelector('caption')?.textContent || main.querySelector('h1')?.textContent || 'Data')+' · Scrollable table');
    });
    main.querySelectorAll<HTMLElement>('pre').forEach((region,index)=>{region.tabIndex=0;region.classList.add('code-region');if(!region.hasAttribute('role'))region.setAttribute('role','region');if(!region.hasAttribute('aria-label'))region.setAttribute('aria-label',(main.querySelector('h1')?.textContent || 'Workspace')+' · Code '+(index+1));});
    if (!preview && path === 'playground' && !state.supportsOfflineForms) document.querySelector('#json-hint')!.textContent = 'Validates the CALL envelope and pinned official OCPP 1.6 action schema on the local API. No protocol message is sent.';
    document.title = `${main.querySelector('h1')?.textContent || 'Workspace'} · EV Lab`;
    if(is201||isDeviceJournal||isDeviceWorkflow)return;
    if (!preview && path === 'stations/new' && document.querySelector('#station-form')) {
      document.querySelector('label[for="station-name"]')!.textContent = 'Station identity';
      document.querySelector('#station-name-hint')!.textContent = '1–64 letters, digits, underscores, dots or hyphens. Example: LAB-AC-001.';
      document.querySelector<HTMLInputElement>('#station-name')!.placeholder = 'LAB-AC-001';
    }
    if(!preview && path==='stations/new' && !isViewer() && document.querySelector('#station-form')){
      document.querySelector<HTMLInputElement>('#station-name')!.value=stationDraft;
      const models=await request(api+'/models');const targets=await request(api+'/targets');
      document.querySelector('#station-model')!.innerHTML=models.items.filter((m:any)=>m.runtimeCompatible===true).map((m:any)=>`<option value="${e(m.revisionId)}">${e(m.name)} · Revision ${m.revision || 1}</option>`).join('');
      document.querySelector('#station-target')!.innerHTML=targets.items.map((t:any)=>`<option value="${e(t.revisionId)}">${e(t.name)}</option>`).join('');
      const targetChoice=document.querySelector<HTMLSelectElement>('#station-target')!;
      const targetHint=document.querySelector<HTMLElement>('#target-revision-hint')!;
      const modelChoice=document.querySelector<HTMLSelectElement>('#station-model')!;
      const modelHint=document.querySelector<HTMLElement>('#model-revision-hint')!;
      const prefill=new URLSearchParams(location.search).getAll('modelRevisionId');
      let prefillError='';
      if(prefill.length){
        if(prefill.length!==1 || !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(prefill[0]))prefillError='The requested model prefill is invalid. Select an authorized saved revision explicitly.';
        else if(![...modelChoice.options].some(option=>option.value===prefill[0])){try{const exact=await request(api+'/models/'+encodeURIComponent(prefill[0]));if(!exact.runtimeCompatible)throw new Error('Requested model revision is unavailable for local execution.');modelChoice.add(new Option(exact.name+' · Revision '+exact.revision,exact.revisionId));}catch(error){prefillError=error instanceof Error?error.message:'Requested model prefill unavailable.';}}
        if(prefillError){modelChoice.add(new Option('Requested model unavailable · Choose explicitly',''));modelChoice.value='';}else modelChoice.value=prefill[0];
      }
      let targetRequest=0,modelRequest=0,modelReady=false,targetReady=false;
      const syncSubmit=()=>{document.querySelector<HTMLButtonElement>('#station-form button[type=submit]')!.disabled=!(modelReady && targetReady);};
      const describeModel=async()=>{
        const requestId=++modelRequest;modelReady=false;syncSubmit();
        if(!modelChoice.value){modelHint.textContent=prefillError || 'No compatible model is available. Create an original revision in Station models.';return;}
        modelHint.textContent='Checking immutable model revision…';
        try{const model=await request(api+'/models/'+encodeURIComponent(modelChoice.value));
          if(requestId!==modelRequest)return;
          if(!model.runtimeCompatible)throw new Error('This model revision is unavailable for local execution. Choose a compatible revision.');
          modelHint.textContent=`${model.name} · ${model.revisionId}. Simulated EVSE 1 / connector 1, ${model.configuration.maxPowerKw} kW. Existing stations keep this revision.`;
          modelReady=true;syncSubmit();
        }catch(error){if(requestId===modelRequest)modelHint.textContent=error instanceof Error?error.message:'Model revision is unavailable. Retry or choose another revision.';}
      };
      const describeTarget=async()=>{
        const requestId=++targetRequest;
        targetReady=false;syncSubmit();
        if(!targetChoice.value){targetHint.textContent='No approved internal target is available in this environment.';return;}
        targetHint.textContent='Checking saved target revision…';
        try{const target=await request(api+'/targets/'+encodeURIComponent(targetChoice.value));
          if(requestId!==targetRequest)return;
          targetHint.textContent=`${target.name} · ${target.revisionId}. OCPP 1.6J internal reference only. This revision is preserved with each admitted run.`;
          targetReady=true;syncSubmit();
        }catch(error){if(requestId===targetRequest)targetHint.textContent=error instanceof Error?error.message:'Target revision is unavailable. Choose another target or reload.';}
      };
      modelChoice.addEventListener('change',()=>void describeModel());
      targetChoice.addEventListener('change',()=>void describeTarget());await Promise.all([describeModel(),describeTarget()]);
    }
    bind();
    if(!preview && path==='stations' && state.supportsFleetInventory)bindFleet(request,state.principal || '');
    if(!preview && path==='playground' && state.supportsOfflineForms)bindOffline(request,boot);
    if(!preview){if(path==='test-tariffs' && state.supportsTestTariffs)bindTestTariffs(request,isViewer(),state.principal || state.identity);if(path==='test-authorizations' && state.supportsAuthorizationCatalog)bindAuthorizationCatalog(request,isViewer(),state.principal || state.identity);if(state.supportsStationInvestigation)bindInvestigation(request);bindCatalog(boot);bindInsights(boot);bindSchedules(boot);if(path==='models' && state.supportsModelCatalog)bindModelCatalog(isViewer(),boot);if(path==='sites')bindSiteManagement(isViewer());if(path==='sessions' && state.supportsSessionHistory)bindSessionHistory();if(path.startsWith('sessions/') && state.supportsSessionHistory)bindSessionDetail(state.supportsTestTariffs===true,isViewer(),state.principal || state.identity);}
    if (!preview && path === 'team') bindTeam(boot);
    if(!preview && path==='webhooks' && state.role==='Administrator')bindWebhooks(boot);
    if (!preview && path === 'developer-access') bindDevelopers(boot);
    if (!preview) bindRuns(request, boot,state.principal || state.identity);
    if (!preview) bindOperations(request, boot);
    if (!preview && path==='settings')bindWorkspaceSettings(request,boot);
    if (!preview && path==='assistant')bindAssistant(request);
  }catch(err){mountedDeviceWorkflow?.dispose();mountedDeviceWorkflow=undefined;mountedDeviceJournal?.dispose();mountedDeviceJournal=undefined;main.dataset.loadState='error';main.innerHTML=heading('Workspace unavailable','The local control service could not load this environment.')+`<div class="alert bad" role="alert">${e(err instanceof Error?err.message:'Unable to connect.')}</div><div class="actions" style="margin-top:20px"><button class="button" id="retry-workspace">Try again</button><a class="button" href="/platform">Choose another workspace</a></div>`;document.querySelector<HTMLButtonElement>('#retry-workspace')?.addEventListener('click',event=>{(event.currentTarget as HTMLButtonElement).disabled=true;void boot(true);});}
  finally{main.setAttribute('aria-busy','false');if(focusResult && (document.activeElement===document.body || document.activeElement===trigger)){const title=main.querySelector<HTMLElement>('h1');if(title){title.tabIndex=-1;title.focus();}}}
}

document.querySelector('#account-security')?.addEventListener('click', () => location.assign('/account'));
// Clear device observations before a requested environment/navigation change,
// even if the subsequent navigation is delayed or fails to unload this page.
document.addEventListener('change',event=>{const target=event.target;if(!(target instanceof HTMLSelectElement)||!['environment-switch','console-nav-select'].includes(target.id))return;mountedOffline?.dispose();mountedOffline=undefined;deviceMountGeneration++;mountedDeviceWorkflow?.dispose();mountedDeviceWorkflow=undefined;mountedDeviceJournal?.dispose();mountedDeviceJournal=undefined;},true);
document.querySelector<HTMLSelectElement>('#console-nav-select')?.addEventListener('change',event=>location.assign((event.target as HTMLSelectElement).value));
if (preview) document.querySelector('#sign-out')!.textContent = 'Leave preview';
document.querySelector('#sign-out')?.addEventListener('click',async()=>{
  mountedOffline?.dispose();mountedOffline=undefined;
  mountedDeviceWorkflow?.dispose();mountedDeviceWorkflow=undefined;
  mountedDeviceJournal?.dispose();mountedDeviceJournal=undefined;
  if(preview){location.assign('/');return;}
  try{await signOut();}catch{main!.insertAdjacentHTML('afterbegin','<div class="alert bad" role="alert">Sign-out could not be confirmed. Try again.</div>');}
});
void openFrame; // Shared evidence dialogs are delegated by the imported bridge.
boot();
