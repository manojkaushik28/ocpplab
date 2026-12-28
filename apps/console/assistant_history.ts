const e=(value:unknown)=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
/** Scope generation prevents late results from crossing workspace/environment navigation. */
type Request=(path:string,options?:RequestInit)=>Promise<any>;
export type HistoryUIState={scope:string;generation:number;conversationId:string;draft:string;pending:boolean;detail:any|null;message:string};
export function initialHistory(scope:string):HistoryUIState{return{scope,generation:0,conversationId:'',draft:'',pending:false,detail:null,message:''};}
export function switchHistoryScope(state:HistoryUIState,scope:string):HistoryUIState{return{...initialHistory(scope),generation:state.generation+1};}
export function selectHistory(state:HistoryUIState,id:string):HistoryUIState{return{...state,conversationId:id,generation:state.generation+1,detail:null,pending:true};}
export function acceptHistory(state:HistoryUIState,scope:string,generation:number,detail:any):HistoryUIState{
 if(state.scope!==scope||state.generation!==generation)return state;
 return{...state,detail,pending:false};
}
function answer(t:any,base:string):string{
 if(t.state!=='Complete'||!t.evidenceAvailable)return`<p role="status">${e(t.state)}${t.reason?' · '+e(t.reason):''}. No complete verified answer is available.</p>`;
 let html=`<p style="white-space:pre-wrap">${e(t.answer?.answer||'')}</p><p class="muted">${t.answer?.generated?'Generated explanation; verify the currently authorized source evidence.':'No model was called: this evidence view had no observations.'} Not protocol certification.</p>`;
 if(t.citations?.length)html+='<h4>Current evidence references</h4><ul>'+t.citations.map((c:any)=>`<li><a href="${e(base+'/'+c.path)}">${e(c.label)}</a></li>`).join('')+'</ul>';
 const p=t.presentation;if(p){html+=`<p class="muted">${e(p.asOf)} · ${e(p.source)} · ${e(p.period)}</p>`;
  if(p.denominator)html+=`<p>${e(p.denominator.included)} rows shown; ${e(p.denominator.available)} observations available. ${e(p.denominator.meaning)}</p>`;
  for(const table of p.tables||[])html+=`<div class="table-scroll"><table><caption>${e(table.title)}</caption><thead><tr>${table.columns.map((v:string)=>`<th scope="col">${e(v)}</th>`).join('')}</tr></thead><tbody>${table.rows.map((r:any[])=>'<tr>'+r.map(v=>`<td>${e(v===null?'No data':v)}</td>`).join('')+'</tr>').join('')}</tbody></table>${table.rows.length?'':'<p>No data in this view.</p>'}</div>`;
  for(const chart of p.charts||[])html+=`<figure><figcaption>${e(chart.title)} (${e(chart.unit)})</figcaption><ul>${chart.values.map((v:any)=>`<li>${e(v.label)}: ${e(v.value)}</li>`).join('')}</ul>${chart.values.length?'':'<p>No observations.</p>'}</figure>`;
 }
 return html;
}
export function historyMarkup(detail:any,base=''):string{return detail.turns.map((t:any)=>`<article class="card"><h3>Question ${e(t.ordinal)}</h3><p style="white-space:pre-wrap">${e(t.question)}</p>${answer(t,base)}${['Draft','Queued','Running'].includes(t.state)?`<button class="button" type="button" data-cancel-turn="${e(t.id)}">Cancel turn</button>`:''}</article>`).join('');}
export async function historyScreen(request:Request,api:string):Promise<string>{
 const status=await request(api+'/assistant/conversations/status');
 if(!status.enabled)return`<section class="card"><h2>Conversation history is not configured</h2><p>A local administrator must configure explicit retention and an admitted-job allowance. No conversation is stored here. The provider remains separately gated.</p><label for="history-volatile-draft">Private draft for this page only</label><textarea id="history-volatile-draft" maxlength="2000" rows="4"></textarea><p>This draft is held only in this page and is cleared when scope changes. Do not paste secrets.</p></section>`;
 return`<section class="card"><h2>Conversations</h2>${!status.providerEnabled?'<p role="status">The model provider is unavailable. You can save, read or cancel a draft; submission will preserve it.</p>':''}<p>Only your conversations in this environment are shown. Provider output is polled as a whole answer; partial or cancelled output never appears final. Quota counts admitted jobs, not tokens or money.</p><div class="actions"><button id="history-new" type="button" class="button">New conversation</button><button id="history-delete" type="button" class="button" disabled>Delete conversation</button></div><nav id="history-recent" aria-label="Recent conversations"></nav><p role="status" aria-live="polite" id="history-status"></p><div id="history-turns"></div><form id="history-draft"><label for="history-question">Question</label><textarea id="history-question" name="question" maxlength="2000" required rows="3"></textarea><label for="history-intent">Evidence view</label><select id="history-intent" name="intent"><option value="fleet-summary">Recorded run outcomes</option><option value="recent-failures">Recent failures</option><option value="sessions">Retained sessions</option></select><div class="actions"><button class="button" type="submit">Save draft</button><button id="history-submit" class="button primary" type="button">Submit saved draft</button></div></form><p id="history-budget"></p></section>`;
}
export function bindHistory(request:Request,api:string,scope:string,base=''):()=>void{
 let state=initialHistory(scope),disposed=false,timer:ReturnType<typeof setTimeout>|undefined;let key=crypto.randomUUID();
 const status=document.querySelector<HTMLElement>('#history-status'),form=document.querySelector<HTMLFormElement>('#history-draft');if(!status||!form)return()=>{};
 const show=(text:string)=>{if(!disposed&&status.isConnected)status.textContent=text;};
 const frontier=()=>Object.freeze({scope:state.scope,generation:state.generation,id:state.conversationId});
 const matches=(f:ReturnType<typeof frontier>)=>!disposed&&form.isConnected&&state.scope===f.scope&&state.generation===f.generation&&state.conversationId===f.id;
 const failed=(error:unknown,f:ReturnType<typeof frontier>)=>{if(matches(f))fail(error);};
 const call=(path:string,body:unknown,requestKey?:string)=>request(api+'/assistant/conversations'+path,{method:'POST',headers:{'Content-Type':'application/json',...(requestKey?{'Idempotency-Key':requestKey}:{})},body:JSON.stringify(body)});
 async function load(){
  if(disposed||!form?.isConnected)return;const generation=state.generation,id=state.conversationId;
  const [recent,budget]=await Promise.all([request(api+'/assistant/conversations'),request(api+'/assistant/conversations/budget')]);if(disposed||generation!==state.generation)return;
  const nav=document.querySelector<HTMLElement>('#history-recent')!;nav.innerHTML=recent.items.map((c:any)=>`<button type="button" class="button" data-conversation="${e(c.id)}">${e(c.updatedAt)}</button>`).join('')||'<p>No conversations in this environment.</p>';document.querySelector('#history-budget')!.textContent=`${budget.spent} / ${budget.limit} admitted jobs in the configured window. Token and monetary usage unavailable.`;
  nav.querySelectorAll<HTMLButtonElement>('[data-conversation]').forEach(b=>b.onclick=()=>{state=selectHistory(state,b.dataset.conversation!);form.reset();document.querySelector('#history-turns')!.textContent='Loading selected conversation…';document.querySelector<HTMLButtonElement>('#history-delete')!.disabled=true;key=crypto.randomUUID();void load().catch(fail);});
  if(id){const detail=await request(api+'/assistant/conversations/'+encodeURIComponent(id));if(disposed||generation!==state.generation||id!==state.conversationId)return;state=acceptHistory(state,scope,generation,detail);document.querySelector('#history-turns')!.innerHTML=historyMarkup(detail,base);document.querySelector<HTMLButtonElement>('#history-delete')!.disabled=false;const last=detail.turns.at(-1);const text=form.querySelector<HTMLTextAreaElement>('#history-question')!;if(last?.state==='Draft'&&!text.value)text.value=last.question;
   document.querySelectorAll<HTMLButtonElement>('[data-cancel-turn]').forEach(b=>b.onclick=()=>{const f=frontier();if(state.detail?.id!==id)return;void call('/'+id+'/cancel',{revision:state.detail.revision,turnId:b.dataset.cancelTurn}).then(()=>{if(matches(f))return load();}).catch(error=>failed(error,f));});
   if(detail.turns.some((t:any)=>['Queued','Running'].includes(t.state)))timer=setTimeout(()=>void load().catch(fail),1000);
  }
 }
 const fail=(error:unknown)=>show(error instanceof Error?error.message:'Conversation unavailable. Your page draft is preserved.');
 document.querySelector<HTMLButtonElement>('#history-new')!.onclick=()=>{const f=frontier();void call('',{},key).then(c=>{if(!matches(f))return;state={...initialHistory(scope),generation:state.generation+1,conversationId:c.id};form.reset();key=crypto.randomUUID();show('Conversation created.');return load();}).catch(error=>failed(error,f));};
 form.onsubmit=event=>{event.preventDefault();if(!state.detail||state.detail.id!==state.conversationId){show('Wait for the selected conversation to load.');return;}const f=frontier(),question=form.querySelector<HTMLTextAreaElement>('#history-question')!.value,intent=form.querySelector<HTMLSelectElement>('#history-intent')!.value;void call('/'+state.conversationId+'/draft',{question,intent,revision:state.detail.revision},key).then(()=>{if(!matches(f))return;key=crypto.randomUUID();show('Redacted draft saved.');return load();}).catch(error=>failed(error,f));};
 document.querySelector<HTMLButtonElement>('#history-submit')!.onclick=()=>{const turn=state.detail?.id===state.conversationId?state.detail.turns.at(-1):undefined;if(turn?.state!=='Draft'){show('Save a draft first.');return;}const f=frontier();void call('/'+state.conversationId+'/submit',{revision:state.detail.revision,turnId:turn.id},key).then(()=>{if(!matches(f))return;key=crypto.randomUUID();show('Turn admitted; no answer is implied.');return load();}).catch(error=>failed(error,f));};
 document.querySelector<HTMLButtonElement>('#history-delete')!.onclick=()=>{if(!state.detail||state.detail.id!==state.conversationId)return;const f=frontier();void call('/'+state.conversationId+'/delete',{revision:state.detail.revision}).then(()=>{if(!matches(f))return;state={...initialHistory(scope),generation:state.generation+1};document.querySelector('#history-turns')!.textContent='';form.reset();key=crypto.randomUUID();show('Conversation content deleted.');return load();}).catch(error=>failed(error,f));};
 void load().catch(fail);return()=>{disposed=true;if(timer)clearTimeout(timer);state=switchHistoryScope(state,'');};
}
