import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev025-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/health';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const scope={workspaceId:'pilot',environmentId:'local'};
const base='/w/pilot/e/local';
const observed='2026-03-20T12:00:00.000Z';
const signal={status:'Healthy',observedAt:observed,observedStatus:'Healthy',meaning:'Controlled observation'};
const delivery={state:'NotConfigured',attempts:0,nextAttemptAt:null};
const health=()=>({
 revision:'local-health-observation@1',observedAt:observed,controlApi:signal,database:signal,
 runner:{...signal,staleAfterSeconds:15,enabled:true},
 protocol:{...signal,runId:'run-one',frameSequence:'14',epoch:'epoch-one',schemaValid:true,responseKind:'CALLRESULT',
  evidenceState:'Retained original capture',heartbeatIntervalSeconds:60,staleAfterSeconds:150,runState:'Passed'},
 stations:[{...signal,id:'station-one',identity:'Fixture-01',status:'Disconnected',currentConnectionState:'Disconnected',
  recordedConnectionState:'Disconnected',registrationStatus:'Accepted',ownerLive:false,epoch:'epoch-one',
  lastBootAt:observed,lastHeartbeatAt:observed,freshUntil:null,staleAfterSeconds:150,runId:'run-one'}],
 stationsLimit:50,stationsTruncated:false,alertsLimit:20,alertsTruncated:false,
 alerts:[{runId:'run-two',id:'run-two',dedupKey:'pilot/local/run-two/run-problem',code:'CONTROLLED_TIMEOUT',
  state:'TimedOut',observedAt:observed,cleanup:'Complete',delivery}],
 workloads:{queued:0,running:0,recovering:0},
 capacity:{limits:{executing:2,online:10},workspaceReservations:{executing:0,online:0,quarantined:0},
  environmentUsage:{executingSeconds:30.5,onlineReservedSeconds:5.2,uncertainRecords:0},meaning:'Local execution only.'},
 delivery,uiStream:'Manual refresh',externalCsms:{status:'Not enabled'},ocpi:{status:'Not enabled'}
});
let fault='',role='Operator',principal='fixture',hold=null;
const checks=[],samples=[],pending=new Map(),requests=[];
let socket,session,sequence=0,stage='Connect',passed=false,problem=null;
let unauthorized=0,exceptions=0,protocolFailures=0,writes=0;
const delay=ms=>new Promise(done=>setTimeout(done,ms));
function send(method,params={},sid=session){
 return new Promise((resolve,reject)=>{
  const n=++sequence;
  const timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP_TIMEOUT'));},4000);
  pending.set(n,m=>{clearTimeout(timer);m.error?reject(Error('CDP_ERROR')):resolve(m.result);});
  socket.send(JSON.stringify({id:n,method,params,...sid?{sessionId:sid}:{}}));
 });
}
async function evaluate(expression){
 const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(result.exceptionDetails)throw Error('EVALUATION_FAILED');
 return result.result.value;
}
async function wait(label,expression){
 stage=label;
 for(let n=0;n<70;n++){
  if(protocolFailures)throw Error('CONTROLLED_RESPONSE_FAILED');
  if(await evaluate(expression)){checks.push(label);return;}
  await delay(60);
 }
 throw Error('WAIT_FAILED');
}
async function key(key,code,virtual){
 const data={key,code,windowsVirtualKeyCode:virtual};
 await send('Input.dispatchKeyEvent',{type:'keyDown',...data});
 if(code==='Enter')await send('Input.dispatchKeyEvent',{type:'char',...data,text:'\r',unmodifiedText:'\r'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',...data});
}
const tab=()=>key('Tab','Tab',9);
const enter=()=>key('Enter','Enter',13);
const selector=query=>'document.querySelector('+JSON.stringify(query)+')';
async function focus(element){
 await evaluate('(()=>{const node='+element+';node.scrollIntoView({block:"center"});node.focus();})()');
}
async function layout(label){
 stage=label;
 const sample=await evaluate(`(()=>{
  const doc=document.documentElement;
  const controls=[...document.querySelectorAll('#health-observations button, #health-observations input, #health-observations select, #health-observations button, #health-observations input, #health-observations select')]
   .filter(el=>el.checkVisibility()&&!el.disabled&&!el.closest('.table-scroll'));
  const overflow=controls.filter(el=>{const rect=el.getBoundingClientRect();return rect.left<0 || rect.right>innerWidth+1;});
  return {width:innerWidth,outer:outerWidth,dpr:devicePixelRatio,scale:visualViewport.scale,document:doc.scrollWidth,
   motion:matchMedia('(prefers-reduced-motion: reduce)').matches,controls:controls.length,overflow:overflow.length};
 })()`);
 samples.push({label,...sample});
 assert.equal(sample.outer,1280);
 assert.equal(sample.width,640);
 assert.equal(sample.dpr,2);
 assert.equal(sample.scale,1);
 assert.equal(sample.motion,true);
 assert(sample.document<=sample.width);
 assert.equal(sample.overflow,0);
 assert(sample.controls>0);
 checks.push(label);
}
async function focusCheck(label,element){
 stage=label;
 const value=await evaluate(`(()=>{
  const node=${element},css=getComputedStyle(node),rect=node.getBoundingClientRect();
  return {focused:node===document.activeElement,keyboard:node.matches(':focus-visible'),
   outline:css.outlineStyle,outlineWidth:css.outlineWidth,shadow:css.boxShadow,inside:rect.bottom>0&&rect.top<innerHeight};
 })()`);
 samples.push({label,...value});
 assert(value.focused&&value.keyboard&&value.inside);
 assert((value.outline!=='none'&&parseFloat(value.outlineWidth)>0)||value.shadow!=='none');
 checks.push(label);
}
async function intercept({requestId,request}){
 const url=new URL(request.url);
 assert(url.origin===origin);
 if(paths.includes(url.pathname)){
  assert(request.method==='GET' && !url.search);
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 assert.equal(request.method,'GET');
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture'},
  [api]:{...scope,role,canExport:false,supportsHealthObservations:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null}
 };
 let value=data[url.pathname],status=200;
 if(url.pathname===api+'/health'){
  value=health();
  const protocol=value.protocol,station=value.stations[0];
  if(fault==='stale'){
   protocol.status='Stale';protocol.observedStatus='Degraded';protocol.responseKind='CALLERROR';
   station.status='Stale';station.recordedConnectionState='Ready';
  }
  if(fault==='negative')protocol.responseKind='CALLERROR';
  if(fault==='unverified')protocol.evidenceState='Unavailable or unverified';
  if(fault==='missingFrame')protocol.frameSequence=null;
  if(fault==='missingNumbers'){
   value.workloads={queued:null};
   value.capacity.environmentUsage={executingSeconds:null,onlineReservedSeconds:undefined};
  }
  if(fault==='missingReadiness'){
   station.status='Healthy';station.currentConnectionState='Ready';station.ownerLive=null;
  }
  if(fault==='expiredReadiness'){
   station.status='Healthy';station.currentConnectionState='Ready';station.ownerLive=true;station.freshUntil=observed;
  }
  if(fault==='empty'){
   value.protocol={status:'Unknown',observedAt:null,observedStatus:'Unknown',evidenceState:'No retained observation',meaning:'No evidence.'};
   value.runner={status:'Unknown',observedAt:null,enabled:true,meaning:'No worker record.'};
   value.stations=[];value.alerts=[];
  }
  if(fault==='foreignAlert')value.alerts[0].dedupKey='other/local/run-two/run-problem';
  if(fault==='foreignScope')value.scope={...scope,environmentId:'foreign'};
  if(fault==='wrongRevision')value.revision='other';
  if(fault==='unsafeRun')value.stations[0].runId='../runs';
  if(['outage','denied','missing'].includes(fault)){
   status={outage:503,denied:403,missing:404}[fault];
   value={error:{message:'Controlled health read unavailable'}};
  }
  if(fault==='hold')await new Promise(resolve=>{hold=resolve;});
 }else assert(value);
 requests.push({path:url.pathname,verb:request.method,status,role,fault});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});


}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const panels=selector('#health-observation-panels'),refresh=selector('#refresh-health'),status=selector('#health-update-status');
const current=visible+' && '+refresh+'.getAttribute("aria-disabled")!=="true" && !'+panels+'.textContent.includes("historical;")';
const noLinks='!'+panels+'.querySelector("a")';
const stale=panels+'.textContent.includes("historical;") && '+noLinks+' && '+panels+'.textContent.includes("Last observed: Healthy")';
const denied=panels+'.textContent.includes("No health observation available") && '+noLinks+' && '+status+'.textContent.includes("access is unavailable")';
const complete=current+' && '+panels+'.querySelectorAll("a").length===5';
async function activate(){
 await focus(refresh);
 await enter();
}
async function observe(label,condition){
 await activate();
 await wait(label,current+' && '+condition);
 await focusCheck(label+' focus',refresh);
}
async function recover(){
 fault='';
 await observe('Authorized recovery restores current links',complete);
}
try{
 let version;
 for(let i=0;i<100;i++){
  try{version=await (await fetch('http://127.0.0.1:'+debug+'/json/version')).json();break;}catch{await delay(80);}
 }
 assert(version?.webSocketDebuggerUrl.startsWith('ws://127.0.0.1:'+debug+'/devtools/browser/'));
 socket=new WebSocket(version.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
 socket.on('message',data=>{
  const m=JSON.parse(data);
  if(m.id){const fn=pending.get(m.id);if(fn){pending.delete(m.id);fn(m);}return;}
  if(m.method==='Fetch.requestPaused'){
   void intercept(m.params).catch(()=>{protocolFailures++;void send('Fetch.failRequest',{requestId:m.params.requestId,errorReason:'BlockedByClient'}).catch(()=>{});});
  }
  if(m.method==='Network.requestWillBeSent'){
   const request=m.params.request;
   if(!request.url.startsWith(origin+'/'))unauthorized++;
   if(request.method!=='GET')writes++;
  }
  if(m.method==='Runtime.exceptionThrown')exceptions++;

 });
 const targets=(await send('Target.getTargets',{},null)).targetInfos.filter(v=>v.type==='page'&&v.url==='about:blank');
 assert.equal(targets.length,1);
 const target=targets[0];
 session=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true},null)).sessionId;
 for(const domain of ['Page','Runtime','Network'])await send(domain+'.enable');
 await send('Page.bringToFront');
 await send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await send('Page.navigate',{url:origin+route});
 await wait('Operator health observation',complete);
 await layout('Current health with independent sources');
 const links=await evaluate('[...'+panels+'.querySelectorAll("a")].map(a=>a.getAttribute("href"))');
 assert.deepEqual(links,['/w/pilot/e/local/runs/run-one?health=1#frame-14','/w/pilot/e/local/stations',
  '/w/pilot/e/local/stations/station-one','/w/pilot/e/local/runs/run-one?health=1','/w/pilot/e/local/runs/run-two?health=1']);
 checks.push('Scoped station, run, frame and problem links');
 await wait('Disconnected station retains original boot',panels+'.textContent.includes("Recorded: Disconnected") && '+panels+'.textContent.includes("Registration: Accepted")');
 fault='hold';
 await activate();
 await wait('No navigation during pending read',stale+' && '+refresh+'.getAttribute("aria-disabled")==="true" && '+panels+'.textContent.includes("Refreshing")');
 await enter();
 for(let n=0;n<60 && !hold;n++)await delay(20);
 assert(hold);
 hold();
 await wait('Fresh authorized response restores navigation',complete);
 assert.equal(requests.filter(row=>row.fault==='hold').length,1);
 await focusCheck('Refresh preserves keyboard focus',refresh);
 fault='outage';
 await activate();
 await wait('Failed read retains historical observations only',stale+' && '+status+'.textContent.includes("Controlled health read unavailable") && !'+panels+'.querySelector(".good,.bad,.warn .badge")');
 await focusCheck('Failure keeps keyboard focus',refresh);
 await layout('Unavailable historical observations');
 await recover();
 fault='stale';
 await observe('Stale preserves original negative signal',panels+'.textContent.includes("Last retained signal: Degraded") && '+panels+'.textContent.includes("CALLERROR") && '+panels+'.textContent.includes("Recorded: Ready") && '+panels+'.textContent.includes("Original frame 14")');
 fault='negative';
 await observe('Negative response is degraded',panels+'.textContent.includes("Degraded") && '+panels+'.textContent.includes("CALLERROR")');
 for(const scenario of ['unverified','missingFrame']){
  fault=scenario;
  await observe('Withhold '+scenario+' frame',panels+'.textContent.includes("No qualified retained frame link") && '+panels+'.textContent.includes("Unavailable or unverified") && !'+panels+'.querySelector("a[href*=frame]")');
 }
 fault='missingNumbers';
 await observe('Missing measurements remain unknown',panels+'.textContent.includes("Unknown executing seconds") && '+panels+'.textContent.includes("Unknown online reservation seconds") && !'+panels+'.textContent.includes("NaN")');
 fault='missingReadiness';
 await observe('Missing owner does not prove readiness',panels+'.querySelector("tbody").textContent.includes("Unknown")');
 fault='expiredReadiness';
 await observe('Elapsed station freshness is stale',panels+'.querySelector("tbody").textContent.includes("Stale")');
 fault='empty';
 await observe('Unknown worker and empty station and problem records',panels+'.textContent.includes("No active station configurations") && '+panels+'.textContent.includes("No recorded problem runs") && '+panels+'.textContent.includes("No retained observation") && '+panels+'.querySelectorAll("a").length===1');
 await layout('Unknown sources and no active stations');
 await recover();
 for(const scenario of ['wrongRevision','unsafeRun']){
  fault=scenario;
  await activate();
  await wait('Reject '+scenario+' response',stale+' && '+status+'.textContent.includes("incomplete")');
  await recover();
 }
 for(const scenario of ['foreignAlert','foreignScope','denied','missing']){
  fault=scenario;
  await activate();
  await wait('Remove protected values on '+scenario,denied+' && '+refresh+'.getAttribute("aria-disabled")==="false" && !'+panels+'.textContent.includes("Fixture-01")');
  await focusCheck('Denied refresh focus',refresh);
  await recover();
 }
 fault='denied';
 await activate();
 await wait('Access recovery requires original principal',denied);
 fault='';
 principal='other';
 await activate();
 await wait('Different account cannot restore prior data',denied+' && '+refresh+'.getAttribute("aria-disabled")==="false"');
 principal='fixture';
 role='Viewer';
 await activate();
 await wait('Different role must remount health',denied+' && '+refresh+'.getAttribute("aria-disabled")==="false"');
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer can inspect current scoped health',complete+' && document.querySelector("#current-role").textContent.includes("Viewer")');
 await layout('Viewer health observations');
 assert.equal(requests.filter(r=>r.verb!=='GET').length,0);
 assert.deepEqual([unauthorized,writes,exceptions,protocolFailures],[0,0,0,0]);
 stage='Complete';
 passed=true;
}catch(error){
 problem=error?.code==='ERR_ASSERTION'?'CHECK_FAILED':/^[A-Z_]{1,45}$/.test(error?.message||'')?error.message:'BROWSER_FAILURE';
}finally{
 if(socket?.readyState===WebSocket.OPEN){
  try{await send('Browser.close',{},null);}catch{}
  socket.close();
 }
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,unauthorized,writes,exceptions,protocolFailures},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
