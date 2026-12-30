import {EVIDENCE_FRAME_BOUND,EVIDENCE_MANIFEST_REVISION,artifactMatches} from '../../packages/contracts/artifacts.js';
import {escapeHtml as e} from '../website/src/bridge.js';
import {authorizedFetch,onCurrentAuthUnavailable} from './auth.js';
import {base,api} from './context.js';
const scope=()=>({workspaceId:base.split('/')[2],environmentId:base.split('/')[4]});
const mismatch=()=>new Error('The report source or manifest is inconsistent. No download was prepared.');
const revisionFields=['baseline','engine','policy','model','target','suite','transport'];
const frameId=(value:unknown)=>typeof value==='number'?Number.isSafeInteger(value) && value>0:
 typeof value==='string' && /^[1-9][0-9]{0,18}$/.test(value);
const count=(value:unknown)=>Number.isSafeInteger(value) && Number(value)>=0;
const gate=(value:unknown)=>value==='Passed' || value==='Blocked';
const validId=(value:unknown)=>typeof value==='string' && /^[A-Za-z0-9-]{1,64}$/.test(value);
const reportSource=(manifest:any)=>({
 runId:manifest.runId,versions:manifest.versions,redaction:manifest.redaction.revision,
 terminal:manifest.execution.terminal,returnedFrames:manifest.inventory.returnedFrames,
 retainedFrames:manifest.inventory.retainedFrames,recordedChecks:manifest.inventory.recordedChecks
});

function matchesManifest(run:any,frames:any[],manifest:any,kind:'Inspection'|'Export'):boolean{
 const m=manifest,inventory=m?.inventory,execution=m?.execution,source=m?.source,redaction=m?.redaction;
 const path=base+'/runs/'+encodeURIComponent(run.id),current=scope();
 if(!validId(run.id) || !m || m.revision!==EVIDENCE_MANIFEST_REVISION || m.kind!==kind || m.runId!==run.id ||
    m.scope?.workspaceId!==current.workspaceId || m.scope?.environmentId!==current.environmentId ||
    (kind==='Inspection'?m.preparationId!==null:typeof m.preparationId!=='string' || !m.preparationId.trim()) ||
    m.evaluatedAt!==run.evaluatedAt || !Number.isFinite(Date.parse(m.evaluatedAt)) ||
    m.links?.run!==path || m.links?.frames!==path+'#captured-evidence' ||
    source?.station!=='Virtual' || source.target!=='InternalReference' || source.transport!=='OwnedLoopback' ||
    !['QualifiedOriginalInventory','UnavailableOrIncomplete'].includes(source.capture) ||
    !m.versions || revisionFields.some(key=>m.versions[key]!==null && typeof m.versions[key]!=='string') ||
    typeof redaction?.revision!=='string' || !redaction.revision || redaction.aliasScope!=='run' ||
    redaction.schemaVerdictSource!=='original-wire' || redaction.opaqueErrorsOmitted!==true ||
    execution?.state!==run.state || execution.recordedGate!==run.recordedGate || execution.cleanup!==run.cleanup ||
    execution.terminal!==!['Queued','Running'].includes(run.state) ||
    !gate(m.gate) || m.verification?.gate!==m.gate || typeof m.evidenceComplete!=='boolean' ||
    !Array.isArray(frames) || frames.length>EVIDENCE_FRAME_BOUND || !Array.isArray(run.checks) ||
    inventory?.returnedFrames!==frames.length || !count(inventory.retainedFrames) || inventory.retainedFrames<frames.length ||
    inventory.truncated!==(inventory.retainedFrames>frames.length) || inventory.recordedChecks!==run.checks.length ||
    inventory.unrecordedChecks!==(run.unrecordedChecks?.length??0) || inventory.evidenceState!==run.evidenceState ||
    run.evidenceState==='Expired' || (m.gate==='Passed' && !m.evidenceComplete) ||
    (m.evidenceComplete && (!execution.terminal || source.capture!=='QualifiedOriginalInventory' ||
     inventory.truncated || !frames.length || !run.checks.length || execution.cleanup!=='Complete'))){
  return false;
 }
 const ids=new Set(frames.map(frame=>String(frame?.sequence)));
 return ids.size===frames.length && frames.every(frame=>frameId(frame?.sequence) && Array.isArray(frame.wire) &&
  (frame.runId===undefined || frame.runId===run.id)) &&
  (!m.evidenceComplete || run.checks.every((check:any)=>ids.has(String(check.frameSequence))));
}

