import {api,base} from './context.js';
import {onCurrentAuthUnavailable} from './auth.js';
import {escapeHtml as escape} from '../website/src/bridge.js';

type Request=(path:string,options?:RequestInit)=>Promise<any>;
type Choice={id:string;name:string;revision?:number;revisionId?:string};
type Original=Readonly<{body:string;key:string;count:number}>;
type ObservedItem={ordinal:number;identity:string;state:string;stationId:string|null;errorCode:string|null};
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.exec(value)?.[0]===value;
function failedReview(job:any):string{
 const {plan,items}=job;
 if(!plan || !validId(plan.siteId) || !validId(plan.modelRevisionId) || !validId(plan.targetRevisionId)
  || !Number.isSafeInteger(plan.siteRevision) || plan.siteRevision<1
  || !Number.isInteger(plan.count) || plan.count<1 || plan.count>10 || items.length!==plan.count
  || typeof plan.prefix!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,60}$/.test(plan.prefix))
  throw Error('DEPLOYMENT_REVIEW_UNAVAILABLE');
 const createdIds=new Set<string>();
 const failed:string[]=[];
 let authorityExpired=false;
 let revisionConflict=false;
 for(const [index,item] of items.entries()){
  const ordinal=index+1;
  if(item?.ordinal!==ordinal || item.identity!==plan.prefix+'-'+String(ordinal).padStart(2,'0'))
   throw Error('DEPLOYMENT_REVIEW_UNAVAILABLE');
  if(item.state==='Created' && validId(item.stationId) && item.errorCode===null && !createdIds.has(item.stationId)){
   createdIds.add(item.stationId);
  }else if(item.state==='Failed' && item.stationId===null && validId(item.errorCode)){
   failed.push(item.identity);
   if(item.errorCode==='DISPATCH_REVOKED')authorityExpired=true;
   if(item.errorCode==='STATE_CONFLICT')revisionConflict=true;
  }else throw Error('DEPLOYMENT_REVIEW_UNAVAILABLE');
 }
 if(!failed.length)throw Error('DEPLOYMENT_REVIEW_UNAVAILABLE');
 const recovery=authorityExpired
  ?'The worker lost the original session authority. Signing in again cannot restore that authority. Review the failed identities and existing stations before preparing a separate deployment.'
  :revisionConflict
   ?'The saved configuration may have changed. Compare the site, model and target revisions with the current choices before retrying.'
   :'The original human session, saved revisions and available identities must still qualify.';
 return `<section aria-labelledby="deployment-retry-title"><h3 id="deployment-retry-title">Review failed items</h3>
  <p id="deployment-retry-summary">Revision ${job.revision} · ${failed.length} failed · ${createdIds.size} created.
  Retry queues only ${failed.map(escape).join(', ')}. Created configurations stay in place.
  ${recovery}</p>
  <p class="hint">Site ${escape(plan.siteId)} · revision ${plan.siteRevision} · Model ${escape(plan.modelRevisionId)} · Target ${escape(plan.targetRevisionId)}</p></section>`;
}
export const deploymentPanel=()=>`
 <details class="card" id="deployment-panel">
  <summary>Deploy virtual stations</summary>
  <p>Preview up to 10 station configurations. A separate run connects each station.</p>
  <p id="deployment-inventory-status" role="status" tabindex="-1">Open this panel to load current scoped choices.</p>
  <button type="button" id="deployment-inventory-retry">Refresh deployment choices</button>
  <form id="deployment-form" aria-describedby="deployment-recovery">
   <fieldset id="deployment-fields" style="border:0;padding:0;margin:0"><legend class="sr-only">Virtual station deployment plan</legend>
   <label>Site<select name="site" required></select></label>
   <label>Model revision<select name="model" required></select></label>
   <label>Internal target<select name="target" required></select></label>
   <label>Identity prefix<input name="prefix" maxlength="61" pattern="[A-Za-z0-9][A-Za-z0-9_.\\-]*" required></label>
   <label>Stations<input name="count" type="number" min="1" max="10" step="1" value="1" required></label>
   <button type="submit" id="deployment-preview">Preview identities</button></fieldset>
   <button type="button" disabled id="deployment-start">Create stations</button>
  </form>
  <p class="hint" id="deployment-recovery">An uncertain submission keeps its exact preview body and request key in this tab. Keep the tab open and resolve that original request explicitly; no write is automatically retried.</p>
  <p id="deployment-status" role="status" tabindex="-1"></p>
  <p id="deployment-created" role="status" tabindex="-1"></p>
  <p id="deployment-retry-receipt" role="status"></p>
  <button type="button" id="deployment-read" disabled>Refresh current deployment</button>
  <div id="deployment-result"></div>
  <form id="deployment-open">
   <label>Deployment ID<input name="id" maxlength="128" required></label>
   <button type="submit">Open deployment</button>
  </form>
 </details>`;
