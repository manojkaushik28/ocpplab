/** Explicit scoped retained-journal view. No global fetch, storage or protocol IO. */
import type {Journal201Document,Journal201Reference,Journal201Comparison} from '../../packages/contracts/ocpp201_journal_projection.js';
import type {Terminal201Output} from '../api/ocpp201_result_gate.js';
import {availableCapability201} from './ocpp201_models.js';

export type Journal201UIContext={apiBase:string;runId:string;namespace:string;principal:string;capability:unknown};
export type Journal201UIRequest=(path:string,options?:{method?:string;headers?:Record<string,string>;signal?:AbortSignal})=>Promise<unknown>;
export type Journal201UIBinding={dispose():void};
export type Journal201View=Journal201Document<Terminal201Output>;
const P='OCPP 2.0.1',B='ocpp201-ed4-errata-2026-11-app15',F='local-ocpp201-internal@1';
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const iso=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
const obj=(v:unknown):v is Record<string,any>=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const closed=(v:unknown,keys:string[]):v is Record<string,any>=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const count=(v:unknown,max:number):v is number=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max;
const label=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(v);
const logical=(v:unknown,prefix:string):v is string=>typeof v==='string'&&new RegExp('^'+prefix+'-[1-9][0-9]{0,5}$').test(v);
const sequence=(v:unknown):v is string=>typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v)&&(v.length<19||v<='9223372036854775807');
const text=(v:unknown,max:number,min=0):v is string=>typeof v==='string'&&v.length>=min&&v.length<=max;
const code=(v:unknown)=>v===null||typeof v==='string'&&/^[A-Z][A-Z0-9_]{0,95}$/.test(v);
const e=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function need(value:unknown):asserts value{if(!value)throw new Error('The complete original journal document is unavailable or unrecognized. No partial journal is displayed.');}
function scope(c:Journal201UIContext):{workspaceId:string;environmentId:string;runId:string}{
 const match=/^\/v1\/workspaces\/([A-Za-z0-9-]{1,64})\/environments\/([A-Za-z0-9_-]{1,64})$/.exec(c.apiBase);
 if(!match||!/^[A-Za-z0-9-]{1,64}$/.test(c.runId)||!/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(c.namespace)||!text(c.principal,512,1))throw new Error('An exact scoped journal context is required.');
 return {workspaceId:match[1],environmentId:match[2],runId:c.runId};
}
const triple=(v:any)=>obj(v)&&v.protocol===P&&v.baselineId===B&&v.profile===F;
export function journalCapability201(c:Journal201UIContext,value:unknown=c.capability,now=Date.now()):boolean{
 scope(c);const v=value as any;
 return closed(v,['format','protocol','baselineId','profile','workspaceId','environmentId','evaluatedAt','validForMs','source','qualification','actions','formats','runnerEnabled','allowedOperations','canExport'])&&v.format==='local-ocpp201-capability@2'&&availableCapability201({apiBase:c.apiBase,principal:c.principal,namespace:c.namespace,role:'Viewer'},value,now)&&v.allowedOperations.includes('runs201.journal');
}
function bounded(value:unknown,depth=0,budget={nodes:0}):void{
 need(depth<=32&&++budget.nodes<=2000000);
 if(typeof value==='number')need(Number.isFinite(value));
 else if(value!==null&&typeof value!=='boolean'&&typeof value!=='string'){
  need(Array.isArray(value)||obj(value));
  for(const child of Array.isArray(value)?value:Object.values(value))bounded(child,depth+1,budget);
 }
}
function scalar(subject:string,value:unknown,nullable=false):boolean{
 if(value===null)return nullable;
 if(subject==='registration')return typeof value==='string'&&['Unknown','Accepted','Pending','Rejected'].includes(value);
 if(['authorized','transaction-active','interrupted'].includes(subject))return typeof value==='boolean';
 return ['event-count','acknowledged-count','queued-count','energy-wh'].includes(subject)&&count(value,subject==='energy-wh'?1000000000:256);
}
function result(v:unknown):asserts v is Terminal201Output{
 need(closed(v,['format','protocol','baselineId','profile','recorded','current','source','capture','delivery','comparisonCoverage','checks','provenance','protocolActionsEnabled'])&&triple(v)&&v.format==='local-ocpp201-run-result@1');
 need(closed(v.recorded,['state','gate','cleanup'])&&['Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'].includes(v.recorded.state)&&['Pending','Passed','Blocked'].includes(v.recorded.gate)&&['Pending','Complete','Uncertain'].includes(v.recorded.cleanup));
 need(closed(v.current,['evaluatedAt','gate','reasons'])&&iso(v.current.evaluatedAt)&&['Passed','Blocked'].includes(v.current.gate)&&Array.isArray(v.current.reasons)&&v.current.reasons.length<=64&&v.current.reasons.every((r:unknown)=>r!==null&&code(r)));
 need(closed(v.source,['state','integrity'])&&v.source.state==='Available'&&v.source.integrity==='Verified'&&closed(v.capture,['state','matchedRequests','recoveredTimeouts','unclassified'])&&['Complete','Incomplete'].includes(v.capture.state));
 need(['matchedRequests','recoveredTimeouts','unclassified'].every(k=>count(v.capture[k],4096)));
 need(closed(v.delivery,['totalCores','acknowledged','queued','disposed','unconfirmed','activeTransactions'])&&Object.values(v.delivery).every(n=>count(n,256)));
 need(closed(v.comparisonCoverage,['planned','recorded','missing','unexpected','failed','inconclusive','unproven'])&&Object.values(v.comparisonCoverage).every(n=>count(n,32)));
 need(Array.isArray(v.checks)&&v.checks.length<=32&&v.checks.every((r:any)=>closed(r,['checkId','recordedStatus','currentStatus','currentReason'])&&label(r.checkId)&&['Passed','Failed','Inconclusive'].includes(r.recordedStatus)&&['Passed','Failed','Inconclusive'].includes(r.currentStatus)&&code(r.currentReason)));
 need(closed(v.provenance,['policy','sourceFingerprint','terminalFingerprint','wholeInventoryVerified'])&&v.provenance.policy==='local-ocpp201-result-gate@1'&&hash(v.provenance.sourceFingerprint)&&hash(v.provenance.terminalFingerprint)&&v.provenance.wholeInventoryVerified===true&&v.protocolActionsEnabled===false);
}
/** Shape/scope display guard, not independent proof verification or authorization. */
export function parseJournal201(value:unknown,c:Journal201UIContext):Journal201View{
 bounded(value);need(new TextEncoder().encode(JSON.stringify(value)).byteLength<=16777216);
 need(closed(value,['format','protocol','baselineId','profile','scope','evaluatedAt','proof','result','cores','attempts','comparisons','protocolQualification'])&&triple(value)&&value.format==='local-ocpp201-journal-document@1'&&iso(value.evaluatedAt)&&value.protocolQualification==='InternalFiveActionSubset');
 const expected=scope(c);need(closed(value.scope,['workspaceId','environmentId','runId'])&&Object.entries(expected).every(([k,v])=>value.scope[k]===v));
 need(closed(value.proof,['mode','policy','sourceIntegrity','wholeInventoryVerified','sourceFingerprint','terminalFingerprint','inventoryFingerprint'])&&value.proof.mode==='TerminalWholeInventory'&&value.proof.policy==='local-ocpp201-result-gate@1'&&value.proof.sourceIntegrity==='Verified'&&value.proof.wholeInventoryVerified===true&&['sourceFingerprint','terminalFingerprint','inventoryFingerprint'].every(k=>hash(value.proof[k])));
 result(value.result);need(value.proof.sourceFingerprint===value.result.provenance.sourceFingerprint&&value.proof.terminalFingerprint===value.result.provenance.terminalFingerprint&&value.result.current.evaluatedAt===value.evaluatedAt);
 need(Array.isArray(value.cores)&&value.cores.length<=256&&Array.isArray(value.attempts)&&value.attempts.length<=2304&&Array.isArray(value.comparisons)&&value.comparisons.length<=32);
 const members=new Map<string,string>();
 for(const row of value.cores){
  need(closed(row,['coreId','fingerprint','core'])&&hash(row.fingerprint)&&logical(row.coreId,'event'));
  const v=row.core;need(closed(v,['format','id','transactionAlias','eventType','seqNo','timestamp','triggerReason','chargingState','identityAlias','stoppedReason','samples'])&&v.format==='local-ocpp201-event-core@1'&&v.id===row.coreId&&logical(v.transactionAlias,'tx')&&['Started','Updated','Ended'].includes(v.eventType)&&count(v.seqNo,255)&&iso(v.timestamp)&&['Authorized','CablePluggedIn','ChargingStateChanged','MeterValuePeriodic','StopAuthorized','EVDeparted','Deauthorized'].includes(v.triggerReason)&&['EVConnected','Charging','SuspendedEV'].includes(v.chargingState)&&(v.identityAlias===null||typeof v.identityAlias==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(v.identityAlias))&&(v.stoppedReason===null||['Local','EVDisconnected','DeAuthorized'].includes(v.stoppedReason))&&Array.isArray(v.samples)&&v.samples.length<=2);
  for(const sample of v.samples)need(closed(sample,['timestamp','energyWh','context'])&&iso(sample.timestamp)&&count(sample.energyWh,1000000000)&&['Transaction.Begin','Sample.Periodic','Transaction.End'].includes(sample.context));
  need(!members.has('EventCore:'+row.coreId));members.set('EventCore:'+row.coreId,row.fingerprint);
 }
 for(const row of value.attempts){
  need(closed(row,['recordId','fingerprint','attempt'])&&hash(row.fingerprint));const v=row.attempt;
  need(closed(v,['coreId','attemptAlias','ordinal','epoch','offline','wallTimestamp','logicalTimestamp','outcome','responsePermission','sourceFrameSequence'])&&members.has('EventCore:'+v.coreId)&&logical(v.attemptAlias,'attempt')&&count(v.ordinal,3)&&v.ordinal>0&&count(v.epoch,1000000)&&v.epoch>0&&typeof v.offline==='boolean'&&iso(v.wallTimestamp)&&iso(v.logicalTimestamp)&&['Prepared','Written','Acknowledged','RpcRejected','TimedOut','Unconfirmed'].includes(v.outcome)&&['Accepted','Rejected','Unknown'].includes(v.responsePermission)&&row.recordId===v.coreId+':'+v.ordinal+':'+v.outcome&&(v.sourceFrameSequence===null||sequence(v.sourceFrameSequence)));
  need(v.outcome==='Acknowledged'||v.responsePermission==='Unknown');need(!['Prepared','TimedOut','Unconfirmed'].includes(v.outcome)||v.sourceFrameSequence===null);
  need(!members.has('EventAttempt:'+row.recordId));members.set('EventAttempt:'+row.recordId,row.fingerprint);
 }
 const checks=new Set<string>();
 for(const v of value.comparisons){
  need(closed(v,['checkId','title','description','afterStep','stepId','subject','required','expected','fingerprint','recorded','current','refs','diagnostics'])&&label(v.checkId)&&!checks.has(v.checkId)&&text(v.title,100,1)&&text(v.description,500)&&count(v.afterStep,31)&&label(v.stepId)&&v.required===true&&scalar(v.subject,v.expected)&&hash(v.fingerprint));checks.add(v.checkId);
  for(const verdict of [v.recorded,v.current])need(closed(verdict,['status','reason','actual'])&&['Passed','Failed','Inconclusive'].includes(verdict.status)&&code(verdict.reason)&&scalar(v.subject,verdict.actual,true));
  need(closed(v.diagnostics,['queuedCount','disposedCount'])&&Object.values(v.diagnostics).every(n=>n===null||count(n,256))&&Array.isArray(v.refs)&&v.refs.length<=8192);
  const refs=new Set<string>();for(const ref of v.refs){need(closed(ref,['kind','id','fingerprint'])&&hash(ref.fingerprint)&&(['Checkpoint','Fixture','Frame','EventCore','EventAttempt'].includes(ref.kind)));
   const key=ref.kind+':'+ref.id;need(!refs.has(key));refs.add(key);
   need(ref.kind==='Checkpoint'?typeof ref.id==='string'&&/^step-(?:[0-9]|[12][0-9]|3[01])$/.test(ref.id):ref.kind==='Fixture'?ref.id==='admitted-suite':ref.kind==='Frame'?sequence(ref.id):members.get(key)===ref.fingerprint);
  }
  const check=value.result.checks.find((r:any)=>r.checkId===v.checkId);need(check&&check.recordedStatus===v.recorded.status&&check.currentStatus===v.current.status&&check.currentReason===v.current.reason);
 }
 need(checks.size===value.result.checks.length);
 return value as unknown as Journal201View;
}
const scalarText=(v:unknown)=>v===null?'Unknown (null)':typeof v==='boolean'?(v?'true':'false'):String(v);
const json=(v:unknown,name:string)=>`<pre tabindex="0" role="region" aria-label="${e(name)}" style="max-width:100%;overflow:auto">${e(JSON.stringify(v,null,2))}</pre>`;
const region=(name:string,head:string,rows:string)=>`<div class="table-scroll" tabindex="0" role="region" aria-label="${e(name)}"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
const th=(...names:string[])=>names.map(n=>`<th>${e(n)}</th>`).join('');
const cell=(value:unknown)=>`<td>${e(value)}</td>`;
const refText=(ref:Journal201Reference)=>`${ref.kind} · ${ref.id}`;
type Display={corePage:number;attemptPage:number;refs:Map<string,number>;stale:boolean};
const pager=(kind:string,page:number,size:number,total:number)=>total>size?`<div class="actions"><button class="button small" type="button" data-journal-page="${e(kind)}" data-page="${page-1}" ${page===0?'disabled':''}>Previous ${e(kind)}</button><span>Showing ${page*size+1}–${Math.min((page+1)*size,total)} of ${total} already loaded records</span><button class="button small" type="button" data-journal-page="${e(kind)}" data-page="${page+1}" ${(page+1)*size>=total?'disabled':''}>Next ${e(kind)}</button></div>`:'';
function references(v:Journal201Comparison,page:number,open=false):string{
 const shown=v.refs.slice(page*64,(page+1)*64);
 return `<details ${open?'open':''}><summary>Original source references · ${v.refs.length}</summary><p class="hint">These are verified source pointers and fingerprints, not permission to fetch frame bodies, checkpoints or fixture data. No extra endpoint is called.</p>${shown.length?region('Source references for '+v.checkId,th('Original source','Fingerprint'),shown.map(ref=>`<tr>${cell(refText(ref))}<td><code style="overflow-wrap:anywhere">${e(ref.fingerprint)}</code></td></tr>`).join('')):'<p>No source references in this complete verified comparison.</p>'}${pager('refs-'+v.checkId,page,64,v.refs.length)}</details>`;
}
export function journalMarkup201(value:Journal201View,display:Partial<Display>={}):string{
 const d:Display={corePage:0,attemptPage:0,refs:new Map(),stale:false,...display},r=value.result;
 const cores=value.cores.slice(d.corePage*64,(d.corePage+1)*64),attempts=value.attempts.slice(d.attemptPage*100,(d.attemptPage+1)*100);
 return `<h3 tabindex="-1">Original retained journal · ${e(value.scope.runId)}</h3><p data-journal-observation-status role="status">${d.stale?'Previously observed journal (stale). Refresh this exact run before treating it as a current evaluation.':'Complete terminal whole-inventory observation.'}</p><p><strong><span data-journal-gate-label>${d.stale?'Previously observed evidence gate (stale)':'Current evidence gate'}</span>: ${e(r.current.gate)}</strong> · Recorded ${e(r.recorded?.state)} / ${e(r.recorded?.gate)} · Cleanup ${e(r.recorded?.cleanup)}</p><p><span data-journal-source-label>${d.stale?'Previously observed source (stale; current availability unverified)':'Source Available / Verified'}</span> · <span data-journal-capture-label>${d.stale?'Previously observed capture (stale)':'Capture '+e(r.capture.state)}</span> · <span data-journal-evaluation-label>${d.stale?'Previously evaluated':'Evaluated'}</span> <time>${e(value.evaluatedAt)}</time></p><p>${e(r.current.reasons.join(' · ')||'No current blocking reason returned.')}</p><p class="hint">Internal five-action subset only. Whole-inventory source proof is independent of passing comparisons or accepted business permission. Logical timestamps are fixture time; wall capture timestamps are separate. Their difference is not latency, physical duration, billable time or a deadline.</p><details><summary>Original scope and proof anchors</summary>${json({scope:value.scope,proof:value.proof,protocol:value.protocol,baselineId:value.baselineId,profile:value.profile},'Original journal proof and scope')}</details>
 <section aria-label="Logical event cores"><h4>Logical event cores · ${value.cores.length}</h4><p class="hint">One immutable core per logical event; retries do not create another core or add energy. Samples are simulated whole-Wh registers. No physical energy or price is inferred.</p>${cores.length?region('Original logical event cores',th('Core / transaction','Event / sequence','Logical time / reason','State / original samples'),cores.map(row=>{const v=row.core;return `<tr>${cell(row.coreId+' · '+v.transactionAlias)}${cell(v.eventType+' · seqNo '+v.seqNo)}${cell(v.timestamp+' · '+v.triggerReason)}<td>${e(v.chargingState)}<p>${v.samples.length?v.samples.map(s=>`${e(s.context)}: ${s.energyWh} Wh · ${e(s.timestamp)}`).join('<br>'):'No source samples on this event.'}</p><details><summary>Original core and fingerprint</summary>${json(row,'Original core '+row.coreId)}</details></td></tr>`;}).join('')):'<p>This verified terminal document contains zero logical events. This can be an expected negative workflow; inspect its comparisons.</p>'}${pager('cores',d.corePage,64,value.cores.length)}</section>
 <section aria-label="Delivery attempt observations"><h4>Delivery-attempt observations · ${value.attempts.length}</h4><p class="hint">Prepared is a dispatch intent, not a socket write. Written, acknowledgment, RPC rejection, timeout and unconfirmed remain distinct. Acknowledged with Rejected permission is not Accepted. Cleanup never invents an Ended event.</p>${attempts.length?region('Original delivery attempt observations',th('Core / intent','Epoch / offline','Recorded outcome / permission','Clocks / original capture'),attempts.map(row=>{const v=row.attempt;return `<tr>${cell(v.coreId+' · '+v.attemptAlias+' · ordinal '+v.ordinal)}${cell('epoch '+v.epoch+' · offline '+v.offline)}${cell(v.outcome+' · permission '+v.responsePermission)}<td>Wall: ${e(v.wallTimestamp)}<br>Logical: ${e(v.logicalTimestamp)}<br>${v.sourceFrameSequence===null?'No source-frame reference recorded.':'Original frame sequence '+e(v.sourceFrameSequence)+' (separate frame permission required)'}<details><summary>Original attempt record</summary>${json(row,'Original attempt '+row.recordId)}</details></td></tr>`;}).join('')):'<p>No delivery-attempt observations in this complete verified document. This is not an unavailable-source placeholder.</p>'}${pager('attempts',d.attemptPage,100,value.attempts.length)}</section>
 <section aria-label="Authored comparison evidence"><h4>Authored comparisons · ${value.comparisons.length}</h4>${value.comparisons.map(v=>`<article class="card"><h4>${e(v.title)}</h4><p>${e(v.description)}</p><p><code>${e(v.checkId)}</code> · Required · After zero-based step ${v.afterStep} (${e(v.stepId)}) · ${e(v.subject)}</p>${region('Expected and actual for '+v.checkId,th('Expected','Original recorded actual / status')+`<th data-journal-comparison-label>${d.stale?'Previously evaluated actual / status (stale)':'Independently evaluated actual / status'}</th>`,`<tr>${cell(scalarText(v.expected))}${cell(scalarText(v.recorded.actual)+' · '+v.recorded.status+' · '+(v.recorded.reason??'No recorded reason'))}${cell(scalarText(v.current.actual)+' · '+v.current.status+' · '+(v.current.reason??'No current reason'))}</tr>`)}<p>Queued ${e(scalarText(v.diagnostics.queuedCount))} · Disposed ${e(scalarText(v.diagnostics.disposedCount))}. These separate observations are not inferred delivery success.</p>${references(v,d.refs.get(v.checkId)??0,d.refs.has(v.checkId))}<details><summary>Original comparison fingerprint and checkpoint</summary>${json({checkId:v.checkId,fingerprint:v.fingerprint,afterStep:v.afterStep,stepId:v.stepId,recorded:v.recorded,current:v.current,diagnostics:v.diagnostics},'Original comparison '+v.checkId)}</details></article>`).join('')||'<p>No authored comparisons in this verified document.</p>'}</section>`;
}
export function ocpp201JournalScreen(c:Journal201UIContext):string{
 scope(c);const allowed=journalCapability201(c);
 return `<section class="card" data-ocpp201-journal="${e(c.namespace)}"><h2>Retained journal and comparison evidence</h2><p class="hint">Explicit terminal read for this exact original 2.0.1 run. It does not execute a protocol action, extend a credential, add report content or expose a live prefix.</p><div class="actions"><button class="button" type="button" data-journal-access>Refresh journal access</button><button class="button" type="button" data-journal-load ${allowed?'':'disabled'}>Load original journal</button></div><p data-journal-status role="status" tabindex="-1">${allowed?'Ready for an explicit original journal read.':'Journal access unavailable. A current v2 capability and exact runs201.journal grant are required; older v1 access is unchanged.'}</p><div data-journal-content></div></section>`;
}
export function bindOcpp201Journal(root:HTMLElement,c:Journal201UIContext,request:Journal201UIRequest):Journal201UIBinding{
 scope(c);const host=root.matches(`[data-ocpp201-journal="${c.namespace}"]`)?root:root.querySelector<HTMLElement>(`[data-ocpp201-journal="${c.namespace}"]`);if(!host)throw new Error('Mount the exact journal screen before binding.');
 const identity=JSON.stringify([c.apiBase,c.runId,c.namespace,c.principal]);const abort=new AbortController();let disposed=false,busy=false,invalidated=false,generation=0,document:Journal201View|null=null;const display:Display={corePage:0,attemptPage:0,refs:new Map(),stale:false};
 const active=()=>!disposed&&host.isConnected,find=<T extends HTMLElement=HTMLElement>(selector:string)=>{const n=host.querySelector<T>(selector);if(!n)throw new Error('The journal control is unavailable.');return n;};
 const say=(message:string,focus=false)=>{if(!active())return;const n=find('[data-journal-status]');n.textContent=message;if(focus)n.focus();};
 const controls=()=>{if(!active())return;find<HTMLButtonElement>('[data-journal-access]').disabled=busy||invalidated;find<HTMLButtonElement>('[data-journal-load]').disabled=busy||invalidated||!journalCapability201(c);};
 const clear=()=>{document=null;display.refs.clear();find('[data-journal-content]').textContent='';};
 const guard=()=>{if(!active())return false;if(invalidated||identity!==JSON.stringify([c.apiBase,c.runId,c.namespace,c.principal])){invalidated=true;clear();say('The workspace, run or actor context changed. Protected journal observations were removed. Remount this exact view before another read.');controls();return false;}return true;};
 const markStale=()=>{
  if(!active()||!document)return;display.stale=true;const panel=find('[data-journal-content]');
  const labels:[string,string][]=[['[data-journal-observation-status]','Previously observed journal (stale). Current source availability and evaluation are unverified; reload this exact original journal.'],['[data-journal-gate-label]','Previously observed evidence gate (stale)'],['[data-journal-source-label]','Previously observed source (stale; current availability unverified)'],['[data-journal-capture-label]','Previously observed capture (stale)'],['[data-journal-evaluation-label]','Previously evaluated']];
  for(const [selector,text] of labels){const node=panel.querySelector<HTMLElement>(selector);if(node)node.textContent=text;}
  panel.querySelectorAll<HTMLElement>('[data-journal-comparison-label]').forEach(node=>node.textContent='Previously evaluated actual / status (stale)');
 };
 const render=(focusSelector='h3')=>{if(!active()||!document)return;const panel=find('[data-journal-content]');panel.innerHTML=journalMarkup201(document,display);panel.querySelector<HTMLElement>(focusSelector)?.focus();
  panel.querySelectorAll<HTMLButtonElement>('[data-journal-page]').forEach(button=>button.addEventListener('click',()=>{if(!active()||busy||!document)return;const page=Number(button.dataset.page),kind=button.dataset.journalPage!;if(!Number.isSafeInteger(page)||page<0)return;
   if(kind==='cores'&&page*64<document.cores.length)display.corePage=page;else if(kind==='attempts'&&page*100<document.attempts.length)display.attemptPage=page;else if(kind.startsWith('refs-')){const item=document.comparisons.find(v=>v.checkId===kind.slice(5));if(!item||page*64>=item.refs.length)return;display.refs.set(item.checkId,page);}else return;render(kind==='cores'?'[aria-label="Original logical event cores"]':kind==='attempts'?'[aria-label="Original delivery attempt observations"]':'[aria-label="Source references for '+kind.slice(5)+'"]');
  },{signal:abort.signal}));
 };
 const access=async()=>{const environment:any=await request(c.apiBase,{headers:{'X-EVLab-API-Revision':'local-v1.28'},signal:abort.signal});if(!guard())return false;c.capability=environment?.ocpp201;return journalCapability201(c);};
 const run=async(load:boolean)=>{
  if(!guard()||busy)return;const own=++generation;busy=true;if(document)markStale();say(load?'Loading current access and original terminal journal…':'Refreshing exact journal capability…');controls();
  try{
   if(!await access())throw {status:403,code:'JOURNAL_ACCESS_UNAVAILABLE'};if(!guard()||own!==generation)return;
   if(!load){say('Current journal grant observed. Choose Load original journal to request its complete retained source.');return;}
   const value=await request(c.apiBase+'/ocpp201/runs/'+c.runId+'/journal',{headers:{'X-EVLab-API-Revision':'local-v1.28'},signal:abort.signal});if(!guard()||own!==generation)return;
   const parsed=parseJournal201(value,c);if(!journalCapability201(c))throw {status:403,code:'JOURNAL_CAPABILITY_EXPIRED'};document=parsed;display.corePage=0;display.attemptPage=0;display.refs.clear();display.stale=false;render();say('Complete original journal loaded. Current source proof, recorded outcome, delivery permission and comparisons remain separate.',true);
  }catch(error:any){if(!guard()||own!==generation)return;clear();
   const message=error?.status===409&&error?.code==='OCPP201_JOURNAL_NOT_TERMINAL'?'This run is not terminal. No live journal prefix is available. Wait for a recorded terminal outcome, then retry this exact read.':error?.status===410?'Original journal evidence expired. No cached arrays are displayed; expiry is not an empty verified journal.':[401,403].includes(error?.status)?'Current journal access is unavailable or denied. Protected journal observations were removed. Refresh exact access before retrying.':error?.status===404?'The original journal is unavailable in this exact scope or version. No other run or legacy endpoint was substituted.':error?.status===503&&error?.code==='OCPP201_JOURNAL_LIMIT'?'The complete original journal exceeds its qualified bound. No truncated journal is displayed.':error?.status===503?'Required original journal source is unavailable or unproven. No arrays were regenerated from counts or metadata. Retry this exact read after source recovery.':'The original journal read was not confirmed or its document was unrecognized. No partial journal is displayed. Retry this exact read.';
   say(message,true);
  }finally{if(active()&&own===generation){busy=false;controls();}}
 };
 find('[data-journal-access]').addEventListener('click',()=>void run(false),{signal:abort.signal});find('[data-journal-load]').addEventListener('click',()=>void run(true),{signal:abort.signal});controls();
 const expiry=setInterval(()=>{if(!guard()||journalCapability201(c))return;if(document&&!display.stale){markStale();say('Journal capability expired. This is a previous observation; refresh exact access and reload the original journal.');}controls();},1000);
 return {dispose(){disposed=true;generation++;document=null;abort.abort();clearInterval(expiry);const panel=host.querySelector<HTMLElement>('[data-journal-content]');if(panel)panel.textContent='';}};
}
