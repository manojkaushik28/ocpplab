import {api,base} from './context.js';
import {escapeHtml as e} from '../website/src/bridge.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
let polling:ReturnType<typeof setTimeout>|undefined;
const title='<div class="console-page-heading"><div><h1>Fleet insight</h1><p>Ask about evidence in this environment. Answers are generated and cannot operate chargers.</p></div></div>';
export async function assistantScreen(request:Request):Promise<string>{
 const status=await request(api+'/assistant/status');
 if(!status.enabled)return title+`<section class="card"><h2>Fleet insight is not configured</h2><p>An installation administrator needs to configure a model provider before questions can be answered. Stations and test runs are available independently.</p><div class="actions"><a class="button" href="${base}/runs">Open test runs</a><a class="button" href="${base}/analytics">View recorded analytics</a></div></section>`;
 return title+`<p class="muted">Google ADK JavaScript · ${e(status.provider)} · ${e(status.model)} · ${status.remoteEvidence?'Authorized redacted evidence may be sent to the configured remote provider.':'Local provider configuration.'}</p><form class="card" id="insight-question"><h2>Investigate observations</h2><div class="grid2"><div class="field"><label for="insight-view">Evidence view</label><select id="insight-view" name="intent"><option value="fleet-summary">Recorded run outcomes</option><option value="recent-failures">Recent failed runs</option><option value="sessions">Retained simulated sessions</option><option value="run-explanation">Selected run assertions</option></select></div><div class="field" id="insight-run-field" hidden><label for="insight-run">Run identifier</label><input id="insight-run" name="runId" maxlength="36"><small>Copy an identifier from Test runs.</small></div></div><div class="field"><label for="insight-text">Your question</label><textarea id="insight-text" name="question" rows="3" required maxlength="2000" aria-describedby="insight-hint" placeholder="What do the recorded outcomes show?"></textarea><small id="insight-hint">The view and this environment define scope. Do not include credentials or personal data. Physical charger, roaming and billing observations are unavailable here.</small></div><div class="actions"><button class="button primary" type="submit">Ask about evidence</button><button class="button" type="button" id="insight-new">New question</button></div><p role="status" aria-live="polite" id="insight-submit-status"></p></form><section class="card" id="insight-result" aria-live="polite" style="margin-top:20px"><h2>Your answer</h2><p>Ask a question to inspect cited evidence and recorded data.</p></section>`;
}
function resultMarkup(turn:any):string{
 const pending=!turn.terminal;
 let html=`<div class="split"><h2>${pending?'Preparing answer':turn.state==='Succeeded'?'Evidence answer':e(turn.state)}</h2>${pending?'<button class="button small" id="insight-cancel">Cancel question</button>':''}</div><p class="muted">Created ${e(turn.createdAt)} · ${e(turn.state)}</p>`;
 if(pending)return html+'<p role="status">'+(turn.state==='Queued'?'Waiting for the local AI worker…':'Selecting permitted evidence and asking the configured model…')+'</p>';
 if(!turn.evidenceAvailable)return html+'<div class="alert warn">The evidence behind this turn has expired. Start a new question using current observations.</div>';
 if(turn.state!=='Succeeded')return html+`<div class="alert warn">${turn.state==='Cancelled'?'The question was cancelled.':`The question could not finish (${e(turn.reason || 'AI_UNAVAILABLE')}). Check provider availability or ask again.`}</div>`;
 html+=`<p style="white-space:pre-wrap">${e(turn.answer?.answer || 'No data')}</p><p class="muted">${turn.answer?.generated?'Generated explanation; verify the linked observations.':'No model was called because this view had no observations.'} This is not protocol certification.</p>`;
 if(turn.citations.length)html+='<h3>Evidence references</h3><ul>'+turn.citations.map((c:any)=>`<li><a href="${base}/${e(c.path)}">${e(c.label)}</a></li>`).join('')+'</ul>';
 const data=turn.presentation;if(!data)return html;
 html+=`<p class="muted">As of ${e(data.asOf)} · ${e(data.source)} · ${e(data.period)}</p>`;
 if(data.denominator)html+=`<p class="muted">Showing ${e(data.denominator.included)} rows; ${e(data.denominator.available)} observations available. ${e(data.denominator.meaning)}.</p>`;
 for(const table of data.tables || [])html+=`<div class="table-scroll"><table><caption>${e(table.title)}</caption><thead><tr>${table.columns.map((c:string)=>`<th scope="col">${e(c)}</th>`).join('')}</tr></thead><tbody>${table.rows.map((row:any[])=>'<tr>'+row.map(v=>`<td>${e(v===null?'No data':String(v))}</td>`).join('')+'</tr>').join('')}</tbody></table>${table.rows.length?'':'<p>No data in this view.</p>'}</div>`;
 for(const chart of data.charts || []){
  const max=Math.max(1,...chart.values.map((v:any)=>Number(v.value) || 0));
  html+=`<figure><figcaption>${e(chart.title)} (${e(chart.unit)})</figcaption>${chart.values.map((v:any)=>`<div class="kv"><span>${e(v.label)}: ${e(v.value)}</span><span aria-hidden="true" style="display:block;height:8px;background:var(--accent);width:${Math.max(0,Math.min(100,Number(v.value)/max*100))}%"></span></div>`).join('')}</figure>`;
 }
 return html;
}
export function bindAssistant(request:Request):void{
 if(polling)clearTimeout(polling);
 const form=document.querySelector<HTMLFormElement>('#insight-question');const result=document.querySelector<HTMLElement>('#insight-result');
 if(!form || !result)return;
 let current=new URLSearchParams(location.search).get('turn') || '';let key=crypto.randomUUID();let waiting=Boolean(current);let version=0;
 const view=form.querySelector<HTMLSelectElement>('#insight-view')!;
 view.addEventListener('change',()=>{const run=view.value==='run-explanation';document.querySelector<HTMLElement>('#insight-run-field')!.hidden=!run;form.querySelector<HTMLInputElement>('#insight-run')!.required=run;});
 form.addEventListener('input',()=>{key=crypto.randomUUID();});
 async function load(){
  if(!current || !result?.isConnected)return;
  const selected=current;const cycle=++version;
  if(polling)clearTimeout(polling);
  try{
   const turn=await request(api+'/assistant/jobs/'+encodeURIComponent(selected));if(selected!==current || cycle!==version)return;
   const focused=document.activeElement?.id;result.innerHTML=resultMarkup(turn);
   waiting=!turn.terminal;form!.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled=waiting;
   document.querySelector<HTMLButtonElement>('#insight-new')!.disabled=waiting;
   if(focused==='insight-cancel'){const target=result.querySelector<HTMLElement>('#insight-cancel') || result;target.tabIndex=target===result?-1:0;target.focus();}
   result.querySelector<HTMLButtonElement>('#insight-cancel')?.addEventListener('click',async event=>{
    const button=event.currentTarget as HTMLButtonElement;button.disabled=true;
    try{await request(api+'/assistant/jobs/'+encodeURIComponent(selected)+'/cancel',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(selected===current)await load();}
    catch(error){button.disabled=false;const message=document.createElement('p');message.setAttribute('role','alert');message.textContent=error instanceof Error?error.message:'Cancellation unavailable.';result.append(message);}
   });
   if(!turn.terminal)polling=setTimeout(()=>void load(),1000);
  }catch(error){if(selected!==current || cycle!==version)return;result.innerHTML='<h2>Answer unavailable</h2><p role="alert">'+e(error instanceof Error?error.message:'Try again.')+'</p>';}
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();const button=form.querySelector<HTMLButtonElement>('button[type="submit"]')!;const status=document.querySelector('#insight-submit-status')!;button.disabled=true;status.textContent='Queuing your question…';
  const values=Object.fromEntries(new FormData(form).entries());if(values.intent!=='run-explanation')delete values.runId;
  try{
   const turn=await request(api+'/assistant/jobs',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(values)});
   if(polling)clearTimeout(polling);current=turn.id;history.replaceState(null,'',location.pathname+'?turn='+encodeURIComponent(current));status.textContent='Question queued.';await load();
  }catch(error){status.textContent=error instanceof Error?error.message:'Question unavailable.';}
  finally{button.disabled=waiting;}
 });
 document.querySelector('#insight-new')?.addEventListener('click',()=>{if(polling)clearTimeout(polling);current='';key=crypto.randomUUID();history.replaceState(null,'',location.pathname);form.reset();document.querySelector<HTMLElement>('#insight-run-field')!.hidden=true;form.querySelector<HTMLInputElement>('#insight-run')!.required=false;result.innerHTML='<h2>Your answer</h2><p>Ask a new question about the selected evidence view.</p>';document.querySelector<HTMLElement>('#insight-text')!.focus();});
 if(current)void load();
}
