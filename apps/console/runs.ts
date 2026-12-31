import {authorizationRunFields,bindAuthorizationRunSelection,authorizationEvidencePanel} from './authorization_catalog.js';
import {repeatDraft,runPreparationQuery,safeConsoleReturn} from '../../packages/contracts/console_workflow.js';
import {manifestMarkup,verifyInspection,bindReportDownloads} from './report_view.js';
import {builderMarkup,bindSuiteBuilder,referenceMarkup} from './suite_builder.js';
import {bindWorkflowDraft} from './workflow_draft.js';
import {formSubmission} from '../../packages/ui/form_submission.js';
import {catalogMarkup,caseReviewMarkup,bindCaseCatalog,bindCaseReviews} from './case_catalog.js';
import { base, api } from './context.js';
import { escapeHtml as e, statusBadge as badge } from '../website/src/bridge.js';

type Request = (path: string, options?: RequestInit) => Promise<any>;
const example = { name: 'Internal charging lifecycle', steps: [{ kind: 'connect' }, { kind: 'heartbeat' },
  { kind: 'authorize' }, { kind: 'local-start' }, { kind: 'meter', value: 123 },
  { kind: 'assert-energy', value: 123 }, { kind: 'local-stop' }] };
const heading = (title: string, description: string) => `<div class="console-page-heading"><div><h1>${title}</h1><p>${description}</p></div></div>`;
const notice = '<div class="alert console-alert">Local internal OCPP 1.6J subset · Virtual stations only. These checks are product validation, not certification.</div>';
const outcome = (value: string) => badge(value, value === 'Passed' || value === 'Complete' ? 'good' : ['Failed', 'Blocked', 'InfrastructureError', 'Uncertain', 'TimedOut'].includes(value) ? 'bad' : ['Inconclusive','Skipped'].includes(value)?'warn':'');
const pagination=(page:any,path:string,context=''):string=>{
 const first=new URLSearchParams(context),current=new URLSearchParams(location.search);if(current.has('limit'))first.set('limit',current.get('limit')!);
 const next=new URLSearchParams(first);if(page.nextCursor)next.set('cursor',page.nextCursor);
 const href=(p:URLSearchParams)=>base+'/'+path+(p.size?'?'+p.toString():'');
 return `<div class="actions" style="margin-bottom:20px">${current.has('cursor')?`<a class="button" href="${e(href(first))}">First page</a>`:''}${page.nextCursor?`<a class="button" href="${e(href(next))}">Next page</a>`:''}</div>`;
};

export async function suiteScreen(request: Request, viewer: boolean,supportsCatalog=false): Promise<string> {
  const [page,catalog] = await Promise.all([request(api + '/suites' + location.search),supportsCatalog?request(api+'/cases'):Promise.resolve(null)]);
  return heading('Test suites', 'Save an immutable workflow revision, then execute it against an internal station.') + notice + pagination(page, 'suites') +
    `<section class="card console-panel"><div class="panel-heading"><h2>Saved revisions</h2></div><div class="table-scroll"><table><caption class="sr-only">Saved suite revisions</caption><thead><tr><th>Name</th><th>Revision</th><th>Steps</th><th>Reference fixture</th></tr></thead><tbody>${page.items.map((s: any) => `<tr><td>${e(s.name)}</td><td class="mono">${e(s.revisionId)}</td><td>${s.definition.steps.length}${viewer?'':` <button class="button small suite-revise" data-id="${e(s.revisionId)}">Create revision</button>`}</td><td>${e(s.definition.reference?.revision || 'Legacy profile')}<small>Boot: ${e(s.definition.reference?.bootStatus || 'Accepted')} · Authorization: ${e(s.definition.reference?.authorizeStatus || 'Accepted')}</small><details><summary>Saved reference definition</summary><pre>${e(JSON.stringify(s.definition.reference || {},null,2))}</pre></details><button type="button" class="button small suite-export" data-id="${e(s.revisionId)}">Export definition</button></td></tr>`).join('')}</tbody></table></div></section>` + (catalog?catalogMarkup(catalog,viewer):'')+
    (viewer ? '<div class="alert" style="margin-top:20px">Viewer access is read-only.</div><p id="suite-status" role="status" tabindex="-1" style="overflow-wrap:anywhere"></p>' :
      `<form id="suite-form" class="card form-card" style="margin-top:20px"><h2>Save a new revision</h2><input type="hidden" id="suite-parent"><p role="status" id="suite-parent-status">New suite family</p>${builderMarkup()}${referenceMarkup()}<div class="field"><label for="suite-import">Import original suite JSON (up to 16 KiB; draft only)</label><input type="file" id="suite-import" accept="application/json,.json"></div><label for="suite-json">Workflow JSON</label><textarea id="suite-json" spellcheck="false" aria-describedby="suite-hint" style="min-height:320px">${e(JSON.stringify(example, null, 2))}</textarea><p id="workflow-json-status" role="status" tabindex="-1"></p><p id="suite-hint" class="muted">Supported steps: connect, reconnect, plug, unplug, heartbeat, authorize, local-start, meter, assert-energy, wait, local-stop test-cache-reset (v4 only), and typed assert. Meter and energy assertions use absolute integer Wh registers. Local start accepts an optional starting Wh register; default 0. Explicit plug/unplug steps retain virtual connector progress. Unknown fields and invalid step order are rejected. Visual edits use local-suite@3, or local-suite@4 for synthetic authorization expectations and fixture-cache reset nodes. A v4 reset/expiry/concurrency workflow requires an exact catalog/alias selection at run admission. Earlier local-suite@2 files remain supported for assertions/parameters/cases: at most eight integer Wh/ms parameters and sixteen explicitly enumerated cases. One run selects one input set; no automatic fan-out.</p><details><summary>Typed format example</summary><pre>${e(JSON.stringify({name:'Registration proof',formatRevision:'local-suite@2',steps:[{kind:'connect'},{kind:'assert',assertion:{type:'payload',step:1,field:'status',equals:'Accepted'}}]},null,2))}</pre></details><div class="actions" style="margin:16px 0"><button type="button" class="button" id="suite-validate">Validate draft</button><button type="button" class="button" id="suite-export-draft">Export draft JSON</button></div><button class="button primary" type="submit">Save immutable revision</button><p id="suite-status" role="status" tabindex="-1" style="overflow-wrap:anywhere"></p></form>`);
}