export function verifyInspection(run:any,id:string,manifests:boolean):void{
 if(!validId(id) || run?.id!==id || !Array.isArray(run.checks) ||
    (manifests && run.evidenceState!=='Expired' && (!matchesManifest(run,run.evidenceFrames,run.evidenceManifest,'Inspection') ||
     run.verification?.gate!==run.evidenceManifest.gate))){
  throw new Error('The selected run or its evidence manifest is inconsistent. Refresh this exact run.');
 }
}

export function manifestMarkup(manifest:any):string{
 if(!manifest || manifest.revision!==EVIDENCE_MANIFEST_REVISION)return '<section class="card" style="margin-top:20px"><h2>Evidence manifest unavailable</h2><p>No compatible source manifest was returned for this observation.</p></section>';
 const m=manifest,versions=m.versions;
 return `<section class="card" style="margin-top:20px" aria-labelledby="evidence-manifest-title" data-report-source="${e(JSON.stringify(reportSource(m)))}"><h2 id="evidence-manifest-title" style="font-size:18px">Evidence source and completeness</h2><p>${m.evidenceComplete?'Complete retained evidence':'Incomplete or unavailable evidence'} · ${e(m.gate)} gate · ${e(m.inventory.returnedFrames)} frame(s) · ${e(m.inventory.recordedChecks)} recorded comparison(s).</p><p class="muted">Virtual station · Internal reference CSMS · Observed ${e(m.evaluatedAt)}</p><details><summary>Versions and source details</summary><dl><div class="kv"><dt>Observation</dt><dd>${e(m.evaluatedAt)}</dd></div><div class="kv"><dt>Evidence</dt><dd>${m.evidenceComplete?'Complete retained evidence':'Incomplete or unavailable evidence'} · ${e(m.gate)} gate</dd></div><div class="kv"><dt>Frames</dt><dd>${e(m.inventory.returnedFrames)} returned / ${e(m.inventory.retainedFrames)} retained · ${e(m.inventory.expectedFrames ?? 'Unavailable')} sealed</dd></div><div class="kv"><dt>Comparisons</dt><dd>${e(m.inventory.recordedChecks)} recorded · ${e(m.inventory.unrecordedChecks)} unrecorded · ${e(m.inventory.expectedChecks ?? 'Unavailable')} sealed</dd></div><div class="kv"><dt>Baseline / engine</dt><dd class="mono">${e(versions.baseline || 'Unavailable')}<br>${e(versions.engine || 'Unavailable')}</dd></div><div class="kv"><dt>Selected revisions</dt><dd>Model ${e(versions.model || 'Unavailable')}<br>Target ${e(versions.target || 'Unavailable')}<br>Suite ${e(versions.suite || 'Unavailable')}</dd></div><div class="kv"><dt>Redaction</dt><dd>${e(m.redaction.revision)} · Aliases scoped to this run</dd></div></dl>${!m.execution.terminal?'<div class="alert warn">Active observation · This is not a final test result.</div>':''}${m.inventory.truncated?'<div class="alert warn">The bounded evidence collection is truncated. This inspection/artifact cannot qualify as complete.</div>':''}<details><summary>Detailed evidence manifest</summary><pre style="overflow:auto">${e(JSON.stringify(m,null,2))}</pre></details></details></section>`;
}
async function readBody(response:Response):Promise<Uint8Array>{
 if(!response.body)throw new Error('The report body is unavailable. Retry explicitly.');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0,timedOut=false;
 const timer=setTimeout(()=>{timedOut=true;void reader.cancel().catch(()=>{});},15000);
 try{
  while(true){const part=await reader.read();if(timedOut)throw new Error('The report body timed out. No download was prepared. Retry explicitly.');if(part.done)break;size+=part.value.byteLength;if(size>32*1024*1024){await reader.cancel();throw new Error('This report is too large for a browser download. Inspect its retained frames in the platform.');}chunks.push(part.value);}
  const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}return body;
 }catch(error){await reader.cancel().catch(()=>{});throw error;}
 finally{clearTimeout(timer);reader.releaseLock();}
}
function verifySource(expected:any,actual:any){
 if(!expected || expected.runId!==actual.runId || expected.redaction!==actual.redaction ||
    revisionFields.some(key=>actual.versions[key]!==undefined && expected.versions[key]!==actual.versions[key]) ||
    (expected.terminal && (!actual.terminal || expected.returnedFrames!==actual.returnedFrames ||
     expected.retainedFrames!==actual.retainedFrames || expected.recordedChecks!==actual.recordedChecks))){
  throw mismatch();
 }
}

