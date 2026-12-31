import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev043-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/suites';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const {run,frames,catalog,selection}=await import(out+'/fixture.mjs');
const runPath=api+'/runs/'+run.id;
const runRoute=route.replace('suites','runs/'+run.id);
const reason='Inspected the original capture and transaction chronology.';
const sequences=['5','6','7','8','9','10'];
const history=[],posts=[];
let principal='reviewer',role='Administrator',fault='',release,expired=false;
const checks=[],samples=[],pending=new Map(),requests=[];
let failedTarget=null;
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
 const text=code==='Enter'?'\r':null;
 if(text)await send('Input.dispatchKeyEvent',{type:'char',...data,text,unmodifiedText:text});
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
  const controls=[...document.querySelectorAll('#case-evidence button, #case-evidence select, #case-evidence textarea, #case-history-output button, #refresh-runs')]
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
function detail(){
 const latest=fault==='olderReview'?undefined:history[0];
 const state=expired?'Expired':latest?.decision || 'NotReviewed';
 const confirmed=state==='Confirmed';
 const current={checkId:'capture-continuity',title:selection.manualChecks[0].title,required:true,independent:true,
  revision:latest?.revision || 0,state,reviewerId:latest?.reviewerId || null,reviewedAt:latest?.createdAt || null};
 const evidence={policyRevision:selection.policyRevision,selection,status:expired?'Expired':confirmed?'Qualified':latest?.decision || 'NeedsReview',
  requiredManualCount:1,confirmedManualCount:confirmed?1:0,current:[current],history:history.slice(),historyTruncated:false};
 return {...run,evidenceState:expired?'Expired':'Available',gate:confirmed?'Passed':'Blocked',catalogEvidence:evidence};
}
async function intercept({requestId,request}){
 const url=new URL(request.url);
 assert.equal(url.origin,origin);
 assert.equal(url.search,'');
 if(paths.includes(url.pathname)&&request.method==='GET'){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const target=url.pathname;
 const controlled={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role,canExport:false,supportsCaseCatalog:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [api+'/suites']:{items:[],nextCursor:null},
  [api+'/cases']:catalog,
  [runPath]:detail(),
  [runPath+'/frames']:{items:frames,nextCursor:null,redacted:true}
 };
 let status=200,body;
 const mode=fault;
 if(request.method==='GET'){
  const match=/\/cases\/([a-z-]+)\/results$/.exec(target);
  if(match){
   const caseId=match[1];
   assert.equal(target,api+'/cases/'+caseId+'/results');
   assert(catalog.items.some(item=>item.id===caseId));
   const latestRun=caseId===selection.caseId?run:null;
   const older={...run,id:'22222222-2222-4222-8222-222222222222',gate:'Passed',createdAt:'2026-12-28T10:00:00.000Z'};
   body={caseId,catalogRevision:catalog.revision,latestRun,historicalRuns:latestRun?[older]:[],
    historyLimit:20,truncated:false,meaning:'The latest run is a separate observation.'};
   if(mode==='stale')await new Promise(resolve=>{release=resolve;});
   if(mode==='wrongCase')body.caseId='registration-heartbeat';
   if(mode==='wrongRun')body.historicalRuns[0].catalogSelection={...selection,caseId:'registration-heartbeat'};
   if(mode==='denied'||mode==='offline'){
    status=mode==='denied'?403:503;
    body={error:{message:'Controlled access or transport failure.'}};
   }
  }else{
   assert(Object.hasOwn(controlled,target));
   body=controlled[target];
   if(mode==='refreshFailed'&&target===runPath){
    status=503;
    body={error:{message:'Controlled refresh failure.'}};
   }
  }
 }else{
  assert.equal(request.method,'POST');
  const withdraw=target===runPath+'/case-review/withdraw';
  assert(withdraw || target===runPath+'/case-review');
  const key=Object.entries(request.headers).find(([name])=>name.toLowerCase()==='idempotency-key')?.[1];
  assert.match(key,/^[0-9a-f-]{36}$/);
  const input=JSON.parse(request.postData);
  assert.deepEqual(input,{checkId:'capture-continuity',expectedRevision:withdraw?1:0,reason,
   ...withdraw?{}:{decision:'Confirmed',evidenceSequences:sequences}});
  posts.push({key,input,target});
  if(['denied','conflict','lost'].includes(mode)){
   status={denied:403,conflict:409,lost:503}[mode];
   body={error:{message:'Controlled refusal or lost response.'}};
  }else{
   status=201;
   const revision=input.expectedRevision+1;
   body={id:withdraw?'44444444-4444-4444-8444-444444444444':'33333333-3333-4333-8333-333333333333',
    checkId:input.checkId,decision:withdraw?'Withdrawn':'Confirmed',revision,createdAt:run.createdAt};
   if(mode==='wrongReceipt')body.revision=revision+1;
   else history.unshift({...body,reviewerId:principal,reviewerMembershipRevision:1,reason,evidenceSequences:withdraw?[]:sequences});
  }
 }
 requests.push({method:request.method,target,status,mode});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(body)).toString('base64')});
}
const output=selector('#case-history-output'),retry=selector('#case-history-output button');
const inspect=selector('[data-case-history="internal-charge"]'),other=selector('[data-case-history="registration-heartbeat"]');
const evidence=selector('#case-evidence'),form=selector('#case-review-form'),withdraw=selector('#case-withdraw-form');
const submit=selector('#case-review-form button[type=submit]'),status=selector('#case-review-status');
const reasonField=selector('#case-review-reason'),frameField=selector('#case-review-frames');
const visible='!document.hidden && document.querySelector("[data-console-screen]")?.dataset.loadState==="ready"';
const has=(element,text)=>element+'.textContent.includes('+JSON.stringify(text)+')';
async function activate(element){
 await focus(element);
 await enter();
}
async function input(element,text){
 await focus(element);
 await send('Input.insertText',{text});
}
async function openRun(label,condition){
 await send('Page.navigate',{url:origin+runRoute});
 await wait(label,visible+' && location.pathname==='+JSON.stringify(runRoute)+' && !!'+evidence+' && '+condition);
}
async function fillReview(){
 await input(frameField,sequences.join(', '));
 await input(reasonField,reason);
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
   void intercept(m.params).catch(()=>{failedTarget=m.params.request.url.startsWith(origin+'/')?new URL(m.params.request.url).pathname:'blocked';protocolFailures++;void send('Fetch.failRequest',{requestId:m.params.requestId,errorReason:'BlockedByClient'}).catch(()=>{});});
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
 await wait('Mounted catalog',visible+' && !!'+inspect);
 fault='stale';
 await activate(inspect);
 await wait('Pending older case',inspect+'.disabled');
 fault='';
 await activate(other);
 await wait('Newer empty selection',has(output,'No execution recorded'));
 assert(release);
 release();
 await wait('Old response settled','!'+inspect+'.disabled');
 assert(await evaluate(has(output,'registration-heartbeat')));
 assert.equal(await evaluate(output+'.querySelectorAll("a").length'),0);
 checks.push('Old history cannot overwrite the current case');
 fault='wrongCase';
 await activate(inspect);
 await wait('Wrong case rejected',has(output,'could not be verified')+' && !!'+retry);
 await focusCheck('Case history failure focus',output);
 await tab();
 await focusCheck('Retry case history',retry);
 fault='wrongRun';
 await enter();
 await wait('Foreign history row rejected',has(output,'could not be verified')+' && !!'+retry);
 assert.equal(await evaluate(output+'.querySelectorAll("a").length'),0);
 fault='offline';
 await activate(retry);
 await wait('Read failure enables recovery',has(output,'could not be verified')+' && !!'+retry);
 await layout('History recovery');
 fault='';
 await activate(retry);
 await wait('Latest and historical results',has(output,'Latest run')+' && '+has(output,'Historical run'));
 assert.deepEqual(await evaluate('[...'+output+'.querySelectorAll("a")].map(a=>a.pathname)'),[runRoute,runRoute.replace(run.id,'22222222-2222-4222-8222-222222222222')]);
 assert(await evaluate(has(output,'Blocked')+' && '+has(output,'Passed')));
 fault='denied';
 await activate(inspect);
 await wait('Access denial clears links',has(output,'Check workspace access')+' && !'+retry);
 assert.equal(await evaluate(output+'.querySelectorAll("a").length'),0);
 fault='';
 await activate(inspect);
 await wait('Fresh selected run',has(output,'Latest run'));
 role='Viewer';
 await openRun('Viewer cannot review','!'+form+' && !'+withdraw);
 role='Administrator';
 principal='operator';
 await openRun('Creator cannot review','!'+form+' && !'+withdraw);
 principal='reviewer';
 await openRun('Independent administrator form','!!'+form);
 await layout('Review form');
 await fillReview();
 fault='denied';
 await activate(submit);
 await wait('Denied review blocked',submit+'.disabled && '+has(status,'MFA'));
 await focusCheck('Denied review focus',status);
 assert.equal(await evaluate(reasonField+'.value'),reason);
 fault='';
 await activate(selector('#refresh-runs'));
 await wait('Refresh restores eligible form','!!'+form+' && !'+submit+'.disabled && '+reasonField+'.value===""');
 await fillReview();
 fault='conflict';
 await activate(submit);
 await wait('Conflict requires refresh',submit+'.disabled && '+has(status,'refresh this run'));
 fault='';
 await activate(selector('#refresh-runs'));
 await wait('Fresh review after conflict','!!'+form+' && !'+submit+'.disabled && '+reasonField+'.value===""');
 await fillReview();
 fault='lost';
 await activate(submit);
 await wait('Lost response freezes request',has(submit,'Retry unchanged request')+' && !'+submit+'.disabled && '+reasonField+'.disabled && '+frameField+'.disabled');
 await focusCheck('Unconfirmed event focus',status);
 await layout('Unconfirmed event');
 fault='wrongReceipt';
 await activate(submit);
 await wait('Wrong receipt cannot qualify',has(status,'could not be confirmed')+' && !'+submit+'.disabled');
 assert.equal(await evaluate(reasonField+'.value'),reason);
 assert.equal(await evaluate(frameField+'.value'),sequences.join(', '));
 fault='olderReview';
 await activate(submit);
 await wait('Old review cannot reopen the form',has(evidence,'The displayed review is older')+' && !'+form+' && !'+withdraw);
 await focusCheck('Older review recovery focus',evidence);
 fault='';
 await activate(selector('#refresh-runs'));
 await wait('Exact confirmation refreshed','!!'+withdraw+' && !'+form+' && '+has(evidence,'Qualified'));
 assert.equal(await evaluate(evidence+'.dataset.run'),run.id);
 assert.deepEqual(posts[2],posts[3]);
 assert.deepEqual(posts[2],posts[4]);
 assert.equal(await evaluate(evidence+'.querySelectorAll("details a").length'),6);
 await layout('Withdrawal form');
 expired=true;
 await openRun('Expired capture has no review or links','!'+form+' && !'+withdraw+' && '+has(evidence,'Expired'));
 assert.equal(await evaluate(evidence+'.querySelectorAll("a").length'),0);
 assert.equal(await evaluate(has(evidence,reason)),false);
 expired=false;
 await openRun('Current confirmation restored','!!'+withdraw);
 await input(selector('#case-withdraw-reason'),reason);
 fault='refreshFailed';
 await activate(selector('#case-withdraw-form button[type=submit]'));
 const confirmation=selector('[data-console-screen] [role=status]');
 await wait('Recorded withdrawal despite read failure','document.querySelector("[data-console-screen]").dataset.loadState==="error" && '+has(confirmation,'The event was recorded'));
 await focusCheck('Refresh recovery focus',confirmation);
 fault='';
 await openRun('Withdrawal blocks qualification','!!'+form+' && !'+withdraw+' && '+has(evidence,'Withdrawn'));
 assert.equal(await evaluate(form+'.dataset.revision'),'2');
 assert.equal(await evaluate(evidence+'.querySelectorAll("tbody tr").length'),2);
 assert.deepEqual([unauthorized,exceptions,protocolFailures,posts.length,writes],[0,0,0,6,6]);
 stage='Complete';
 passed=true;
}catch(error){
 problem=error?.code==='ERR_ASSERTION'?'CHECK_FAILED':/^[A-Z_]{1,45}$/.test(error?.message||'')?error.message:'BROWSER_FAILURE';
}finally{
 if(socket?.readyState===WebSocket.OPEN){
  try{await send('Browser.close',{},null);}catch{}
  socket.close();
 }
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,failedTarget,unauthorized,writes,exceptions,protocolFailures,
  controlledReviewAttempts:5,controlledWithdrawals:1,simulatedEvents:history.length,liveWrites:0},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
