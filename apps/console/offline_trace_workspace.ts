/** Scoped saved-trace workspace. Raw NDJSON stays in the child local reviewer. */
import {mountOfflineTrace,type OfflineTraceView} from './offline_trace.js';
import {traceImportClient,type TraceWorkspaceContext,type TraceWorkspaceRequest} from './offline_trace_client.js';
import {traceDisplayBudget,type TraceDisplayBudget,type TraceDisplayClock} from './offline_trace_expiry.js';
import {mountTracePayloadCreate} from './trace_payload_create.js';
import {mountTracePayloadDetails} from './trace_payload_details.js';
import {decodeTraceEnvelopes} from '../../packages/contracts/imported_trace.js';
import {compareTraceReplays,canonicalTraceReplayComparison,decodeTraceReplayComparison,TRACE_COMPARISON_MAX_BYTES,type TraceReplayComparison} from '../../packages/contracts/trace_replay_comparison.js';
import type {TraceImportRecord} from '../../packages/contracts/trace_import_records.js';
export type TraceWorkspaceView=Readonly<{dispose():void;refresh():Promise<void>}>;
const owners=new WeakMap<HTMLElement,()=>void>();
export function mountTraceWorkspace(host:HTMLElement,context:TraceWorkspaceContext,request:TraceWorkspaceRequest,assertCurrent:()=>void,features?:Readonly<{localPayloadValidation:boolean;destination:string}>):TraceWorkspaceView{
 owners.get(host)?.();const c=Object.freeze({...context}),doc=host.ownerDocument,events=new AbortController();let disposed=false,epoch=0,controller:AbortController|null=null,selected:TraceImportRecord|null=null,viewer:OfflineTraceView;let pending:{bundle:string;key:string}|null=null;let expiryTimer:ReturnType<typeof setTimeout>|undefined,selectedBudget:TraceDisplayBudget|null=null;const observed=new Map<string,TraceDisplayBudget>();const clock=():TraceDisplayClock=>({wall:Date.now(),monotonic:performance.now()});
 const n=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 const introduction=n('p',features?.localPayloadValidation?'Envelope review runs in this browser and saves sanitized relationships. Optional local server validation can also save selected sanitized fields and schema checks after your consent. Imports begin in quarantine; review acknowledges limits and does not prove source identity, device effects or test acceptance.':'Only sanitized envelope relationships are saved. Quarantined imports require explicit Operator review. Reviewed does not mean protocol validity, source authenticity, device effect or test acceptance.'),status=n('p','Loading saved imports…'),refreshButton=n('button','Refresh saved imports'),upload=n('button','Save sanitized review'),retry=n('button','Retry same sanitized upload'),saved=n('section'),details=n('section'),local=n('section'),actions=n('div');
 status.setAttribute('role','status');status.setAttribute('tabindex','-1');saved.setAttribute('aria-label','Saved trace imports');details.setAttribute('aria-label','Selected saved trace');local.setAttribute('class','offline-local-review');actions.setAttribute('class','actions');for(const b of [refreshButton,upload,retry]){b.type='button';b.className='button';}upload.hidden=c.role==='Viewer';retry.hidden=true;actions.append(refreshButton,upload,retry);host.setAttribute('data-trace-workspace','');host.replaceChildren(introduction,status,actions,saved,details,local);
 const active=()=>!disposed&&owners.get(host)===dispose&&host.isConnected;
 function guard(){if(!active()||doc.hidden===true||assertCurrent()!==undefined||!active())throw Error('Trace workspace unavailable.');}
 const client=traceImportClient(c,request,guard);
 let payloadCreate:ReturnType<typeof mountTracePayloadCreate>|undefined,payloadDetails:ReturnType<typeof mountTracePayloadDetails>|undefined,selectedBundle:string|null=null;
 let invalidateComparison=()=>{};
 function clearContent(){invalidateComparison();invalidateComparison=()=>{};if(expiryTimer!==undefined){clearTimeout(expiryTimer);expiryTimer=undefined;}payloadDetails?.dispose();payloadDetails=undefined;selectedBundle=null;selectedBudget=null;selected=null;details.replaceChildren();viewer?.clear();}
 function currentPayload(){try{guard();}catch(error){clearContent();payloadCreate?.invalidate();throw error;}}
 const payloadRequest:TraceWorkspaceRequest=async(path,options)=>{currentPayload();try{return await request(path,options);}catch(error){
  if(active()){clearContent();let denied=false;try{const d=Object.getOwnPropertyDescriptor(error,'status');denied=!!d&&'value'in d&&[401,403].includes(d.value);}catch{}
   if(denied){saved.replaceChildren();payloadCreate?.invalidate();}
   status.textContent='The current trace request was unavailable. Saved content cleared; refresh current access before explicitly trying again.';status.focus();
  }throw error;
 }};
 function attachComparison(record:TraceImportRecord,bundle:string){
  const captured=epoch,signal=controller!.signal;
  const box=n('section'),heading=n('h4','Offline replay comparison'),description=n('p','Run two complete local replays in recorded order. Only final envelope states are compared. To check a comparison file, reopen the same reviewed trace and choose its manifest.');
  const compare=n('button','Compare two replays'),download=n('button','Download replay comparison'),file=n('input'),label=n('label','Verify a saved comparison manifest'),result=n('p');
  box.setAttribute('aria-label','Offline replay comparison');result.setAttribute('role','status');
  for(const button of [compare,download]){button.type='button';button.className='button';}
  download.hidden=!c.canExport;file.type='file';file.accept='.json,application/json';label.append(file);
  box.append(heading,description,compare,download,label,result);details.append(box);
  let revision=0,busy=false,comparison:TraceReplayComparison|null=null;
  const live=()=>active()&&epoch===captured&&selected===record&&details.contains(box)&&!signal.aborted;
  const sync=()=>{compare.disabled=file.disabled=busy;download.disabled=busy||!comparison?.replay.equal||!c.canExport;};
  function clear(){
   revision++;busy=false;comparison=null;file.value='';result.textContent='';sync();
  }
  invalidateComparison=clear;sync();
  function current(check:number){
   if(!live()||revision!==check)throw Error('Replay comparison unavailable.');
   guard();
   if(!selectedBudget||selectedBudget.remaining(clock())<=0){clearExpired();throw Error('Trace expired.');}
   if(viewer.sanitizedText()!==bundle||!live()||revision!==check)throw Error('Trace changed.');
  }
  function show(value:TraceReplayComparison,verified:boolean){
   const {first,equal}=value.replay;
   comparison=value;
   const count=(value:number,label:string)=>value+' '+label+(value===1?'':'s');
   result.textContent=(verified?'Manifest verified. ':'')+(equal?'Both final states match. ':'Final states differ. ')+
    `${count(first.consumed,'event')} · ${first.completed} completed · ${count(first.failed,'error')} · ${first.pending.length} pending · ${count(first.orphans,'orphan')} · ${count(first.duplicates,'duplicate')}. No device effect or test verdict evaluated.`;
  }
  async function run(mode:'compare'|'verify'|'download',input?:File){
   if(!live()||busy||(mode==='download'&&(!comparison?.replay.equal||!c.canExport)))return;
   const check=++revision;
   if(mode!=='download')comparison=null;
   busy=true;sync();result.textContent=mode==='download'?'Checking current export access…':'Comparing two complete replays locally…';
   try{
    current(check);
    if(mode==='download'){
     const original=comparison!;
     const exported=await client.export(record,signal);
     current(check);
     if(exported!==bundle||original.source.sha256!==record.digest)throw Error('Changed export.');
     const url=URL.createObjectURL(new Blob([canonicalTraceReplayComparison(original)],{type:'application/json'}));
     try{
      const link=n('a');link.href=url;link.download='trace-replay-comparison.json';current(check);link.click();
     }finally{URL.revokeObjectURL(url);}
     current(check);
    show(original,false);
    result.textContent+=' Comparison download prepared.';
    return;
    }
    const trace=decodeTraceEnvelopes(bundle);
    let value:TraceReplayComparison;
    if(mode==='verify'){
     if(!input||input.size<1||input.size>TRACE_COMPARISON_MAX_BYTES)throw Error('Invalid file.');
     const bytes=await input.arrayBuffer();current(check);
     if(bytes.byteLength!==input.size)throw Error('Invalid file.');
     value=await decodeTraceReplayComparison(new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes),trace);
    }else value=await compareTraceReplays(trace);
    current(check);
    if(value.source.sha256!==record.digest||value.source.byteLength!==record.byteLength){clearContent();status.textContent='The saved trace digest does not match. Refresh and reopen the import.';return;}
    show(value,mode==='verify');
   }catch(error){
    if(!live()||revision!==check)return;
    try{guard();}catch{clearContent();saved.replaceChildren();status.textContent='Current access unavailable. Trace content cleared.';return;}
    if(mode==='download'){failure(error,captured);return;}
    comparison=null;result.textContent=mode==='verify'?'The file does not match this trace and replay version. Choose the original comparison manifest.':'Comparison unavailable. Reopen the reviewed trace and try again.';
   }finally{if(live()&&revision===check){busy=false;sync();}}
  }
  compare.addEventListener('click',()=>void run('compare'),{signal:events.signal});
  download.addEventListener('click',()=>void run('download'),{signal:events.signal});
  file.addEventListener('change',()=>{const choice=file.files?.[0];file.value='';if(choice)void run('verify',choice);},{signal:events.signal});
 }
 function attachPayloadDetails(record:TraceImportRecord){
  if(!features?.localPayloadValidation||!selectedBundle)return;
  const captured=epoch,bundle=selectedBundle,button=n('button','Inspect safe fields and schema checks'),panel=n('section');button.type='button';button.className='button';details.append(button,panel);
  button.addEventListener('click',()=>{if(!active()||captured!==epoch)return;try{
   currentPayload();if(!selectedBudget||selectedBudget.remaining(clock())<=0){clearExpired();return;}
   payloadDetails?.dispose();payloadDetails=mountTracePayloadDetails(panel,c,{record,envelope:decodeTraceEnvelopes(bundle)},payloadRequest,{
    assertCurrent(){currentPayload();if(captured!==epoch||selected?.id!==record.id||!selectedBudget||selectedBudget.remaining(clock())<=0)throw Error('Trace display unavailable.');},
    async onReviewed(updated){await openSaved(updated);if(active()&&selected?.id===updated.id)status.textContent='Both review layers recorded. Inspect the current fields to export them.';},
    download(json,filename){currentPayload();if(captured!==epoch||selected?.id!==record.id||!selectedBudget||selectedBudget.remaining(clock())<=0||filename!=='safe-trace-fields-'+record.id+'.json')throw Error('Trace export unavailable.');const url=URL.createObjectURL(new Blob([json],{type:'application/json'})),link=n('a');link.href=url;link.download=filename;try{link.click();}finally{URL.revokeObjectURL(url);}}
   });void payloadDetails.load();
  }catch{clearContent();status.textContent='Safe fields are unavailable. Refresh the import and current access.';}},{signal:events.signal});
 }
 function remember(record:TraceImportRecord,start=clock()){let budget=observed.get(record.id);const fresh=traceDisplayBudget(record.expiresAt,start);if(!budget||fresh.expiresAt<budget.expiresAt){budget=fresh;observed.set(record.id,budget);}return budget;}
 function clearExpired(){if(!selected||!selectedBudget)return;const record=selected;if(selectedBudget.remaining(clock())>0)return;clearContent();appendMetadata(record);details.append(n('p','Display budget exhausted. Lifecycle metadata above is from the last retrieval; current source availability requires a fresh request.'));if(c.role!=='Viewer')detailButtons(record);status.textContent='Saved trace display expired. Content cleared. Reopen only after fresh server access.';}
 function scheduleExpiry(){if(expiryTimer!==undefined)clearTimeout(expiryTimer);if(!selectedBudget||!selected||selected.evidenceState!=='Available')return;const remaining=selectedBudget.remaining(clock());if(remaining<=0){clearExpired();return;}expiryTimer=setTimeout(()=>{expiryTimer=undefined;if(!active())return;try{guard();clearExpired();if(selected)scheduleExpiry();}catch{clearContent();pending=null;retry.hidden=true;status.textContent='Current access unavailable. Trace content cleared.';}},Math.min(remaining,30000));}
 function begin(){try{guard();}catch{clearContent();pending=null;retry.hidden=true;saved.replaceChildren();status.textContent='Current workspace access is unavailable. Trace content cleared.';return null;}controller?.abort();controller=new AbortController();epoch++;clearContent();refreshButton.disabled=true;upload.disabled=true;retry.disabled=true;host.setAttribute('aria-busy','true');return{generation:epoch,signal:controller.signal,started:clock()};}
 function finish(generation:number){if(!active()||generation!==epoch)return;refreshButton.disabled=false;upload.disabled=!!pending;retry.disabled=false;host.setAttribute('aria-busy','false');}
 function failure(error:unknown,generation:number){
  if(!active()||generation!==epoch)return;
  clearContent();
  saved.replaceChildren();
  const e=error as {status?:number;code?:string};
  let denied=e?.status===401||e?.status===403;
  try{guard();}catch{denied=true;}
  if(denied){
   pending=null;
   retry.hidden=true;
   payloadCreate?.invalidate();
   status.textContent='Current access is unavailable. Trace content cleared. Refresh this workspace after signing in.';
  }else if(e?.status===409){
   status.textContent='The import changed. Refresh the saved list and inspect its current revision before trying again.';
  }else if(e?.code==='TRACE_DISPLAY_EXPIRED'){
   status.textContent='Saved trace display expired. Content cleared. Reopen with fresh server access.';
  }else if(e?.status===410){
   status.textContent='This import has expired or was deleted. Trace content cleared.';
  }else{
   status.textContent='Saved trace request unavailable or rejected. Content cleared. Retry explicitly; no operation was replayed automatically.';
  }
  status.focus();
 }
 function appendMetadata(record:TraceImportRecord){details.replaceChildren();const heading=n('h3','Saved trace '+record.id),summary=n('p',`${record.state} · ${record.evidenceState} · revision ${record.revision} · ${record.eventCount} events · ${record.byteLength} bytes`),expiry=n('p','Evidence expires '+record.expiresAt),coverage=n('p','Envelope view: envelope and correlation only · All bodies omitted · Wire schema not validated · Device effect and test acceptance not evaluated.');details.append(heading,summary,expiry,coverage);}
 function detailButtons(record:TraceImportRecord){const rendered=epoch;const bar=n('div');bar.className='actions';const available=record.evidenceState==='Available'&&remember(record).remaining(clock())>0;
  if(available&&c.role!=='Viewer'&&record.state==='Quarantined'){const review=n('button','Acknowledge omissions and review');review.type='button';review.className='button';review.addEventListener('click',()=>{if(active()&&rendered===epoch)void change('review',record);},{signal:events.signal});bar.append(review);}
  if(c.role!=='Viewer'&&record.evidenceState!=='Deleted'){const remove=n('button','Delete saved content');remove.type='button';remove.className='button';remove.addEventListener('click',()=>{if(active()&&rendered===epoch)void change('delete',record);},{signal:events.signal});bar.append(remove);}
  if(available&&c.canExport&&record.state==='Reviewed'){const exportButton=n('button','Export sanitized envelopes');exportButton.type='button';exportButton.className='button';exportButton.addEventListener('click',()=>{if(active()&&rendered===epoch)void exportSaved(record);},{signal:events.signal});bar.append(exportButton);}details.append(bar);
 }
 function listRows(items:readonly TraceImportRecord[],truncated:boolean,start=clock()){const retained=new Set(items.map(item=>item.id));for(const id of observed.keys())if(!retained.has(id))observed.delete(id);for(const item of items)remember(item,start);saved.replaceChildren(n('h2','Saved imports'));if(!items.length)saved.append(n('p','No saved imports are available in this workspace.'));for(const item of items){const row=n('div');row.className='trace-import-row';const open=n('button',`${item.protocol} · ${item.state} · ${item.evidenceState} · ${item.eventCount} events · ${item.createdAt}`);open.type='button';open.className='button';open.setAttribute('aria-label','Open saved trace '+item.id);open.addEventListener('click',()=>{if(active()&&saved.contains(open))void openSaved(item);},{signal:events.signal});row.append(open);saved.append(row);}if(truncated)saved.append(n('p','The newest 200 imports are shown. Additional records are not loaded.'));}
 async function refresh(){const op=begin();if(!op)return;try{status.textContent='Loading saved imports…';const list=await client.list(op.signal);if(!active()||op.generation!==epoch)return;guard();listRows(list.items,list.truncated,op.started);status.textContent=pending?'Saved imports refreshed. The original upload is still unconfirmed. Use Retry same sanitized upload to resolve it.':'Saved imports refreshed. Select an import to reopen it.';}catch(error){failure(error,op.generation);}finally{finish(op.generation);}}
 async function openSaved(record:TraceImportRecord){const op=begin();if(!op)return;status.textContent='Opening sanitized saved envelopes…';try{if(record.evidenceState!=='Available'||remember(record,op.started).remaining(clock())<=0){appendMetadata(record);if(c.role!=='Viewer')detailButtons(record);status.textContent='Saved content is unavailable under its display budget or last retrieval state. Only lifecycle metadata is shown.';return;}const detail=await client.get(record.id,op.signal);if(!active()||op.generation!==epoch)return;guard();selected=detail.record;selectedBudget=remember(selected,op.started);if(selectedBudget.remaining(clock())<=0){clearExpired();return;}appendMetadata(selected);detailButtons(selected);selectedBundle=detail.bundle;viewer.reopenText(detail.bundle);if(selected.state==='Reviewed')attachComparison(selected,detail.bundle);attachPayloadDetails(selected);scheduleExpiry();status.textContent=`Opened ${selected.state} import. Playback remains local and sends no protocol traffic.`;}catch(error){failure(error,op.generation);}finally{finish(op.generation);}}
 // A failed list read cannot undo a confirmed write or authorize another write.
 async function afterMutation(record:TraceImportRecord,op:NonNullable<ReturnType<typeof begin>>,message:string){
  selected=record;
  selectedBudget=remember(record,op.started);
  appendMetadata(record);
  if(record.evidenceState==='Available')detailButtons(record);
  scheduleExpiry();
  status.textContent=message;
  try{
   const list=await client.list(op.signal);
   if(!active()||op.generation!==epoch)return;
   guard();
   listRows(list.items,list.truncated,op.started);
   const latest=list.items.find(item=>item.id===record.id);
   if(latest && (latest.revision!==record.revision || latest.evidenceState!==record.evidenceState || latest.state!==record.state)){
    clearContent();
    status.textContent=message+' The saved list shows a later state. Reopen the current import before acting.';
   }
  }catch(error){
   if(!active()||op.generation!==epoch)return;
   const statusCode=(error as {status?:number})?.status;
   if(statusCode===401||statusCode===403){failure(error,op.generation);return;}
   try{guard();}catch{failure({status:403},op.generation);return;}
   clearContent();
   saved.replaceChildren();
   status.textContent=message+' Saved-list refresh failed. Refresh saved imports before any further action.';
  }
  status.focus();
 }
 async function save(retryPending=false){
  if(!active() || (retryPending?!pending:!!pending))return;
  const bundle=retryPending?pending!.bundle:viewer.sanitizedText();
  if(!bundle){status.textContent='Review trace text locally before saving its sanitized envelopes.';status.focus();return;}
  const op=begin();if(!op)return;
  if(!retryPending)pending={bundle,key:crypto.randomUUID()};
  const attempt=pending!;
  retry.hidden=false;
  status.textContent='Saving sanitized envelopes to quarantine…';
  try{
   const record=await client.create(attempt.bundle,attempt.key,op.signal);
   if(!active()||op.generation!==epoch)return;
   guard();
   pending=null;
   retry.hidden=true;
   const message=record.evidenceState!=='Available'
    ?'Original import '+record.id+' is '+record.evidenceState+'. No content was restored.'
    :record.state==='Reviewed'
     ?'Original import '+record.id+' was already reviewed. Reopen the retained import.'
     :'Sanitized import '+record.id+' saved in quarantine. Reopen it, inspect omissions, then explicitly review.';
   await afterMutation(record,op,message);
  }catch(error){
   if(!active()||op.generation!==epoch)return;
   const code=(error as {status?:number})?.status;
   if(!retryPending && (code===400||code===413||code===422)){pending=null;retry.hidden=true;}
   failure(error,op.generation);
   if(pending)status.textContent+=' The original upload is unconfirmed. Retry only the same sanitized upload.';
  }finally{finish(op.generation);}
 }
 async function change(kind:'review'|'delete',record:TraceImportRecord){
  const op=begin();if(!op)return;
  status.textContent=kind==='review'?'Reviewing the selected revision…':'Deleting saved content…';
  try{
   const result=await client[kind](record,op.signal);
   if(!active()||op.generation!==epoch)return;
   guard();
   const message=kind==='review'
    ?'Reviewed '+result.id+'. Omissions acknowledged. No protocol or test verdict was created.'
    :'Saved content for '+result.id+' deleted. Content-free lifecycle metadata is retained.';
   await afterMutation(result,op,message);
  }catch(error){failure(error,op.generation);}
  finally{finish(op.generation);}
 }
 async function exportSaved(record:TraceImportRecord){const op=begin();if(!op)return;status.textContent='Checking current export access…';try{const bundle=await client.export(record,op.signal);if(!active()||op.generation!==epoch)return;guard();if(remember(record,op.started).remaining(clock())<=0)throw Error('Trace display expired.');const url=URL.createObjectURL(new Blob([bundle],{type:'application/json'})),link=n('a');link.href=url;link.download='sanitized-trace-'+record.id+'.json';try{link.click();}finally{URL.revokeObjectURL(url);}status.textContent='Sanitized envelope export prepared. No raw bodies or original identifiers are included.';}catch(error){failure(error,op.generation);}finally{finish(op.generation);}}
 function dispose(){if(disposed||owners.get(host)!==dispose)return;controller?.abort();epoch++;pending=null;payloadCreate?.dispose();payloadCreate=undefined;clearContent();observed.clear();saved.replaceChildren();viewer?.dispose();events.abort();disposed=true;owners.delete(host);status.textContent='Trace workspace closed. Local content cleared.';}
 owners.set(host,dispose);viewer=mountOfflineTrace(local,()=>{guard();if(selectedBudget&&selectedBudget.remaining(clock())<=0){clearExpired();throw Error('Trace expired.');}},()=>invalidateComparison());refreshButton.addEventListener('click',()=>void refresh(),{signal:events.signal});upload.addEventListener('click',()=>void save(),{signal:events.signal});retry.addEventListener('click',()=>void save(true),{signal:events.signal});doc.defaultView?.addEventListener('pagehide',dispose,{signal:events.signal});doc.addEventListener?.('visibilitychange',()=>{if(doc.hidden){controller?.abort();epoch++;clearContent();payloadCreate?.invalidate();pending=null;retry.hidden=true;refreshButton.disabled=false;upload.disabled=!!pending;retry.disabled=false;host.setAttribute('aria-busy','false');status.textContent='Trace content cleared while the page is hidden.';}else clearExpired();},{signal:events.signal});doc.defaultView?.addEventListener('pageshow',()=>clearExpired(),{signal:events.signal});doc.defaultView?.addEventListener('focus',()=>clearExpired(),{signal:events.signal});if(features?.localPayloadValidation){const disclosure=n('details'),summary=n('summary','Validate fields on the local server (optional)'),createHost=n('section');disclosure.append(summary,createHost);host.insertBefore(disclosure,saved);payloadCreate=mountTracePayloadCreate(createHost,c,payloadRequest,currentPayload,features.destination,async record=>{await refresh();if(!active())return;currentPayload();await openSaved(record);});}void refresh();return Object.freeze({dispose,refresh});
}
