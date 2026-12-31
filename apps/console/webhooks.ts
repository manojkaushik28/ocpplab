import {authRequest,onCurrentAuthUnavailable} from './auth.js';
import {api,base} from './context.js';
import {escapeHtml as e,statusBadge} from '../website/src/bridge.js';
const collection=api+'/webhooks';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const destinationRevision=/^[a-f0-9]{64}$/;
const label=(state:string)=>statusBadge(state,state==='Acknowledged'?'good':['Rejected','Exhausted','Blocked'].includes(state)?'bad':'');
const denied=(error:any)=>[401,403,404].includes(error?.status);
const missingAccess='Result delivery requires current Administrator access with MFA in this workspace. Reload to check access.';
type Destination={alias:string;name:string;revision:string};
type Grant={id:string;name:string;expiresAt:string;generation:number};
type Subscription={id:string;ownerId:string;credentialId:string;destinationAlias:string;destinationRevision:string;revision:number;enabled:boolean;activatedAt:string;lastProblem:string|null};
type History={configured:boolean;destinations:Destination[];items:Subscription[];events:any[];attempts:any[]};
type Snapshot={principal:string;history:History|null;grants:Grant[]|null;detail:string};
type Selection={principal:string;history:Pick<History,'configured'|'items'|'destinations'>|null;grants:Grant[]|null};
type Choice={destinationAlias:string;destinationRevision:string;credentialId:string;generation:number};
type Original={choice:Choice;body:string;key:string};