function verifyJUnit(text:string,runId:string,expected:any):void{
 if(/<!DOCTYPE/i.test(text))throw new Error('The report contains an unsupported XML declaration.');
 const doc=new DOMParser().parseFromString(text,'application/xml');
 const root=doc.documentElement,suite=root.firstElementChild;
 if(doc.querySelector('parsererror') || root.tagName!=='testsuites' || root.children.length!==1 || suite?.tagName!=='testsuite'){
  throw mismatch();
 }
 const groups=suite.querySelectorAll('properties');
 if(groups.length!==1 || groups[0].parentElement!==suite)throw mismatch();
 const props=new Map<string,string>();
 for(const property of groups[0].children){
  const key=property.getAttribute('name'),value=property.getAttribute('value');
  if(property.tagName!=='property' || !key || value===null || props.has(key))throw mismatch();
  props.set(key,value);
 }
 if(props.get('runId')!==runId)throw mismatch();
 if(!expected)return;
 const {workspaceId,environmentId}=scope();
 const number=(name:string)=>{
  const value=props.get(name);
  return value && /^(0|[1-9][0-9]*)$/.test(value)?Number(value):NaN;
 };
 const returnedFrames=number('frameCount'),retainedFrames=number('retainedFrameCount'),recordedChecks=number('recordedCheckCount');
 const complete=props.get('evidenceComplete'),qualified=props.get('gate');
 if(props.get('manifestRevision')!==EVIDENCE_MANIFEST_REVISION || props.get('workspaceId')!==workspaceId ||
    props.get('environmentId')!==environmentId || !props.get('preparationId')?.trim() ||
    props.get('evidenceSource')!=='Virtual station / internal reference / owned loopback' ||
    !gate(qualified) || !['true','false'].includes(complete??'') || !count(returnedFrames) ||
    returnedFrames>EVIDENCE_FRAME_BOUND || !count(retainedFrames) || retainedFrames<returnedFrames ||
    !count(recordedChecks) || (qualified==='Passed' && complete!=='true') ||
    (complete==='true' && (!returnedFrames || !recordedChecks || returnedFrames!==retainedFrames))){
  throw mismatch();
 }
 const versions=Object.fromEntries(['baseline','engine','policy','model','target','suite'].map(key=>{
  const value=props.get(key==='baseline'?key:key+'Revision');
  if(!value)throw mismatch();
  return [key,value==='Unavailable'?null:value];
 }));
 verifySource(expected,{runId,versions,redaction:props.get('redactionPolicy'),terminal:true,returnedFrames,retainedFrames,recordedChecks});
}

