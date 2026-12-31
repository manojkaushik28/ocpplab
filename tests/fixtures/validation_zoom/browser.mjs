import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev088-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/trace-replay';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local',base=api+'/trace-imports';
const {created,reviewed,bundle,id,raw,marker,baseline,consent,acknowledge}=await import(out+'/records.mjs');
const checks=[],samples=[],pending=new Map(),requests=[];
let socket,session,sequence=0,stage='Connect',passed=false,problem=null,record=null;
let unauthorized=0,rawEscapes=0,rawPosts=0,exceptions=0,consoleLeaks=0,protocolFailures=0;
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
async function activate(text){
 const node=button(text);
 await wait('Available '+text,'!!'+node+' && !'+node+'.disabled');
 await focus(node);
 await enter();
}
async function layout(label){
 stage=label;
 const sample=await evaluate(`(()=>{
  const doc=document.documentElement;
  const controls=[...document.querySelectorAll('[data-trace-workspace] button, [data-trace-workspace] input, [data-trace-workspace] select, [data-trace-workspace] textarea')]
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
function permittedRaw(request){
 if(request.method!=='POST'||request.url!==origin+base+'/validated'||!request.postData)return false;
 try{
  const body=JSON.parse(request.postData);
  return Object.keys(body).sort().join(',')==='baselineId,consent,rawNDJSON' && body.consent===consent && body.baselineId===baseline && body.rawNDJSON===raw;
 }catch{return false;}
}
function controlled(request){
 const url=new URL(request.url),p=url.pathname;
 const body=request.postData?JSON.parse(request.postData):null;
 const header=name=>Object.entries(request.headers).find(([key])=>key.toLowerCase()===name)?.[1];
 if(request.method==='GET'){
  if(p==='/api/auth/config')return {mode:'development'};
  if(p==='/api/auth/session')return {identity:'fixture',name:'Local fixture'};
  if(p===api)return {workspaceId:'pilot',environmentId:'local',role:'Operator',canExport:true,supportsTracePayloadValidation:true};
  if(p==='/v1/workspaces/pilot/environments')return {projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]};
  if(p===base)return {items:record?[record.record]:[],limit:200,truncated:false};
  if(record&&p===base+'/'+id)return {record:record.record,bundle};
  if(record&&p===base+'/'+id+'/projection')return record;
  if(record===reviewed&&p===base+'/'+id+'/projection/export')return reviewed;
 }
 if(request.method==='POST' && p===base+'/validated'){
  assert(permittedRaw(request)&&!record&&header('idempotency-key'));
  record=created;
  rawPosts++;
  return created;
 }
 if(request.method==='POST' && p===base+'/'+id+'/projection/review'){
  assert(record===created&&header('if-match')==='"1"'&&body.acknowledge===acknowledge);
  record=reviewed;
  return reviewed;
 }
 throw Error('UNEXPECTED_CONTROLLED_REQUEST');
}
async function intercept({requestId,request}){
 const url=new URL(request.url);
 assert(url.origin===origin&&!url.search&&!request.url.includes(marker));
 if(request.method==='GET' && paths.includes(url.pathname)){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const response=JSON.stringify(controlled(request));
 assert(!response.includes(marker));
 requests.push({method:request.method,path:url.pathname});
 await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(response).toString('base64')});
}
const rawControl=selector('textarea[aria-label="Raw trace NDJSON for optional local server validation"]');
const option=selector('select[aria-label="Approved trace validation baseline"]');
const consentControl=selector('section[aria-label="Optional local transient trace validation"] input[type=checkbox]');
const ack=selector('input[aria-label="Acknowledge selected safe fields and local schema limitations"]');
const safe=selector('section[aria-label="Safe fields and schema checks"]');
const submit=button('Validate on local server');
const summary=selector('[data-trace-workspace] summary');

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
   if(request.url.includes(marker)||((request.postData||'').includes(marker)&&!permittedRaw(request)))rawEscapes++;
  }
  if(m.method==='Runtime.exceptionThrown')exceptions++;
  if(['Runtime.exceptionThrown','Runtime.consoleAPICalled'].includes(m.method)&&JSON.stringify(m.params).includes(marker))consoleLeaks++;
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
 await wait('Mounted scoped workspace','!document.hidden && !!document.querySelector("[data-trace-workspace]") && !!'+summary+' && document.body.textContent.includes("No saved imports")');
 await layout('Initial viewport');
 const ordinary=selector('textarea[aria-label="Trace text"]');
 await focus(ordinary);
 await send('Input.insertText',{text:raw});
 await activate('Review locally');
 await wait('Local review clears raw text',ordinary+'.value==="" && !document.body.textContent.includes('+JSON.stringify(marker)+')');
 assert.equal(rawPosts,0);
 await focus(summary);
 await enter();
 await wait('Optional controls expanded',summary+'.closest("details").open && '+rawControl+'.getBoundingClientRect().width>0');
 await layout('Optional form');
 await focus(option);
 await evaluate(`(()=>{const control=${option};control.value=${JSON.stringify(baseline)};control.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('Selected baseline',option+'.value==='+JSON.stringify(baseline));
 await focus(option);
 await tab();
 await focusCheck('Raw keyboard focus',rawControl);
 await send('Input.insertText',{text:raw});
 await wait('No submission without consent',submit+'.disabled && !'+consentControl+'.checked');
 assert.equal(rawPosts,0);
 await tab();
 await focusCheck('Consent keyboard focus',consentControl);
 await space();
 await wait('Explicit consent enabled',consentControl+'.checked && !'+submit+'.disabled');
 await tab();
 await focusCheck('Submit keyboard focus',submit);
 await enter();
 await wait('Quarantine and clearing',rawControl+'.value==="" && !'+consentControl+'.checked && document.body.textContent.includes("Quarantined") && document.body.textContent.includes("Only sanitized content was saved")');
 assert.equal(rawPosts,1);
 await layout('Quarantined result');
 const saved=selector('.trace-import-row button');
 await focus(saved);
 await enter();
 await activate('Inspect safe fields and schema checks');
 await wait('Sanitized fields and limits',safe+'?.textContent.includes("Valid") && '+safe+'?.textContent.includes("NotProven") && '+safe+'?.textContent.includes("NotEvaluated")');
 await layout('Retained fields');
 await focus(ack);
 await space();
 await wait('Explicit review acknowledged',ack+'.checked && !'+button('Review selected payload limitations')+'.disabled');
 await tab();
 await focusCheck('Review keyboard focus',button('Review selected payload limitations'));
 await enter();
 await wait('Current review confirmed','document.body.textContent.includes("Both review layers recorded")');
 await activate('Inspect safe fields and schema checks');
 await wait('Reviewed report available',button('Export safe fields and report')+'?.disabled===false');
 await layout('Reviewed fields');
 const privacy=await evaluate(`(async()=>{
  const marker=${JSON.stringify(marker)};
  const stores=[...Object.values(localStorage),...Object.values(sessionStorage)];
  return !document.body.textContent.includes(marker)&&!stores.some(v=>v.includes(marker))
   && !(await indexedDB.databases()).length && !(await caches.keys()).length
   && [...document.querySelectorAll('textarea')].every(node=>node.value==='');
 })()`);
 assert(privacy);
 checks.push('No marker in DOM or browser storage');
 assert.deepEqual([rawPosts,rawEscapes,unauthorized,exceptions,consoleLeaks,protocolFailures],[1,0,0,0,0,0]);
 passed=true;
 stage='Complete';
}catch(error){
 problem=error?.code==='ERR_ASSERTION'?'CHECK_FAILED':/^[A-Z_]{1,45}$/.test(error?.message||'')?error.message:'BROWSER_FAILURE';
}finally{
 if(socket?.readyState===WebSocket.OPEN){
  try{await send('Browser.close',{},null);}catch{}
  socket.close();
 }
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,rawPosts,rawEscapes,unauthorized,exceptions,consoleLeaks,protocolFailures},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
