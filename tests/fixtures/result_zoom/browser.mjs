import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev021-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/runs/fixture-run';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const {run,frames}=await import(out+'/result.mjs');
let missing=false;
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
 assert(url.origin===origin&&!url.search&&request.method==='GET');
 if(paths.includes(url.pathname)){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const controlled={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role:'Viewer',canExport:false},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [api+'/runs/fixture-run']:run,
  [api+'/runs/fixture-run/frames']:{items:missing?frames.filter(f=>f.sequence!==6):frames,nextCursor:null,redacted:true}
 };
 assert(Object.hasOwn(controlled,url.pathname));
 requests.push(url.pathname);
 await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(controlled[url.pathname])).toString('base64')});
}
const assertion=selector('a[href="#frame-6"]');
const status=selector('#run-status'),refresh=selector('#refresh-runs');
const visible='!document.hidden && !!'+status+' && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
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
 await wait('Mounted run result',visible);
 await wait('Separate execution and cleanup outcomes','document.body.textContent.includes("Failed") && document.body.textContent.includes("Uncertain") && document.body.textContent.includes("Blocked")');
 await wait('Original cause preserved','document.body.textContent.includes("Failed · ASSERTION_MISMATCH") && document.body.textContent.includes("Cancellation was requested after the recorded execution cause") && document.body.textContent.includes("2026-12-29T10:00:30.000Z")');
 await wait('Unrecorded comparison stays planned','document.body.textContent.includes("3 recorded / 4 required") && document.body.textContent.includes("NotRun") && document.body.textContent.includes("Planned entries below do not claim a comparison")');
 const tables=await evaluate(`[...document.querySelectorAll('.table-scroll')].map(el=>({
  label:el.getAttribute('aria-label'),role:el.getAttribute('role'),tabIndex:el.tabIndex,
  width:el.clientWidth,scrollWidth:el.scrollWidth
 }))`);
 samples.push({label:'Assertion table regions',tables});
 assert.equal(tables.length,2);
 await layout('Interrupted cleanup and assertion results');
 await focus(refresh);
 await tab();
 await wait('Named planned-check region',"document.activeElement.classList.contains('table-scroll') && document.activeElement.getAttribute('role')==='region' && document.activeElement.tabIndex===0 && !!document.activeElement.getAttribute('aria-label')");
 const plannedRegion=selector('.table-scroll');
 await focusCheck('Planned checks keyboard focus',plannedRegion);
 await tab();
 const recordedRegion=selector('.table-scroll:has(a[href="#frame-6"])');
 await focusCheck('Recorded assertions keyboard focus',recordedRegion);
 assert(await evaluate(recordedRegion+'.getAttribute("role")==="region" && !!'+recordedRegion+'.getAttribute("aria-label")'));
 await tab();
 await tab();
 await tab();
 await focusCheck('Original meter evidence link',assertion);
 await wait('Expected and observed values distinct',assertion+'.closest("tr").innerText.includes("1020") && '+assertion+'.closest("tr").innerText.includes("1010") && '+assertion+'.closest("tr").innerText.includes("Failed")');
 const frame=selector('#frame-6'),summary=selector('#frame-6 summary');
 for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 samples.push(await evaluate(`({label:'Frame activation',open:${frame}.open,hash:location.hash,focused:document.activeElement===${summary},action:${summary}.textContent.includes('MeterValues')})`));
 await wait('Correct frame expanded and targeted',frame+'.open && location.hash==="#frame-6" && '+summary+'===document.activeElement && '+summary+'.textContent.includes("MeterValues")');
 await focusCheck('Original frame disclosure focus',summary);
 await layout('Opened retained evidence');
 await focus(refresh);
 await enter();
 await wait('Refresh restores exact frame and focus',visible+' && '+frame+'?.open && '+summary+'===document.activeElement && '+summary+'.textContent.includes("MeterValues")');
 await layout('Refreshed result');
 missing=true;
 const expectedReads=requests.filter(v=>v.endsWith('/frames')).length+1;
 await focus(refresh);
 await enter();
 await wait('Missing original frame exposes explicit notice',visible+' && !'+frame+' && '+status+'===document.activeElement && '+status+'.textContent.includes("linked original frame is not available")');
 await focusCheck('Unavailable evidence status',status);
 await wait('Missing assertion evidence cannot navigate to an absent frame','!'+assertion+' && document.body.textContent.includes("Frame 6 unavailable")');
 assert.equal(requests.filter(v=>v.endsWith('/frames')).length,expectedReads);
 await layout('Unavailable retained evidence');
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
