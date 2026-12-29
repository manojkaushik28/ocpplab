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
 return `<section class="card">
  <h2>Conversations</h2>
  ${!status.providerEnabled ? '<p role="status">The model provider is unavailable. You can still save, read and cancel drafts. A question with no observations can complete without a model.</p>' : ''}
  <p>Only your conversations in this environment are shown. The job allowance counts admissions. A cancelled job still counts.</p>
  <div class="actions">
   <button id="history-new" type="button" class="button">New conversation</button>
   <button id="history-delete" type="button" class="button" disabled>Delete conversation</button>
   <button id="history-refresh" type="button" class="button">Refresh conversations</button>
  </div>
  <nav id="history-recent" aria-label="Recent conversations"></nav>
  <p id="history-selection"></p>
  <p id="history-receipt" role="status"></p>
  <p id="history-status" role="status" aria-live="polite" tabindex="-1"></p>
  <button id="history-resolve" type="button" class="button" hidden>Resolve original request</button>
  <div id="history-turns"></div>
  <form id="history-draft">
   <label for="history-question">Question</label>
   <textarea id="history-question" name="question" maxlength="2000" required rows="3" disabled></textarea>
   <label for="history-intent">Evidence view</label>
   <select id="history-intent" name="intent" disabled>
    <option value="fleet-summary">Recorded run outcomes</option>
    <option value="recent-failures">Recent failures</option>
    <option value="sessions">Retained sessions</option>
   </select>
   <div class="actions">
    <button id="history-save" class="button" type="submit" disabled>Save draft</button>
    <button id="history-clear" class="button" type="button" disabled>Clear page draft</button>
    <button id="history-submit" class="button primary" type="button" disabled>Submit saved draft</button>
   </div>
  </form>
  <p id="history-budget" role="status"></p>
 </section>`;
}

type HistoryMutation = Readonly<{
 kind: 'create' | 'draft' | 'submit' | 'delete' | 'cancel';
 id: string;
 revision: number;
 path: string;
 body: string;
 key?: string;
}>;

function validId(value: unknown): value is string {
 return typeof value === 'string' && /^[A-Za-z0-9_.-]{1,128}$/.exec(value)?.[0] === value;
}