export async function runsScreen(request:Request,viewer:boolean,stations:{id:string;name:string;modelRevisionId?:string;targetRevisionId?:string}[],supportsEmptySelection=false,supportsCatalog=false,supportsAuthorization=false):Promise<string>{
 const unavailable=(error:unknown)=>heading('Run preparation unavailable','No new run has been submitted.')+notice+`<div class="alert bad" role="alert">${e(error instanceof Error?error.message:'The preparation source is unavailable.')}</div><a class="button" href="${base}/runs">Return to test runs</a>`;
 let query:ReturnType<typeof runPreparationQuery>;try{query=runPreparationQuery(location.search);}catch(error){return unavailable(error);}
 if(viewer && (query.rerun || query.station))return unavailable(new Error('Run preparation requires Operator or Administrator access. Your access is read-only.'));
 const [page,suites,catalog]=await Promise.all([request(api+'/runs'+query.list),request(api+'/suites?limit=200'),supportsCatalog?request(api+'/cases'):Promise.resolve(null)]);
 let draft:any={seed:123},source:any=null,sourceLink='';const choices=[...stations];
 try{
  if(query.rerun){
   const run=await request(api+'/runs/'+encodeURIComponent(query.rerun));
   const [station,suite]=await Promise.all([request(api+'/stations/'+encodeURIComponent(run.stationId)),request(api+'/suites/'+encodeURIComponent(run.suiteRevisionId))]);
   source=repeatDraft(run,station,suite);draft=source.input;
   sourceLink=base+'/runs/'+encodeURIComponent(run.id);
   if(query.source){const restored=safeConsoleReturn(query.source);if(new URL(restored,location.origin).pathname!==sourceLink)throw new Error('The return link belongs to another run or workspace.');sourceLink=restored;}
   if(!choices.some(s=>s.id===station.id))choices.push({id:station.id,name:station.identity,modelRevisionId:station.modelRevisionId,targetRevisionId:station.targetRevisionId});
   if(!suites.items.some((s:any)=>s.revisionId===suite.revisionId))suites.items.push(suite);
   if(draft.catalogCase && !supportsCatalog)throw new Error('This API cannot prepare the original catalog selection.');
   if(draft.caseSelection==='none' && !supportsEmptySelection)throw new Error('This API cannot prepare the original no-case selection.');
  }else if(query.station){
   const station=await request(api+'/stations/'+encodeURIComponent(query.station));
   if(station.archivedAt || station.source!=='Simulated')throw new Error('This virtual station is archived or unavailable for new work.');
   draft.stationId=station.id;
   if(!choices.some(s=>s.id===station.id))choices.push({id:station.id,name:station.identity,modelRevisionId:station.modelRevisionId,targetRevisionId:station.targetRevisionId});
  }
 }catch(error){return unavailable(error);}
 let syntheticFields='';try{if(!viewer && supportsAuthorization)syntheticFields=await authorizationRunFields(request,draft);else if(draft.authorizationSelection)throw new Error('This API cannot prepare the original synthetic authorization selection.');}catch(error){return unavailable(error);}
 const original=source?`<section class="card" style="margin-bottom:20px"><h2 style="font-size:18px">Review original inputs</h2><p>Source run <a class="mono" href="${e(sourceLink)}">${e(source.sourceRunId.slice(0,8))}</a> · Seed ${e(draft.seed)}</p><p>Original engine ${e(source.originalEngine)} · Baseline ${e(source.originalBaseline)}</p><p>This creates a new run under the currently installed engine and policy. Its connections, transaction IDs, evidence and result will be new. Edits below change the prepared inputs.</p><a class="button" href="${e(sourceLink)}">Return to source run</a></section>`:'';
 const startLabel=source?'Start new run from these inputs':'Start test run';
 const form=viewer?'':original+`<form id="run-form" class="card form-card" style="margin-bottom:20px"><h2 style="font-size:18px">${source?'Review repeat run':'Start an internal run'}</h2><div class="grid2"><div class="field"><label for="run-station">Station</label><select id="run-station" required>${choices.map(s=>`<option value="${e(s.id)}" data-model="${e(s.modelRevisionId || 'Unavailable')}" data-target="${e(s.targetRevisionId || 'Unavailable')}" ${draft.stationId===s.id?'selected':''}>${e(s.name)}</option>`).join('')}</select></div><div class="field"><label for="run-suite">Saved suite revision</label><select id="run-suite" required>${suites.items.map((s:any)=>`<option value="${e(s.revisionId)}" ${draft.suiteRevisionId===s.revisionId?'selected':''}>${e(s.name)} · ${e(s.revisionId)}</option>`).join('')}</select></div></div><p id="run-target-summary" class="hint" style="overflow-wrap:anywhere"></p>${catalog?`<div class="field"><label for="run-catalog-case">Original catalog case (optional)</label><select id="run-catalog-case" data-revision="${e(catalog.revision)}"><option value="">Custom suite · No catalog coverage claim</option>${catalog.items.map((item:any)=>`<option value="${e(item.id)}" ${draft.catalogCase?.caseId===item.id?'selected':''}>${e(item.title)}${item.manualChecks.length?' · Independent review required':''}</option>`).join('')}</select><p class="hint">Select only when the saved suite is the unchanged original catalog workflow. Every repeat has its own evidence and review.</p></div>`:''}${syntheticFields}<div class="field"><label for="run-seed">Reproducibility seed</label><input type="number" id="run-seed" min="0" max="2147483647" step="1" value="${e(draft.seed)}" required></div><div class="field"><label for="run-case">Input case ID (optional)</label><input id="run-case" maxlength="32" pattern="[A-Za-z][A-Za-z0-9_-]{0,31}" value="${e(draft.caseId || '')}"></div><div class="field"><label for="run-inputs">Integer input overrides (optional JSON object)</label><textarea id="run-inputs" spellcheck="false" aria-describedby="run-input-hint">${e(draft.inputs?JSON.stringify(draft.inputs,null,2):'')}</textarea><p id="run-input-hint" class="hint">Leave both blank for defaults, choose one declared case, or provide inputs such as {&quot;energy&quot;:123}. A run executes one input set. Case and overrides cannot be combined.</p></div>${supportsEmptySelection?`<label class="failure-toggle" style="margin:16px 0"><input type="checkbox" id="run-none" ${draft.caseSelection==='none'?'checked':''}> No case selected · Record a skipped result without protocol execution</label>`:''}<p class="muted" id="run-admission-hint">Creates a durable run against its private loopback reference CSMS. No physical or external endpoint is used.</p><button class="button primary" type="submit" data-start-label="${e(startLabel)}" ${!choices.length || !suites.items.length?'disabled':''}>${e(startLabel)}</button>${!choices.length?`<p>Create a <a href="${base}/stations/new">virtual station</a> first.</p>`:''}<p id="run-status" role="status" tabindex="-1"></p></form>`;
 return heading('Test runs','Check execution results, cleanup and captured evidence.')+notice+form+
   runHistory(page.items, pagination(page,'runs',query.context));
}

type RunHistoryItem = {id:string; suiteRevisionId:string; createdAt:string; state:string; cleanup:string; gate:string};