function selectedEvent(){
 const query=new URLSearchParams(location.search),id=query.get('event');
 if(Array.from(query.keys()).some(key=>key!=='event')||query.getAll('event').length>1||(id!==null&&!uuid.test(id)))throw new Error('Choose one valid delivery event.');
 return id;
}
async function administrator(){
 const [session,environment]=await Promise.all([authRequest('/api/auth/session'),authRequest(api)]);
 const scope='/v1/workspaces/'+environment?.workspaceId+'/environments/'+environment?.environmentId;
 if(typeof session?.identity!=='string'||!session.identity||session.acr!=='2'||scope!==api||environment?.role!=='Administrator'){
  throw Object.assign(new Error(missingAccess),{status:403});
 }
 return session.identity as string;
}
function subscription(value:any):value is Subscription{
 return uuid.test(value?.id)&&typeof value.ownerId==='string'&&!!value.ownerId&&uuid.test(value.credentialId)&&
  /^[a-z][a-z0-9_-]{0,47}$/.test(value.destinationAlias)&&destinationRevision.test(value.destinationRevision)&&
  Number.isSafeInteger(value.revision)&&value.revision>0&&typeof value.enabled==='boolean'&&typeof value.activatedAt==='string';
}
function event(value:any){
 return uuid.test(value?.id)&&uuid.test(value.runId)&&uuid.test(value.subscriptionId)&&
  Number.isSafeInteger(value.subscriptionRevision)&&value.subscriptionRevision>0&&
  ['Pending','Sending','Acknowledged','Rejected','Exhausted','Blocked'].includes(value.state)&&
  Number.isInteger(value.attempts)&&value.attempts>=0&&value.attempts<=5;
}
function historyOf(data:any):History{
 if(data?.externalDelivery!==false||typeof data.configured!=='boolean'||data.historyLimit!==100||
    !Array.isArray(data.items)||data.items.length>20||!Array.isArray(data.events)||data.events.length>100||
    !Array.isArray(data.attempts)||data.attempts.length>100||!Array.isArray(data.destinations)||
    (!data.configured&&data.destinations.length)||!data.items.every(subscription)||!data.events.every(event)||
    !data.destinations.every((d:any)=>/^[a-z][a-z0-9_-]{0,47}$/.test(d?.alias)&&destinationRevision.test(d.revision)&&typeof d.name==='string')||
    new Set(data.destinations.map((d:any)=>d.alias)).size!==data.destinations.length||
    new Set(data.items.map((s:any)=>s.id)).size!==data.items.length||
    new Set(data.items.map((s:any)=>s.destinationAlias)).size!==data.items.length||
    new Set(data.events.map((v:any)=>v.id)).size!==data.events.length||
    data.attempts.some((a:any)=>!uuid.test(a?.eventId)||!Number.isInteger(a.ordinal)||a.ordinal<1||a.ordinal>5)){
  throw new Error('Delivery history unavailable.');
 }
 return data;
}
function grantsOf(data:any):Grant[]{
 if(!Array.isArray(data?.items))throw new Error('Credential choices unavailable.');
 return data.items.filter((c:any)=>uuid.test(c?.id)&&typeof c.name==='string'&&Number.isSafeInteger(c.generation)&&c.generation>0&&
  !c.revokedAt&&Date.parse(c.expiresAt)>Date.now()&&Array.isArray(c.scopes)&&c.scopes.includes('read')&&
  Array.isArray(c.allowedOperations)&&c.allowedOperations.includes('runs.get'))
  .map(({id,name,expiresAt,generation}:Grant)=>({id,name,expiresAt,generation}));
}
function detailMarkup(id:string,data:any,history:History|null){
 const row=data?.event,payload=row?.observation,original=history?.events.find(v=>v.id===id);
 if(data?.externalDelivery!==false||!event(row)||row.id!==id||
    (original&&(row.runId!==original.runId||row.subscriptionId!==original.subscriptionId||row.subscriptionRevision!==original.subscriptionRevision))||
    !Array.isArray(data.attempts)||data.attempts.length>row.attempts||
    data.attempts.some((a:any,i:number)=>!Number.isInteger(a?.ordinal)||a.ordinal<1||a.ordinal>row.attempts||
     i>0&&a.ordinal<=data.attempts[i-1].ordinal||a.eventId!==undefined&&a.eventId!==id)||
    (payload!==null&&(payload?.revision!=='evlab-result-webhook@1'||payload.type!=='run.result.observed'||payload.eventId!==id||
     payload.runId!==row.runId||payload.source!==api+'/runs/'+row.runId||
     '/v1/workspaces/'+payload.workspaceId+'/environments/'+payload.environmentId!==api||!payload.result))){
  throw new Error('Selected event unavailable.');
 }
 const attempts=data.attempts.map(({ordinal,state,httpStatus,code,startedAt,finishedAt}:any)=>({ordinal,state,httpStatus,code,startedAt,finishedAt}));
 const result=payload?.result;
 const observation=payload?{eventId:id,runId:row.runId,observedAt:payload.observedAt,result:{
  state:result.state,cleanup:result.cleanup,gate:result.gate,evidenceState:result.evidenceState,
  captureIntegrity:result.captureIntegrity,gateBlockers:result.gateBlockers}}:null;
 const retention=payload===null?'<p>Result payload expired. Only the retained event identity and available attempt metadata are shown.</p>':'';
 return `<section class="card" style="margin-top:20px"><h2 style="font-size:18px;overflow-wrap:anywhere">Delivery event ${e(id)}</h2>
 <p>${label(row.state)} · ${row.attempts} ${row.attempts===1?'attempt':'attempts'} · Subscription revision ${row.subscriptionRevision}</p>
 ${retention}<p><a href="${base}/runs/${e(row.runId)}">Inspect original run</a> · <a href="${base}/webhooks">Return to current delivery history</a></p>
 <pre tabindex="0" style="overflow:auto" role="region" aria-label="Delivery observation and attempts">${e(JSON.stringify({observation,attempts},null,2))}</pre></section>`;
}
async function snapshot(id:string|null,expected?:string):Promise<Snapshot>{
 const principal=await administrator();
 if(expected&&principal!==expected)throw Object.assign(new Error(missingAccess),{status:403});
 const [history,credentials,selected]=await Promise.allSettled([
  authRequest(collection).then(historyOf),authRequest(api+'/credentials').then(grantsOf),
  id?authRequest(collection+'/events/'+id):Promise.resolve(null)
 ]);
 if(history.status==='rejected'&&denied(history.reason))throw history.reason;
 const data=history.status==='fulfilled'?history.value:null;
 let detail='';
 if(id){
  try{
   if(selected.status!=='fulfilled')throw new Error();
   detail=detailMarkup(id,selected.value,data);
  }catch{
   detail=`<div class="alert warn" role="status">The selected event could not be verified. Refresh delivery history or <a href="${base}/webhooks">return to current delivery history</a>.</div>`;
  }
 }
 return {principal,history:data,grants:credentials.status==='fulfilled'?credentials.value:null,detail};
}
function grantOptions(grants:Grant[]){
 return '<option value="">Choose a read credential</option>'+grants.map(c=>`<option value="${e(c.id)}" data-generation="${c.generation}">${e(c.name)} · Generation ${c.generation} · Expires ${e(c.expiresAt)}</option>`).join('');
}
function bindingForm(item:Subscription,data:History,grants:Grant[]){
 const approved=data.destinations.find(d=>d.alias===item.destinationAlias);
 if(!approved||!grants.length)return '<p class="hint">Review requires an approved destination and your current read credential.</p>';
 return `<details><summary>Review replacement binding</summary>
 <form class="webhook-binding" data-id="${e(item.id)}" data-destination-revision="${e(approved.revision)}">
 <p>Bind ${e(approved.name)} · ${e(approved.alias)} to your read credential for future results. Old events are not replayed.</p>
 <p style="overflow-wrap:anywhere">Approved revision ${e(approved.revision)}</p>
 <label for="binding-${e(item.id)}">Your current read credential</label>
 <select id="binding-${e(item.id)}" required>${grantOptions(grants)}</select>
 <button type="submit" class="button small">Replace binding and enable</button></form></details>`;
}
function table(title:string,columns:string[],rows:string,empty:string){
 return `<section class="card console-panel" style="margin-top:20px"><div class="panel-heading"><h2 style="font-size:18px">${title}</h2></div>
 ${rows?`<div class="table-scroll" role="region" tabindex="0" aria-label="${title}"><table><caption class="sr-only">${title}</caption>
 <thead><tr>${columns.map(column=>`<th>${column}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`:`<div class="empty-state"><p>${empty}</p></div>`}</section>`;
}
function historyMarkup(view:Snapshot){
 const data=view.history,grants=view.grants||[];
 if(!data)return view.detail+'<p class="alert warn">Subscriptions and delivery history are unavailable. Refresh to retry. Current counts are unknown.</p>';
 const destinations=data.destinations.filter(d=>!data.items.some(s=>s.destinationAlias===d.alias));
 const config=!data.configured?'<div class="alert warn"><h2 style="font-size:18px">Result delivery is not configured</h2><p>The owner must add approved aliases and protected signing keys locally.</p><a href="/docs/webhooks">Read local receiver setup</a></div>':
  !data.destinations.length?'<div class="alert warn">No approved destination exists for this environment.</div>':
  !destinations.length?'<p>Every approved destination has a subscription. Review the current bindings below.</p>':'';
 const credentialMessage=view.grants===null?'<p class="alert warn">Credential choices unavailable. Refresh to retry. Delivery history remains available.</p>':
  !grants.length?`<p>Create your dedicated read grant in <a href="${base}/developer-access">Developer access</a>.</p>`:'';
 const form=`<form class="card form-card" id="webhook-form"><h2 style="font-size:18px">Enable a reviewed destination</h2><div class="grid2">
 <div class="field"><label for="webhook-destination">Approved destination</label><select id="webhook-destination" required><option value="">Choose an approved destination</option>
 ${destinations.map(d=>`<option value="${e(d.alias)}" data-revision="${e(d.revision)}">${e(d.name)} · ${e(d.alias)}</option>`).join('')}</select></div>
 <div class="field"><label for="webhook-credential">Your read credential</label><select id="webhook-credential" required>${grantOptions(grants)}</select></div></div>
 <p id="webhook-approved" style="overflow-wrap:anywhere"></p><p>Send only future resolved result metadata. Protocol payloads, personal details and questions are excluded. Revocation, rotation, destination changes or lost Administrator access prevent later dispatch.</p>
 ${credentialMessage}<button type="submit" class="button primary" ${!destinations.length||!grants.length?'disabled':''}>Enable result notifications</button></form>`;
 const subscriptions=data.items.map(s=>{
  const approved=data.destinations.find(d=>d.alias===s.destinationAlias);
  const canEnable=s.ownerId===view.principal&&approved?.revision===s.destinationRevision&&grants.some(c=>c.id===s.credentialId);
  return `<tr><td>${e(s.destinationAlias)}<small>Subscription revision ${s.revision}</small></td><td>${s.enabled?'Enabled':'Disabled'}</td>
  <td>${e(s.activatedAt)}</td><td>${e(s.lastProblem||'—')}</td><td>
  <button type="button" class="button small webhook-toggle" data-id="${e(s.id)}" ${!s.enabled&&!canEnable?'disabled':''}>${s.enabled?'Disable':'Enable'}</button>
  ${!s.enabled&&!canEnable?'<p class="hint">Review a current binding before enabling.</p>':''}${bindingForm(s,data,grants)}</td></tr>`;
 }).join('');
 const events=data.events.map(v=>`<tr><td><a class="mono" href="${base}/webhooks?event=${e(v.id)}">${e(v.id)}</a><small>${e(v.runId)}</small></td>
 <td>${label(v.state)}</td><td>${v.result?`${e(v.result.state)} · Gate ${e(v.result.gate)}<small>${e(v.observedAt)}</small>`:'Result payload expired; delivery identity retained'}</td>
 <td>${v.attempts} / 5</td><td>${e(v.lastCode||'Pending')}</td></tr>`).join('');
 const attempts=data.attempts.map(a=>`<tr><td><code>${e(a.eventId)}</code></td><td>${e(a.ordinal)}</td><td>${label(a.state)}</td><td>${e(a.httpStatus||'—')}</td><td>${e(a.code||'Pending')}</td><td>${e(a.finishedAt||a.startedAt)}</td></tr>`).join('');
 return config+form+view.detail+
 table('Subscriptions',['Destination','State','Activated','Problem','Action'],subscriptions,'No result subscriptions. Enabling a destination requires explicit review.')+
 table('Recent result events',['Event / run','Delivery','Observed result','Attempts','Reason'],events,'No result events have been queued.')+
 '<p class="hint">Showing up to 100 recent events. Inspect the authorized run for its current evidence gate.</p>'+
 table('Recent attempts',['Event','Attempt','Observation','HTTP','Reason','Time'],attempts,'No delivery attempts recorded.')+
 '<p class="hint">Receiver response bodies and signing keys are never shown. A timeout is uncertain and never an acknowledgement.</p>';
}
export async function webhooksScreen():Promise<string>{
 const id=selectedEvent();
 let view:Snapshot|null=null,message='';
 try{view=await snapshot(id);}
 catch(error){message=denied(error)?missingAccess:'Current access could not be checked. Refresh delivery history to retry.';}
 const initial=view?{principal:view.principal,grants:view.grants,history:view.history&&{
  configured:view.history.configured,
  destinations:view.history.destinations.map(({alias,name,revision})=>({alias,name,revision})),
  items:view.history.items.map(({id,ownerId,credentialId,destinationAlias,destinationRevision,revision,enabled})=>
   ({id,ownerId,credentialId,destinationAlias,destinationRevision,revision,enabled}))
 }}:null;
 return `<div id="webhook-workspace" data-snapshot="${e(JSON.stringify(initial))}">
 <div class="console-page-heading"><div><h1>Result delivery</h1><p>Signed result observations for explicitly approved local receivers. Delivery is separate from execution, cleanup and the evidence gate.</p></div>
 <button type="button" class="button" id="refresh-webhooks">Refresh delivery history</button></div>
 <p class="muted">At least once · Receivers must verify the five-minute signature window and deduplicate event IDs. No external destination is activated.</p>
 <p id="webhook-status" role="status" tabindex="-1">${e(message)}</p>
 <button type="button" class="button" id="webhook-retry" hidden>Resolve original subscription request</button>
 <div id="webhook-history">${view?historyMarkup(view):''}</div></div>`;
}
function reviewedChoice(form:HTMLFormElement,item?:Subscription):Choice{
 const credential=form.querySelector<HTMLSelectElement>(item?'select':'#webhook-credential')!;
 const destination=form.querySelector<HTMLSelectElement>('#webhook-destination');
 return {destinationAlias:item?.destinationAlias||destination!.value,
  destinationRevision:item?form.dataset.destinationRevision!:destination!.selectedOptions[0]?.dataset.revision!,
  credentialId:credential.value,generation:Number(credential.selectedOptions[0]?.dataset.generation)};
}
function matchesChoice(view:Selection,choice:Choice){
 return view.history?.destinations.some(d=>d.alias===choice.destinationAlias&&d.revision===choice.destinationRevision)&&
  view.grants?.some(g=>g.id===choice.credentialId&&g.generation===choice.generation&&Date.parse(g.expiresAt)>Date.now());
}
function matchesBinding(item:Subscription,choice:Choice,principal:string){
 return item.ownerId===principal&&item.destinationAlias===choice.destinationAlias&&
  item.destinationRevision===choice.destinationRevision&&item.credentialId===choice.credentialId;
}
function sameSubscription(left:Subscription,right:Subscription){
 return left.id===right.id&&left.revision===right.revision&&left.enabled===right.enabled&&
  left.ownerId===right.ownerId&&left.destinationAlias===right.destinationAlias&&
  left.destinationRevision===right.destinationRevision&&left.credentialId===right.credentialId;
}
let dispose:(()=>void)|undefined;
export function bindWebhooks(refresh:()=>Promise<void>):void{
 dispose?.();dispose=undefined;
 const root=document.getElementById('webhook-workspace');
 if(!root)return;
 const output=root.querySelector<HTMLElement>('#webhook-history')!,status=root.querySelector<HTMLElement>('#webhook-status')!;
 const retry=root.querySelector<HTMLButtonElement>('#webhook-retry')!,reload=root.querySelector<HTMLButtonElement>('#refresh-webhooks')!;
 const route=location.pathname+location.search,id=selectedEvent();
 let view:Selection|null=JSON.parse(root.dataset.snapshot||'null');
 root.removeAttribute('data-snapshot');
 let principal=view?.principal,original:Original|null=null,blocked=false,busy=false,reading=0;
 let confirmed:Subscription|null=null;
 const events=new AbortController(),on={signal:events.signal};
 const active=()=>root.isConnected&&!events.signal.aborted&&location.pathname+location.search===route;
 const announce=(text:string)=>{status.textContent=text;status.focus();};
 const deny=()=>{
  if(!active())return;
  output.textContent='';original=null;view=null;
  retry.hidden=true;reload.disabled=false;
  announce(missingAccess);
  events.abort();
  reload.addEventListener('click',refresh,{once:true});
 };
 const unlisten=onCurrentAuthUnavailable(deny);
 dispose=()=>{events.abort();unlisten();};
 function lock(){
  output.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select').forEach(control=>control.disabled=true);
  retry.hidden=!original;retry.disabled=busy||blocked;
 }
 async function load(message=''){
  if(!active()||busy)return;
  const own=++reading;
  output.textContent='';view=null;blocked=true;lock();
  announce('Refreshing delivery history…');
  try{
   const next=await snapshot(id,principal);
   if(!active()||own!==reading)return;
   principal=next.principal;view=next;
   output.innerHTML=historyMarkup(next);
   const current=confirmed&&next.history?.items.find(item=>item.id===confirmed!.id);
   const older=confirmed&&(!current||current.revision<confirmed.revision||
    current.revision===confirmed.revision&&!sameSubscription(current,confirmed));
   blocked=!next.history||!!older;
   if(blocked||original)lock();
   if(!blocked)confirmed=null;
   announce((message?message+' ':'')+(older?'The latest subscription could not be verified. Refresh before changing it.':
    !next.history?'History unavailable. Refresh to retry.':
    original?'The original request remains unconfirmed. Resolve it with the same key or review the history.':
    'Current delivery history loaded.'));
  }catch(error){
   if(!active()||own!==reading)return;
   if(denied(error)){deny();return;}
   announce((message?message+' ':'')+'Current delivery history is unavailable. Refresh to retry.');
  }
 }
 reload.addEventListener('click',()=>void load(),on);
 output.addEventListener('change',event=>{
  const select=event.target as HTMLSelectElement;
  if(select.id==='webhook-destination')output.querySelector<HTMLElement>('#webhook-approved')!.textContent=
   select.value?'Approved revision '+select.selectedOptions[0].dataset.revision:'';
 },on);
 async function change(item:Subscription|null,choice:Choice|null,resolve=false){
  if(!active()||busy||blocked||!view?.history||!principal||(!resolve&&original))return;
  busy=true;reload.disabled=true;lock();
  const enabling=choice!==null||!item?.enabled;
  let dispatched=false;
  announce('Checking the current account, destination and subscription…');
  try{
   const latest=await snapshot(null,principal);
   if(!active())return;
   const current=item&&latest.history?.items.find(s=>s.id===item.id);
   if(!latest.history||item&&(!current||!sameSubscription(item,current))||
      choice&&!matchesChoice(latest,choice)||!item&&!resolve&&latest.history.items.some(s=>s.destinationAlias===choice?.destinationAlias)||
      item&&!choice&&enabling&&(item.ownerId!==principal||!latest.grants?.some(g=>g.id===item.credentialId)||
       !latest.history.destinations.some(d=>d.alias===item.destinationAlias&&d.revision===item.destinationRevision))){
    throw new Error('Original binding changed.');
   }
   if(!item&&choice&&!original){
    const {destinationAlias,destinationRevision,credentialId}=choice;
    original={choice,body:JSON.stringify({destinationAlias,destinationRevision,credentialId}),key:crypto.randomUUID()};
   }
   const body=item?JSON.stringify({revision:item.revision,enabled:enabling,...(choice?{
    credentialId:choice.credentialId,destinationRevision:choice.destinationRevision}:{})}):original!.body;
   const headers:Record<string,string>={'Content-Type':'application/json'};
   if(!item)headers['Idempotency-Key']=original!.key;
   dispatched=true;
   const receipt=await authRequest(item?collection+'/'+encodeURIComponent(item.id):collection,{method:item?'PATCH':'POST',headers,body});
   if(!active())return;
   if(!subscription(receipt)||receipt.enabled!==enabling||receipt.revision!==(item?item.revision+1:1)||
      item&&(receipt.id!==item.id||receipt.destinationAlias!==item.destinationAlias)||
      (choice?!matchesBinding(receipt,choice,principal):!item||receipt.ownerId!==item.ownerId||
        receipt.credentialId!==item.credentialId||receipt.destinationRevision!==item.destinationRevision)){
    throw new Error('Unconfirmed subscription.');
   }
   confirmed=receipt;original=null;
   busy=false;reload.disabled=false;
   await load('Subscription revision '+receipt.revision+' recorded. This is separate from delivery.');
  }catch(error:any){
   if(!active())return;
   if(denied(error)&&(!dispatched||error?.code==='WEBHOOK_ADMIN_REQUIRED'||error?.status===401)){deny();return;}
   const rejected=dispatched&&[400,401,403,404,409,415,422].includes(error?.status);
   if(rejected&&!resolve)original=null;
   blocked=!dispatched||!!item||rejected;
   announce(!dispatched?'Current access or the original binding could not be verified. Refresh before submitting.':
    rejected?'The request was rejected. Refresh the current subscription and review access before another change.':
    item?'Subscription change unconfirmed. Refresh history before any further change. No update is repeated automatically.':
    'Subscription outcome unconfirmed. Keep this tab open to resolve the original request with the same key.');
  }finally{
   if(active()){busy=false;reload.disabled=false;if(original||blocked)lock();}
  }
 }
 retry.addEventListener('click',()=>{if(original)void change(null,original.choice,true);},on);
 output.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target as HTMLFormElement;
  if(!active()||busy||blocked||original||!form.reportValidity())return;
  const item=view?.history?.items.find(s=>s.id===form.dataset.id);
  if(form.id!=='webhook-form'&&!item)return;
  const choice=reviewedChoice(form,item);
  if(view&&matchesChoice(view,choice))void change(item||null,choice);
  else announce('Review the current approved destination and unexpired read credential before submitting.');
 },on);
 output.addEventListener('click',event=>{
  const button=(event.target as Element).closest<HTMLButtonElement>('.webhook-toggle');
  if(!button||button.disabled)return;
  const item=view?.history?.items.find(s=>s.id===button.dataset.id);
  if(item)void change(item,null);
 },on);
}
