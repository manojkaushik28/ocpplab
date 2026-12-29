import {EVIDENCE_MANIFEST_REVISION,artifactMatches} from '../../packages/contracts/artifacts.js';
import {escapeHtml as e} from '../website/src/bridge.js';
import {authorizedFetch} from './auth.js';
import {base} from './context.js';
export function manifestMarkup(manifest:any):string{
 if(!manifest || manifest.revision!==EVIDENCE_MANIFEST_REVISION)return '<section class="card" style="margin-top:20px"><h2>Evidence manifest unavailable</h2><p>No compatible source manifest was returned for this observation.</p></section>';
 const m=manifest,versions=m.versions;
 return `<section class="card" style="margin-top:20px" aria-labelledby="evidence-manifest-title"><h2 id="evidence-manifest-title" style="font-size:18px">Evidence source and completeness</h2><p>${m.evidenceComplete?'Complete retained evidence':'Incomplete or unavailable evidence'} · ${e(m.gate)} gate · ${e(m.inventory.returnedFrames)} frame(s) · ${e(m.inventory.recordedChecks)} recorded comparison(s).</p><p class="muted">Virtual station · Internal reference CSMS · Observed ${e(m.evaluatedAt)}</p><details><summary>Versions and source details</summary><dl><div class="kv"><dt>Observation</dt><dd>${e(m.evaluatedAt)}</dd></div><div class="kv"><dt>Evidence</dt><dd>${m.evidenceComplete?'Complete retained evidence':'Incomplete or unavailable evidence'} · ${e(m.gate)} gate</dd></div><div class="kv"><dt>Frames</dt><dd>${e(m.inventory.returnedFrames)} returned / ${e(m.inventory.retainedFrames)} retained · ${e(m.inventory.expectedFrames ?? 'Unavailable')} sealed</dd></div><div class="kv"><dt>Comparisons</dt><dd>${e(m.inventory.recordedChecks)} recorded · ${e(m.inventory.unrecordedChecks)} unrecorded · ${e(m.inventory.expectedChecks ?? 'Unavailable')} sealed</dd></div><div class="kv"><dt>Baseline / engine</dt><dd class="mono">${e(versions.baseline || 'Unavailable')}<br>${e(versions.engine || 'Unavailable')}</dd></div><div class="kv"><dt>Selected revisions</dt><dd>Model ${e(versions.model || 'Unavailable')}<br>Target ${e(versions.target || 'Unavailable')}<br>Suite ${e(versions.suite || 'Unavailable')}</dd></div><div class="kv"><dt>Redaction</dt><dd>${e(m.redaction.revision)} · Aliases scoped to this run</dd></div></dl>${!m.execution.terminal?'<div class="alert warn">Active observation · This is not a final test result.</div>':''}${m.inventory.truncated?'<div class="alert warn">The bounded evidence collection is truncated. This inspection/artifact cannot qualify as complete.</div>':''}<details><summary>Detailed evidence manifest</summary><pre style="overflow:auto">${e(JSON.stringify(m,null,2))}</pre></details></details></section>`;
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
export async function requestReportDownload(anchor:HTMLAnchorElement):Promise<void>{
 const route=location.pathname;
 const href=anchor.getAttribute('href')!;
 const response=await authorizedFetch(href,{cache:'no-store',redirect:'error'});
 const body=await readBody(response);let text:string;try{text=new TextDecoder('utf-8',{fatal:true}).decode(body);}catch{throw new Error('The report body is unreadable. No download was prepared.');}
 if(!response.ok){let data:any;try{data=JSON.parse(text);}catch{throw new Error('Report retrieval failed. Retry explicitly.');}throw new Error(data.error?.message || 'Report unavailable.');}
 const xml=anchor.href.endsWith('junit'),contentType=(response.headers.get('Content-Type') || '').split(';')[0].toLowerCase();
 if(contentType!==(xml?'application/xml':'application/json'))throw new Error('The service returned an unexpected report format. No download was prepared.');
 const runId=location.pathname.split('/').pop() || '',parts=base.split('/'),workspace=parts[2],environment=parts[4];
 if(xml){
  if(/<!DOCTYPE/i.test(text))throw new Error('The report contains an unsupported XML declaration.');
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.querySelector('parsererror') || doc.documentElement.tagName!=='testsuites' || doc.querySelector('property[name="runId"]')?.getAttribute('value')!==runId)throw new Error('The service returned an invalid JUnit report. No download was prepared.');
  if(anchor.dataset.reportManifest==='true'){
   const property=(name:string)=>doc.querySelector('property[name="'+name+'"]')?.getAttribute('value');
   if(property('manifestRevision')!==EVIDENCE_MANIFEST_REVISION || property('workspaceId')!==workspace || property('environmentId')!==environment || !property('preparationId') || !['Passed','Blocked'].includes(property('gate') || '') || !['true','false'].includes(property('evidenceComplete') || ''))throw new Error('The JUnit evidence manifest is unavailable, inconsistent or incompatible.');
  }
 }else{
  let value:any;try{value=JSON.parse(text);}catch{throw new Error('The service returned an unreadable JSON report. No download was prepared.');}
  if(value?.schemaVersion!==1 || value?.run?.id!==runId || value.redacted!==true || !Array.isArray(value.frames) || anchor.dataset.reportManifest==='true' && !artifactMatches(value,workspace,environment,runId))throw new Error('The report source or manifest is inconsistent. No download was prepared.');
 }
 if(!anchor.isConnected || location.pathname!==route || anchor.getAttribute('href')!==href){
  throw new Error('The selected report changed before download. Select the current report again.');
 }
 const url=URL.createObjectURL(new Blob([body as BlobPart],{type:xml?'application/xml':'application/json'}));
 try{const download=document.createElement('a');download.href=url;download.download='run-'+runId+(xml?'.xml':'.json');download.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
