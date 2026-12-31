import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev026-recovery-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/runs/fixture-run';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const {detail,report,junit,expired}=await import(out+'/result.mjs');
const runPath=api+'/runs/fixture-run',downloads=[],received=[];
let role='Operator',canExport=true,fault='',release=null;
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
 assert(url.origin===origin && request.method==='GET');
 if(paths.includes(url.pathname)){
  assert(!url.search);
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role,canExport,supportsReportManifests:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [runPath]:expired
 };
 let body=data[url.pathname],status=200,format='application/json';
 if(url.pathname===runPath && url.search==='?includeEvidence=true'){
  body=structuredClone(detail);
  if(fault==='foreignRun')body.id='foreign';
  if(fault==='foreignScope')body.evidenceManifest.scope.workspaceId='foreign';
  if(fault==='wrongCount')body.evidenceManifest.inventory.returnedFrames=999;
  if(fault==='wrongFrame')body.evidenceFrames[0].runId='foreign';
  if(fault==='expired'){status=410;body={error:{code:'EVIDENCE_EXPIRED',message:'Controlled expiry'}};}
 }else if(url.pathname===runPath+'/report'){
  const xml=url.search==='?format=junit';
  assert(xml || url.search==='?format=json');
  assert(canExport && role!=='Viewer');
  body=xml?junit:structuredClone(report);
  format=xml?'application/xml':'application/json';
  if(fault==='forgedSource')body.manifest.versions.engine='Other revision';
  if(fault==='foreignReport')body.manifest.scope.environmentId='other';
  if(fault==='duplicateProperty')body=junit.replace('</properties>','<property name="runId" value="other"/></properties>');
  if(fault==='wrongGate')body=junit.replace('name="gate" value="Blocked"','name="gate" value="Passed"');
  if(fault==='wrongInventory')body=junit.replace('name="frameCount" value="6"','name="frameCount" value="2"');
  if(fault==='wrongFormat')format='text/plain';
  if(fault==='denied' || fault==='expired' || fault==='unavailable'){
   status={denied:403,expired:410,unavailable:503}[fault];
   format='application/json';
   body={error:{code:fault==='expired'?'EVIDENCE_EXPIRED':'ACCESS_DENIED',message:'Controlled report unavailable'}};
  }
  if(fault==='hold')await new Promise(resolve=>{release=resolve;});
 }else assert(body);
 requests.push({path:url.pathname,query:url.search,status,fault});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:format},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(typeof body==='string'?body:JSON.stringify(body)).toString('base64')});
}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const status=selector('#report-status'),json=selector('a[data-report-manifest][href$="json"]'),xml=selector('a[data-report-manifest][href$="junit"]');
const manifest=selector('#evidence-manifest-title'),current=visible+' && !!'+manifest+' && !!'+json+' && !!'+xml;
const locked=json+'.getAttribute("aria-disabled")==="true" && '+xml+'.getAttribute("aria-disabled")==="true"';
const unlocked=json+'.getAttribute("aria-disabled")!=="true" && '+xml+'.getAttribute("aria-disabled")!=="true"';
async function activate(element){await focus(element);await enter();}
async function reject(label,which,message){
 await activate(which);
 await wait(label,unlocked+' && '+status+'.textContent.includes('+JSON.stringify(message)+')');
 await focusCheck(label+' focus',status);
 assert.equal(downloads.length,received.length);
}
async function download(which,file,bytes){
 await activate(which);
 await wait('Request exact '+file,unlocked+' && '+status+'.textContent.includes("browser download requested")');
 for(let i=0;i<70 && !fs.existsSync(out+'/downloads/'+file);i++)await delay(40);
 assert.equal(fs.readFileSync(out+'/downloads/'+file,'utf8'),bytes);
 assert.deepEqual(downloads,[...received,file]);
 received.push(file);
 checks.push('Exact controlled bytes saved for '+file);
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
  if(m.method==='Browser.downloadWillBegin')downloads.push(m.params.suggestedFilename);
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
 fs.mkdirSync(out+'/downloads',{mode:0o700});
 await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:out+'/downloads',eventsEnabled:true},null);
 await send('Page.navigate',{url:origin+route});
 await wait('Current inspection manifest and report controls',current);
 await layout('Incomplete but available diagnostic evidence');
 await wait('Historical result remains distinct from completeness',manifest+'.parentElement.textContent.includes("Incomplete or unavailable evidence") && '+manifest+'.parentElement.textContent.includes("Blocked gate") && !!document.querySelector("#frame-6")');
 const summary=selector('[data-report-source] summary');
 await activate(summary);
 await wait('Source and versions expanded',summary+'.parentElement.open && '+summary+'.parentElement.textContent.includes("6 returned / 6 retained")');
 await focusCheck('Manifest summary focus',summary);
 const before=requests.length;
 const href=await evaluate(json+'.getAttribute("href")');
 await evaluate(json+'.setAttribute("href","/other/run?format=json")');
 const changed=selector('a[data-report-manifest][href="/other/run?format=json"]');
 await activate(changed);
 await wait('Changed path blocked before a request',status+'.textContent.includes("inconsistent")');
 await focusCheck('Changed path warning',status);
 assert.equal(requests.length,before);
 await evaluate(changed+'.setAttribute("href",'+JSON.stringify(href)+')');
 for(const scenario of ['forgedSource','foreignReport','wrongFormat','denied','unavailable']){
  fault=scenario;
  await reject('Reject '+scenario+' JSON',json,({wrongFormat:'unexpected report format',denied:'export access is unavailable',unavailable:'could not be prepared'})[scenario]??'inconsistent');
 }
 for(const scenario of ['duplicateProperty','wrongGate','wrongInventory']){
  fault=scenario;
  await reject('Reject '+scenario+' JUnit',xml,'inconsistent');
 }
 fault='hold';
 await activate(json);
 await wait('Both report formats locked during original read',locked);
 await activate(xml);
 for(let i=0;i<60 && !release;i++)await delay(20);
 assert(release);
 release();
 await wait('Original report settles',unlocked+' && '+status+'.textContent.includes("browser download requested")');
 assert.equal(requests.filter(row=>row.fault==='hold').length,1);
 for(let i=0;i<70 && !fs.existsSync(out+'/downloads/run-fixture-run.json');i++)await delay(40);
 assert.equal(fs.readFileSync(out+'/downloads/run-fixture-run.json','utf8'),JSON.stringify(report));
 assert.deepEqual(downloads,['run-fixture-run.json']);
 received.push('run-fixture-run.json');
 checks.push('Exact original JSON bytes saved');
 fault='';
 await download(xml,'run-fixture-run.xml',junit);
 await layout('Prepared controlled report');
 fault='expired';
 await activate(json);
 const recovery=selector('#main-content h2'),reload=selector('#main-content a');
 await wait('Expired export clears all protected controls',recovery+'.textContent.includes("evidence expired") && !'+manifest+' && !'+json+' && !document.querySelector("#frame-6")');
 await focusCheck('Expired report message focus',recovery);
 await tab();
 await focusCheck('Reload exact run reachable by Tab',reload);
 await enter();
 await wait('Expired summary retains historical verdict only',visible+' && document.body.textContent.includes("Evidence expired under") && !'+manifest+' && !'+json+' && !document.querySelector("#frame-6")');
 for(const scenario of ['foreignRun','foreignScope','wrongCount','wrongFrame']){
  fault=scenario;
  await send('Page.reload',{ignoreCache:true});
  await wait('Reject mismatched inspection '+scenario,'document.querySelector("[data-console-screen]")?.dataset.loadState==="error" && !'+manifest+' && !document.querySelector("#frame-6") && !'+json);
 }
 fault='';
 role='Viewer';
 canExport=false;
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer inspects original manifest without export controls',visible+' && !!'+manifest+' && !'+json+' && !'+xml+' && document.body.textContent.includes("explicit export entitlement")');
 await layout('Viewer report inspection');
 assert.deepEqual(downloads,received);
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
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,downloads,unauthorized,writes,exceptions,protocolFailures},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