function runHistory(items: RunHistoryItem[], paging: string): string {
 const groups = [
   {key:'active', label:'In progress', states:['Queued','Running']},
   {key:'passed', label:'Passed', states:['Passed']},
   {key:'review', label:'Needs review', states:['Failed','InfrastructureError','TimedOut']},
   {key:'other', label:'Other outcomes', states:['Skipped','Cancelled']}
 ];
 const counts = new Map<string,number>();
 const rows = items.map(run => {
   const group = groups.find(item => item.states.includes(run.state))?.key || 'other';
   counts.set(group, (counts.get(group) || 0) + 1);
   return `<tr data-run-group="${group}"><td><a class="mono" href="${base}/runs/${encodeURIComponent(run.id)}">${e(run.id.slice(0,8))}</a>
     <small>${e(run.suiteRevisionId)}</small></td><td>${e(run.createdAt)}</td>
     <td>${outcome(run.state)}</td><td>${outcome(run.cleanup)}</td><td>${outcome(run.gate)}</td></tr>`;
 });
 const filters = [{key:'all',label:'All runs'}, ...groups].map(group => {
   const count = group.key === 'all' ? items.length : (counts.get(group.key) || 0);
   return `<button type="button" aria-pressed="${group.key === 'all'}" data-run-filter="${group.key}" aria-controls="run-history-table">${group.label}<span>${count}</span></button>`;
 }).join('');
 return `<section class="card console-panel run-history">
   <div class="panel-heading split"><h2>Run history</h2><button class="button small" id="refresh-runs">Refresh</button></div>
   ${items.length ? `<div class="history-filters" role="group" aria-label="Filter this page by execution status">${filters}</div>
     <p id="run-history-count" role="status">${items.length} of ${items.length} runs on this page</p>
     <div class="table-scroll" id="run-history-table"><table><caption class="sr-only">Actual local test runs</caption>
       <thead><tr><th>Run</th><th>Created</th><th>Execution</th><th>Cleanup</th><th>Gate</th></tr></thead>
       <tbody>${rows.join('')}</tbody></table></div>
     <p id="run-history-empty" hidden>No matching runs on this page. Select All runs to clear the filter.</p>`
     : '<div class="empty-state"><h3>No runs yet</h3><p>No executions have been recorded in this environment.</p></div>'}
   ${paging}</section>`;
}

function bindRunHistory() {
 const filters = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-run-filter]'));
 if (!filters.length) return;
 const table = document.getElementById('run-history-table')!;
 const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr'));
 const count = document.getElementById('run-history-count')!;
 const message = document.getElementById('run-history-empty')!;
 filters.forEach(button => button.addEventListener('click', () => {
   const filter = button.dataset.runFilter;
   filters.forEach(item => item.setAttribute('aria-pressed',String(item === button)));
   let shown = 0;
   for (const row of rows) {
     row.hidden = filter !== 'all' && filter !== row.dataset.runGroup;
     if (!row.hidden) shown++;
   }
   count.textContent = `${shown} of ${rows.length} runs on this page`;
   table.hidden = shown === 0;
   message.hidden = shown > 0;
 }));
}

type Cancellation={
 key:string;
 firstCause:string;
 state:'sending'|'unconfirmed'|'confirmed'|'denied'|'rejected';
};
let cancellation:Cancellation|undefined;
const cancellationKey=(id:string,principal:string)=>JSON.stringify([api,principal,id]);
const firstCause=(run:any)=>run.terminationState
 ?JSON.stringify([run.terminationState,run.terminationReason,run.terminationRecordedAt]):'';
function cancellationStatus(run:any,principal:string):string{
 const pending=cancellation;
 if(!pending || pending.key!==cancellationKey(run.id,principal))return '';
 if(pending.firstCause && firstCause(run)!==pending.firstCause){
  throw new Error('The current observation does not preserve the original execution cause. Refresh this exact run.');
 }
 if(pending.state==='sending')return 'Cancellation is being requested. Wait for the original response.';
 if(run.cancelRequested || !['Queued','Running'].includes(run.state)){
  cancellation=undefined;
  return '';
 }
 if(pending.state==='confirmed')return 'Cancellation was acknowledged. This read has not confirmed its current state. Refresh results.';
 cancellation=undefined;
 return 'The current read shows no recorded cancellation. Review the run before submitting another request.';
}
function runProgress(run:any):string{
 if(!['Queued','Running'].includes(run.state)){
  return run.cleanup==='Uncertain'?'Execution has finished. Cleanup is uncertain. Review the recorded cause and recovery details.':'Execution has finished.';
 }
 if(run.executionPhase==='Cleanup')return 'Execution has ended. Run-owned cleanup is in progress. Refresh for its durable result.';
 if(run.cancelRequested)return 'Cancellation requested. Refresh results for the final execution and cleanup outcomes.';
 return run.state==='Queued'?'The run is queued. Refresh results for its latest state.':'Execution is in progress. Refresh to see its latest durable state.';
}

