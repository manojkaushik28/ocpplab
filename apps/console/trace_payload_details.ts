/** Retained safe-fields panel. Manual requests only; no clock, timer,
 * fetch, storage, model port or download side effect beyond the explicit port. */
import {tracePayloadClient,TracePayloadClientFault} from './trace_payload_client.js';
import type {TraceWorkspaceContext,TraceWorkspaceRequest} from './offline_trace_client.js';
import {traceImportRecordSchema,type TraceImportRecord} from '../../packages/contracts/trace_import_records.js';
import {canonicalTraceEnvelopes,type SanitizedTrace} from '../../packages/contracts/imported_trace.js';
import {decodeTracePayloadProjection,type TracePayloadProjection} from '../../packages/contracts/trace_payload_projection.js';
import {decodeTracePayloadReport,TRACE_PAYLOAD_ACKNOWLEDGEMENT,type TracePayloadDetail,type TracePayloadReport} from '../../packages/contracts/trace_payload_records.js';
export type TracePayloadDetailsSelection=Readonly<{record:TraceImportRecord;envelope:SanitizedTrace}>;
export type TracePayloadDetailsPorts=Readonly<{assertCurrent():void;onReviewed(record:TraceImportRecord):Promise<void>|void;download(json:string,filename:string):void}>;
export type TracePayloadDetailsView=Readonly<{load():Promise<void>;clear():void;invalidate():void;dispose():void}>;
const owners=new WeakMap<HTMLElement,()=>void>(),INVALID=Symbol('payload details unavailable'),WINDOW=16,PREVIEW=4096;
function own(input:unknown,keys:readonly string[]):Record<string,any>{
 if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input)))throw INVALID;
 const actual=Reflect.ownKeys(input);if(actual.length!==keys.length||actual.some(k=>typeof k!=='string'||!keys.includes(k)))throw INVALID;
 const result=Object.create(null);for(const key of keys){const d=Object.getOwnPropertyDescriptor(input,key);if(!d||!('value'in d)||!d.enumerable)throw INVALID;result[key]=d.value;}return result;
}
/** Parent invalidation must accompany scope/access/selection/display expiry. The
 * client/server checks do not let this panel grant access or extend retention. */
