import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev045-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/ocpp201';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const triple={protocol:'OCPP 2.0.1',baselineId:'ocpp201-ed4-errata-2026-11-app15',profile:'local-ocpp201-internal@1'};
const capability=()=>({
 format:'local-ocpp201-capability@1',...triple,workspaceId:'pilot',environmentId:'local',
 evaluatedAt:new Date().toISOString(),validForMs:30000,source:{state:'Available',reasonCode:null},
 qualification:'InternalFiveActionSubset',actions:['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'],
 formats:{model:'local-ocpp201-model@1',suite:'local-ocpp201-suite@1'},runnerEnabled:false,canExport:false,
 allowedOperations:['stations201.list','runs201.list','runs201.get','runs201.frames']
});
const first='run-one',second='run-two';
const runRow=id=>({id,stationId:'station-one',suiteRevisionId:'suite@1',qualification:'NotEvaluated',evidenceState:'Available',
 recorded:{state:'Failed',gate:'Blocked',cleanup:'Uncertain'}});
const list=(kind,items)=>({format:'local-ocpp201-'+kind+'-list@1',...triple,items,returnedCount:items.length,matchedCount:items.length,truncated:false});
const run=id=>({format:'local-ocpp201-run-resource@1',...triple,id,result:{
 format:'local-ocpp201-run-result@1',...triple,recorded:runRow(id).recorded,current:{gate:'Blocked',evaluatedAt:new Date().toISOString(),reasons:['CONTROLLED_PARTIAL_SOURCE']},
 source:{state:'Available',integrity:'Unproven'},provenance:{wholeInventoryVerified:false},capture:{state:'Incomplete'},
 delivery:{totalCores:1,acknowledged:0,queued:0,disposed:0,unconfirmed:1,activeTransactions:0},
 comparisonCoverage:{planned:1,recorded:1,failed:1,inconclusive:0,missing:0,unexpected:0,unproven:0},
 checks:[{checkId:'comparison-'+id,recordedStatus:'Failed',currentStatus:'Failed',currentReason:'CONTROLLED_MISMATCH'}]
}});
const frames=id=>({format:'local-ocpp201-frame-document@1',...triple,runId:id,
 items:[{scope:{workspaceId:'pilot',environmentId:'local',runId:id},sequence:'1',epoch:'ocpp201:1',captureOrdinal:'1',
 captureRole:'Station',direction:'out',captureStage:'Written',action:'Heartbeat',schemaValid:true,
 validationReference:{kind:'payload-schema'},wire:[2,'synthetic-'+id,'Heartbeat',{}],capturedAt:new Date().toISOString()}],
 returnedCount:1,expectedCount:1,availability:'Available',reason:null});
