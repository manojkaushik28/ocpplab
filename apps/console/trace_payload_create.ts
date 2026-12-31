/** Explicit local raw submission. Only the original key survives an uncertain
 * request; no raw draft, response payload or automatic retry is retained here. */
import {mountTracePayloadValidation,tracePayloadValidationUIFailure,type TracePayloadValidationUISubmission} from '../../packages/ui/trace_payload_validation.js';
import {tracePayloadClient,TracePayloadClientFault} from './trace_payload_client.js';
import type {TraceWorkspaceContext,TraceWorkspaceRequest} from './offline_trace_client.js';
import type {TraceImportRecord} from '../../packages/contracts/trace_import_records.js';
const owners=new WeakMap<HTMLElement,()=>void>();
export function mountTracePayloadCreate(host:HTMLElement,context:TraceWorkspaceContext,request:TraceWorkspaceRequest,assertCurrent:()=>void,destination:string,onCreated:(record:TraceImportRecord)=>Promise<void>):Readonly<{invalidate():void;dispose():void}>{
 owners.get(host)?.();const doc=host.ownerDocument;
 const n=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
 let disposed=false,originalKey:string|null=null,originalBaseline:string|null=null;
 const baseline=n('select'),label=n('label','Approved baseline (local artifacts required)'),keyStatus=n('p','No local validation request submitted.'),recovery=n('section'),ack=n('input'),ackLabel=n('label','I checked saved imports for the previous request before starting another.'),fresh=n('button','Start a new validated import'),content=n('div');
 baseline.setAttribute('aria-label','Approved trace validation baseline');
 for(const [value,title]of [['ocpp16-ed2-errata-2025-04','OCPP 1.6J · edition 2 / April 2025'],['ocpp201-ed4-errata-2026-11-app15','OCPP 2.0.1 · edition 4 / November 2026 / appendices 1.5']]){const option=n('option',title);option.value=value;baseline.append(option);}
 baseline.value='ocpp16-ed2-errata-2025-04';label.append(baseline);keyStatus.setAttribute('role','status');ack.type='checkbox';ack.checked=false;ackLabel.replaceChildren(ack,n('span','I checked saved imports for the previous request before starting another.'));fresh.type='button';fresh.className='button';fresh.disabled=true;recovery.hidden=true;recovery.append(ackLabel,fresh);host.replaceChildren(label,keyStatus,recovery,content);
 const events=new AbortController(),complete=Object.freeze({state:'ValidationCompleted' as const});
 const active=()=>!disposed&&owners.get(host)===dispose&&host.isConnected;
 function guard(){if(!active()||doc.hidden||assertCurrent()!==undefined||!active())throw tracePayloadValidationUIFailure('AccessUnavailable');}
 owners.set(host,dispose);
 const client=tracePayloadClient(context,request,guard);
 function showKey(){baseline.disabled=originalKey!==null;recovery.hidden=originalKey===null;ack.checked=false;fresh.disabled=true;}
 function classify(error:unknown):object{
  try{if(error instanceof TracePayloadClientFault){
   if(error.code==='TRACE_PAYLOAD_ACCESS_UNAVAILABLE')return tracePayloadValidationUIFailure('AccessUnavailable');
   if(error.code==='TRACE_PAYLOAD_INPUT_REJECTED')return tracePayloadValidationUIFailure('InvalidTrace');
   if(error.status===413)return tracePayloadValidationUIFailure('LimitExceeded');
   if(error.status===409)return tracePayloadValidationUIFailure('Conflict');
   if(error.status===401||error.status===403)return tracePayloadValidationUIFailure('AccessUnavailable');
  }}catch{/* Never inspect arbitrary error messages/getters. */}
  return tracePayloadValidationUIFailure('Unconfirmed');
 }
 const binding=mountTracePayloadValidation(content,{namespace:'tracePayloadValidation',scope:{workspaceId:context.workspaceId,environmentId:context.environmentId},destination},{
  assertCurrent(){guard();if(context.role==='Viewer')throw tracePayloadValidationUIFailure('AccessUnavailable');},
  async validate(submission:TracePayloadValidationUISubmission|undefined){
   guard();if(!submission||context.role==='Viewer'||submission.destination!==destination)throw tracePayloadValidationUIFailure('AccessUnavailable');
   if(originalKey===null){originalKey=crypto.randomUUID();originalBaseline=baseline.value;}
   const key=originalKey,selected=originalBaseline!,signal=submission.signal,consent=submission.consent;let text=submission.rawNDJSON;submission=undefined;
   keyStatus.textContent='Original request key: '+key+'. If no result is confirmed, re-enter the same trace and submit explicitly with this key. Check saved imports before starting a new request.';showKey();
   try{
    const pending=client.create(text,selected,consent,key,signal);text='';
    const result=await pending;guard();if(originalKey!==key)throw tracePayloadValidationUIFailure('Unconfirmed');
    await onCreated(result.record);guard();
    keyStatus.textContent='Original request '+key+' resolved to '+result.record.id+' · '+result.record.evidenceState+'. Only sanitized content was saved.';
    originalKey=null;originalBaseline=null;showKey();return complete;
   }catch(error){text='';if(active())showKey();throw classify(error);}
  },
  parseReceipt(value){if(value!==complete)throw tracePayloadValidationUIFailure('Unconfirmed');return complete;}
 });
 baseline.addEventListener('change',()=>{if(active())binding.clear();},{signal:events.signal});
 ack.addEventListener('change',()=>{if(active())fresh.disabled=!ack.checked;},{signal:events.signal});
 fresh.addEventListener('click',()=>{if(!active()||!ack.checked)return;binding.clear();originalKey=null;originalBaseline=null;showKey();keyStatus.textContent='A new import can now be submitted. The previous operation was not retried or deleted.';},{signal:events.signal});
 if(context.role==='Viewer'){binding.dispose();content.replaceChildren(n('p','Operator access is required to submit a trace. Reviewed fields can be inspected from a saved import.'));baseline.disabled=true;}
 function invalidate(){if(!disposed){binding.invalidate();keyStatus.textContent='Current access is unavailable. Raw input cleared. Check saved imports before another submission.';}}
 function dispose(){if(disposed||owners.get(host)!==dispose)return;binding.dispose();events.abort();originalKey=null;originalBaseline=null;disposed=true;owners.delete(host);host.replaceChildren();}
 return Object.freeze({invalidate,dispose});
}
