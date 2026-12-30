import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev019-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/suites';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const draftKey='evlab:workflow-draft@1:/w/pilot/e/local:fixture';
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
 const text=code==='Enter'?'\r':code==='KeyR'?'r':null;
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
  const controls=[...document.querySelectorAll('#suite-form button, #suite-form input, #suite-form select, #suite-form textarea, #run-form button, #run-form select, #run-form input, #run-form textarea, #suite-status a')]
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
const original={revisionId:'heartbeat@1',name:'Original',definition:{name:'Original',steps:[{kind:'connect'},{kind:'heartbeat'}]}};
const saved=[original],posts=[];
let wrongDetail=true,failList=false,releaseValidation;
const station={id:'virtual-1',identity:'Fixture station',source:'Simulated',modelRevisionId:'model@1',targetRevisionId:'internal@1'};
async function intercept({requestId,request}){
 const url=new URL(request.url);
 assert.equal(url.origin,origin);
 if(paths.includes(url.pathname)&&request.method==='GET'&&!url.search){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const target=url.pathname+url.search;
 const controlled={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role:'Operator',canExport:false},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[station],nextCursor:null},
  [api+'/suites']:{items:saved,nextCursor:null},
  [api+'/suites?limit=200']:{items:saved,nextCursor:null},
  [api+'/runs']:{items:[],nextCursor:null}
 };
 let status=200,body;
 if(request.method==='GET'){
  if(target===api+'/suites/heartbeat%401'){
   body=wrongDetail?{...original,revisionId:'other@1'}:original;
  }else if(target===api+'/suites' && failList){
   status=503;
   body={error:{message:'List unavailable.'}};
  }else{
   assert(Object.hasOwn(controlled,target));
   body=controlled[target];
  }
 }else{
  assert.equal(request.method,'POST');
  const input=JSON.parse(request.postData);
  const key=Object.entries(request.headers).find(([name])=>name.toLowerCase()==='idempotency-key')?.[1];
  if(target===api+'/suites/validate'){
   assert.equal(key,undefined);
   await new Promise(resolve=>{releaseValidation=resolve;});
   body={valid:true,definition:input,defaultInputs:{},expandedCases:[],persisted:false,dispatched:false};
  }else{
   assert.match(key,/^[0-9a-f-]{36}$/);
   posts.push({target,key,input});
   if(target===api+'/suites/heartbeat@1/revisions'){
    assert.equal(input.name,'Revised heartbeat');
    assert.deepEqual(input.steps,original.definition.steps);
    if(saved.length===1){
     saved.push({revisionId:'heartbeat@2',name:input.name,definition:input});
     status=503;
     body={error:{message:'Response unavailable.'}};
    }else{
     assert.deepEqual(posts.at(-1),posts[0]);
     status=201;
     body=posts.length===2?{...saved[1],revisionId:'other@2'}:saved[1];
    }
   }else if(target===api+'/runs'){
    assert.deepEqual(input,{stationId:station.id,suiteRevisionId:'heartbeat@2',seed:123});
    status=409;
    body={error:{message:'Controlled admission refused for this station.'}};
   }else{
    assert.equal(target,api+'/suites');
    assert.equal(input.name,'New suite');
    assert.notEqual(key,posts[0].key);
    failList=true;
    status=201;
    body={revisionId:'new@1',name:input.name,definition:input};
   }
  }
 }
 requests.push({method:request.method,target,status});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(body)).toString('base64')});
}
const editor=selector('#suite-json'),parent=selector('#suite-parent'),name=selector('#workflow-name');
const status=selector('#suite-status'),revise=selector('.suite-revise'),exportButton=selector('.suite-export');
const submit=selector('#suite-form button[type=submit]'),validate=selector('#suite-validate');
const currentDraft='sessionStorage.getItem('+JSON.stringify(draftKey)+')';
const visible='!document.hidden && document.querySelector("[data-console-screen]")?.dataset.loadState==="ready"';
const has=(element,text)=>element+'.textContent.includes('+JSON.stringify(text)+')';
async function activate(element){
 await focus(element);
 await enter();
}
async function replaceName(text){
 await focus(name);
 await evaluate(name+'.select()');
 await send('Input.insertText',{text});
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
 await wait('Mounted suite editor',visible+' && !!'+revise);
 await layout('Initial suite editor');
 const initial=await evaluate(editor+'.value');
 await activate(revise);
 await wait('Mismatched detail rejected',has(status,'could not be verified'));
 await focusCheck('Mismatch recovery focus',status);
 assert.equal(await evaluate(editor+'.value'),initial);
 assert.equal(await evaluate(parent+'.value'),'');
 await evaluate('window.exports=0; URL.createObjectURL=()=>{window.exports++;throw Error("Unexpected export");}');
 await activate(exportButton);
 await wait('Mismatched export rejected','!'+exportButton+'.disabled && '+has(status,'could not be verified'));
 assert.equal(await evaluate('window.exports'),0);
 wrongDetail=false;
 await activate(revise);
 await wait('Exact parent loaded',parent+'.value==="heartbeat@1" && '+name+'.value==="Original"');
 await focusCheck('Revision editor focus',name);
 await replaceName('Revised heartbeat');
 await wait('Scoped draft persisted',currentDraft+'!==null && JSON.parse('+currentDraft+').text.includes("Revised heartbeat")');
 const draft=await evaluate(currentDraft);
 assert.equal(JSON.parse(draft).parent,original.revisionId);
 await layout('Edited original revision');
 await activate(validate);
 await wait('Validation in progress',validate+'.disabled');
 await activate(submit);
 await wait('Ambiguous save retained',has(status,'save could not be confirmed')+' && !'+submit+'.disabled');
 await focusCheck('Save failure focus',status);
 assert.equal(await evaluate(currentDraft),draft);
 assert(releaseValidation);
 releaseValidation();
 await wait('Late validation settled','!'+validate+'.disabled');
 assert(await evaluate(has(status,'save could not be confirmed')));
 checks.push('Late validation cannot hide a failed save');
 await activate(submit);
 await wait('Wrong family receipt retained',has(status,'saved revision could not be confirmed')+' && !'+submit+'.disabled');
 assert.equal(await evaluate(currentDraft),draft);
 assert.equal(await evaluate(parent+'.value'),original.revisionId);
 await layout('Unverified receipt');
 await activate(submit);
 await wait('Confirmed save with exact revision',has(status,'Saved heartbeat@2')+' && !!'+selector('#suite-status a'));
 await focusCheck('Confirmed save focus',status);
 assert.equal(await evaluate(currentDraft),null);
 assert.equal(await evaluate('document.querySelectorAll(".suite-revise").length'),2);
 assert.deepEqual(posts[0],posts[1]);
 assert.deepEqual(posts[0],posts[2]);
 await layout('Confirmed revision');
 await tab();
 const runLink=selector('#suite-status a');
 await focusCheck('Open test runs link',runLink);
 await enter();
 const suite=selector('#run-suite');
 await wait('Mounted run preparation',visible+' && !!'+suite+' && '+suite+'.options.length===2');
 assert.equal(await evaluate(suite+'.value'),original.revisionId);
 await focus(suite);
 await key('r','KeyR',82);
 await wait('Explicit saved revision selected',suite+'.value==="heartbeat@2"');
 await layout('Run preparation');
 await activate(selector('#run-form button[type=submit]'));
 await wait('Controlled admission refusal',has(selector('#run-status'),'Controlled admission refused'));
 await focusCheck('Admission failure focus',selector('#run-status'));
 assert.equal(await evaluate(suite+'.value'),'heartbeat@2');
 assert.equal(await evaluate(selector('#run-station')+'.value'),station.id);
 await send('Page.navigate',{url:origin+route});
 await wait('Fresh suite editor',visible+' && !!'+name);
 await replaceName('New suite');
 await activate(submit);
 const confirmation=selector('[data-console-screen] [role=status]');
 await wait('Saved despite failed refresh','document.querySelector("[data-console-screen]").dataset.loadState==="error" && '+has(confirmation,'The revision was saved'));
 await focusCheck('Refresh recovery focus',confirmation);
 assert.equal(await evaluate(currentDraft),null);
 assert.deepEqual([unauthorized,exceptions,protocolFailures,posts.length,writes],[0,0,0,5,6]);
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
  controlledSaveAttempts:4,controlledRunAttempts:1,simulatedRevisions:2,liveWrites:0},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