let disposeDeployment:(()=>void)|undefined;
export function bindDeployment(request:Request):void{
 disposeDeployment?.();disposeDeployment=undefined;
 const found=document.querySelector<HTMLDetailsElement>('#deployment-panel');if(!found)return;const panel:HTMLDetailsElement=found;
 const find=<T extends HTMLElement=HTMLElement>(id:string)=>panel.querySelector<T>('#'+id)!;
 const form=find<HTMLFormElement>('deployment-form'),lookup=find<HTMLFormElement>('deployment-open'),start=find<HTMLButtonElement>('deployment-start'),status=find('deployment-status'),result=find('deployment-result'),inventoryStatus=find('deployment-inventory-status'),created=find('deployment-created'),retryReceipt=find('deployment-retry-receipt'),read=find<HTMLButtonElement>('deployment-read');
 const route=location.pathname,collection=api+'/fleet/deployments',receiptFloors=new Map<string,number>();
 let disposed=false,draftVersion=0,inventoryVersion=0,readVersion=0,timer:ReturnType<typeof setTimeout>|undefined,loaded=false,inventoryBusy=false,previewBusy=false,createBusy=false,actionBusy=false,readBusy=false,prepared:Original|null=null,pending:Original|null=null,activeId='',job:any=null,fresh=false;
 const denied=(error:unknown)=>[401,403,404].includes((error as {status:number})?.status);
 const clearProtected=()=>{job=null;result.replaceChildren();retryReceipt.textContent='';created.textContent='';};
 const live=()=>!disposed&&panel.isConnected&&location.pathname===route;
 const stopTimer=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;};
 const say=(text:string,focus=true)=>{if(!live())return;status.textContent=text;if(focus)status.focus();};
 const explain=(error:unknown)=>{const value=(error as {status?:number})?.status;return value===401||value===403||value===404?'Current scoped deployment access is unavailable. Restore legitimate access and read the same ID; do not recreate the job or substitute credentials to bypass a denial.':value===409?'The saved revision or original human-session authority changed. Read the same deployment again. Resume/retry may require its original legitimate session; Stop/review remaining items only when currently authorized.':'The local service could not confirm this operation. Check that the backend is running, then retry the appropriate read or original request explicitly.';};
 const sync=()=>{if(!live())return;find<HTMLFieldSetElement>('deployment-fields').disabled=createBusy||actionBusy||!!pending;find<HTMLButtonElement>('deployment-preview').disabled=!loaded||inventoryBusy||previewBusy||createBusy||actionBusy||!!pending;start.disabled=createBusy||actionBusy||(!pending&&!prepared);start.textContent=pending?'Resolve original deployment request':'Create stations';form.setAttribute('aria-busy',String(createBusy||previewBusy));lookup.querySelector<HTMLInputElement>('input')!.disabled=createBusy||actionBusy;lookup.querySelector<HTMLButtonElement>('button')!.disabled=createBusy||actionBusy;read.disabled=!activeId||createBusy||actionBusy||readBusy;result.querySelectorAll<HTMLButtonElement>('[data-deployment-action]').forEach(button=>button.disabled=!fresh||actionBusy||readBusy||createBusy);};
 const invalidateView=()=>{stopTimer();readVersion++;readBusy=false;fresh=false;sync();};
 const invalidatePreview=()=>{if(pending||createBusy)return;draftVersion++;previewBusy=false;prepared=null;invalidateView();result.replaceChildren();sync();};
 const serialized=(suffix:string,body:string,key?:string)=>request(collection+suffix,{method:'POST',headers:{'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},body});
 const control=(name:string)=>form.elements.namedItem(name)as HTMLInputElement|HTMLSelectElement;
 const fill=(name:string,options:Choice[])=>{
  const select=control(name)as HTMLSelectElement,original=select.value;select.replaceChildren(new Option('Select explicitly',''));
  if(original&&!options.some(choice=>(choice.revisionId||choice.id)===original))select.add(new Option('Selected original unavailable · '+original,original));
  for(const choice of options){const value=choice.revisionId||choice.id,option=new Option(choice.name+' · '+value,value);option.dataset.revision=String(choice.revision||'');select.add(option);}select.value=original;
 };
 async function loadInventory(){
  if(!live())return;const own=++inventoryVersion;inventoryBusy=true;loaded=false;find('deployment-inventory-retry').setAttribute('aria-busy','true');inventoryStatus.textContent='Loading current scoped sites, models and targets. Draft values and original selections are retained.';
  // Choice refresh invalidates an advisory preview, but an inspected job has
  // its own revision and authority checks. Keep the failed identities visible.
  if(!pending && (prepared || previewBusy || !job || activeId!==job.id))invalidatePreview();
  sync();
  try{const[sites,models,targets]=await Promise.all(['sites','models','targets'].map(path=>request(api+'/'+path)));if(!live()||own!==inventoryVersion)return;if(![sites,models,targets].every(v=>Array.isArray(v?.items)))throw Error('INVENTORY_UNAVAILABLE');fill('site',sites.items.filter((site:any)=>site.archivedAt===null));fill('model',models.items.filter((model:any)=>model.runtimeCompatible===true));fill('target',targets.items);loaded=true;inventoryStatus.textContent='Current returned choices loaded. Select exact revisions and preview before creation. A refreshed choice is not dispatch authority.';inventoryStatus.removeAttribute('data-stale');}
  catch(error){if(!live()||own!==inventoryVersion)return;inventoryStatus.textContent=explain(error)+' Choices/counts are unavailable or stale; no replacement was selected.';inventoryStatus.setAttribute('data-stale','true');inventoryStatus.focus();}
  finally{if(live()&&own===inventoryVersion){inventoryBusy=false;find('deployment-inventory-retry').setAttribute('aria-busy','false');sync();}}
 }
 function observe(jobValue:any,id:string,own:number){
  if(!live()||own!==readVersion||activeId!==id)return;
  if(jobValue?.id!==id||!Number.isSafeInteger(jobValue.revision)||jobValue.revision<Math.max(1,receiptFloors.get(id)||0)||!['Queued','Running','Paused','Stopped','Complete','Partial'].includes(jobValue.state)||!Array.isArray(jobValue.items))throw Error('DEPLOYMENT_OBSERVATION_UNAVAILABLE');
  const review=jobValue.state==='Partial'?failedReview(jobValue):'';
  receiptFloors.set(id,jobValue.revision);
  const replaceFocused=result.contains(document.activeElement);
  job=jobValue;fresh=true;result.removeAttribute('data-stale');status.textContent='Deployment '+id+' · '+job.state+' · current observation; station configuration is separate from a live connection.';
  result.innerHTML=review+'<ul>'+job.items.map((item:ObservedItem)=>'<li>'+escape(item.identity)+' · '+escape(item.state)+(item.errorCode?' · '+escape(item.errorCode):'')+(item.stationId?' · <a href="'+base+'/stations/'+encodeURIComponent(item.stationId)+'">Open station</a>':'')+'</li>').join('')+'</ul>';
  if(replaceFocused)status.focus();
  const actions:Record<string,string[]>={Queued:['pause','stop'],Running:['pause','stop'],Paused:['resume','stop'],Partial:['retry']};
  for(const action of actions[job.state]||[]){
   const original=job,button=document.createElement('button');button.type='button';button.dataset.deploymentAction=action;button.textContent=action==='retry'?'Retry failed items':action[0].toUpperCase()+action.slice(1);
   if(action==='retry')button.setAttribute('aria-describedby','deployment-retry-summary');
   button.onclick=()=>{if(!live()||!button.isConnected||!panel.open||!fresh||readBusy||actionBusy||createBusy||job!==original||activeId!==id)return;if(document.activeElement===button)status.focus();invalidateView();actionBusy=true;if(action==='retry')retryReceipt.textContent='';sync();say('Requesting '+action+' against the observed original revision…',false);
    void(async()=>{try{const receipt=await serialized('/'+encodeURIComponent(id)+'/'+action,JSON.stringify({revision:original.revision}));if(!live()||activeId!==id)return;if(receipt?.id!==id||receipt.revision!==original.revision+1||receipt.state!==(action==='pause'?'Paused':action==='stop'?'Stopped':'Queued'))throw Error('DEPLOYMENT_ACTION_UNCONFIRMED');receiptFloors.set(id,Math.max(receiptFloors.get(id)||0,receipt.revision));
     if(action==='retry')retryReceipt.textContent='Retry receipt confirmed · Deployment '+id+' · Revision '+receipt.revision+'. The failed items were queued. Refresh this deployment for current progress.';
     say('State-change receipt confirmed. Reading current item state…',false);await render(id,true);}
    catch(error){if(!live()||activeId!==id)return;fresh=false;result.setAttribute('data-stale','true');
     if(denied(error))clearProtected();
     const guidance=action==='retry' && (error as {status?:number})?.status===409
      ?'Retry requires the original legitimate session, current membership and unchanged saved revisions. Check the failed identities for conflicts. If the original authority expired, review the existing stations and preview only the missing identities in a separate deployment.':explain(error);
     say(guidance+' No successful current state is assumed. Refresh this deployment before any further action; the old revision is not retried.');}
    finally{if(live()){actionBusy=false;sync();armPoll();}}})();
   };result.append(button);
  }
 }
 async function render(id:string,explicit=false){
  if(!live()||!panel.open)return;
  const trigger=document.activeElement;
  const shouldFocus=()=>explicit && panel.open && (document.activeElement===trigger || document.activeElement===document.body);
  stopTimer();const own=++readVersion;readBusy=true;fresh=false;sync();result.setAttribute('data-stale','true');say('Reading deployment '+id+'. Prior item state remains stale.',false);
  try{const value=await request(collection+'/'+encodeURIComponent(id));if(!live()||own!==readVersion||activeId!==id)return;observe(value,id,own);if(shouldFocus())status.focus();}
  catch(error){if(!live()||own!==readVersion||activeId!==id)return;fresh=false;result.setAttribute('data-stale','true');if(denied(error))clearProtected();
   const unavailable=error instanceof Error && ['DEPLOYMENT_OBSERVATION_UNAVAILABLE','DEPLOYMENT_REVIEW_UNAVAILABLE'].includes(error.message);
   const guidance=unavailable?'The returned deployment is incomplete, inconsistent or older than the last observed revision. Actions remain disabled.':explain(error);
   say(guidance+' Deployment ID '+id+' is retained. Use Refresh current deployment or Open deployment; no creation is repeated.',shouldFocus());}
  finally{if(live()&&own===readVersion){readBusy=false;sync();armPoll();}}
 }
 function armPoll(){stopTimer();if(live()&&fresh&&panel.open&&activeId&&!readBusy&&!actionBusy&&!createBusy&&['Queued','Running'].includes(job?.state)){const version=readVersion,id=activeId;timer=setTimeout(()=>{timer=undefined;if(live()&&panel.open&&version===readVersion&&activeId===id)void render(id);},1000);}}
 const open=(id:string)=>{if(!live()||createBusy||actionBusy)return;if(!validId(id)){say('Enter the original scoped deployment ID. No request was sent.');return;}invalidateView();if(id!==activeId){job=null;retryReceipt.textContent='';result.replaceChildren();}activeId=id;(lookup.elements.namedItem('id')as HTMLInputElement).value=id;prepared=null;draftVersion++;sync();void render(id,true);};
 panel.ontoggle=()=>{if(!live())return;if(!panel.open){invalidateView();return;}if(!loaded)void loadInventory();if(activeId&&!actionBusy)void render(activeId);};
 find('deployment-inventory-retry').onclick=()=>{void loadInventory();};
 read.onclick=()=>{if(live()&&activeId&&!createBusy&&!actionBusy&&!readBusy)void render(activeId,true);};
 form.oninput=()=>{if(pending||createBusy||actionBusy)return;invalidatePreview();say('Draft changed. Preview again before any new creation. Any known deployment ID remains in Open deployment.',false);};
 form.onsubmit=async event=>{
  event.preventDefault();if(!live()||pending||createBusy||actionBusy||!loaded||previewBusy||!form.reportValidity())return;invalidatePreview();const own=draftVersion;previewBusy=true;sync();
  const site=control('site')as HTMLSelectElement,plan={prefix:control('prefix').value,count:Number(control('count').value),siteId:site.value,siteRevision:Number([...site.options].find(option=>option.value===site.value)?.dataset.revision),modelRevisionId:control('model').value,targetRevisionId:control('target').value};
  if(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,60}$/.exec(plan.prefix)?.[0]!==plan.prefix||!Number.isInteger(plan.count)||plan.count<1||plan.count>10||!Number.isSafeInteger(plan.siteRevision)||plan.siteRevision<1){previewBusy=false;sync();say('Choose the exact active site/revision, model, target, bounded prefix and integer station count 1–10. No preview was sent.');return;}
  try{const value=await serialized('/preview',JSON.stringify(plan));if(!live()||own!==draftVersion)return;if(!Array.isArray(value?.items)||typeof value.fingerprint!=='string'||!value.plan||Object.keys(value.plan).length!==6||Object.entries(plan).some(([key,original])=>value.plan[key]!==original))throw Error('PREVIEW_UNAVAILABLE');prepared=value.ready===true?Object.freeze({body:JSON.stringify({plan:value.plan,fingerprint:value.fingerprint}),key:crypto.randomUUID(),count:plan.count}):null;result.innerHTML='<ul>'+value.items.map((item:any)=>'<li>'+escape(item.identity)+(item.available?' · Available':' · Already used or reserved')+'</li>').join('')+'</ul>';say(value.onlineSlotsAvailable+' online slots currently available. This advisory preview creates no stations or connections.',false);}
  catch(error){if(live()&&own===draftVersion)say(explain(error)+' The draft is retained. Retry Preview identities explicitly.');}
  finally{if(live()&&own===draftVersion){previewBusy=false;sync();}}
 };
 lookup.onsubmit=event=>{event.preventDefault();open((lookup.elements.namedItem('id')as HTMLInputElement).value);};
 start.onclick=async()=>{
  if(!live()||createBusy||actionBusy||(!pending&&!prepared))return;const resolving=!!pending;pending??=prepared;const original=pending!;createBusy=true;invalidateView();sync();say(resolving?'Resolving the exact original deployment body and key…':'Submitting the reviewed deployment once…',false);
  try{const receipt=await serialized('',original.body,original.key);if(!live())return;if(!validId(receipt?.id)||receipt.state!=='Queued'||receipt.revision!==1||receipt.count!==original.count)throw Error('DEPLOYMENT_RECEIPT_UNCONFIRMED');receiptFloors.set(receipt.id,Math.max(receiptFloors.get(receipt.id)||0,receipt.revision));pending=null;prepared=null;activeId=receipt.id;retryReceipt.textContent='';(lookup.elements.namedItem('id')as HTMLInputElement).value=receipt.id;created.textContent='Creation receipt confirmed · Deployment '+receipt.id+'. Retain this ID; it is not a completed item or connection result.';createBusy=false;sync();await render(receipt.id,true);}
  catch(error){if(!live())return;const rejected=!resolving&&[400,401,403,404,422].includes((error as {status:number})?.status);if(rejected){pending=null;prepared=null;}say(explain(error)+(rejected?' Creation was rejected. Your draft remains; refresh choices and preview again before a separate submission.':' Submission remains unconfirmed. Keep this tab open; resolve only the original body/key, or open a known original ID. Do not replace it with a new preview.'));}
  finally{if(live()){createBusy=false;sync();}}
 };
 const stop=()=>{disposed=true;stopTimer();readVersion++;inventoryVersion++;draftVersion++;};
 const unlisten=onCurrentAuthUnavailable(()=>{if(live()){clearProtected();status.textContent='Current access changed. Do not adopt another session to bypass an original-authority denial; restore legitimate access and inspect the retained original ID.';panel.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(control=>control.disabled=true);}stop();});
 disposeDeployment=()=>{stop();unlisten();};sync();
}