let fault='',heldFrame=null;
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
  const controls=[...document.querySelectorAll('#main-content button, #main-content input, #main-content select, #main-content textarea')]
   .filter(el=>el.checkVisibility()&&!el.disabled);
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
 assert(url.origin===origin&&!url.search&&request.method==='GET');
 if(paths.includes(url.pathname)){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const base=api+'/ocpp201/';
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role:'Viewer',canExport:false,ocpp201:capability()},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [base+'stations']:list('station',[]),
  [base+'runs']:list('run',[runRow(first),runRow(second)]),
  [base+'runs/'+first]:run(first),
  [base+'runs/'+second]:run(second),
  [base+'runs/'+first+'/frames']:frames(first),
  [base+'runs/'+second+'/frames']:frames(second)
 };
 assert(Object.hasOwn(data,url.pathname));
 const frame=url.pathname.endsWith('/frames');
 const detail=url.pathname===base+'runs/'+second;
 const status=frame&&fault==='expiry'?410:frame&&fault==='denial'?403:detail&&fault==='unavailable'?503:frame&&fault==='frame-error'?503:200;
 const value=status===200?data[url.pathname]:{error:{code:'FIXTURE_UNAVAILABLE',message:'Controlled source unavailable.'}};
 requests.push({path:url.pathname,status});
 const reply=()=>send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});
 if(frame&&fault==='hold'){
  assert(!heldFrame);
  heldFrame=reply;
  return;
 }
 await reply();
}
const runs=selector('[data-section="runs"]');
const firstButton=selector('[data-run="run-one"]'),secondButton=selector('[data-run="run-two"]');
const detail=selector('[data-run-detail]'),framePanel=selector('[data-run-frames]'),runStatus=selector('[data-runs-status]');
const frameButton=selector('[data-frames]'),retry=selector('[data-run-retry]'),frameHeading=selector('[data-run-frames] h3');
const refresh=selector('[data-cap-refresh]');
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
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
 await wait('Mounted scoped workspace',visible+' && !!'+firstButton+' && !!'+secondButton);
 assert(await evaluate('!document.querySelector("[data-create-station],[data-create-run],[data-cancel],[data-report]")'));
 await layout('Viewer workspace');
 await focus(selector('[data-section="stations"]'));
 await tab();
 await focusCheck('Runs tab access',runs);
 await enter();
 await wait('Runs panel and heading','!document.querySelector("[data-panel=runs]").hidden && document.activeElement.matches("h2")');
 await tab();
 await tab();
 await focusCheck('Run list keyboard region',selector('[data-runs] .table-scroll'));
 await tab();
 await focusCheck('Original run selection',firstButton);
 await enter();
 await wait('Current result and historic outcome',detail+'.textContent.includes("Current evidence gate") && '+detail+'.textContent.includes("Recorded Failed") && '+detail+'.textContent.includes("Uncertain")');
 await layout('Selected run result');
 await focus(retry);
 await tab();
 await focusCheck('Retained frame request',frameButton);
 await enter();
 await wait('Original frame inventory',framePanel+'.textContent.includes("1 returned / 1 expected") && '+frameHeading+'===document.activeElement');
 await tab();
 await focusCheck('Frame inventory keyboard region',selector('[data-run-frames] .table-scroll'));
 await tab();
 const disclosure=selector('[data-run-frames] summary');
 await focusCheck('Frame provenance disclosure',disclosure);
 await enter();
 await wait('Exact frame disclosure',disclosure+'.parentElement.open && '+framePanel+'.textContent.includes("synthetic-run-one")');
 await tab();
 await focusCheck('Original redacted JSON',selector('[data-run-frames] pre'));
 await layout('Expanded original frame');
 fault='frame-error';
 await focus(frameButton);
 await enter();
 await wait('Failed frame read retains stale observation',framePanel+'.getAttribute("data-stale")==="true" && '+framePanel+'.textContent.includes("current availability unverified") && '+runStatus+'===document.activeElement && !'+frameButton+'.disabled');
 await focusCheck('Frame error announcement',runStatus);
 fault='';
 await focus(frameButton);
 await enter();
 await wait('Explicit frame retry',framePanel+'.getAttribute("data-stale")===null && '+frameHeading+'===document.activeElement');
 fault='hold';
 const before=requests.length;
 await focus(frameButton);
 await enter();
 for(let i=0;i<50&&!heldFrame;i++)await delay(20);
 assert(heldFrame);
 await wait('Overlapping frame read blocked',frameButton+'.disabled');
 await enter();
 assert.equal(requests.length,before+1);
 fault='unavailable';
 await focus(secondButton);
 await enter();
 await wait('Different run failed without prior controls',detail+'.textContent.includes("run-two") && !'+detail+'.textContent.includes("run-one") && !'+frameButton+' && !!'+retry+' && '+runStatus+'===document.activeElement');
 assert.equal(await evaluate(framePanel+'.textContent'),'');
 await heldFrame();
 heldFrame=null;
 await delay(120);
 assert.equal(await evaluate(framePanel+'.textContent'),'');
 checks.push('Obsolete frame ignored after selection change');
 await layout('Failed selection and recovery');
 fault='';
 await focus(retry);
 await focusCheck('Retry this exact run',retry);
 await enter();
 await wait('New run verified after retry',detail+'.textContent.includes("comparison-run-two") && !'+detail+'.textContent.includes("run-one") && !!'+frameButton+' && !'+frameButton+'.disabled');
 await focus(frameButton);
 await enter();
 await wait('Second run original frame',framePanel+'.textContent.includes("synthetic-run-two")');
 fault='unavailable';
 await focus(retry);
 await enter();
 await wait('Same run stays visibly stale',detail+'.getAttribute("data-stale")==="true" && '+detail+'.textContent.includes("Previously observed evidence gate") && '+framePanel+'.textContent.includes("Previously observed frame availability") && '+frameButton+'.disabled');
 await layout('Stale result');
 fault='';
 await focus(retry);
 await enter();
 await wait('Result refresh does not freshen frames',detail+'.getAttribute("data-stale")===null && '+framePanel+'.getAttribute("data-stale")==="true" && !'+frameButton+'.disabled');
 fault='expiry';
 await focus(frameButton);
 await enter();
 await wait('Expired frames clear private content',detail+'.textContent.includes("Original evidence expired") && !'+framePanel+'.textContent.includes("synthetic-run-two") && !'+frameButton+' && !!document.querySelector("[data-run-metadata-reload]")');
 await layout('Expired evidence');
 fault='';
 await focus(firstButton);
 await enter();
 await wait('Fresh selection after expiry',detail+'.textContent.includes("comparison-run-one") && !!'+frameButton);
 fault='denial';
 await focus(frameButton);
 await enter();
 await wait('Denial clears protected rows','!'+firstButton+' && !'+frameButton+' && !'+detail+'.textContent.includes("comparison-run-one") && document.querySelector("[data-cap-status]").textContent.includes("Protected observations were removed")');
 fault='';
 await focus(refresh);
 await enter();
 await wait('Explicit access recovery restores metadata only','!!'+firstButton+' && !'+frameButton+' && !'+detail+'.textContent.includes("comparison-run-one")');
 await layout('Recovered inventory');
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
