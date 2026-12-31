import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev024-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/traces';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const scope={workspaceId:'pilot',environmentId:'local'};
const base='/w/pilot/e/local';
const filters='?runId=run-one&stationId=station-one&action=Authorize&limit=1&mode=paused';
const traces=api+'/traces',events=api+'/events';
let fault='',hold=null,liveEvent='',reads=0;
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
  const controls=[...document.querySelectorAll('#trace-investigation button, #trace-investigation input, #trace-investigation select')]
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
  assert(request.method==='GET' && (!url.search || url.pathname+url.search===route+filters || url.pathname+url.search===route+filters+'&cursor=first' || url.pathname+url.search===route+filters+'&cursor=second'));
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 assert.equal(request.method,'GET');
 const params=Object.fromEntries(url.searchParams);
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{...scope,role:'Viewer',canExport:false,supportsTraceSnapshots:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null}
 };
 let value=data[url.pathname],status=200;
 if(url.pathname===traces){
  reads++;
  assert.equal(params.runId,'run-one');
  assert.equal(params.stationId,'station-one');
  assert.equal(params.action,'Authorize');
  assert.equal(params.limit,'1');
  assert(!params.mode);
  const next=params.cursor==='second',sequence=next?'27':'28';
  const frame={runId:'run-one',stationId:'station-one',capturedAt:new Date().toISOString(),sequence,action:'Authorize',
   epoch:'epoch-one',messageId:'msg-one',direction:'in',schemaValid:true,captureOrdinal:'2',
   requestSequence:next?null:'26',correlationState:'Unique original request',latencyMs:5,wire:[3,'msg-one',{}]};
  value={items:[frame],pageCursor:next?'second':'first',firstCursor:'first',previousCursor:next?'first':null,nextCursor:next?null:'second',
   redacted:true,retentionNote:'Controlled retained trace',querySnapshot:{revision:'local-trace-query@1',createdAt:new Date(Date.now()-1000).toISOString(),
    expiresAt:new Date(Date.now()+(fault==='deadline'?900:3600000)).toISOString(),selectedCount:2,pageOffset:next?1:0,missingOnPage:0,gap:false,truncated:false}};
  if(fault==='wrongStation')frame.stationId='station-two';
  if(fault==='wrongRun')frame.runId='run-two';
  if(fault==='wrongAction')frame.action='Heartbeat';
  if(fault==='badSequence')frame.sequence='../frame';
  if(fault==='badCount')value.querySnapshot.selectedCount=0;
  if(fault==='unredacted')value.redacted=false;
  if(fault==='expired')value.querySnapshot.expiresAt=new Date(Date.now()-1).toISOString();
  if(fault==='gap'){value.items=[];value.querySnapshot.missingOnPage=1;value.querySnapshot.gap=true;}
  if(fault==='unavailable' || fault==='denied'){
   status=fault==='denied'?403:503;
   value={error:{message:'Controlled trace read unavailable'}};
  }
  if(fault==='hold')await new Promise(resolve=>{hold=resolve;});
 }else if(url.pathname===events){
  assert.equal(params.runId,'run-one');
  const item={...scope,runId:'run-one',type:'run.changed'};
  value={snapshotUrl:api+'/runs/run-one',nextCursor:'checkpoint',items:params.cursor?[item]:[],gap:false};
  if(liveEvent==='foreign' && params.cursor)item.workspaceId='other';
 }else assert(value);
 requests.push({path:url.pathname,verb:request.method,status,fault,cursor:params.cursor??''});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});


}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const results=selector('#trace-results'),status=selector('#trace-update-status'),latest=selector('#trace-latest');
const retry=selector('#trace-retry'),interrupt=selector('#trace-interrupt'),toggle=selector('#trace-toggle'),reset=selector('#trace-reset');
const frame=selector('#trace-results a[href*="#frame-28"]'),next=selector('#trace-results nav a');
const fresh=visible+' && !!'+frame+' && !'+results+'.hasAttribute("data-stale") && '+results+'.getAttribute("aria-busy")==="false"';
const stale=results+'.hasAttribute("data-stale") && !'+results+'.querySelector("a[href]") && '+results+'.textContent.includes("Frame 28")';
async function activate(element){await focus(element);await enter();}
async function recover(){
 fault='';
 await activate(retry);
 await wait('Exact retry recovers the saved page',fresh+' && '+retry+'.hidden');
 await focusCheck('Retry returns focus to latest',latest);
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
 await send('Page.navigate',{url:origin+route+filters});
 await wait('Exact filtered trace mounted',fresh);
 await layout('Scoped redacted trace page');
 const targetsOnPage=await evaluate('[...'+results+'.querySelectorAll("a")].map(a=>a.getAttribute("href"))');
 const back=filters+'&cursor=first';
 assert.deepEqual(targetsOnPage,['/w/pilot/e/local/runs/run-one?trace='+encodeURIComponent(back)+'#frame-28',
  '/w/pilot/e/local/runs/run-one?trace='+encodeURIComponent(back)+'#frame-26',route+filters+'&cursor=second']);
 checks.push('Exact frame and original request return paths');
 await activate(next);
 await wait('Second saved page with exact cursor',visible+' && '+results+'.textContent.includes("Frame 27") && location.search.includes("cursor=second")');
 await focus(next);
 await focusCheck('First page navigation by keyboard',next);
 await activate(next);
 await wait('First page restored on exact cursor',fresh+' && location.search.includes("cursor=first")');
 fault='hold';
 await activate(latest);
 await wait('Pending manual read suspends evidence navigation',stale+' && !'+interrupt+'.hidden');
 await tab();
 await focusCheck('Stop read reachable from refresh',interrupt);
 await enter();
 await wait('Interrupted read retains stale rows only',stale+' && !'+retry+'.hidden && '+status+'.textContent.includes("Read stopped")');
 await focusCheck('Stop moves keyboard to retry',retry);
 for(let n=0;n<70 && !hold;n++)await delay(20);
 assert(hold);
 hold();
 await recover();
 for(const scenario of ['unavailable','wrongStation','wrongRun','wrongAction','badSequence','badCount','unredacted']){
  fault=scenario;
  await activate(latest);
  await wait('Reject '+scenario+' page',stale+' && !'+retry+'.hidden && '+status+'.textContent.includes("previous observation is stale")');
  await recover();
 }
 fault='gap';
 await activate(latest);
 await wait('Retention gap has no replacement frames',results+'.textContent.includes("Evidence gap: 1") && !'+frame+' && '+toggle+'.textContent==="Resume live"');
 fault='';
 await activate(latest);
 await wait('Fresh first page after retention gap',fresh);
 fault='expired';
 await activate(latest);
 await wait('Expired response requires a fresh search',status+'.textContent.includes("expired") && !'+frame+' && '+retry+'.hidden');
 assert.equal(await evaluate(reset+'.getAttribute("href")'),route+filters);
 fault='deadline';
 await activate(latest);
 await wait('Short remaining lifetime starts with valid links',fresh);
 await focus(frame);
 await focusCheck('Retained frame focused before expiry',frame);
 await wait('Expired focused frame becomes unavailable',status+'.textContent.includes("expired") && !'+frame);
 await focusCheck('Expiry moves focus to refresh latest',latest);
 fault='';
 await enter();
 await wait('Fresh observation after expiration',fresh);
 await activate(toggle);
 await wait('Resume live uses scoped event checkpoint',fresh+' && '+toggle+'.textContent==="Pause updates"');
 await focus(frame);
 await wait('Live arrivals preserve inspected table',status+'.textContent.includes("New recorded evidence") && '+latest+'.textContent==="Show new evidence"');
 await focusCheck('Live update preserves frame focus',frame);
 await activate(toggle);
 await wait('Pause preserves inspected frame',fresh+' && '+toggle+'.textContent==="Resume live" && location.search.includes("mode=paused")');
 await activate(latest);
 await wait('Explicit latest resolves pending arrival',fresh+' && '+latest+'.textContent==="Refresh latest"');
 liveEvent='foreign';
 await activate(toggle);
 await wait('Wrong scope event removes protected evidence',status+'.textContent.includes("access is unavailable") && !'+frame+' && '+toggle+'.getAttribute("aria-disabled")==="true"');
 liveEvent='';
 await activate(latest);
 await wait('Explicit access recovery',fresh);
 fault='denied';
 await activate(latest);
 await wait('Access denial clears previous frame and navigation',status+'.textContent.includes("access is unavailable") && !'+frame+' && '+retry+'.hidden');
 fault='';
 await activate(latest);
 await wait('Viewer can recover exact trace',fresh);
 await layout('Recovered paused trace page');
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
