import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev016-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/suites';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const draftKey='evlab:workflow-draft@1:/w/pilot/e/local:fixture';
const detailRoute='/w/pilot/e/local/runs/fixture-run';
let viewer=false;
const fixture={
 revision:'local-reference-fixture@2',bootStatus:'Accepted',authorizeStatus:'Blocked',
 clock:{origin:'2026-01-01T00:00:00.000Z',tickMs:750},rules:[{action:'Heartbeat',onCall:1,delayMs:25}]
};
const run={
 id:'fixture-run',createdBy:'fixture',state:'Failed',cleanup:'Uncertain',gate:'Blocked',captureIntegrity:'Incomplete',
 evidenceState:'Available',checks:[],snapshot:{suite:{name:'Controlled reference observation'},baseline:'Fixture baseline',
  engineRevision:'Fixture engine',policyRevision:'Fixture policy',seed:35,referenceFixture:{suiteRevisionId:'fixture-suite@2',definition:fixture}},
 referenceState:{phase:'Closed',registered:true,connectorStatus:'Available',transactionId:null,meterWh:123,eventOrdinal:5,
  logicalTime:'2026-01-01T00:00:03.785Z',clockMeaning:'Synthetic logical time is separate from wall time.'}
};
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
 assert(url.origin===origin&&!url.search&&request.method==='GET');
 if(paths.includes(url.pathname)){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const controlled={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role:viewer?'Viewer':'Operator',canExport:false},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [api+'/suites']:{items:[],nextCursor:null},
  [api+'/runs/fixture-run']:run,
  [api+'/runs/fixture-run/frames']:{items:[],nextCursor:null}
 };
 assert(Object.hasOwn(controlled,url.pathname));
 requests.push(url.pathname);
 await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(controlled[url.pathname])).toString('base64')});
}
const boot=selector('#reference-boot'),authorize=selector('#reference-authorize'),clock=selector('#reference-origin');
const tick=selector('#reference-tick'),rules=selector('#reference-rules'),editor=selector('#suite-json');
const restore=selector('#workflow-restore'),status=selector('#workflow-autosave-status');
const currentDraft='sessionStorage.getItem('+JSON.stringify(draftKey)+')';
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
async function replaceInput(text){
 await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4,commands:['selectAll']});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4});
 if(text)await send('Input.insertText',{text});
 else await key('Backspace','Backspace',8);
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
 await wait('Mounted reference fixture editor',visible+' && !!'+boot);
 await layout('Initial editor');
 await focus(boot);
 await tab();
 await focusCheck('Authorization selector keyboard focus',authorize);
 await tab();
 await focusCheck('Logical origin keyboard focus',clock);
 await tab();
 await focusCheck('Logical tick keyboard focus',tick);
 await replaceInput('');
 await wait('Required tick stays empty and invalid',tick+'.value==="" && '+tick+'.validity.valueMissing && JSON.parse('+editor+'.value).reference.clock.tickMs===null');
 await wait('Empty tick stored as an invalid draft',currentDraft+' && JSON.parse(JSON.parse('+currentDraft+').text).reference.clock.tickMs===null');
 await send('Page.reload',{ignoreCache:true});
 await wait('Draft awaits explicit review',visible+' && !'+restore+'?.hidden && '+tick+'?.value==="1000"');
 await focus(status);
 await tab();
 await focusCheck('Explicit review keyboard focus',restore);
 await enter();
 await wait('Restored empty tick stays invalid',tick+'.value==="" && '+tick+'.validity.valueMissing && '+editor+'===document.activeElement');
 await focusCheck('Restored editor keyboard focus',editor);
 await layout('Invalid restored tick');
 await focus(tick);
 await replaceInput('750');
 await wait('Corrected logical tick updates JSON',tick+'.validity.valid && JSON.parse('+editor+'.value).reference.clock.tickMs===750');
 await tab();
 await focusCheck('Reference rules keyboard focus',rules);
 await replaceInput('{');
 await wait('Malformed rule marked and described',rules+'.validity.customError && '+rules+'.getAttribute("aria-invalid")==="true" && '+rules+'.getAttribute("aria-describedby").includes("reference-editor-status") && document.querySelector("#reference-editor-status").textContent.includes("Repair")');
 await wait('Invalid text remains in memory',status+'.textContent.includes("Reference-rule text is invalid")');
 assert.equal(await evaluate(rules+'.value'),'{');
 await layout('Invalid rule text');
 await replaceInput(JSON.stringify(fixture.rules));
 await wait('Repaired rule updates the original draft',rules+'.validity.valid && !'+rules+'.hasAttribute("aria-invalid") && JSON.parse('+editor+'.value).reference.rules[0].delayMs===25');
 await evaluate(`(()=>{const input=${authorize};input.value='Blocked';input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('Selected rejection and timing round trip','JSON.parse('+editor+'.value).reference.authorizeStatus==="Blocked" && JSON.parse('+editor+'.value).reference.clock.tickMs===750');
 await layout('Repaired fixture');
 viewer=true;
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer cannot edit reference fixture',visible+' && !'+boot+' && !document.querySelector("#suite-form") && document.body.textContent.includes("Viewer access is read-only")');
 assert.equal(await evaluate('document.querySelectorAll("#reference-fieldset,#workflow-restore,#suite-validate").length'),0);
 await send('Page.navigate',{url:origin+detailRoute});
 await wait('Retained reference state visible',visible+' && document.body.textContent.includes("Internal reference state") && document.body.textContent.includes("Synthetic logical time is separate from wall time")');
 await wait('Original fixture and state distinct','document.body.textContent.includes("fixture-suite@2") && document.body.textContent.includes("local-reference-fixture@2") && document.body.textContent.includes("2026-01-01T00:00:03.785Z") && document.body.textContent.includes("Energy register (Wh)")');
 await layout('Read-only reference observation');
 const disclosure=selector('details:has(> summary) > summary');
 await focus(selector('#refresh-runs'));
 await tab();
 await focusCheck('Admitted fixture disclosure',disclosure);
 await enter();
 await wait('Admitted fixture expands',disclosure+'.parentElement.open && '+disclosure+'.textContent.includes("Admitted reference fixture")');
 await tab();
 const code=selector('details[open] pre');
 await focusCheck('Admitted fixture JSON keyboard region',code);
 assert(await evaluate(code+'.textContent.includes("Blocked") && '+code+'.textContent.includes("Heartbeat")'));
 assert.equal(await evaluate('document.querySelectorAll("input,textarea,#reference-fieldset,#suite-validate").length'),0);
 await layout('Expanded admitted fixture');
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