export function bindHistory(request:Request,api:string,scope:string,base=''):()=>void{
 const element = <T extends HTMLElement>(id: string) => document.querySelector<T>('#history-' + id);
 const status = element('status'), draft = element<HTMLFormElement>('draft');
 if (!status || !draft) return () => {};
 const form = draft;
 const question = form.querySelector<HTMLTextAreaElement>('#history-question')!;
 const intent = form.querySelector<HTMLSelectElement>('#history-intent')!;
 const nav = element('recent')!, turns = element('turns')!, budget = element('budget')!;
 const create = element<HTMLButtonElement>('new')!, remove = element<HTMLButtonElement>('delete')!;
 const submit = element<HTMLButtonElement>('submit')!, save = element<HTMLButtonElement>('save');
 const clear = element<HTMLButtonElement>('clear'), refresh = element<HTMLButtonElement>('refresh');
 const resolve = element<HTMLButtonElement>('resolve'), selection = element('selection');
 const receipt = element('receipt');
 const collection = api + '/assistant/conversations';
 let state = initialHistory(scope), disposed = false, busy = false;
 let pending: HistoryMutation | null = null, timer: ReturnType<typeof setTimeout> | undefined;
 let read = 0, confirmedRevision = 0;
 const live = () => !disposed && form.isConnected;
 const show = (text: string) => { if (live()) status.textContent = text; };
 const stop = () => { if (timer !== undefined) clearTimeout(timer); timer = undefined; };
 const last = () => state.detail?.turns.at(-1);
 const sync = () => {
  if (!live()) return;
  const blocked = busy || !!pending;
  const selected = !!state.detail && state.detail.id === state.conversationId && !state.pending;
  const activeTurn = ['Draft','Queued','Running'].includes(last()?.state);
  const writable = selected && !blocked && !activeTurn;
  create.disabled = blocked;
  remove.disabled = !selected || blocked;
  question.disabled = intent.disabled = !writable;
  if (save) save.disabled = !writable;
  if (clear) clear.disabled = blocked || !question.value;
  submit.disabled = !selected || blocked || last()?.state !== 'Draft' || !!question.value;
  if (refresh) refresh.disabled = busy;
  if (resolve) {
   resolve.hidden = !pending;
   resolve.disabled = busy;
   resolve.textContent = 'Resolve original ' + (pending?.kind || '') + ' request';
  }
  nav.querySelectorAll<HTMLButtonElement>('[data-conversation]').forEach(button => {
   button.disabled = blocked;
   button.setAttribute?.('aria-pressed', String(button.dataset.conversation === state.conversationId));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-cancel-turn]').forEach(button => {
   button.disabled = blocked || !selected;
  });
  if (selection) selection.textContent = state.conversationId ? 'Selected conversation: ' + state.conversationId : 'Select a recent conversation or start a new one.';
 };
 const select = (id: string) => {
  if (!live() || !validId(id) || id === state.conversationId) return;
  if (question.value && !pending) {
   show('Save or clear your page draft before changing conversations.');
   return;
  }
  state = selectHistory(state,id);
  if (receipt) receipt.textContent = '';
  confirmedRevision = 0;
  form.reset();
  turns.textContent = 'Loading selected conversation…';
  show('');
  load();
 };
 function load() {
  if (!live()) return;
  stop();
  const generation = state.generation, id = state.conversationId, current = ++read;
  const matches = () => live() && read === current && state.generation === generation && state.conversationId === id;
  state = {...state, pending:!!id, detail:null};
  if (id) turns.textContent = 'Checking current conversation and evidence…';
  budget.textContent = 'Checking the current job allowance…';
  sync();
  void request(collection).then(recent => {
   if (!matches()) return;
   nav.innerHTML = recent.items.map((c:any) =>
    `<button type="button" class="button" data-conversation="${e(c.id)}">${e(c.updatedAt)} · ${e(c.id.slice(0,8))}</button>`
   ).join('') || '<p>No conversations in this environment.</p>';
   nav.querySelectorAll<HTMLButtonElement>('[data-conversation]').forEach(button => {
    button.onclick = () => select(button.dataset.conversation!);
   });
   sync();
  }).catch(() => {
   if (matches()) nav.textContent = 'Recent conversations unavailable. Refresh to retry.';
  });
  void request(collection + '/budget').then(value => {
   if (matches()) budget.textContent = `${value.spent} / ${value.limit} admitted jobs in the configured window. Token and monetary usage unavailable.`;
  }).catch(() => {
   if (matches()) budget.textContent = 'Current allowance unavailable. Refresh to retry.';
  });
  if (!id) return;
  void request(collection + '/' + encodeURIComponent(id)).then(detail => {
   if (!matches()) return;
   if (detail.id !== id || !Number.isSafeInteger(detail.revision) || detail.revision < Math.max(1,confirmedRevision) || !Array.isArray(detail.turns)) {
    throw new Error('Current conversation unavailable');
   }
   state = acceptHistory(state,scope,generation,detail);
   confirmedRevision = detail.revision;
   const boundary = detail.turnsTruncated ? '<p>Showing the latest 30 turns. Older turns are outside this view.</p>' : '';
   turns.innerHTML = boundary + (historyMarkup(detail,base) || '<p>No saved turns yet.</p>');
   document.querySelectorAll<HTMLButtonElement>('[data-cancel-turn]').forEach(button => {
    button.onclick = () => {
     if (!matches() || state.detail !== detail) return;
     const turn = detail.turns.find((item:any) => item.id === button.dataset.cancelTurn);
     if (turn && ['Draft','Queued','Running'].includes(turn.state)) start('cancel',turn.id);
    };
   });
   sync();
   if (!busy && !pending && detail.turns.some((item:any) => ['Queued','Running'].includes(item.state))) {
    timer = setTimeout(() => { if (matches()) load(); },1000);
   }
  }).catch(error => {
   if (!matches()) return;
   state = {...state, pending:false, detail:null};
   const denied = [401,403,404].includes(error?.status);
   turns.textContent = 'Current conversation unavailable. Refresh to retry.';
   if (denied) {
    pending = null;
    if (receipt) receipt.textContent = '';
    form.reset();
    show('Access changed or this conversation is unavailable. Previous content was cleared.');
   } else show('The current read failed. Your page draft is preserved.');
   sync();
  });
 }
 function start(kind: HistoryMutation['kind'],turnId?:string) {
  if (!live() || busy || pending) return;
  const id = state.conversationId, revision = state.detail?.revision || 0;
  if (kind !== 'create' && (!state.detail || state.detail.id !== id || state.pending)) {
   show('Refresh the selected conversation before making a change.');
   return;
  }
  if (kind === 'draft' && ['Draft','Queued','Running'].includes(last()?.state)) {
   show('Finish or cancel the saved turn before adding another draft.');
   return;
  }
  if (kind === 'submit' && last()?.state !== 'Draft') {
   show('Save a draft first.');
   return;
  }
  if ((kind === 'create' || kind === 'delete' || kind === 'submit') && question.value) {
   show('Save or clear your page draft before continuing.');
   return;
  }
  const body = kind === 'create' ? {} : kind === 'draft' ? {question:question.value,intent:intent.value,revision}
   : kind === 'delete' ? {revision} : {revision,turnId};
  const write: HistoryMutation = Object.freeze({
   kind,id,revision,path:kind === 'create' ? '' : '/' + encodeURIComponent(id) + '/' + kind,
   body:JSON.stringify(body),key:kind === 'cancel' || kind === 'delete' ? undefined : crypto.randomUUID()
  });
  void send(write,false);
 }
 async function send(write:HistoryMutation,recover:boolean) {
  if (!live() || busy) return;
  const generation = state.generation;
  const sameSelection = () => live() && state.generation === generation && state.conversationId === write.id;
  stop();
  busy = true;
  pending = write.key ? write : null;
  sync();
  if (receipt) receipt.textContent = '';
  show(recover ? 'Resolving the original request with its saved body and key…' : 'Sending the selected conversation request…');
  try {
   const response = await request(collection + write.path,{
    method:'POST',headers:{'Content-Type':'application/json',...(write.key ? {'Idempotency-Key':write.key} : {})},body:write.body
   });
   if (!live()) return;
   const valid = write.kind === 'create' ? validId(response?.id)
    : write.kind === 'draft' ? response?.conversation?.id === write.id && validId(response?.turnId)
    : write.kind === 'submit' ? validId(response?.jobId) && typeof response?.replayed === 'boolean'
    : write.kind === 'delete' ? response?.deleted === true
    : typeof response?.cancelRequested === 'boolean' && response?.quotaRefunded === false;
   if (!valid) throw new Error('Unconfirmed conversation response');
   pending = null;
   if (!sameSelection()) return;
   if (write.kind === 'create' || write.kind === 'delete') {
    state = {...initialHistory(scope), generation:state.generation+1, conversationId:write.kind === 'create' ? response.id : ''};
    confirmedRevision = 0;
    turns.textContent = '';
   } else if (write.kind !== 'cancel' || response.cancelRequested) {
    confirmedRevision = write.revision + 1;
   }
   form.reset();
   const messages = {
    create:'Conversation created.',draft:'Redacted draft saved. Review the stored question before submitting.',
    submit:'Turn admitted. Check the current result and job allowance.',
    delete:'Conversation content deleted.',cancel:response.cancelRequested ? 'Cancellation confirmed. Admitted jobs still count.' : 'The turn was already terminal. Check the current state.'
   };
   if (receipt) receipt.textContent = messages[write.kind];
   show('');
   load();
  } catch (error) {
   if (!live()) return;
   const failure = error as {status?:number;code?:string};
   const statusCode = failure?.status;
   const unavailable = write.kind === 'submit' && statusCode === 503 && failure?.code === 'AI_UNAVAILABLE';
   const rejected = !recover && (unavailable || [400,401,403,404,409,422,429].includes(statusCode || 0));
   if (rejected) pending = null;
   if (!sameSelection()) return;
   if ([401,403,404].includes(statusCode || 0)) {
    pending = null;
    state = {...state,detail:null,pending:false};
    form.reset();
    turns.textContent = 'Current conversation unavailable.';
    show('Current access is unavailable. Previous content was cleared.');
    return;
   }
   if (pending) {
    show('Outcome unconfirmed. Keep this tab open and resolve the original request before editing or submitting again.');
   } else {
    state = {...state, detail:null, pending:false};
    turns.textContent = 'Refresh the selected conversation to check its current state.';
    if (unavailable) show('The model provider is unavailable. Refresh to review your saved draft.');
    else show(rejected ? 'The change was rejected. Refresh before continuing. Your page draft is preserved.' : 'Outcome unconfirmed. Refresh before another change. No automatic retry was sent.');
   }
  } finally {
   if (live()) { busy = false; sync(); }
  }
 }
 form.onsubmit = event => { event.preventDefault(); start('draft'); };
 question.oninput = sync;
 create.onclick = () => start('create');
 submit.onclick = () => start('submit',last()?.id);
 remove.onclick = () => start('delete');
 if (clear) clear.onclick = () => { if (!pending && !busy) { form.reset(); sync(); question.focus(); } };
 if (refresh) refresh.onclick = () => { if (!busy) load(); };
 if (resolve) resolve.onclick = () => { if (pending && !busy) void send(pending,true); };
 load();
 return () => {
  disposed = true;
  stop();
  pending = null;
  state = switchHistoryScope(state,'');
  form.reset();
  question.value = '';
  nav.textContent = turns.textContent = budget.textContent = status.textContent = '';
  if (selection) selection.textContent = '';
  if (receipt) receipt.textContent = '';
  if (resolve) resolve.hidden = true;
  form.onsubmit = null;
  question.oninput = null;
  question.disabled = intent.disabled = true;
  create.disabled = submit.disabled = remove.disabled = true;
  if (save) save.disabled = true;
  if (clear) clear.onclick = null;
  if (resolve) resolve.onclick = null;
  create.onclick = submit.onclick = remove.onclick = null;
  if (refresh) refresh.onclick = null;
 };
}
