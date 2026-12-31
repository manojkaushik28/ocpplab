import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev022-cancel-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/runs/fixture-run';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const {run,frames}=await import(out+'/result.mjs');
const runPath=api+'/runs/fixture-run';
const pendingRun={...run,state:'Running',cleanup:'Pending',cancelRequested:false,executionPhase:'Cleanup',
 cleanupReason:null,recoveryReason:null,cleanupFinishedAt:null};
const executing={...pendingRun,executionPhase:'Executing',terminationState:null,terminationReason:null,terminationRecordedAt:null,
 cleanupStartedAt:null,cleanupDeadline:null,reason:null};
const queued={...executing,state:'Queued',executionPhase:'Queued'};
let current=pendingRun,role='Operator',principal='fixture',fault='',release=null;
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
 const text=code==='Enter'?'\r':code==='Space'?' ':null;
 if(text)await send('Input.dispatchKeyEvent',{type:'char',...data,text,unmodifiedText:text});
 await send('Input.dispatchKeyEvent',{type:'keyUp',...data});
}
const tab=()=>key('Tab','Tab',9);
const space=()=>key(' ','Space',32);
const enter=()=>key('Enter','Enter',13);
const selector=query=>'document.querySelector('+JSON.stringify(query)+')';
const button=text=>'[...document.querySelectorAll("button")].find(b=>b.textContent==='+JSON.stringify(text)+')';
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
 assert(url.origin===origin && !url.search);
 if(paths.includes(url.pathname)){
  assert.equal(request.method,'GET');
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role,canExport:false},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [runPath]:current,
  [runPath+'/frames']:{items:frames,nextCursor:null,redacted:true}
 };
 let body=data[url.pathname],status=200;
 if(url.pathname===runPath+'/cancel'){
  assert.equal(request.method,'POST');
  assert.equal(request.postData,'{}');
  assert.equal(Object.entries(request.headers).find(([key])=>key.toLowerCase()==='content-type')?.[1],'application/json');
  body={...current,cancelRequested:true};
  if(fault==='hold')await new Promise(resolve=>{release=resolve;});
  if(fault==='wrongRun')body.id='another-run';
  if(fault==='wrongCause')body.terminationReason='RUN_CANCELLED';
  if(fault==='unconfirmed')body.cancelRequested=false;
  if(fault==='accepted')current=body;
  if(fault==='queued'){
   body={...body,state:'Cancelled',cleanup:'Complete',gate:'Blocked',terminationState:'Cancelled',
    terminationReason:'RUN_CANCELLED',terminationRecordedAt:run.terminationRecordedAt,executionPhase:'Finished'};
   current=body;
  }
  if(fault==='finished'){
   body={...current,state:'Passed',cleanup:'Complete',cancelRequested:false,gate:'Passed',executionPhase:'Finished'};
   current=body;
  }
  if(['hold','denied','rejected','missing','ambiguous'].includes(fault)){
   status={hold:503,denied:403,rejected:409,missing:404,ambiguous:503}[fault];
   body={error:{message:'Controlled rejection'}};
   if(fault==='ambiguous')current={...current,cancelRequested:true};
  }
 }else{
  assert.equal(request.method,'GET');
  assert(body);
 }
 requests.push({path:url.pathname,verb:request.method,status,fault,role});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(body)).toString('base64')});
}
const status=selector('#run-status'),refresh=selector('#refresh-runs'),cancel=selector('#cancel-run');
const visible='!document.hidden && !!'+status+' && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const eligible=visible+' && !!'+cancel+' && !'+cancel+'.disabled && !'+refresh+'.disabled';
const locked=visible+' && '+cancel+'.disabled && !'+refresh+'.disabled';
const posts=()=>requests.filter(row=>row.verb==='POST').length;
async function activate(element){await focus(element);await enter();}
async function ready(label){
 await wait(label,eligible);
 await focusCheck(label+' focus',status);
}
async function refreshResults(){
 await activate(refresh);
 await ready('Explicit observation before another request');
}
async function reload(label,condition){
 await send('Page.reload',{ignoreCache:true});
 await wait(label,visible+' && '+condition);
}
async function refused(scenario,message){
 const before=posts();
 fault=scenario;
 await activate(cancel);
 await wait('Lock after '+scenario,locked+' && '+status+'.textContent.includes('+JSON.stringify(message)+')');
 await focusCheck('Cancellation feedback '+scenario,status);
 assert.equal(posts(),before+1);
 await evaluate(cancel+'.click()');
 assert.equal(posts(),before+1);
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
   if(request.method!=='GET' && !(request.method==='POST' && request.url===origin+runPath+'/cancel'))writes++;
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
 await wait('Owner can review active cleanup',eligible+' && '+status+'.textContent.includes("cleanup is in progress")');
 await layout('Original cause and cleanup deadline');
 fault='hold';
 await activate(cancel);
 await wait('Single request locks cancellation and refresh',cancel+'.disabled && '+refresh+'.disabled && '+status+'.textContent.includes("Requesting cancellation")');
 for(let n=0;n<70 && !release;n++)await delay(20);
 assert(release);
 await evaluate(cancel+'.click()');
 await evaluate(refresh+'.click()');
 release();
 await wait('Lost response stays unconfirmed',locked+' && '+status+'.textContent.includes("unconfirmed")');
 await focusCheck('Unconfirmed outcome focuses status',status);
 assert.equal(posts(),1);
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await focusCheck('Reverse Tab reaches explicit refresh',refresh);
 fault='';
 await enter();
 await ready('Fresh read confirms no cancellation');
 assert.equal(posts(),1);
 for(const scenario of ['wrongRun','wrongCause','unconfirmed','rejected','denied']){
  await refused(scenario,({rejected:'rejected',denied:'access is unavailable'})[scenario]??'unconfirmed');
  fault='';
  await refreshResults();
 }
 role='Viewer';
 const beforeRole=posts();
 await activate(cancel);
 await wait('Role change blocks dispatch',locked+' && '+status+'.textContent.includes("access changed")');
 assert.equal(posts(),beforeRole);
 await activate(refresh);
 await wait('Viewer who authored the run cannot cancel',visible+' && !'+cancel+' && document.querySelector("#current-role").textContent.includes("Viewer")');
 role='Operator';
 principal='other';
 await reload('Non-owner operator cannot cancel','!'+cancel+' && document.querySelector("#current-role").textContent.includes("Operator")');
 role='Administrator';
 await reload('Administrator may cancel an owned run',eligible+' && document.querySelector("#current-role").textContent.includes("Administrator")');
 await refused('ambiguous','unconfirmed');
 const beforeRead=posts();
 fault='';
 await activate(refresh);
 await wait('Current read confirms original request',locked+' && '+cancel+'.textContent==="Cancellation requested" && document.body.textContent.includes("That original cause is retained")');
 assert.equal(posts(),beforeRead);
 current=run;
 await activate(refresh);
 await wait('Cleanup remains uncertain and preserves original cause',visible+' && !'+cancel+' && '+status+'.textContent.includes("Cleanup is uncertain") && document.body.textContent.includes("Failed · ASSERTION_MISMATCH") && document.body.textContent.includes("Interrupted cleanup") && document.body.textContent.includes("2026-12-29T10:00:30.000Z")');
 await layout('Historical failure and uncertain cleanup');
 role='Operator';
 principal='fixture';
 current=pendingRun;
 await reload('Fresh active cleanup for acknowledged cancellation',eligible);
 fault='accepted';
 await activate(cancel);
 await wait('Acknowledgement does not imply completed cleanup',locked+' && '+cancel+'.textContent==="Cancellation requested" && '+status+'.textContent.includes("cleanup is in progress") && document.body.textContent.includes("That original cause is retained")');
 await focusCheck('Acknowledged result focus',status);
 assert.equal(posts(),beforeRead+1);
 current=queued;
 fault='queued';
 await reload('Queued run can be cancelled',eligible+' && '+status+'.textContent.includes("queued")');
 await activate(cancel);
 await wait('Queued cancellation has no pending cleanup',visible+' && !'+cancel+' && document.body.textContent.includes("Cancelled · RUN_CANCELLED") && document.body.textContent.includes("Complete") && document.body.textContent.includes("Blocked")');
 current=executing;
 fault='finished';
 await reload('Running before a terminal race',eligible);
 await activate(cancel);
 await wait('Already-finished run is not labelled cancelled',visible+' && !'+cancel+' && '+status+'.textContent.includes("Execution has finished") && !document.body.textContent.includes("Cancellation was requested")');
 current=executing;
 fault='missing';
 await reload('Current execution before access loss',eligible);
 await activate(cancel);
 const unavailable=selector('#main-content h2'),reloadLink=selector('#main-content a');
 await wait('Missing resource clears protected detail',unavailable+'.textContent.includes("Current access") && !'+cancel+' && !document.querySelector("#frame-6")');
 await focusCheck('Access loss focuses recovery notice',unavailable);
 await tab();
 await focusCheck('Reload exact run reachable',reloadLink);
 fault='';
 await enter();
 await wait('Explicit re-entry reads current run',eligible);
 principal='other';
 const beforeIdentity=posts();
 await activate(cancel);
 await wait('Identity change prevents posting',unavailable+'.textContent.includes("Current access") && !'+cancel+' && !document.querySelector("#frame-6")');
 assert.equal(posts(),beforeIdentity);
 assert.equal(posts(),11);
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