export async function runScreen(request: Request, id: string, identity: string, role: string, canExport: boolean,manifests=false): Promise<string> {
  let run:any;
  try{run=await request(api+'/runs/'+encodeURIComponent(id)+(manifests?'?includeEvidence=true':''));}
  catch(error:any){if(!manifests || error?.code!=='EVIDENCE_EXPIRED')throw error;run=await request(api+'/runs/'+encodeURIComponent(id));}
  verifyInspection(run,id,manifests);
  const expired = run.evidenceState === 'Expired';
  const frames = expired?{items:[]}:manifests?{items:run.evidenceFrames || []}:await request(api+'/runs/'+encodeURIComponent(id)+'/frames');
  const retainedFrames=new Set(frames.items.map((frame:any)=>String(frame.sequence)));
  const evidenceLink=(sequence:unknown)=>{
    if(!sequence)return 'Unavailable';
    const label='Frame '+e(sequence);
    return retainedFrames.has(String(sequence))?`<a href="#frame-${e(sequence)}">${label}</a>`:label+' unavailable';
  };
  const trace = new URLSearchParams(location.search).get('trace');
  const back = trace !== null && safeConsoleReturn(location.pathname+location.search+location.hash)!=='/platform' ? `<a class="button" href="${base}/traces?${e(new URLSearchParams(trace).toString())}">Return to filtered traces</a>` : new URLSearchParams(location.search).get('health')==='1' ? `<a class="button" href="${base}/health">Return to internal health</a>` : '';
  const value = (item: unknown) => expired ? 'Expired' : e(JSON.stringify(item));
  const active = ['Queued', 'Running'].includes(run.state);
  const captureStatus=run.wireEvidence?.status || run.captureIntegrity;
  const origin=safeConsoleReturn(location.pathname+location.search+location.hash);
  const repeatQuery=new URLSearchParams({rerun:id,...(origin!=='/platform'?{source:origin}:{})});
  const repeat=!active && role!=='Viewer'?`<a class="button" id="review-repeat" href="${base}/runs?${e(repeatQuery.toString())}">Review repeat run</a>`:'';
  const cancellable = active && (role==='Administrator' || (role==='Operator' && !!identity && identity===run.createdBy));
  const pendingStatus=cancellationStatus(run,identity);
  const locked=run.cancelRequested || cancellation?.key===cancellationKey(id,identity);
  const submitting=cancellation?.key===cancellationKey(id,identity) && cancellation.state==='sending';
  return `<div class="console-breadcrumb"><a href="${base}/runs">Test runs</a> / ${e(id.slice(0, 8))}</div>` +
    heading(e(run.snapshot.suite.name),run.state==='Skipped'?'No case selected · No protocol execution':run.state==='Queued'?'Saved inputs · Awaiting execution':run.state==='Running'?(run.executionPhase==='Cleanup'?'Internal reference CSMS · Run-owned cleanup in progress':'Internal reference CSMS · Execution in progress'):frames.items.length?'Internal reference CSMS · Retained captured evidence':'Internal reference CSMS · No retained protocol captures') + notice + back + repeat +
    (expired ? `<div class="alert warn">Evidence expired under the approved seven-day policy. Historical execution: ${e(run.state)}. Recorded gate: ${e(run.recordedGate)}. The current evidence gate is Blocked; payload downloads are gone.</div>` : '') +
    (!active && !expired && run.state!=='Skipped' && captureStatus !== 'Complete' ? `<div class="alert warn">Capture integrity: ${e(captureStatus || 'Unverified')}. The historical execution verdict is retained; the current gate requires a complete sealed frame and assertion inventory. Run this suite again to obtain new evidence.</div>` : '') +
    `<div class="grid3"><div class="card"><small>Execution</small><p>${outcome(run.state)}</p></div><div class="card"><small>Cleanup</small><p>${outcome(run.cleanup)}</p></div><div class="card"><small>Evidence gate</small><p>${outcome(run.gate)}</p></div></div><div class="actions" style="margin:20px 0"><button class="button" id="refresh-runs" ${submitting?'disabled':''}>Refresh results</button>${cancellable ? `<button class="button" id="cancel-run" data-run-id="${e(id)}" data-run-cause="${e(firstCause(run))}" data-run-role="${e(role)}" ${locked?'disabled':''}>${run.cancelRequested?'Cancellation requested':locked?'Cancellation pending':'Cancel run'}</button>` : ''}<span role="status" id="run-status" tabindex="-1">${e(pendingStatus || runProgress(run))}</span></div>${run.reason ? `<div class="alert warn">${e(run.reason)}</div>` : ''}` +
    (run.captureGaps?.length ? `<div class="alert bad" role="status"><strong>Capture gaps</strong><p>Some traffic could not be safely retained. Only diagnostic metadata was stored.</p><ul>${run.captureGaps.map((g:any)=>`<li><code style="overflow-wrap:anywhere">${e(g.code)}</code> · ${g.occurrences} occurrence(s) · original schema verdict: ${e(g.schemaVerdict)}</li>`).join('')}</ul></div>` : '') +
    (run.state==='Skipped'?'<div class="alert warn">No case was selected. No protocol action was executed; skipped required work cannot pass the evidence gate.</div>':'') +
    (manifests && !expired?manifestMarkup(run.evidenceManifest):'') + caseReviewMarkup(run,identity,role) + verificationPanel(run) + terminationPanel(run) + assertionCoveragePanel(run) + referenceStatePanel(run,expired) + authorizationEvidencePanel(run,expired) +
    `<section class="card console-panel"><div class="panel-heading"><h2>Assertions${expired ? ' · Historical verdicts' : ''}</h2></div>${!run.checks.length ? '<div class="empty-state"><p>No assertion results have been captured.</p></div>' : `<div class="table-scroll"><table><caption class="sr-only">Run assertion results</caption><thead><tr><th>Check</th><th>Expected</th><th>Observed</th><th>Result</th><th>Evidence</th></tr></thead><tbody>${run.checks.map((c: any) => `<tr><td>${e(c.title)}</td><td class="mono">${value(c.expected)}</td><td class="mono">${value(c.actual)}</td><td>${c.resultStatus==='Legacy'?`Historical ${outcome(c.passed?'Passed':'Failed')}`:outcome(c.resultStatus || (c.passed?'Passed':'Failed'))}${c.checkId?`<small>${e(c.checkId)} · Step ${e(c.stepIndex)} · Required</small>`:''}</td><td>${evidenceLink(c.frameSequence)}</td></tr>`).join('')}</tbody></table></div>`}</section>` +
    `<section class="card console-panel" id="captured-evidence" tabindex="-1" style="margin-top:20px"><div class="panel-heading"><h2>Captured protocol evidence</h2></div><p style="padding:0 24px" class="muted">Identifiers and sensitive payload fields are redacted before storage. Schema verdicts apply to the original volatile payload, before redaction. An outbound capture records intent; matching responses show an observed exchange.</p>${!frames.items.length ? expired ? '<div class="empty-state"><p>Captured payloads expired under the seven-day policy.</p></div>' : '<div class="empty-state"><p>No captured frames yet.</p></div>' : frames.items.map((f: any) => `<details id="frame-${e(f.sequence)}" style="padding:16px 24px;border-top:1px solid var(--border)"><summary><span class="mono">${e(f.sequence)}</span> · ${f.direction === 'out' ? 'Station → CSMS' : 'CSMS → Station'} · ${e(f.action)} · ${e(validationLabel(f))}</summary><p class="muted">${e(f.capturedAt)} · Connection epoch ${e(f.epoch)}</p>${provenanceDetails(f)}<pre style="overflow:auto">${e(JSON.stringify(f.wire, null, 2))}</pre></details>`).join('')}</section>` +
    triggerPanel(run) +
    `<section class="card" style="margin-top:20px"><h2>Reproducibility</h2>${run.snapshot.suiteExecution?`<p>Selected input case: <strong>${e(run.snapshot.suiteExecution.assertionManifest?.selected===false?'None · Skipped':run.snapshot.suiteExecution.caseId || 'Default / supplied inputs')}</strong> · ${run.snapshot.suiteExecution.assertionManifest?.selected===false?'No input set executed':'One admitted input set'}; ${run.snapshot.suiteExecution.expandedCases?.length ?? 'Unknown'} declared case(s).</p><details><summary>Admitted input values</summary><pre tabindex="0" aria-label="Admitted integer input values">${e(JSON.stringify(run.snapshot.suiteExecution.inputs ?? 'Unavailable',null,2))}</pre></details>`:'<p class="muted">Typed input projection was not recorded for this historical run.</p>'}<p>Baseline: ${e(run.snapshot.baseline)}<br>Engine: ${e(run.snapshot.engineRevision)}<br>Policy: ${e(run.snapshot.policyRevision)}<br>Seed: ${e(run.snapshot.seed)}</p><p class="muted">This is the selected internal action subset. It does not establish complete OCPP conformance or physical interoperability.</p>${canExport && !expired ? `<p id="report-status" role="status" aria-live="polite" tabindex="-1"></p><div class="actions"><a class="button" data-report-manifest="${manifests}" href="${api}/runs/${encodeURIComponent(id)}/report?format=json">Download JSON report</a><a class="button" data-report-manifest="${manifests}" href="${api}/runs/${encodeURIComponent(id)}/report?format=junit">Download JUnit report</a></div>` : expired ? '<p class="muted">Report downloads are gone because evidence expired.</p>' : '<p class="muted">Report downloads require an explicit export entitlement.</p>'}</section>`;
}