export function mountTracePayloadDetails(host:HTMLElement,context:TraceWorkspaceContext,selection:TracePayloadDetailsSelection|null,request:TraceWorkspaceRequest,ports:TracePayloadDetailsPorts):TracePayloadDetailsView{
 owners.get(host)?.();const doc=host.ownerDocument,events=new AbortController();let disposed=false,generation=0,pending:AbortController|null=null,page=0;
 let c:TraceWorkspaceContext|null=null,p:Record<string,any>|null=null,record:TraceImportRecord|null=null,envelope:SanitizedTrace|null=null,loaded:Readonly<{detail:TracePayloadDetail;projection:TracePayloadProjection;report:TracePayloadReport}>|null=null;
 let initial='Safe fields and schema checks have not been loaded. Load them explicitly for this selected trace.';
 try{
  const config=own(context,['apiBase','workspaceId','environmentId','role','canExport']);c=Object.freeze({...config}) as TraceWorkspaceContext;
  p=own(ports,['assertCurrent','onReviewed','download']);if(Object.values(p).some(value=>typeof value!=='function')||typeof request!=='function')throw INVALID;
  if(selection===null)initial='Select a retained trace to inspect its safe fields and schema report.';
  else{const s=own(selection,['record','envelope']),r=own(s.record,Object.keys(traceImportRecordSchema.properties));canonicalTraceEnvelopes(s.envelope);
   if(Object.values(r).some(value=>value!==null&&!['string','number'].includes(typeof value))||typeof r.id!=='string'||/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.exec(r.id)?.[0]!==r.id||r.workspaceId!==c.workspaceId||r.environmentId!==c.environmentId||!['Available','Expired','Deleted'].includes(r.evidenceState)||!['Quarantined','Reviewed'].includes(r.state)||r.protocol!==s.envelope.protocol)throw INVALID;
   record=Object.freeze({...r}) as TraceImportRecord;envelope=s.envelope;
   if(r.evidenceState!=='Available')initial='This retained trace is expired or deleted. No payload content is available.';
  }
 }catch{c=null;p=null;record=null;envelope=null;initial='Safe fields are unavailable because the selection or workspace configuration is unrecognized.';}
 const n=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const value=doc.createElement(tag);if(text!==undefined)value.textContent=text;return value;};
 const root=n('section'),heading=n('h3','Retained safe fields and local schema checks'),description=n('p','Load is manual. Selected allowlisted fields may omit original values. Payload schema checks do not prove source authenticity, full wire/protocol conformance, device effects or test acceptance.'),status=n('p',initial),actions=n('div'),loadButton=n('button','Load safe fields and schema report'),clearButton=n('button','Clear safe fields'),content=n('section'),reviewArea=n('div'),ackLabel=n('label'),ack=n('input'),ackText=n('span','I acknowledge '+TRACE_PAYLOAD_ACKNOWLEDGEMENT+'. This review acknowledges the selected fields and limitations; it does not make the trace valid.'),reviewButton=n('button','Review selected payload limitations'),exportButton=n('button','Export safe fields and report'),navigation=n('div'),previous=n('button','Previous 16 events'),next=n('button','Next 16 events');
 root.className='card';root.style.minWidth='0';root.style.maxWidth='100%';root.style.overflowWrap='anywhere';root.setAttribute('aria-label','Retained safe fields and local payload schema report');description.className='hint';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('tabindex','-1');status.setAttribute('aria-label','Safe fields status');content.setAttribute('aria-label','Safe fields and schema checks');actions.className='actions';navigation.className='actions';reviewArea.className='field';ackLabel.style.display='flex';ackLabel.style.gap='8px';ack.type='checkbox';ack.style.width='auto';ack.checked=false;ack.setAttribute('aria-label','Acknowledge selected safe fields and local schema limitations');ackLabel.append(ack,ackText);
 for(const button of [loadButton,clearButton,previous,next,reviewButton,exportButton]){button.type='button';button.className='button';}previous.setAttribute('aria-label','Previous 16 payload events');next.setAttribute('aria-label','Next 16 payload events');actions.append(loadButton,clearButton,exportButton);reviewArea.append(ackLabel,reviewButton);navigation.append(previous,next);root.append(heading,description,status,actions,reviewArea,navigation,content);host.replaceChildren(root);
 const owner=()=>!disposed&&owners.get(host)===dispose,active=()=>owner()&&host.isConnected;
 function guard(){if(!active()||doc.hidden===true||!c||!p||!record||!envelope)throw INVALID;if(Reflect.apply(p.assertCurrent,ports,[])!==undefined||!active())throw INVALID;}
 function live(epoch:number,signal?:AbortSignal){return owner()&&epoch===generation&&!signal?.aborted;}
 function erase(){loaded=null;page=0;ack.checked=false;content.replaceChildren();}
 function controls(){
  const allowed=!!c&&!!p&&!!record&&!!envelope&&record.evidenceState==='Available'&&owner(),busy=!!pending;
  loadButton.disabled=!allowed||busy;clearButton.disabled=!owner();const writable=allowed&&c!.role!=='Viewer'&&!!loaded&&(loaded.detail.record.state!=='Reviewed'||loaded.detail.projectionReview.state!=='Reviewed');reviewArea.hidden=!writable;ack.disabled=!writable||busy;reviewButton.disabled=!writable||busy||!ack.checked;
  exportButton.hidden=!(allowed&&c!.canExport&&loaded?.detail.record.state==='Reviewed'&&loaded.detail.projectionReview.state==='Reviewed');exportButton.disabled=exportButton.hidden||busy;
  navigation.hidden=!loaded;previous.disabled=busy||!loaded||page===0;next.disabled=busy||!loaded||(page+1)*WINDOW>=loaded.projection.events.length;root.setAttribute('aria-busy',busy?'true':'false');
 }
 function focusStatus(){if(active())try{status.focus({preventScroll:true});}catch{/* Focus cannot prevent clearing. */}}
 function cancel(message:string,dropSelection=false){const old=pending;pending=null;generation++;erase();if(dropSelection){record=null;envelope=null;}status.textContent=message;controls();old?.abort();}
 function failure(error:unknown,epoch:number){
  if(!live(epoch))return;let code:unknown,statusCode:unknown;
  try{if(error&&typeof error==='object'){const a=Object.getOwnPropertyDescriptor(error,'code'),b=Object.getOwnPropertyDescriptor(error,'status');if(a&&'value'in a)code=a.value;if(b&&'value'in b)statusCode=b.value;}}catch{/* Untrusted errors have no display channel. */}
  let message='Request unavailable or unconfirmed. Safe fields and schema checks cleared. Load again explicitly; no action was retried automatically.',drop=false;
  if(statusCode===410||code==='TRACE_DISPLAY_EXPIRED'||code==='EVIDENCE_EXPIRED'){message='Evidence expired or was deleted. Safe fields and schema checks cleared. Reopen a currently available record.';drop=true;}
  else if(statusCode===401||statusCode===403||code==='TRACE_PAYLOAD_ACCESS_UNAVAILABLE'||error===INVALID){message='Current access, selection or display budget is unavailable. Safe fields and schema checks cleared. Reopen the selected record after checking access.';drop=true;}
  else if(statusCode===404)message='No retained payload projection is available for this trace. No safe fields or schema checks are shown.';
  else if(statusCode===409||statusCode===412)message='This record changed. Safe fields and schema checks cleared. Load its current revision before an explicit review.';
  cancel(message,drop);focusStatus();
 }
 let client:ReturnType<typeof tracePayloadClient>|null=null;try{if(c&&p)client=tracePayloadClient(c,request,guard);}catch{c=null;p=null;record=null;envelope=null;status.textContent='The selected workspace is unavailable. No payload request was made.';}
 function begin(message:string){try{guard();if(!client||record!.evidenceState!=='Available')throw INVALID;}catch(error){failure(error,generation);return null;}const old=pending;generation++;erase();const controller=new AbortController();pending=controller;status.textContent=message;controls();old?.abort();return{epoch:generation,signal:controller.signal,controller,record:record!,envelope:envelope!};}
 function finish(epoch:number){if(live(epoch)){pending=null;controls();}}
 function render(){
  guard();if(!loaded)throw INVALID;const value=loaded,preview=n('div'),start=page*WINDOW,end=Math.min(start+WINDOW,value.projection.events.length);
  preview.append(n('p',`${value.detail.record.state} envelope · ${value.detail.projectionReview.state} projection · revision ${value.detail.record.revision}`),n('p','Source authenticity: NotProven · Device effects: NotEvaluated · Test acceptance: NotEvaluated.'),n('p','Clock: DeclaredUnverifiedUTC. Units and multipliers are declared values; no physics or unit conversion is inferred. Missing units remain Unknown.'),n('p','Coverage: SelectedAllowlistedFieldsOnly. Original identities are aliased; attribute values, unknown fields, signatures, error descriptions and other unsafe text are omitted.'),n('p',`Payload-schema baseline: ${value.report.provenance.baselineId} · engine ${value.report.provenance.engine}. Projection label remains WireSchemaNotValidated; individual checks apply only to the selected payload schema.`),n('p',`Showing events ${start+1}–${end} of ${value.projection.events.length}. Field previews are bounded to ${PREVIEW} characters per event.`));
  const list=n('ol');list.setAttribute('aria-label','Visible payload events');
  for(let i=start;i<end;i++){
   const e=value.projection.events[i],v=value.report.events[i],item=n('li'),fields=JSON.stringify(e.payload.fields,null,2),pre=n('pre',fields.slice(0,PREVIEW));item.className='card';item.setAttribute('data-trace-payload-event',String(e.ordinal));pre.style.whiteSpace='pre-wrap';pre.style.overflowWrap='anywhere';pre.style.maxWidth='100%';
   item.append(n('h4',`Event ${e.ordinal} · ${e.action??'Unresolved original action'} · ${e.kind}`),n('p','Selected local payload-schema verdict: '+v.status),n('p','Issue categories: '+(v.issues.length?v.issues.join(', '):'None reported')),n('p','Omissions: '+(e.omissions.length?e.omissions.join(', '):'No additional omission code reported')),pre);
   if(fields.length>PREVIEW)item.append(n('p','Field preview truncated for display. This is not a complete event rendering; reviewed export contains the full safe document.'));
   if(v.schemaId)item.append(n('p','Selected schema: '+v.schemaId+' · SHA-256 '+v.schemaSha256));else item.append(n('p',e.kind==='Error'?'CALLERROR envelope coverage only; no payload-schema validity is claimed.':'The original action is unresolved; no payload schema was selected.'));
   list.append(item);
  }
  preview.append(list);guard();content.replaceChildren(preview);controls();
 }
 async function load(){const op=begin('Loading current safe fields and selected payload-schema checks…');if(!op)return;try{const detail=await client!.get(op.record,op.envelope,op.signal);if(!live(op.epoch,op.signal))return;guard();const projection=decodeTracePayloadProjection(detail.projection,op.envelope),report=decodeTracePayloadReport(detail.report,op.envelope);guard();if(!live(op.epoch,op.signal))return;record=detail.record;loaded=Object.freeze({detail,projection,report});page=0;ack.checked=false;render();status.textContent='Current safe fields loaded. Schema verdicts and declared data are separate from protocol behavior, device effects and test acceptance.';focusStatus();}catch(error){failure(error,op.epoch);}finally{finish(op.epoch);}}
 async function review(){
  if(!owner()||pending||!loaded||!ack.checked||c?.role==='Viewer')return;const selected=loaded.detail.record,op=begin('Reviewing the current selected-field limitations…');if(!op)return;
  try{let detail:TracePayloadDetail|null=await client!.review(selected,op.envelope,op.signal);if(!live(op.epoch,op.signal))return;guard();const updated=detail.record;record=updated;erase();detail=null;status.textContent='Review acknowledged. Waiting for the parent to refresh retained metadata…';controls();const callback=p!.onReviewed;await Reflect.apply(callback,ports,[updated]);if(!live(op.epoch,op.signal))return;guard();status.textContent='Review acknowledged. Load the refreshed safe fields explicitly; no stale review response is displayed.';focusStatus();}catch(error){failure(error,op.epoch);}finally{finish(op.epoch);}
 }
 async function exportContent(){
  if(!owner()||pending||!loaded||!c?.canExport||loaded.detail.record.state!=='Reviewed'||loaded.detail.projectionReview.state!=='Reviewed')return;const selected=loaded.detail.record,op=begin('Checking current export access…');if(!op)return;
  try{const json=await client!.export(selected,op.envelope,op.signal);if(!live(op.epoch,op.signal))return;guard();Reflect.apply(p!.download,ports,[json,'safe-trace-fields-'+selected.id+'.json']);if(!live(op.epoch,op.signal))return;guard();status.textContent='Reviewed safe-field export prepared. No raw trace, source authenticity, device effect or test acceptance is claimed.';focusStatus();}catch(error){failure(error,op.epoch);}finally{finish(op.epoch);}
 }
 function move(delta:number){if(!owner()||pending||!loaded)return;try{guard();const nextPage=page+delta;if(nextPage<0||nextPage*WINDOW>=loaded.projection.events.length)return;page=nextPage;render();status.textContent='Showing a manually selected safe-field event window.';}catch(error){failure(error,generation);}}
 function clear(){if(owner()){cancel('Safe fields and schema checks cleared. A submitted action may already have completed; load again explicitly.');focusStatus();}}
 function invalidate(){if(owner()){cancel('Current selection or access is unavailable. All safe fields and schema checks cleared.',true);focusStatus();}}
 function dispose(){if(disposed)return;const owned=owners.get(host)===dispose;const old=pending;pending=null;generation++;erase();record=null;envelope=null;client=null;p=null;c=null;events.abort();disposed=true;old?.abort();if(owned){owners.delete(host);host.replaceChildren(n('p','Safe-field view closed. Content cleared.'));}}
 owners.set(host,dispose);loadButton.addEventListener('click',()=>void load(),{signal:events.signal});clearButton.addEventListener('click',clear,{signal:events.signal});reviewButton.addEventListener('click',()=>void review(),{signal:events.signal});exportButton.addEventListener('click',()=>void exportContent(),{signal:events.signal});ack.addEventListener('change',()=>{if(!owner())return;try{guard();controls();}catch(error){failure(error,generation);}},{signal:events.signal});previous.addEventListener('click',()=>move(-1),{signal:events.signal});next.addEventListener('click',()=>move(1),{signal:events.signal});doc.defaultView?.addEventListener('pagehide',dispose,{signal:events.signal});doc.addEventListener?.('visibilitychange',()=>{if(doc.hidden)invalidate();},{signal:events.signal});controls();return Object.freeze({load,clear,invalidate,dispose});
}
