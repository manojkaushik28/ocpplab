import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev091-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/stations';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const first='fleet-lost',second='fleet-confirmed';
const collection=api+'/fleet/deployments';
const plans={[first]:'FleetA',[second]:'FleetB'};
const attempts=new Set();
let viewer=false,afterRetry='',fault='';
const job=(id,state,revision)=>{
 const prefix=plans[id];
 const items=[1,2,3].map(ordinal=>{
  const identity=prefix+'-0'+ordinal,created=ordinal===1||state==='Complete';
  return {ordinal,identity,state:created?'Created':state==='Partial'?'Failed':'Queued',
   stationId:created?'station-'+identity:null,errorCode:created||state!=='Partial'?null:'STATE_CONFLICT'};
 });
 return {id,state,revision,plan:{prefix,count:3,siteId:'fixture-site',siteRevision:3,modelRevisionId:'model@1',targetRevisionId:'target@1'},items};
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
  const controls=[...document.querySelectorAll('#deployment-panel button, #deployment-panel input, #deployment-panel select, #fleet-query-form button, #fleet-query-form input, #fleet-query-form select')]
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
 assert(url.origin===origin);
 if(paths.includes(url.pathname)){
  assert(request.method==='GET'&&!url.search);
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const id=url.pathname.split('/').at(-1);
 let value,status=200;
 if(request.method==='POST'){
  assert(!viewer&&!url.search);
  const requested=url.pathname.split('/').at(-2);
  assert(Object.hasOwn(plans,requested)&&url.pathname===collection+'/'+requested+'/retry');
  assert.deepEqual(JSON.parse(request.postData),{revision:3});
  assert(!attempts.has(requested));
  attempts.add(requested);
  requests.push({path:url.pathname,verb:'POST'});
  if(requested===first){
   afterRetry='lost';
   await send('Fetch.failRequest',{requestId,errorReason:'ConnectionClosed'});
   return;
  }
  afterRetry='receipt';
  value={id:requested,state:'Queued',revision:4};
 }else{
  assert.equal(request.method,'GET');
  const data={
   '/api/auth/config':{mode:'development'},
   '/api/auth/session':{identity:'fixture',name:'Local fixture'},
   [api]:{workspaceId:'pilot',environmentId:'local',role:viewer?'Viewer':'Operator',canExport:false,supportsFleetInventory:true},
   '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
   [api+'/stations']:{items:[],nextCursor:null},
   [api+'/inventory/stations']:{revision:'local-fleet-inventory@1',scope:{workspaceId:'pilot',environmentId:'local'},
    items:[],returnedCount:0,matchedCount:0,nextCursor:null,
    query:{source:'Simulated',q:'',connection:'',modelRevisionId:'',targetRevisionId:'',siteId:'',tag:'',sort:'created-desc',limit:25},
    sources:[{source:'Simulated',status:'Available',meaning:'Controlled station inventory',matchedCount:0}],
    evaluatedAt:new Date().toISOString(),completeness:'Complete',pagingMeaning:'Controlled inventory'},
   [api+'/sites']:{items:[{id:'fixture-site',revision:3,name:'Fixture site',archivedAt:null}]},
   [api+'/models']:{items:[{revisionId:'model@1',name:'Fixture model',runtimeCompatible:true}]},
   [api+'/targets']:{items:[{revisionId:'target@1',name:'Fixture target'}]}
  };
  if(url.pathname===collection+'/'+id && Object.hasOwn(plans,id)){
   assert(!viewer&&!url.search);
   if(!attempts.has(id))value=job(id,'Partial',3);
   else if(afterRetry==='receipt'||fault==='poll-failure'){
    status=503;value={error:{message:'Controlled read unavailable'}};
   }else if(fault==='stale')value=job(id,'Partial',3);
   else if(fault==='complete')value=job(id,'Complete',6);
   else value=job(id,'Queued',4);
  }else{
   assert(Object.hasOwn(data,url.pathname));
   assert(!url.search||url.pathname===api+'/inventory/stations');
   value=data[url.pathname];
  }
  requests.push({path:url.pathname,verb:'GET',status});
 }
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});
}
const panel=selector('#deployment-panel'),summary=selector('#deployment-panel > summary');
const lookup=selector('#deployment-open input'),status=selector('#deployment-status'),result=selector('#deployment-result');
const refresh=selector('#deployment-read'),choices=selector('#deployment-inventory-retry');
const retry=selector('[data-deployment-action="retry"]'),receipt=selector('#deployment-retry-receipt');
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
async function open(id){
 await focus(lookup);
 await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4,commands:['selectAll']});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4});
 await send('Input.insertText',{text:id});
 await enter();
 await wait('Current partial observation '+id,retry+' && !'+retry+'.disabled && '+status+'===document.activeElement && '+status+'.textContent.includes('+JSON.stringify(id)+')');
}
async function refreshJob(){
 await focus(refresh);
 await enter();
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
   if(request.method!=='GET' && request.method!=='POST')writes++;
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
 await wait('Operator fleet inventory',visible+' && !!'+panel+' && document.querySelector("#fleet-query-status").textContent.includes("Page 1")');
 await focus(summary);
 await enter();
 await wait('Deployment choices loaded',panel+'.open && document.querySelector("#deployment-inventory-status").textContent.includes("Current returned choices")');
 await layout('Mounted deployment panel');
 await open(first);
 await focusCheck('Open deployment moves focus to observation',status);
 await wait('Exact review and created station','document.querySelector("#deployment-retry-summary").textContent.includes("FleetA-02, FleetA-03") && '+retry+'.getAttribute("aria-describedby")==="deployment-retry-summary" && '+result+'.querySelectorAll("a").length===1');
 await focus(choices);
 await enter();
 await wait('Inventory refresh keeps review visible',choices+'.getAttribute("aria-busy")==="false" && '+retry+' && !'+retry+'.disabled && '+result+'.textContent.includes("FleetA-02")');
 await layout('Partial deployment review');
 await focus(status);
 await tab();
 await focusCheck('Refresh deployment keyboard access',refresh);
 await tab();
 await focusCheck('Created station link',selector('#deployment-result a'));
 await tab();
 await focusCheck('Focused retry action',retry);
 await enter();
 await wait('Lost retry response is unresolved',status+'===document.activeElement && '+status+'.textContent.includes("old revision is not retried") && '+retry+'.disabled');
 await focusCheck('Lost receipt recovery focus',status);
 assert.equal(await evaluate(receipt+'.textContent'),'');
 assert.equal(attempts.size,1);
 const requestsAfterLoss=requests.length;
 await delay(1150);
 assert.equal(requests.length,requestsAfterLoss);
 checks.push('No automatic write or read after lost response');
 await tab();
 await focusCheck('Explicit read following lost receipt',refresh);
 await enter();
 await wait('Fresh GET finds queued original',status+'===document.activeElement && '+status+'.textContent.includes("Queued") && !'+retry);
 assert.equal(attempts.size,1);
 fault='poll-failure';
 await focus(lookup);
 await wait('Background failure retains keyboard location',result+'.getAttribute("data-stale")==="true" && '+status+'.textContent.includes("deployment") && '+lookup+'===document.activeElement');
 await layout('Stale observation after polling failure');
 fault='complete';
 await refreshJob();
 await wait('Explicit GET finds created configurations',status+'===document.activeElement && '+status+'.textContent.includes("Complete") && '+result+'.querySelectorAll("a").length===3');
 assert.equal(attempts.size,1);
 await layout('Completed configurations');
 fault='';
 await open(second);
 await focus(retry);
 await enter();
 await wait('Confirmed receipt survives failed read-back',receipt+'.textContent.includes("Revision 4") && '+status+'===document.activeElement && '+retry+'.disabled');
 await focusCheck('Failed read-back preserves keyboard recovery',status);
 assert.equal(attempts.size,2);
 afterRetry='';
 fault='stale';
 await refreshJob();
 await wait('Older GET cannot unlock retry',status+'.textContent.includes("older than the last observed revision") && '+retry+'.disabled && '+receipt+'.textContent.includes("Revision 4")');
 fault='complete';
 await refreshJob();
 await wait('Refreshed acknowledged deployment preserves receipt',status+'.textContent.includes("Complete") && '+receipt+'.textContent.includes("Revision 4") && '+result+'.querySelectorAll("a").length===3');
 assert.equal(attempts.size,2);
 await layout('Confirmed receipt and completed review');
 viewer=true;
 const before=requests.length;
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer-only fleet inventory',visible+' && !'+panel+' && document.querySelector("#fleet-query-status").textContent.includes("Page 1") && document.querySelector("#current-role").textContent.includes("Viewer")');
 assert.equal(requests.slice(before).filter(r=>r.path.includes('/fleet/deployments')).length,0);
 assert.equal(await evaluate(`document.querySelectorAll('#deployment-form,#deployment-open,[data-deployment-action],a[href$="/stations/new"]:not([hidden])').length`),0);
 await layout('Viewer fleet inventory');
 assert.equal(requests.filter(r=>r.verb==='POST').length,2);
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
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,unauthorized,writes,exceptions,protocolFailures,simulatedRetries:attempts.size},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