function triggerPanel(run:any):string{
 const trigger=run.trigger||run.snapshot?.trigger;
 if(trigger?.kind==='ci')return `<section class="card" style="margin-top:20px"><h2>CI execution</h2><p class="muted">Caller-supplied provenance · The platform has not verified this provider or commit.</p><dl><dt>Provider</dt><dd>${e(trigger.provider)}</dd><dt>Pipeline</dt><dd style="overflow-wrap:anywhere">${e(trigger.pipelineId)}</dd><dt>Execution</dt><dd style="overflow-wrap:anywhere">${e(trigger.executionId)}</dd><dt>Commit</dt><dd class="mono" style="overflow-wrap:anywhere">${e(trigger.commitSha)}</dd></dl></section>`;
 if(trigger?.kind==='schedule')return `<section class="card" style="margin-top:20px"><h2>Scheduled admission</h2><p>Schedule <code style="overflow-wrap:anywhere">${e(trigger.scheduleId)}</code><br>Original scheduled tick: ${e(trigger.tickAt)}</p><a class="button" href="${base}/schedules">Inspect schedule history</a></section>`;
 return '';
}

function verificationPanel(run:any):string{
 if(!run.verification?.terminal || run.verification.gate==='Passed')return '';
 const labels:Record<string,string>={RUN_NOT_TERMINAL:'Execution has not finished.',EXECUTION_NOT_PASSED:'The recorded execution did not pass.',CLEANUP_NOT_COMPLETE:'Cleanup is incomplete or uncertain.',CURRENT_GATE_NOT_PASSED:'The current evidence gate does not pass.',EVIDENCE_NOT_AVAILABLE:'Required evidence is unavailable or expired.',CAPTURE_NOT_COMPLETE:run.wireEvidence?.status==='Complete'?'Required comparison outcomes block qualification.':'The captured evidence does not meet the completeness requirements.',REQUIRED_COMPARISONS_UNQUALIFIED:'Required comparisons are missing, non-passing or lack original evidence.',BLOCKING_CAPTURE_GAP:'A blocking capture gap was recorded.',REPORT_EVIDENCE_INCOMPLETE:'The complete report evidence could not be qualified.',CATALOG_REQUIRED_REVIEW:'A required independent case review is missing, inconclusive or withdrawn.',CATALOG_SELECTION_INVALID:'The selected original catalog provenance could not be verified.',CATALOG_CASE_UNQUALIFIED:'The selected original case has not completed with qualified retained evidence.'};
 return `<section class="card" style="margin:20px 0"><h2 style="font-size:18px">Verification blocked</h2><ul>${run.verification.blockers.map((code:string)=>`<li>${e(labels[code] || 'Result qualification is unavailable.')}</li>`).join('')}</ul><p class="hint">Evaluated ${e(run.evaluatedAt || 'at the last authorized read')}. Historical execution and current evidence qualification are separate facts.</p></section>`;
}

function terminationPanel(run:any):string{
 if(!run.executionPhase && !run.terminationState && !run.recoveryReason)return '';
 const items=[['Phase',run.executionPhase],['First recorded execution cause',run.terminationState?run.terminationState+' · '+(run.terminationReason??'Reason unavailable'):null],
 ['Cause recorded',run.terminationRecordedAt],['Cleanup started',run.cleanupStartedAt],['Shared cleanup deadline',run.cleanupDeadline],
 ['Cleanup finished',run.cleanupFinishedAt],['Cleanup reason',run.cleanupReason],['Recovery reason',run.recoveryReason]];
 return `<section class="card" style="margin:20px 0"><h2 style="font-size:18px">Execution and cleanup</h2><p>Cancellation and execution errors retain the first durably recorded cause. Cleanup has its own deadline and result. Interrupted effects are not replayed.</p>${run.cancelRequested && run.terminationState && run.terminationState!=='Cancelled'?'<p role="status">Cancellation was requested after the recorded execution cause. That original cause is retained.</p>':''}<dl>${items.filter(([,v])=>v).map(([label,v])=>`<div class="kv"><dt>${e(label)}</dt><dd style="overflow-wrap:anywhere">${e(v)}</dd></div>`).join('')}</dl></section>`;
}

