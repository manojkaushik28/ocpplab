import {base,api} from './context.js';
import {escapeHtml as e,statusBadge as badge} from '../website/src/bridge.js';
import {formSubmission} from '../../packages/ui/form_submission.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
export function catalogMarkup(catalog:any,viewer:boolean):string{return `<section class="card console-panel" style="margin-top:20px"><div class="panel-heading"><h2>Original regression catalog</h2></div><div style="padding:0 24px 24px"><p>${e(catalog.revision)} · ${e(catalog.source.qualification)}</p><p><a href="/docs/cases">Read the original case and review guide</a>.</p><p>Each case selects one unchanged saved workflow. A historical pass does not qualify the latest run. Charging also requires an independent human capture review.</p><div class="table-scroll"><table><caption class="sr-only">Original local regression cases</caption><thead><tr><th>Module / case</th><th>Requirement</th><th>Actions</th></tr></thead><tbody>${catalog.items.map((item:any)=>`<tr><td><strong>${e(item.title)}</strong><small>${e(item.moduleId)} · ${e(item.id)} @${e(item.revision)}</small><p>${e(item.description)}</p><details><summary>Original source and applicability</summary><p>${e(item.source.kind)} · ${e(item.source.revision)} · ${e(item.protocol)} · ${e(item.role)}</p><p>${e(item.source.publication)}</p></details></td><td>Required automated case${item.manualChecks.map((check:any)=>`<small>Also required: ${e(check.title)} · Independent Administrator with MFA</small>`).join('')}</td><td>${viewer?'':`<button type="button" class="button small" data-case-template="${e(item.id)}" data-definition="${e(JSON.stringify(item.definition))}">Use original workflow</button>`}<button type="button" class="button small" data-case-history="${e(item.id)}" data-catalog-revision="${e(catalog.revision)}">Inspect case evidence</button></td></tr>`).join('')}</tbody></table></div><p id="case-catalog-status" role="status" tabindex="-1"></p><div id="case-history-output" aria-live="polite" tabindex="-1"><p>No case history selected.</p></div></div></section>`;}
const runId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const sequence=/^[1-9][0-9]{0,18}$/;
function historyMarkup(result:any,id:string,revision:string):string{
 const history=result?.historicalRuns;
 if(result?.catalogRevision!==revision || result.caseId!==id || result.historyLimit!==20 ||
    typeof result.truncated!=='boolean' || !Array.isArray(history) || history.length>19 ||
    (result.latestRun===null && (history.length>0 || result.truncated))){
  throw new Error('Case history unavailable.');
 }
 const runs=result.latestRun===null?[]:[result.latestRun,...history];
 const ids=new Set<string>();
 for(const run of runs){
  if(typeof run?.id!=='string' || !runId.test(run.id) || ids.has(run.id) ||
     run.catalogSelection?.caseId!==id || run.catalogSelection?.catalogRevision!==revision ||
     typeof run.createdAt!=='string' || typeof run.state!=='string' || typeof run.gate!=='string'){
   throw new Error('Case history unavailable.');
  }
  ids.add(run.id);
 }
 const rows=runs.map((run,index)=>`<tr><td>${index?'Historical run':'Latest run'}<small>${e(run.createdAt)}</small></td><td><a href="${base}/runs/${e(run.id)}">${e(run.id.slice(0,8))}</a></td><td>${e(run.state)}</td><td>${e(run.gate)}</td></tr>`).join('');
 const table=rows?`<div class="table-scroll" role="region" tabindex="0" aria-label="Selected original case run evidence · Scrollable table"><table><caption class="sr-only">Selected original case run evidence</caption><thead><tr><th>Observation</th><th>Run</th><th>Execution</th><th>Current gate</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p>No execution recorded for this case in this environment. The case is unqualified.</p>';
 return `<h3>${e(id)} · Current and historical observations</h3><p>${e(result.meaning)}</p>${table}${result.truncated?'<p>Only the latest 20 runs are shown.</p>':''}`;
}
export function caseReviewMarkup(run:any,principal:string,role:string):string{
 const value=run.catalogEvidence;
 if(!value)return '';
 const selection=value.selection,source=run.catalogSelection;
 const current=value.current?.[0];
 if(value.status==='Invalid' || !selection || !source || selection.caseId!==source.caseId ||
    selection.catalogRevision!==source.catalogRevision || selection.caseRevision!==source.caseRevision ||
    selection.definitionSha256!==source.definitionSha256 || selection.moduleId!==source.moduleId ||
    selection.manualChecks?.[0]?.id!==source.manualChecks?.[0]?.id ||
    !Array.isArray(selection.manualChecks) || !Array.isArray(value.current) ||
    !Array.isArray(value.history) || value.current.length!==selection.manualChecks?.length ||
    (current && (current.checkId!==selection.manualChecks[0].id || !Number.isInteger(current.revision) ||
    current.revision<0 || current.revision>128))){
  return '<section class="card"><h2 style="font-size:18px">Catalog provenance unavailable</h2><p>The selected original case could not be verified. Qualification is blocked.</p></section>';
 }
 const retained=run.evidenceState==='Available' && value.status!=='Expired';
 const canAct=role==='Administrator' && !!principal && retained && current?.revision<128 && runId.test(run.id);
 const canReview=canAct && !!run.createdBy && principal!==run.createdBy && run.state==='Passed' && ['NeedsReview','Inconclusive','Withdrawn'].includes(value.status);
 const form=canReview && current && current.state!=='Confirmed'?`<form id="case-review-form" data-run="${e(run.id)}" data-revision="${e(current.revision)}" data-check="${e(current.checkId)}"><h3>Independent capture review</h3><p>Use your human Administrator account with MFA. Inspect this run’s original evidence before recording an attestation. The run creator cannot review their own requirement.</p><label for="case-review-decision">Decision</label><select id="case-review-decision"><option>Confirmed</option><option>Inconclusive</option></select><label for="case-review-frames">Original frame sequences reviewed</label><textarea id="case-review-frames" maxlength="700" aria-describedby="case-review-frame-hint"></textarea><p class="hint" id="case-review-frame-hint">For Confirmed, list the six original request/reply sequences for start, meter and stop, separated by commas. Use the source frame links below. Inconclusive can leave this empty.</p><label for="case-review-reason">Review reason</label><textarea id="case-review-reason" minlength="4" maxlength="1000" required></textarea><p class="hint">Original review text stays in this workspace and expires with source evidence. Exclude credentials and personal details.</p><button class="button primary" type="submit">Record review event</button><p id="case-review-status" role="status" tabindex="-1"></p></form>`:'';
 const withdrawal=canAct && current?.state==='Confirmed' && current.revision>0?`<form id="case-withdraw-form" data-run="${e(run.id)}" data-revision="${e(current.revision)}" data-check="${e(current.checkId)}"><h3>Withdraw current confirmation</h3><p>Withdrawal preserves history and immediately blocks current qualification.</p><label for="case-withdraw-reason">Withdrawal reason</label><textarea id="case-withdraw-reason" minlength="4" maxlength="1000" required></textarea><button class="button" type="submit">Record withdrawal</button><p id="case-withdraw-status" role="status" tabindex="-1"></p></form>`:'';
 return `<section class="card case-evidence" id="case-evidence" data-run="${e(run.id)}" tabindex="-1" style="margin:20px 0"><h2 style="font-size:18px">Original case and review</h2><p><strong>${e(selection.title)}</strong> · ${e(selection.caseId)} @${e(selection.caseRevision)}</p><p>${e(selection.catalogRevision)} · ${e(selection.moduleId)} · ${e(selection.source.qualification)}</p><p>Case evidence: ${badge(value.status,value.status==='Qualified'?'good':'warn')} · ${e(value.confirmedManualCount)} / ${e(value.requiredManualCount)} required manual checks confirmed</p><p>Execution, cleanup and automated evidence must also pass. Each review belongs only to this run; a repeat starts with new evidence.</p>${value.current.map((check:any)=>`<p>${e(check.title)} · ${e(check.state)} · Review revision ${e(check.revision)}${check.reviewedAt?' · '+e(check.reviewedAt):''}</p>`).join('')}${!canReview && current && current.state!=='Confirmed'?`<p class="hint">${principal===run.createdBy?'Ask an independent Administrator with MFA to inspect this run.':'Independent review requires a human Administrator with MFA and complete retained automated evidence.'}</p>`:''}${form}${withdrawal}<details><summary>Immutable review history</summary>${value.history.length?`<div class="table-scroll"><table><caption class="sr-only">Case review history</caption><thead><tr><th>Revision / decision</th><th>Reviewer / time</th><th>Reason / evidence</th></tr></thead><tbody>${value.history.map((item:any)=>`<tr><td>${e(item.revision)} · ${e(item.decision)}</td><td><span class="mono">${e(item.reviewerId)}</span><small>${e(item.createdAt)}</small></td><td>${e(retained?item.reason || 'Unavailable':'Expired')}${retained && Array.isArray(item.evidenceSequences)?`<div>${item.evidenceSequences.filter((value:string)=>sequence.test(value)).map((sequence:string)=>`<a href="#frame-${e(sequence)}">Frame ${e(sequence)}</a>`).join(' · ')}</div>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<p>No manual review recorded.</p>'}${value.historyTruncated?'<p>History is bounded to 128 events.</p>':''}</details></section>`;
}
export function bindCaseCatalog(request:Request):void{
 const status=document.getElementById('case-catalog-status'),output=document.getElementById('case-history-output');
 let generation=0;
 document.querySelectorAll<HTMLButtonElement>('[data-case-template]').forEach(button=>button.addEventListener('click',()=>{try{const editor=document.getElementById('suite-json') as HTMLTextAreaElement;if(!editor || document.getElementById('suite-form')?.getAttribute('aria-busy')==='true')return;const definition=JSON.parse(button.dataset.definition!);editor.value=JSON.stringify(definition,null,2);(document.getElementById('suite-parent') as HTMLInputElement).value='';document.getElementById('suite-parent-status')!.textContent='Original case draft · New suite family';editor.dispatchEvent(new Event('change',{bubbles:true}));document.getElementById('workflow-name')!.focus();if(status)status.textContent='Original workflow loaded into a draft. Save it unchanged, then explicitly select its catalog case when starting a run.';}catch{if(status)status.textContent='Original workflow unavailable. Existing editor text is retained.';}}));
 document.querySelectorAll<HTMLButtonElement>('[data-case-history]').forEach(button=>{
  const id=button.dataset.caseHistory!,revision=button.dataset.catalogRevision!;
  const inspect=async()=>{
   if(!output?.isConnected || button.disabled)return;
   const own=++generation;
   const active=()=>own===generation && output.isConnected;
   output.innerHTML='<p role="status">Loading selected case evidence…</p>';
   button.disabled=true;
   try{
    const result=await request(api+'/cases/'+encodeURIComponent(id)+'/results');
    if(active())output.innerHTML=historyMarkup(result,id,revision);
   }catch(error:any){
    if(!active())return;
    const denied=[401,403,404].includes(error?.status);
    output.innerHTML=denied?'<p role="alert">Case evidence is unavailable. Check workspace access and refresh the catalog.</p>':
      '<p role="alert">The selected case history could not be verified. Retry this case or choose another.</p><button type="button" class="button small">Retry case history</button>';
    output.querySelector('button')?.addEventListener('click',inspect);
   }finally{
    button.disabled=false;
    if(active() && document.activeElement===document.body)output.focus();
   }
  };
  button.addEventListener('click',inspect);
 });
}

export function bindCaseReviews(request:Request,refresh:()=>Promise<void>):void{
 for(const withdraw of [false,true]){
  const form=document.getElementById(withdraw?'case-withdraw-form':'case-review-form') as HTMLFormElement|null;
  if(!form)continue;
  const status=document.getElementById(withdraw?'case-withdraw-status':'case-review-status')!;
  const button=form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const id=form.dataset.run!,checkId=form.dataset.check!,expectedRevision=Number(form.dataset.revision);
  const active=()=>form.isConnected && location.pathname===base+'/runs/'+id;
  const pending=formSubmission(form,button);
  const label=button.textContent;
  let previous='',key='',locked=false;
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(!active() || button.disabled || form.getAttribute('aria-busy')==='true')return;
   const reason=(document.getElementById(withdraw?'case-withdraw-reason':'case-review-reason') as HTMLTextAreaElement).value;
   const frames=withdraw?[]:(document.getElementById('case-review-frames') as HTMLTextAreaElement).value.split(/[\s,]+/).filter(Boolean);
   const decision=withdraw?'Withdrawn':(document.getElementById('case-review-decision') as HTMLSelectElement).value;
   const body=JSON.stringify({checkId,expectedRevision,reason,...(withdraw?{}:{decision,evidenceSequences:frames})});
   if(locked && body!==previous){
    status.textContent='The original request changed. Refresh results before recording another decision.';
    button.disabled=true;
    status.focus();
    return;
   }
   if(previous!==body){previous=body;key=crypto.randomUUID();}
   let stop=false,confirmed=false;
   pending.begin();
   status.textContent=withdraw?'Recording withdrawal…':'Recording review event…';
   try{
    const receipt=await request(api+'/runs/'+encodeURIComponent(id)+'/case-review'+(withdraw?'/withdraw':''),{
     method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body
    });
    if(!active())return;
    if(receipt?.checkId!==checkId || receipt.revision!==expectedRevision+1 || receipt.decision!==decision ||
       !runId.test(receipt.id) || typeof receipt.createdAt!=='string')throw new Error('Unconfirmed review.');
    confirmed=true;
    await refresh();
    if(location.pathname!==base+'/runs/'+id)return;
    const evidence=document.getElementById('case-evidence');
    if(evidence?.dataset.run===id && !form.isConnected){
     const replacement=evidence.querySelector<HTMLFormElement>('form');
     if(replacement && Number(replacement.dataset.revision)<receipt.revision){
      replacement.remove();
      const notice=document.createElement('p');
      notice.setAttribute('role','status');
      notice.textContent='The event was recorded. The displayed review is older. Refresh this run before submitting again.';
      evidence.prepend(notice);
     }
     if(document.activeElement===document.body)evidence.focus();
    }else if(!form.isConnected){
     const screen=document.querySelector<HTMLElement>('[data-console-screen][data-load-state="error"]');
     if(screen){
      const notice=document.createElement('p');
      notice.setAttribute('role','status');
      notice.tabIndex=-1;
      notice.textContent='The event was recorded. Refresh this run to inspect the current gate.';
      screen.prepend(notice);
      notice.focus();
     }
    }else{
     stop=true;
     status.textContent='The event was recorded. Refresh this run to inspect the current gate.';
     status.focus();
    }
   }catch(error:any){
    if(!active())return;
    stop=confirmed || [401,403,404,409,410].includes(error?.status);
    locked=stop || error?.status!==400;
    status.textContent=confirmed?'The event was recorded. Refresh this run to inspect the current gate.':
     stop?'Review unavailable or changed. Check Administrator access and MFA, then refresh this run before submitting again.':
     locked?'The event could not be confirmed. Retry the unchanged request or refresh this run to inspect its history.':
     error.message || 'Check the review reason and original frame references.';
    button.textContent=locked && !stop?'Retry unchanged request':label;
    status.focus();
   }finally{
    pending.finish({keepLocked:locked || stop});
    if(stop)button.disabled=true;
   }
  });
 }
}
