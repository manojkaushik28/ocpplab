/** Explicit local transient processing. No fetch/storage/model adapter.
 * The parent binds the selected approved baseline and actual server response parser.
 * This component's acknowledgement is not a saved/valid/source/authority verdict. */
import {TRACE_IMPORT_LIMITS} from '../contracts/imported_trace.js';
export type TracePayloadValidationUIScope=Readonly<{workspaceId:string;environmentId:string}>;
export type TracePayloadValidationUIAccess=Readonly<{scope:TracePayloadValidationUIScope;operation:'traceImports.validateCreate'}>;
export type TracePayloadValidationUISubmission=TracePayloadValidationUIAccess&Readonly<{method:'POST';destination:string;rawNDJSON:string;consent:'TransientLocalProcessing';signal:AbortSignal}>;
export type TracePayloadValidationUIReceipt=Readonly<{state:'ValidationCompleted'}>;
export type TracePayloadValidationUIContext=Readonly<{namespace:string;scope:TracePayloadValidationUIScope;destination:string}>;
export type TracePayloadValidationUIPorts=Readonly<{
 assertCurrent(input:TracePayloadValidationUIAccess):void;
 validate(input:TracePayloadValidationUISubmission):Promise<unknown>;
 parseReceipt(input:unknown):TracePayloadValidationUIReceipt;
}>;
export type TracePayloadValidationUIBinding=Readonly<{clear():void;invalidate():void;dispose():void}>;
export type TracePayloadValidationUIFailureCode='AccessUnavailable'|'LocalOnlyUnavailable'|'InvalidTrace'|'LimitExceeded'|'Conflict'|'Unconfirmed';
const messages:Record<TracePayloadValidationUIFailureCode,string>={
 AccessUnavailable:'Access or workspace is unavailable. Check your current access before explicitly trying again.',
 LocalOnlyUnavailable:'Local server validation is unavailable here. Envelope-only review remains available.',
 InvalidTrace:'The local server rejected the input. Check the original trace before explicitly trying again.',
 LimitExceeded:'The local processing limit was exceeded. No complete validation report is confirmed.',
 Conflict:'The original request conflicts with an existing request. Check its outcome before explicitly submitting again.',
 Unconfirmed:'No local validation outcome was confirmed. The server may already have processed the request. Check its outcome before explicitly submitting again.'
};
const failures=new WeakMap<object,TracePayloadValidationUIFailureCode>(),owners=new WeakMap<HTMLElement,()=>void>();
const INVALID=Symbol('trace payload UI unavailable');
/** Adapter-only static classification. Neither raw server errors nor strings are rendered. */
export function tracePayloadValidationUIFailure(code:TracePayloadValidationUIFailureCode):object{
 if(typeof code!=='string'||!Object.hasOwn(messages,code))throw Error('TRACE_VALIDATION_UI_FAILURE_CODE_REQUIRED');
 const failure=Object.freeze({code});failures.set(failure,code);return failure;
}
function own(input:unknown,keys:readonly string[]):Record<string,any>{
 if(!input||typeof input!=='object'||Array.isArray(input))throw INVALID;
 const proto=Object.getPrototypeOf(input),actual=Reflect.ownKeys(input);
 if(proto!==Object.prototype&&proto!==null||actual.length!==keys.length||actual.some(k=>typeof k!=='string'||!keys.includes(k)))throw INVALID;
 const out:Record<string,any>={};for(const key of keys){const d=Object.getOwnPropertyDescriptor(input,key);if(!d||!Object.hasOwn(d,'value')||!d.enumerable)throw INVALID;out[key]=d.value;}return out;
}
function config(input:TracePayloadValidationUIContext):TracePayloadValidationUIContext{
 const c=own(input,['namespace','scope','destination']),s=own(c.scope,['workspaceId','environmentId']);
 const match=(v:unknown,re:RegExp)=>typeof v==='string'&&re.exec(v)?.[0]===v;
 if(!match(c.namespace,/^[A-Za-z][A-Za-z0-9_-]{0,47}$/)||!Object.values(s).every(v=>match(v,/^[A-Za-z0-9_.-]{1,128}$/))||typeof c.destination!=='string')throw INVALID;
 const u=new URL(c.destination),expected='/v1/workspaces/'+s.workspaceId+'/environments/'+s.environmentId+'/trace-imports/validated';
 if(!['http:','https:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.username||u.password||u.search||u.hash||u.pathname!==expected||c.destination!==u.origin+expected)throw INVALID;
 return Object.freeze({namespace:c.namespace,destination:c.destination,scope:Object.freeze({workspaceId:s.workspaceId,environmentId:s.environmentId})});
}
/** assertCurrent is an injected display/lifecycle guard, never actual IAM proof.
 * Explicit parent invalidation must accompany scope/access/session/visibility loss.
 * The port owns original-key recovery and approved selected-baseline binding. */
export function mountTracePayloadValidation(host:HTMLElement,context:TracePayloadValidationUIContext,ports:TracePayloadValidationUIPorts):TracePayloadValidationUIBinding{
 owners.get(host)?.();
 const doc=host.ownerDocument,events=new AbortController();let disposed=false,generation=0,pending:AbortController|null=null;
 let c:TracePayloadValidationUIContext|null=null,p:Record<string,any>|null=null;
 try{c=config(context);p=own(ports,['assertCurrent','validate','parseReceipt']);if(Object.values(p).some(v=>typeof v!=='function'))throw INVALID;}catch{c=null;p=null;/* Static unavailable state below; never echo configuration. */}
 const node=<K extends keyof HTMLElementTagNameMap>(tag:K,text?:string)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const root=node('section'),heading=node('h2','Optional local server validation'),description=node('p','Envelope-only review remains the default. This separate action sends your raw NDJSON only to the local EV Lab destination below for transient in-memory processing.'),destination=node('p',c?'Destination: '+c.destination:'Local destination unavailable.'),limits=node('p','Only sanitized allowlisted fields and schema metadata may be retained. Raw text is excluded from persistence, logs and model/third-party delivery by this feature. Dropping references is not a guarantee of physical RAM erasure.'),form=node('form'),rawLabel=node('label','Raw trace NDJSON'),raw=node('textarea'),consentLabel=node('label'),consent=node('input'),consentText=node('span','I allow this raw trace to be sent to the displayed local EV Lab server for transient processing.'),actions=node('div'),submit=node('button','Validate on local server'),clear=node('button','Clear input'),status=node('p'),limitation=node('p','Selected local schema checks are limited to the approved protocol/action subset. They do not establish raw-source authenticity, full protocol behavior, device effects or test acceptance. This component does not confirm that a report is valid or saved.');
 root.setAttribute('class','card');root.style.minWidth='0';root.style.overflowWrap='anywhere';root.setAttribute('aria-label','Optional local transient trace validation');
 for(const n of [description,destination,limits,limitation])n.setAttribute('class','hint');
 rawLabel.setAttribute('class','field');rawLabel.style.display='block';consentLabel.setAttribute('class','field');consentLabel.style.display='flex';consentLabel.style.alignItems='flex-start';consentLabel.style.gap='8px';actions.setAttribute('class','actions');
 raw.setAttribute('aria-label','Raw trace NDJSON for optional local server validation');raw.setAttribute('autocomplete','off');raw.setAttribute('spellcheck','false');raw.setAttribute('autocapitalize','off');raw.setAttribute('rows','6');raw.setAttribute('maxlength',String(TRACE_IMPORT_LIMITS.inputBytes));raw.style.width='100%';raw.style.maxWidth='100%';raw.style.boxSizing='border-box';
 rawLabel.append(raw);consent.type='checkbox';consent.style.width='auto';consent.style.flexShrink='0';consent.checked=false;consent.setAttribute('aria-label',consentText.textContent!);consentLabel.append(consent,consentText);
 submit.type='submit';clear.type='button';submit.setAttribute('class','button');clear.setAttribute('class','button');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('tabindex','-1');status.setAttribute('aria-label','Local trace validation status');
 if(c){limits.id=c.namespace+'-local-processing';limitation.id=c.namespace+'-schema-limit';raw.setAttribute('aria-describedby',limits.id+' '+limitation.id);consent.setAttribute('aria-describedby',limits.id);}
 actions.append(submit,clear);form.append(rawLabel,consentLabel,actions);root.append(heading,description,destination,limits,form,status,limitation);host.replaceChildren(root);
 const owner=()=>!disposed&&owners.get(host)===dispose;
 const active=()=>owner()&&host.isConnected;
 function focusStatus(){if(active())try{status.focus({preventScroll:true});}catch{/* Focus never blocks privacy clearing. */}}
 function available(){raw.disabled=!c||!p||disposed;consent.disabled=raw.disabled;submit.disabled=raw.disabled||!!pending||!consent.checked||raw.value.length===0;clear.disabled=disposed;clear.textContent=pending?'Cancel and clear':'Clear input';}
 function erase(message:string,updateControls=true){generation++;const old=pending;pending=null;raw.value='';consent.checked=false;status.textContent=message;if(updateControls)available();old?.abort();}
 function current(epoch:number){if(!active()||epoch!==generation||!c||!p)throw INVALID;const access=Object.freeze({scope:c.scope,operation:'traceImports.validateCreate' as const});if(Reflect.apply(p.assertCurrent,ports,[access])!==undefined||!active()||epoch!==generation)throw INVALID;}
 function failed(error:unknown,epoch:number){if(!owner()||epoch!==generation)return;const code=error&&typeof error==='object'?failures.get(error):undefined;erase((code?messages[code]:'Local validation is unavailable. No result is confirmed; the server may already have processed the request.')+' Raw input and prior acknowledgement cleared.');focusStatus();}
 async function send(){
  if(!owner()||pending)return;
  let operationEpoch=generation;
  try{
   current(operationEpoch);
   if(!consent.checked){status.textContent='Choose transient local processing consent before submitting. No raw input was submitted.';focusStatus();available();return;}
   if(!raw.value.length){status.textContent='Paste raw NDJSON, then explicitly submit. No input was submitted.';focusStatus();available();return;}
   if(raw.value.length>TRACE_IMPORT_LIMITS.inputBytes||new TextEncoder().encode(raw.value).length>TRACE_IMPORT_LIMITS.inputBytes){erase('Trace exceeds the 16 MiB input limit. Raw input cleared; no callback was invoked.');focusStatus();return;}
   let text:string|null=raw.value;
   erase('Sending raw trace to the displayed local EV Lab server for transient processing. Raw draft cleared.',false);
   const submitted=generation,controller=new AbortController();operationEpoch=submitted;pending=controller;
   // Move keyboard focus before the initiating control is disabled.
   focusStatus();available();current(submitted);
   let promise:Promise<unknown>;
   try{promise=Reflect.apply(p!.validate,ports,[Object.freeze({scope:c!.scope,operation:'traceImports.validateCreate' as const,method:'POST' as const,destination:c!.destination,rawNDJSON:text,consent:'TransientLocalProcessing' as const,signal:controller.signal})]);}finally{text=null;}
   let response:unknown=await promise;
   try{
    current(submitted);const receipt=Reflect.apply(p!.parseReceipt,ports,[response]);current(submitted);
    const parsed=own(receipt,['state']);if(parsed.state!=='ValidationCompleted')throw INVALID;
    pending=null;status.textContent='Local validation completed. This acknowledgement does not mean the trace is valid or that a report was saved.';available();focusStatus();
   }finally{response=null;}
  }catch(error){failed(error,operationEpoch);}
 }
 form.addEventListener('submit',event=>{event.preventDefault();void send();},{signal:events.signal});
 raw.addEventListener('input',()=>{if(owner()){if(pending)erase('Input changed. Pending response ignored; no outcome is confirmed.');else{status.textContent='Draft is in this page only. Explicit consent and submission are required.';available();}}},{signal:events.signal});
 consent.addEventListener('change',()=>{if(owner()){if(pending)erase('Consent changed. Pending response ignored; no outcome is confirmed.');else available();}},{signal:events.signal});
 clear.addEventListener('click',()=>{if(owner()){const wasPending=!!pending;erase(wasPending?'Cancelled locally. The server may already have processed the request; no outcome is confirmed here.':'Input and prior acknowledgement cleared.');focusStatus();}},{signal:events.signal});
 function invalidate(){if(!owner())return;erase('Local validation access or scope is unavailable. Raw input and prior acknowledgement cleared.');focusStatus();}
 function dispose(){if(disposed)return;erase('Local validation view closed. Raw input cleared.');events.abort();disposed=true;c=null;p=null;available();if(owners.get(host)===dispose)owners.delete(host);}
 owners.set(host,dispose);erase(c&&p?'No local server request made. Envelope-only review remains the default.':'Local validation is unavailable. No request can be submitted.');doc.defaultView?.addEventListener('pagehide',dispose,{signal:events.signal});
 return Object.freeze({clear(){if(owner()){const wasPending=!!pending;erase(wasPending?'Cancelled locally. The server may already have processed the request; no outcome is confirmed here.':'Input and prior acknowledgement cleared.');focusStatus();}},invalidate,dispose});
}
