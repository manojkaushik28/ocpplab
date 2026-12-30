import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev051-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/stations/station-one';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const scope={workspaceId:'pilot',environmentId:'local'};
const base='/w/pilot/e/local';
const station={id:'station-one',identity:'Fixture-01',archivedAt:null,revision:1,tags:[],siteId:null,source:'Simulated',
 connectionState:'Disconnected',recordedConnectionState:'Disconnected',modelRevisionId:'model-one',targetRevisionId:'internal-reference@1'};
const pathToStation=api+'/stations/'+station.id;
const endpoint=pathToStation+'/investigation';
const observed='2026-03-20T12:00:00.000Z';
const visibleRun={id:'run-one',createdAt:'2026-03-19T09:50:00.000Z',finishedAt:'2026-03-19T10:00:00.000Z',
 state:'Completed',cleanup:'Complete',gate:'Passed',recordedGate:'Passed',captureIntegrity:'Complete',evidenceState:'Available',
 runHref:base+'/runs/run-one',logsHref:base+'/traces?runId=run-one&stationId=station-one'};
const observation=()=>({
 revision:'local-station-investigation@1',scope,evaluatedAt:observed,source:'Simulated',
 station:{id:station.id,identity:station.identity,archivedAt:station.archivedAt},
 configuration:{state:'Available',modelRevisionId:'model-one',protocol:'OCPP 1.6J',kind:'AC',name:'Fixture model',
  firmwareVersion:'catalog-1',normalization:'Legacy runtime projection',meaning:'Saved virtual configuration.',
  evses:[{evseId:1,connectors:[{connectorId:1,ocpp16ConnectorId:1,connectorType:'Type2',maxPowerKw:22,powerUnit:'kW'}]}]},
 network:{state:'Disconnected',recordedState:'Disconnected',registrationStatus:'Accepted',epoch:'epoch-one',runId:'run-one',
  lastBootAt:observed,lastHeartbeatAt:observed,freshUntil:null,heartbeatIntervalSeconds:30,observedAt:observed,
  uptimeSeconds:null,meaning:'Historical boot is separate from current readiness.'},
 history:{matchedCount:1,returnedCount:1,limit:10,truncated:false,items:[{...visibleRun}],meaning:'Retained run metadata.'},
 sessions:{href:base+'/sessions?stationId=station-one',meaning:'Retained simulated sessions.'},
 unavailable:['connector-observation','diagnostics','firmware-certificates','configuration-properties','energy-flow'].map(id=>({id,title:id,meaning:'No current observation.'})),
 commands:{state:'NotImplemented',actionIds:[],runAdmissionHref:role==='Viewer'?null:base+'/runs?station=station-one',meaning:'Explicit internal run only.'}
});
let fault='',role='Operator',release=null;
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
  const controls=[...document.querySelectorAll('#station-investigation button, #station-investigation input, #station-investigation select, #station-metadata button, #station-metadata input, #station-metadata select')]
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
 assert.equal(request.method,'GET');
 assert.equal(request.method,'GET');
 assert.equal(request.method,'GET');
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{...scope,role,canExport:false,supportsStationInvestigation:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[station],nextCursor:null},
  [api+'/sites']:{items:[]},
  [pathToStation]:station
 };
 let value=data[url.pathname],status=200;
 if(url.pathname===endpoint){
  value=observation();
  const run=value.history.items[0];
  if(fault==='scope')value.scope={...scope,environmentId:'other'};
  if(fault==='wrongStation')value.station.id='station-two';
  if(fault==='incomplete')value.history.matchedCount=2;
  if(fault==='mismatchedLinks'){
   run.logsHref=base+'/traces?runId=run-one&stationId=station-two';
   run.runHref=base+'/runs/another';
   value.sessions.href=base+'/sessions?stationId=other';
   value.commands.runAdmissionHref=base+'/runs?station=other';
  }
  if(fault==='expired'){run.evidenceState='Expired';run.gate='Blocked';}
  if(fault==='old')run.finishedAt='2026-03-13T12:00:00.000Z';
  if(fault==='deadline')run.finishedAt='2026-03-13T12:00:00.850Z';
  if(fault==='archived')value.station.archivedAt=observed;
  if(fault==='missingModel' || fault==='differentProtocol'){
   value.configuration.state=fault==='missingModel'?'Unavailable':'Available';
   value.configuration.protocol=fault==='missingModel'?null:'OCPP 2.0.1';
   if(fault==='missingModel')value.configuration.evses=null;
  }
  if(fault==='empty'){
   value.history.items=[];value.history.matchedCount=0;value.history.returnedCount=0;
   value.network={state:'NeverConnected',recordedState:'NeverConnected',registrationStatus:null,epoch:null,
    runId:null,lastBootAt:null,lastHeartbeatAt:null,freshUntil:null,heartbeatIntervalSeconds:null,observedAt:null,
    uptimeSeconds:null,meaning:'No boot observation.'};
  }
  if(fault==='denied' || fault==='missing' || fault==='unavailable'){
   status={denied:403,missing:404,unavailable:503}[fault];
   value={error:{message:'Controlled read unavailable'}};
  }
  if(fault==='hold')await new Promise(resolve=>{release=resolve;});
 }else assert(value);
 requests.push({path:url.pathname,verb:request.method,status,role,fault});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});


}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const host=selector('#station-investigation'),results=selector('#investigation-results'),status=selector('#investigation-status');
const refresh=selector('#investigation-refresh'),retry=selector('#investigation-retry'),link=selector('#investigation-results [data-evidence-link] a');
const current=visible+' && '+status+'.textContent.includes("Station investigation loaded") && !'+results+'.hasAttribute("data-stale")';
const empty=results+'.textContent==="" && !'+retry+'.hidden';
const admission=selector('#investigation-results a[href*="/runs?station="]');
async function activate(element){
 await focus(element);
 await enter();
}
async function observe(label,condition){
 await activate(refresh);
 await wait(label,current+' && '+condition);
 await focusCheck(label+' focus',status);
}
async function retryCurrent(){
 fault='';
 await activate(retry);
 await wait('Retry loads exact station',current+' && !!'+link+' && '+retry+'.hidden');
 await focusCheck('Retry focus',status);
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
 await wait('Operator station investigation',current+' && !!'+link+' && !!'+admission);
 await layout('Disconnected station with retained run');
 await wait('Saved topology and historical boot remain separate',results+'.textContent.includes("22 kW configured maximum") && '+results+'.textContent.includes("Disconnected") && '+results+'.textContent.includes("Accepted") && '+results+'.textContent.includes("Uptime (seconds)Not observed")');
 const links=await evaluate('[...'+results+'.querySelectorAll("a")].map(a=>a.getAttribute("href"))');
 assert.deepEqual(links,[base+'/models',visibleRun.runHref,visibleRun.logsHref,base+'/sessions?stationId=station-one',base+'/runs?station=station-one']);
 checks.push('Exact station, run, sessions and admission targets');
 await activate(selector('#investigation-results summary'));
 await wait('Unavailable telemetry expanded',selector('#investigation-results details')+'.open');
 await focusCheck('Telemetry prerequisites focus',selector('#investigation-results summary'));
 fault='hold';
 await activate(refresh);
 await wait('In-flight refresh disables old navigation',host+'.getAttribute("aria-busy")==="true" && '+results+'.hasAttribute("data-stale") && !'+results+'.querySelector("a")');
 for(let n=0;n<60 && !release;n++)await delay(20);
 assert(release);
 release();
 await wait('Fresh links restored after successful read',current+' && !!'+link);
 fault='unavailable';
 await activate(refresh);
 await wait('Transient outage retains noninteractive stale observations',results+'.hasAttribute("data-stale") && '+results+'.textContent.includes("run-one") && !'+results+'.querySelector("a") && !'+retry+'.hidden');
 await focusCheck('Outage status focus',status);
 await tab();
 await focusCheck('Retry is next keyboard action',retry);
 fault='';
 await enter();
 await wait('Fresh exact retry restores active links',current+' && !!'+link);
 for(const scenario of ['wrongStation','scope','incomplete','denied','missing']){
  fault=scenario;
  await activate(refresh);
  await wait('Discard rejected '+scenario+' observation',empty+' && !'+refresh+'.disabled');
  await focusCheck('Rejected '+scenario+' focus',status);
  await retryCurrent();
 }
 fault='mismatchedLinks';
 await observe('Mismatched destinations withheld',results+'.querySelectorAll("a").length===1 && !'+link+' && !'+admission);
 fault='expired';
 await observe('Expired run retains metadata and recorded gate',results+'.textContent.includes("Evidence expired") && '+results+'.textContent.includes("Blocked") && '+results+'.textContent.includes("Recorded Passed") && !'+link);
 fault='old';
 await observe('Exact seven-day boundary blocks log link',results+'.textContent.includes("Evidence expired") && !'+link);
 fault='deadline';
 await observe('New evidence still has its exact log link','!!'+link);
 await focus(link);
 await focusCheck('Log link before the retention deadline',link);
 await wait('Expiry removes focused log link and blocks gate','!'+link+' && '+status+'.textContent.includes("Run evidence expired") && '+results+'.textContent.includes("Blocked")');
 await focusCheck('Expired focused link returns to status',status);
 await layout('Expired evidence and retained metadata');
 fault='missingModel';
 await observe('Missing model leaves telemetry unavailable',results+'.textContent.includes("Saved configuration · Unavailable") && !'+admission+' && !'+results+'.textContent.includes("22 kW")');
 fault='differentProtocol';
 await observe('Unsupported model cannot inherit connector claims',results+'.textContent.includes("Saved configuration · Unavailable") && !'+results+'.textContent.includes("OCPP 1.6 connector") && !'+admission);
 fault='archived';
 await observe('Archived station has no admission','!'+admission+' && !!'+link);
 fault='empty';
 await observe('No current run and no observations',results+'.textContent.includes("No run metadata exists") && '+results+'.textContent.includes("NeverConnected") && !'+link);
 await layout('Empty network and history');
 fault='';
 role='Viewer';
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer can inspect retained evidence',current+' && !!'+link+' && !'+admission+' && document.querySelector("#current-role").textContent.includes("Viewer")');
 await layout('Viewer station investigation');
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