export async function requestReportDownload(anchor:HTMLAnchorElement,signal?:AbortSignal):Promise<void>{
 const route=location.pathname;
 const runId=route.split('/').pop() || '';
 const href=anchor.getAttribute('href');
 const prefix=api+'/runs/'+encodeURIComponent(runId)+'/report?format=';
 if(!validId(runId) || route!==base+'/runs/'+runId || !anchor.isConnected ||
    (href!==prefix+'json' && href!==prefix+'junit'))throw mismatch();
 const xml=href===prefix+'junit',bound=anchor.dataset.reportManifest==='true';
 const manifest=document.querySelector<HTMLElement>('[data-report-source]');
 const source=manifest?.dataset.reportSource;
 if(bound!==!!source)throw mismatch();
 const expected=source?JSON.parse(source):null;
 if(expected && expected.runId!==runId)throw mismatch();
 const response=await authorizedFetch(href,{cache:'no-store',redirect:'error',signal});
 if(!response.ok){
  await response.body?.cancel().catch(()=>{});
  const message=response.status===410?'The original evidence has expired. Refresh the run for historical results.':
   [401,404].includes(response.status)?'Current access to this run is unavailable.':
   response.status===403?'Report export access is unavailable. Retry after the entitlement is restored.':
   'The report could not be prepared. Retry explicitly.';
  throw Object.assign(new Error(message),{status:response.status});
 }
 const body=await readBody(response);let text:string;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(body);}catch{throw new Error('The report body is unreadable. No download was prepared.');}
 const contentType=(response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
 if(contentType!==(xml?'application/xml':'application/json'))throw new Error('The service returned an unexpected report format. No download was prepared.');
 if(xml)verifyJUnit(text,runId,expected);
 else{
  let value:any;
  try{value=JSON.parse(text);}catch{throw new Error('The service returned an unreadable JSON report. No download was prepared.');}
  if(value?.schemaVersion!==1 || value?.run?.id!==runId || value.redacted!==true || !Array.isArray(value.frames))throw mismatch();
  if(bound){
   const {workspaceId,environmentId}=scope();
   if(!artifactMatches(value,workspaceId,environmentId,runId) || !matchesManifest(value.run,value.frames,value.manifest,'Export'))throw mismatch();
   verifySource(expected,reportSource(value.manifest));
  }
 }
 if(signal?.aborted || !anchor.isConnected || location.pathname!==route || anchor.getAttribute('href')!==href ||
    anchor.dataset.reportManifest!==String(bound) || (bound && (!manifest?.isConnected || manifest.dataset.reportSource!==source))){
  throw new Error('The selected report changed before download. Select the current report again.');
 }
 const url=URL.createObjectURL(new Blob([body as BlobPart],{type:xml?'application/xml':'application/json'}));
 try{const download=document.createElement('a');download.href=url;download.download='run-'+runId+(xml?'.xml':'.json');download.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}

export function bindReportDownloads():void{
 const status=document.querySelector<HTMLElement>('#report-status');
 if(!status)return;
 const links=document.querySelectorAll<HTMLAnchorElement>('a[data-report-manifest]');
 const route=location.pathname;
 const root=status.closest<HTMLElement>('[data-console-screen]');
 let operation:AbortController|undefined;
 const clear=(message:string)=>{
  operation?.abort();
  operation=undefined;
  if(!status.isConnected || !root || location.pathname!==route)return;
  const back=root.querySelector<HTMLAnchorElement>('a[href^="'+base+'/traces?"], a[href="'+base+'/health"]');
  const recovery=document.createElement('section');
  recovery.className='card';
  const notice=document.createElement('h2');
  notice.tabIndex=-1;
  notice.textContent=message;
  recovery.append(notice);
  const reload=document.createElement('a');
  reload.className='button';
  reload.href=route+location.search+location.hash;
  reload.textContent='Reload this run';
  recovery.append(reload);
  if(back)recovery.append(back);
  root.replaceChildren(recovery);
  notice.focus();
 };
 const unsubscribe=onCurrentAuthUnavailable(()=>clear('Current run access is unavailable. Sign in again before reviewing this run.'));
 window.addEventListener('pagehide',()=>{operation?.abort();unsubscribe();},{once:true});
 for(const anchor of links)anchor.addEventListener('click',async event=>{
  event.preventDefault();
  if(operation || !anchor.isConnected || !status.isConnected)return;
  const controller=new AbortController();
  operation=controller;
  links.forEach(link=>link.setAttribute('aria-disabled','true'));
  status.textContent='Preparing the authorized report…';
  try{
   await requestReportDownload(anchor,controller.signal);
   if(status.isConnected && anchor.isConnected)status.textContent='Authorized report prepared; browser download requested.';
  }catch(error){
   if(!status.isConnected || controller.signal.aborted)return;
   const code=(error as {status?:number})?.status;
   if(code===410 || code===401 || code===404){
    clear(code===410?'The original evidence expired. Reload this run for historical results.':'Current access to this run is unavailable.');
    return;
   }
   status.textContent=error instanceof Error?error.message:'Report download failed.';
   if(document.activeElement===anchor || document.activeElement===document.body)status.focus();
  }finally{
   if(operation===controller){
    operation=undefined;
    links.forEach(link=>link.removeAttribute('aria-disabled'));
   }
  }
 });
}
