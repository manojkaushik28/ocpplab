/** Candidate human-console parent. Backend service is the authority; this gate
 * only prevents stale UI work. No worker/admission, automatic journal IO/storage. */
import {bindDevice201Journal,device201JournalScreen,type DeviceJournalUIBinding,type DeviceJournalUIInvalidation} from './ocpp201_device_journal.js';
import {onCurrentAuthUnavailable,requestDeviceJournal} from './auth.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
export type DeviceJournalParentContext=Readonly<{apiBase:string;principal:string;currentPrincipal:()=>string}>;
export type DeviceJournalParent=Readonly<{dispose():void;invalidate(reason:DeviceJournalUIInvalidation):void}>;
let actorOrdinal=0;
const owners=new WeakMap<HTMLElement,DeviceJournalParent>();
const bad=(status=403,code='ACCESS_DENIED')=>Object.assign(new Error('The selected journal access, source or scope is unavailable.'),{status,code});
const full=(v:string,re:RegExp)=>re.exec(v)?.[0]===v;
export function deviceJournalParentScreen():string{return '<section data-device-journal-parent aria-label="Retained device journal selection"><h1>Retained device journal</h1><p>Inspect a genuine existing terminal device run by its identifier. A new installation has no device histories until a separately released source producer creates them. This screen creates no run or command.</p><form data-djp-form class="card"><div class="field"><label for="device-journal-run">Device run identifier</label><input id="device-journal-run" data-djp-run required maxlength="128" autocomplete="off" spellcheck="false"></div><div class="actions"><button class="button" type="submit" data-djp-open>Select run and refresh access</button></div></form><p role="status" aria-label="Device journal selection status" tabindex="-1" data-djp-status>No journal loaded. Current access and source lifetime are checked on explicit retrieval.</p><section data-djp-child aria-label="Selected retained device journal"></section></section>';}
export function bindDeviceJournalParent(root:HTMLElement,context:DeviceJournalParentContext,request:Request):DeviceJournalParent{
 const selectedHost=root.querySelector<HTMLElement>('[data-device-journal-parent]'),scope=/^\/v1\/workspaces\/([A-Za-z0-9_.-]{1,64})\/environments\/([A-Za-z0-9_.-]{1,64})$/.exec(context.apiBase),doc=root.ownerDocument,selectedWindow=doc.defaultView;
 if(!selectedHost||!scope||!context.principal||typeof context.currentPrincipal!=='function'||!selectedWindow||!selectedWindow.MutationObserver||!selectedWindow.performance)throw bad();
 const host=selectedHost,win=selectedWindow;
 owners.get(host)?.dispose();const apiBase=context.apiBase,principal=context.principal,actor='djactor-'+(++actorOrdinal),workspaceId=scope[1],environmentId=scope[2];
 const form=host.querySelector<HTMLFormElement>('[data-djp-form]')!,runInput=host.querySelector<HTMLInputElement>('[data-djp-run]')!,open=host.querySelector<HTMLButtonElement>('[data-djp-open]')!,status=host.querySelector<HTMLElement>('[data-djp-status]')!,panel=host.querySelector<HTMLElement>('[data-djp-child]')!;
 if(!form||!runInput||!open||!status||!panel)throw bad();
 let disposed=false,generation=0,child:DeviceJournalUIBinding|null=null,controller:AbortController|null=null,timer:number|undefined,deadline:number|null=null,lastTick=0,selected='',available=false;
 const events=new AbortController();let binding:DeviceJournalParent;
 const tick=()=>{const value=win.performance.now();if(!Number.isFinite(value)||value<0||value<lastTick)throw bad(503,'DEVICE_RESULT_CLOCK_UNAVAILABLE');lastTick=value;return value;};
 const owned=()=>owners.get(host)===binding;
 const current=(epoch=generation)=>!disposed&&owned()&&host.isConnected&&epoch===generation&&context.apiBase===apiBase&&context.principal===principal&&context.currentPrincipal()===principal;
 function stopLifetime(){if(timer!==undefined)win.clearTimeout(timer);timer=undefined;deadline=null;}
 function clear(reason:DeviceJournalUIInvalidation,text:string){if(disposed||!owned())return;generation++;controller?.abort();controller=null;stopLifetime();selected='';available=false;child?.invalidate(reason);child?.dispose();child=null;panel.replaceChildren();status.textContent=text;open.disabled=false;}
 function invalidate(reason:DeviceJournalUIInvalidation){
  if(disposed||!owned())return;
  // Clear before validating a reason; detached/unknown event never retains data.
  clear('SourceUnavailable','Private journal data cleared. Refresh this exact selection explicitly.');
  if(reason==='SourceExpired')status.textContent='Original retained source expired. No previous journal is displayed.';
 }
 function guard(epoch:number){if(!current(epoch)||!available)throw bad();if(deadline!==null&&tick()>=deadline){invalidate('SourceExpired');throw bad(410,'DEVICE_RESULT_SOURCE_EXPIRED');}}
 async function refreshCurrent(epoch:number,signal:AbortSignal){
  const session=await request('/api/auth/session',{signal});if(!current(epoch)||session.identity!==principal)throw bad();
  const environment=await request(apiBase,{signal});if(!current(epoch))throw bad();const cap=environment?.deviceJournal;
  if(!cap||cap.format!=='local-device201-journal-capability@1'||cap.operation!=='deviceResults201.journal'||cap.workspaceId!==workspaceId||cap.environmentId!==environmentId||cap.availability!=='Available'||cap.reasonCode!==null)throw bad(403,'DEVICE_JOURNAL_ACCESS_UNAVAILABLE');
  available=true;
 }
 function arm(epoch:number,requestStart:number,observedAt:number,expiresAt:number){
  const remaining=expiresAt-observedAt;if(!Number.isFinite(remaining)||remaining<=0||remaining>7*86400000)throw bad(503,'DEVICE_JOURNAL_UNAVAILABLE');
  // Entire auth/network/body/commit transit is subtracted, never receipt+TTL.
  deadline=requestStart+remaining;const now=tick();if(now>=deadline){invalidate('SourceExpired');throw bad(410,'DEVICE_RESULT_SOURCE_EXPIRED');}
  timer=win.setTimeout(()=>{if(!disposed&&owned()&&epoch===generation)invalidate('SourceExpired');},Math.max(0,deadline-now));
 }
 async function select(){
  const runId=runInput.value;clear('AccessOrScopeUnavailable','Checking this exact journal selection…');try{status.focus();}catch{/* Best effort only. */}
  if(!full(runId,/^[A-Za-z0-9_.-]{1,128}$/)){status.textContent='Use an exact device run identifier.';return;}
  selected=runId;const epoch=generation;controller=new AbortController();const signal=controller.signal;open.disabled=true;
  try{
   await refreshCurrent(epoch,signal);if(!current(epoch))return;
   const uiScope=Object.freeze({workspaceId,environmentId,runId}),ui={namespace:'deviceJournalRead',actorNamespace:actor,scope:uiScope};panel.innerHTML=device201JournalScreen(ui);
   child=bindDevice201Journal(panel,ui,{
    assertCurrent(input){if(input.operation!=='deviceResults201.journal'||input.scope.workspaceId!==workspaceId||input.scope.environmentId!==environmentId||input.scope.runId!==selected)throw bad();guard(epoch);},
    async getJournal(input){
     guard(epoch);if(input.method!=='GET'||input.operation!=='deviceResults201.journal'||input.scope.runId!==selected)throw bad();stopLifetime();
     const started=tick();controller?.abort();const requestController=new AbortController();controller=requestController;const abort=()=>requestController.abort();input.signal.addEventListener('abort',abort,{once:true});
     const signal=requestController.signal;
     try{
      if(input.signal.aborted)requestController.abort();await refreshCurrent(epoch,signal);guard(epoch);
      const response=await requestDeviceJournal(apiBase+'/ocpp201-device/runs/'+encodeURIComponent(selected)+'/journal',signal);guard(epoch);
      arm(epoch,started,response.observedAt,response.expiresAt);guard(epoch);return response.document;
     }catch(error){if(current(epoch)){// Clear private content before even inspecting an error.
       invalidate('SourceUnavailable');let expired=false;try{expired=(error as any)?.status===410;}catch{}if(expired)status.textContent='Original retained source expired. No previous journal is displayed.';
      }throw error;}
     finally{input.signal.removeEventListener('abort',abort);}
    }
   });status.textContent='Selection ready. Load the journal explicitly. This availability observation does not grant service access.';
  }catch{if(current(epoch))clear('AccessOrScopeUnavailable','Current access, selected scope or source is unavailable. No previous journal is displayed.');}
  finally{if(current(epoch))open.disabled=false;}
 }
 form.addEventListener('submit',event=>{event.preventDefault();void select();},{signal:events.signal});
 runInput.addEventListener('input',()=>clear('AccessOrScopeUnavailable','Selection changed. Previous journal cleared.'),{signal:events.signal});
 doc.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='hidden')invalidate('AccessOrScopeUnavailable');},{signal:events.signal});
 win.addEventListener('pagehide',()=>dispose(),{signal:events.signal});
 const unsubscribe=onCurrentAuthUnavailable(()=>invalidate('AccessOrScopeUnavailable'));
 const observer=new win.MutationObserver(()=>{if(!host.isConnected)invalidate('AccessOrScopeUnavailable');});observer.observe(doc,{subtree:true,childList:true});
 function dispose(){if(disposed||!owned())return;clear('AccessOrScopeUnavailable','This device journal selection was closed. Private data cleared.');disposed=true;open.disabled=true;events.abort();observer.disconnect();unsubscribe();owners.delete(host);}
 binding=Object.freeze({dispose,invalidate});owners.set(host,binding);return binding;
}