export function bindRuns(request: Request, refresh: () => Promise<void>,principal=''): void {
  bindRunHistory();
  const readSuiteDraft=bindSuiteBuilder();
  bindCaseCatalog(request);bindCaseReviews(request,refresh);bindAuthorizationRunSelection();
  const tabDraft=bindWorkflowDraft(principal);
  const suiteForm=document.getElementById('suite-form') as HTMLFormElement|null;let draftGeneration=0,revisionLoad=0;
  for(const event of ['input','change','workflow-draft-change'])suiteForm?.addEventListener(event,change=>{if(change.target!==document.getElementById('suite-import'))draftGeneration++;});
  const status=document.getElementById('suite-status');
  const setStatus=(text:string,error=false)=>{if(status){status.className=error?'alert bad':'';status.textContent=text;status.focus();}};
  const savedRevision=async(id:string)=>{
    const suite=await request(api+'/suites/'+encodeURIComponent(id));
    const definition=suite?.definition;
    if(suite?.revisionId!==id || typeof definition?.name!=='string' || definition.name!==suite.name ||
       !Array.isArray(definition.steps) || !definition.steps.length || definition.steps.length>32 ||
       definition.steps.some((step:any)=>typeof step?.kind!=='string')){
      throw new Error('The requested suite revision could not be verified. Refresh saved revisions before trying again.');
    }
    return definition;
  };
  document.querySelectorAll<HTMLButtonElement>('.suite-revise').forEach(button=>button.addEventListener('click',async()=>{
    if(!suiteForm?.isConnected || suiteForm.getAttribute('aria-busy')==='true')return;
    const generation=draftGeneration,load=++revisionLoad,id=button.dataset.id!;
    try{
      const definition=await savedRevision(id);
      if(!suiteForm.isConnected || load!==revisionLoad)return;
      if(generation!==draftGeneration){
        setStatus('The draft changed while the revision was loading. Your edits are retained; select the saved revision again to replace this draft.');
        return;
      }
      const editor=document.getElementById('suite-json') as HTMLTextAreaElement;
      const text=JSON.stringify(definition,null,2);
      if(new TextEncoder().encode(text).byteLength>16384)throw new Error('The saved revision exceeds the 16 KiB editor limit.');
      editor.value=text;
      (document.getElementById('suite-parent') as HTMLInputElement).value=id;
      document.getElementById('suite-parent-status')!.textContent='New revision based on '+id;
      editor.dispatchEvent(new Event('change',{bubbles:true}));
      status!.textContent='';status!.className='';
      document.getElementById('workflow-name')!.focus();
    }catch(error){
      if(suiteForm.isConnected && load===revisionLoad)setStatus(authoringError(error)+' Your draft is unchanged.',true);
    }
  }));
  const repeatAnchor=document.querySelector<HTMLAnchorElement>('#review-repeat');
  const updateRepeat=()=>{if(!repeatAnchor)return;const url=new URL(repeatAnchor.href),source=safeConsoleReturn(location.pathname+location.search+location.hash);if(source==='/platform')url.searchParams.delete('source');else url.searchParams.set('source',source);repeatAnchor.href=url.pathname+url.search;};
  for(const event of ['click','focus','pointerenter','contextmenu'])repeatAnchor?.addEventListener(event,updateRepeat);
  bindReportDownloads();
  if(location.hash==='#captured-evidence'){const section=document.getElementById('captured-evidence');section?.focus();section?.scrollIntoView({block:'start'});}
  if (/^#frame-[0-9]+$/.test(location.hash)) {
    const target = document.getElementById(location.hash.slice(1)) as HTMLDetailsElement | null;
    if (target) {target.open=true;target.querySelector('summary')?.focus();target.scrollIntoView({block:'start'});}
    else if(document.querySelector('#run-status')){const notice=document.querySelector<HTMLElement>('#run-status')!;notice.className='alert warn';notice.textContent='The linked original frame is not available in retained evidence for this run. It may have expired or been removed. Return to the saved trace search or refresh the run; no replacement frame was inferred.';notice.focus();}
  }
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#frame-"]').forEach(anchor => {
    anchor.addEventListener('click', event => {
      const details = document.getElementById(anchor.hash.slice(1)) as HTMLDetailsElement | null;
      if (details) { event.preventDefault();details.open = true;history.replaceState(null,'',anchor.hash);updateRepeat();details.querySelector('summary')?.focus();details.scrollIntoView({block:'start'}); }
    });
  });
  const refreshButton=document.querySelector<HTMLButtonElement>('#refresh-runs');
  const cancelButton=document.querySelector<HTMLButtonElement>('#cancel-run');
  refreshButton?.addEventListener('click',async()=>{
    if(refreshButton.disabled)return;
    refreshButton.disabled=true;
    const oldDisabled=cancelButton?.disabled;
    if(cancelButton)cancelButton.disabled=true;
    const focus=document.activeElement===refreshButton;
    try{
      await refresh();
      if(focus && document.activeElement===document.body)document.getElementById('run-status')?.focus();
    }finally{
      if(refreshButton.isConnected)refreshButton.disabled=false;
      if(cancelButton?.isConnected)cancelButton.disabled=!!oldDisabled;
    }
  });
  const bind = (formId: string, statusId: string, submit: () => Promise<void>) => {
    document.querySelector<HTMLFormElement>(formId)?.addEventListener('submit', async event => {
      event.preventDefault();
      const button = document.querySelector<HTMLButtonElement>(formId + ' button[type=submit]')!;
      const status = document.querySelector<HTMLElement>(statusId)!;
      if(button.disabled)return;
      button.disabled = true; status.className=''; status.textContent = 'Saving…';
      try { await submit(); }
      catch (error) { status.className = 'alert bad'; status.textContent = authoringError(error);status.focus(); button.disabled = false; }
    });
  };
  const download=(value:unknown)=>{const body=JSON.stringify(value,null,2);if(new TextEncoder().encode(body).byteLength>16384)throw new Error('Suite JSON exceeds the 16 KiB local bound.');const url=URL.createObjectURL(new Blob([body],{type:'application/json'}));const anchor=document.createElement('a');anchor.href=url;anchor.download='ev-charging-lab-suite.json';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  document.getElementById('suite-validate')?.addEventListener('click',async event=>{
    const button=event.currentTarget as HTMLButtonElement;
    const load=revisionLoad,generation=draftGeneration;
    button.disabled=true;
    try{
      const value=readSuiteDraft();
      const result=await request(api+'/suites/validate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
      if(!suiteForm?.isConnected || load!==revisionLoad)return;
      if(generation!==draftGeneration){setStatus('The draft changed during validation. Validate the current text again.');return;}
      setStatus('Valid draft. '+Object.keys(result.defaultInputs).length+' parameter(s) and '+result.expandedCases.length+' explicit case(s). Nothing saved or dispatched.');
    }catch(error){
      if(suiteForm?.isConnected && load===revisionLoad)setStatus(generation===draftGeneration?authoringError(error):'The draft changed during validation. Validate the current text again.',true);
    }finally{button.disabled=false;}
  });
  document.getElementById('suite-export-draft')?.addEventListener('click',()=>{try{download(readSuiteDraft());setStatus('Draft JSON exported. It has not been saved or qualified.');}catch(error){setStatus(authoringError(error),true);}});
  document.querySelectorAll<HTMLButtonElement>('.suite-export').forEach(button=>button.addEventListener('click',async()=>{
    if(button.disabled || suiteForm?.getAttribute('aria-busy')==='true')return;
    const load=revisionLoad,id=button.dataset.id!;
    button.disabled=true;
    try{
      const definition=await savedRevision(id);
      if(!button.isConnected || load!==revisionLoad)return;
      download(definition);
      setStatus('Saved immutable definition exported for '+id+'.');
    }catch(error){
      if(button.isConnected && load===revisionLoad)setStatus(authoringError(error),true);
    }finally{button.disabled=false;}
  }));
  document.getElementById('suite-import')?.addEventListener('change',async event=>{
    const input=event.currentTarget as HTMLInputElement,file=input.files?.[0];
    if(!file || !suiteForm || suiteForm.getAttribute('aria-busy')==='true')return;
    const generation=draftGeneration,load=++revisionLoad;
    try{
      if(file.size>16384)throw new Error('Import is limited to 16 KiB of original suite JSON.');
      const text=await file.text();
      if(!suiteForm.isConnected || load!==revisionLoad)return;
      if(generation!==draftGeneration){
        setStatus('The draft changed during import. Your edits are retained. Choose the file again to replace this draft.');
        return;
      }
      JSON.parse(text);
      const editor=document.getElementById('suite-json') as HTMLTextAreaElement;
      editor.value=text;
      (document.getElementById('suite-parent') as HTMLInputElement).value='';
      document.getElementById('suite-parent-status')!.textContent='Imported draft · New suite family';
      editor.dispatchEvent(new Event('change',{bubbles:true}));
      editor.focus();
      setStatus('Imported draft. Validate and save before running.');
    }catch{
      if(suiteForm.isConnected && load===revisionLoad)setStatus('Import needs a valid JSON file within the 16 KiB bound. Existing saved revisions are unchanged.',true);
    }finally{if(load===revisionLoad)input.value='';}
  });
  let pendingBody = '', key = '';
  const post = (resource: string, value: any) => {
    const body = JSON.stringify(value);
    if (pendingBody !== resource+'\n'+body) { pendingBody = resource+'\n'+body; key = crypto.randomUUID(); }
    return request(api + '/' + resource, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body });
  };
  bind('#suite-form', '#suite-status', async () => {
    const value = readSuiteDraft();
    const parent=(document.getElementById('suite-parent') as HTMLInputElement)?.value;
    revisionLoad++;
    const pending=formSubmission(suiteForm!,suiteForm!.querySelector<HTMLButtonElement>('button[type=submit]')!);pending.begin();
    try{
      const saved=await post(parent?'suites/'+parent+'/revisions':'suites',value).catch(error=>{
        if(error?.status>=400 && error.status<500)throw error;
        throw new Error('The save could not be confirmed. Your draft remains available. Retry the unchanged draft in this tab or check saved revisions before editing.');
      });
      if(!suiteForm?.isConnected)return;
      const previous=/^(.+)@([1-9][0-9]*)$/.exec(parent);
      const expected=previous?previous[1]+'@'+(BigInt(previous[2])+1n):null;
      if(typeof saved?.revisionId!=='string' || !/^[A-Za-z0-9@_.-]+@[1-9][0-9]*$/.test(saved.revisionId)
        || saved.revisionId.length>128 || saved.revisionId===parent
        || expected!==null && saved.revisionId!==expected
        || saved.name!==undefined && saved.name!==(value as {name:string}).name.trim()){
        throw new Error('The saved revision could not be confirmed. Your draft remains available. Check saved revisions before retrying.');
      }
      tabDraft.published();
      await refresh();
      const result=document.getElementById('suite-status');
      if(result && document.getElementById('suite-form')){
        result.textContent='Saved '+saved.revisionId+' with its immutable reference fixture. Select this revision in Test runs. ';
        const runs=document.createElement('a');
        runs.href=base+'/runs';
        runs.textContent='Open test runs';
        result.append(runs);
        result.focus();
      }else{
        const screen=document.querySelector<HTMLElement>('[data-console-screen][data-load-state="error"]');
        if(screen){
          const confirmation=document.createElement('p');
          confirmation.setAttribute('role','status');
          confirmation.tabIndex=-1;
          confirmation.textContent='The revision was saved. The refreshed list is unavailable. Check saved revisions before creating another.';
          screen.prepend(confirmation);
          confirmation.focus();
        }
      }
    }finally{pending.finish();}
  });
  const syncNone=()=>{const none=(document.getElementById('run-none') as HTMLInputElement|null)?.checked===true;const input=document.getElementById('run-case') as HTMLInputElement|null,overrides=document.getElementById('run-inputs') as HTMLTextAreaElement|null;if(input)input.disabled=none;if(overrides)overrides.disabled=none;const submit=document.querySelector<HTMLButtonElement>('#run-form button[type=submit]');if(submit)submit.textContent=none?'Record skipped run':submit.dataset.startLabel || 'Start test run';const hint=document.getElementById('run-admission-hint');if(hint)hint.textContent=none?'Record a skipped result without running this suite. Required checks remain unqualified.':'Creates a durable run against its private loopback reference CSMS. No physical or external endpoint is used.';};
  document.getElementById('run-none')?.addEventListener('change',syncNone);syncNone();
  const targetSummary=()=>{const select=document.getElementById('run-station') as HTMLSelectElement|null,choice=select?.selectedOptions[0],hint=document.getElementById('run-target-summary');if(hint)hint.textContent=choice?'Virtual station · Model '+choice.dataset.model+' · Target '+choice.dataset.target+' · Current compatibility and capacity are checked at admission.':'Choose an available virtual station.';};
  document.getElementById('run-station')?.addEventListener('change',targetSummary);targetSummary();
  bind('#run-form', '#run-status', async () => {
    const none=(document.getElementById('run-none') as HTMLInputElement|null)?.checked===true;
    const run = await post('runs', { stationId: document.querySelector<HTMLSelectElement>('#run-station')!.value,
      suiteRevisionId: document.querySelector<HTMLSelectElement>('#run-suite')!.value,
      seed: Number(document.querySelector<HTMLInputElement>('#run-seed')!.value),...((document.getElementById('run-catalog-case') as HTMLSelectElement|null)?.value?{catalogCase:{catalogRevision:(document.getElementById('run-catalog-case') as HTMLSelectElement).dataset.revision,caseId:(document.getElementById('run-catalog-case') as HTMLSelectElement).value}}:{}),...((document.getElementById('run-authorization-catalog') as HTMLSelectElement|null)?.value?{authorizationSelection:{catalogRevisionId:(document.getElementById('run-authorization-catalog') as HTMLSelectElement).value,alias:(document.getElementById('run-authorization-alias') as HTMLSelectElement).value}}:{}),...(none?{caseSelection:'none'}:{}),...(!none && (document.getElementById('run-case') as HTMLInputElement).value.trim()?{caseId:(document.getElementById('run-case') as HTMLInputElement).value.trim()}:{}),...(!none && (document.getElementById('run-inputs') as HTMLTextAreaElement).value.trim()?{inputs:parseRunInputs((document.getElementById('run-inputs') as HTMLTextAreaElement).value)}:{}) });
    location.assign(base + '/runs/' + encodeURIComponent(run.id));
  });
  cancelButton?.addEventListener('click',async()=>{
    const button=cancelButton,status=document.getElementById('run-status');
    const id=button.dataset.runId!,key=cancellationKey(id,principal);
    if(!status || !button.isConnected || button.disabled || !principal || cancellation?.key===key ||
       location.pathname!==base+'/runs/'+encodeURIComponent(id))return;
    const pending:Cancellation={key,firstCause:button.dataset.runCause??'',state:'sending'};
    cancellation=pending;
    button.disabled=true;
    if(refreshButton)refreshButton.disabled=true;
    status.textContent='Requesting cancellation. Execution and cleanup outcomes are still pending.';
    const originalFocus=document.activeElement;
    const active=()=>cancellation===pending && button.isConnected && status.isConnected &&
      location.pathname===base+'/runs/'+encodeURIComponent(id);
    const announce=(message:string)=>{
      if(!active())return;
      status.textContent=message;
      if(document.activeElement===originalFocus || document.activeElement===document.body)status.focus();
    };
    const deny=()=>{
      pending.state='denied';
      if(!active())return;
      const root=status.closest<HTMLElement>('[data-console-screen]');
      if(!root)return;
      const message=document.createElement('h2');
      message.tabIndex=-1;
      message.textContent='Current access to this run is unavailable. Check the original account before reloading.';
      const reload=document.createElement('a');
      reload.href=location.pathname+location.search+location.hash;
      reload.className='button';
      reload.textContent='Reload this run';
      root.replaceChildren(message,reload);
      message.focus();
    };
    try{
      const [session,environment]=await Promise.all([request('/api/auth/session'),request(api)]);
      if(!active())return;
      const scoped='/v1/workspaces/'+environment?.workspaceId+'/environments/'+environment?.environmentId;
      if(session?.identity!==principal || scoped!==api){
        deny();
        return;
      }
      if(environment.role!==button.dataset.runRole){
        pending.state='denied';
        announce('Your run access changed. Refresh results before attempting cancellation.');
        return;
      }
      const receipt=await request(api+'/runs/'+encodeURIComponent(id)+'/cancel',
        {method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!active())return;
      const running=['Queued','Running'].includes(receipt?.state);
      if(receipt?.id!==id || typeof receipt.cancelRequested!=='boolean' ||
         !['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'].includes(receipt.state) ||
         (running && !receipt.cancelRequested) || (pending.firstCause && firstCause(receipt)!==pending.firstCause)){
        throw new Error('The cancellation response could not be confirmed.');
      }
      pending.state='confirmed';
      pending.firstCause=firstCause(receipt);
      button.textContent=receipt.cancelRequested?'Cancellation requested':'Run already finished';
      announce(receipt.cancelRequested?'Cancellation recorded. Refreshing the original execution and cleanup results…':
        'The run had already finished. Refreshing its recorded outcome…');
      await refresh();
      const nextStatus=document.getElementById('run-status');
      if(nextStatus && location.pathname===base+'/runs/'+encodeURIComponent(id) && document.activeElement===document.body)nextStatus.focus();
    }catch(error){
      if(!active())return;
      const code=(error as {status?:number})?.status;
      if(code===401 || code===404){deny();return;}
      if(pending.state==='confirmed'){
        announce('Cancellation response received. Refresh results to inspect the current execution and cleanup state.');
        return;
      }
      pending.state=code===403?'denied':code && code<500?'rejected':'unconfirmed';
      announce(pending.state==='denied'?'Current cancellation access is unavailable. Refresh results to check your role.':
        pending.state==='rejected'?'Cancellation was rejected. Refresh results before making another request.':
        'Cancellation outcome is unconfirmed. Refresh results to check the original run before another request.');
    }finally{
      if(refreshButton?.isConnected)refreshButton.disabled=false;
    }
  });
}
import {validationLabel,provenanceDetails} from './evidence_view.js';

function referenceStatePanel(run:any,expired:boolean):string{
 const state=run.referenceState,fixture=run.snapshot.referenceFixture;
 return `<section class="card" style="margin:20px 0"><h2 style="font-size:18px">Internal reference state</h2><p class="muted">Simulated counterpart observations belong only to this run. Registration here does not prove a currently connected charger.</p>${fixture?`<p>Saved suite: <code>${e(fixture.suiteRevisionId)}</code> · ${e(fixture.definition.revision)}</p><details><summary>Admitted reference fixture</summary><pre>${e(JSON.stringify(fixture,null,2))}</pre></details>`:'<p>No original reference fixture seal was recorded for this historical run.</p>'}${expired?'<p>Reference observations expired under the seven-day evidence policy.</p>':state?`<dl><div class="kv"><dt>Counterpart phase</dt><dd>${e(state.phase)}</dd></div><div class="kv"><dt>Registration accepted</dt><dd>${state.registered?'Yes':'No'}</dd></div><div class="kv"><dt>Connector state</dt><dd>${e(state.connectorStatus)}</dd></div><div class="kv"><dt>Active transaction</dt><dd>${state.transactionId===null?'None':e(state.transactionId)}</dd></div><div class="kv"><dt>Energy register (Wh)</dt><dd>${e(state.meterWh)}</dd></div><div class="kv"><dt>Received call ordinal</dt><dd>${e(state.eventOrdinal)}</dd></div><div class="kv"><dt>Synthetic logical time</dt><dd>${e(state.logicalTime)}</dd></div></dl><p class="muted">${e(state.clockMeaning)}</p>`:'<p>No retained reference observation is available. Missing state is not reconstructed.</p>'}</section>`;
}

function authoringError(error:unknown):string{
 const value=error as {message?:string;fieldErrors?:Record<string,string>};
 const paths=Object.entries(value?.fieldErrors || {}).slice(0,8).map(([path,message])=>path+': '+message);
 return (value?.message || 'Authoring action unavailable.')+(paths.length?' '+paths.join(' · '):'');
}

function parseRunInputs(text:string):unknown{try{return JSON.parse(text);}catch{throw new Error('Input overrides must be a JSON object of declared integer parameters.');}}

function assertionCoveragePanel(run:any):string{
 const c=run.assertionCoverage;if(!c)return '';
 const recording=run.assertionEvidence?.status;
 const summary=recording?('Recording: '+recording+' · Qualification: '+(c.complete?'Passed':'Blocked')):('Qualification: '+c.status);
 if(c.status==='Legacy')return '<section class="card" style="margin-top:20px"><h2>Required assertion inventory</h2><p>Historical boolean results are preserved. Typed check identities and required applicability were not recorded for this run.</p></section>';
 return `<section class="card" style="margin-top:20px"><h2>Required assertion inventory</h2><p>${e(summary)} · ${e(c.recordedCount)} recorded / ${e(c.requiredCount ?? 'Unknown')} required · ${e(c.missingRequired ?? 'Unknown')} without a recorded result · ${e(c.nonPassing ?? 'Unknown')} non-passing comparisons · ${e(c.unproven ?? 'Unknown')} without current step evidence.</p><p class="muted">Recording completeness and passing comparisons are separate facts. Original capture completeness, passing required comparisons and cleanup are required for the current evidence gate.</p>${run.unrecordedChecks?.length?`<h3>Required checks without recorded results</h3><p>Planned entries below do not claim a comparison, timestamp or captured message.</p><div class="table-scroll"><table><caption class="sr-only">Planned required checks without recorded results</caption><thead><tr><th>Planned check</th><th>Status</th><th>Reason</th></tr></thead><tbody>${run.unrecordedChecks.map((p:any)=>`<tr><td>${e(p.title)}<small>${e(p.checkId)} · Step ${e(p.stepIndex)}</small></td><td>${e(p.resultStatus)}</td><td>${e(p.reason)}</td></tr>`).join('')}</tbody></table></div>`:''}</section>`;
}
