import fs from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev050-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/models';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const scope={workspaceId:'pilot',environmentId:'local'};
const {MODEL_CATALOG_REVISION,MODEL_CATALOG_SOURCE,ORIGINAL_MODEL_TEMPLATES}=createRequire(import.meta.url)(out+'/templates.cjs');
const catalog=api+'/model-catalog';
const templates=ORIGINAL_MODEL_TEMPLATES.map(item=>{
 const canonical=JSON.stringify(item.definition,(_,value)=>value && typeof value==='object' && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);
 return {...item,catalogRevision:MODEL_CATALOG_REVISION,protocol:'OCPP 1.6J',source:MODEL_CATALOG_SOURCE,
  definitionSha256:createHash('sha256').update(canonical).digest('hex'),
  claims:{topology:'Declared single virtual EVSE/connector',runtime:'Selected local OCPP 1.6J station/internal-reference subset',
   physicalCapability:'Unverified',vendorEndorsement:'Not claimed'}};
});
let role='Operator',fault='',principal='fixture';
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
  const controls=[...document.querySelectorAll('#original-model-catalog button, #original-model-catalog input, #original-model-catalog select, #model-form button, #model-form input, #model-form select')]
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
  assert(request.method==='GET'&&!url.search);
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 assert.equal(request.method,'GET');
 assert.equal(request.method,'GET');
 const query={q:'',kind:'',connectorType:'',publisher:'',protocol:'',...Object.fromEntries(url.searchParams)};
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture'},
  [api]:{...scope,role,canExport:false,supportsModelCatalog:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [api+'/models']:{items:[]}
 };
 let value=data[url.pathname],status=200;
 if(url.pathname===catalog){
  const items=templates.filter(item=>!query.q || item.title.toLowerCase().includes(query.q.toLowerCase()));
  value={revision:MODEL_CATALOG_REVISION,query,source:MODEL_CATALOG_SOURCE,items,total:items.length,inventoryMeaning:'Controlled original templates'};
  if(fault==='badCount')value.total++;
  if(fault==='wrongQuery')value.query={...query,q:'other'};
  if(fault==='omitted'){value.items=[];value.total=0;}
  if(fault==='outage'){status=503;value={error:{message:'Controlled catalog unavailable'}};}
 }else if(url.pathname.startsWith(catalog+'/')){
  value=structuredClone(templates.find(item=>item.id===url.pathname.split('/').at(-1)));
  if(fault==='wrongId')value=templates[0];
  if(fault==='wrongRevision')value.revision++;
  if(fault==='wrongDigest')value.definitionSha256='b'.repeat(64);
  if(fault==='wrongPower')value.definition.maxPowerKw=7;
  if(fault==='wrongSource')value.source.publisher='Different';
  if(fault==='denied'){status=403;value={error:{message:'Controlled role loss'}};}
  if(fault==='missing'){status=404;value={error:{message:'Controlled detail unavailable'}};}
 }else assert(value);
 requests.push({path:url.pathname,verb:request.method,status,role,fault,filter:query.q});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});


}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const review=selector('[data-review-template="original-dc-50"]'),status=selector('#model-catalog-status'),retry=selector('#model-catalog-retry');
const detail=selector('#model-catalog-detail'),results=selector('#model-catalog-results'),draft=selector('#model-form');
const submit=selector('#model-catalog-query button[type="submit"]'),query=selector('#catalog-q'),title=selector('#model-name');
const customize=selector('#catalog-customize'),confirmButton=selector('#catalog-confirm-replacement'),keep=selector('#catalog-keep-draft');
const loaded=visible+' && !!'+review+' && !'+review+'.disabled && !'+results+'.hasAttribute("data-stale")';
const absent=detail+'.hidden && '+detail+'.textContent==="" && !'+customize;
async function activate(element){
 await focus(element);
 await enter();
}
async function input(element,text){
 await focus(element);
 await send('Input.insertText',{text});
}
async function reviewCurrent(){
 await activate(review);
 await wait('Exact DC template reviewed',detail+'.textContent.includes("Original DC lab") && '+detail+'.textContent.includes("Unverified")');
 await focusCheck('Review focuses exact title',selector('#catalog-detail-title'));
}
async function retryQuery(){
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await focusCheck('Reverse Tab reaches exact retry',retry);
 fault='';
 await enter();
 await wait('Exact filters restored',loaded+' && '+retry+'.hidden && '+query+'.value==="DC"');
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
 await wait('Operator original catalog',loaded+' && !!'+draft);
 await layout('Three original templates and authored form');
 await input(title,'My original draft');
 await reviewCurrent();
 await tab();
 await focusCheck('Keyboard reaches provenance',selector('#model-catalog-detail summary'));
 await enter();
 await wait('Original provenance shows exact revision and digest',detail+'.querySelector("pre").textContent.includes("'+templates[1].definitionSha256+'") && '+detail+'.querySelector("details").open');
 await layout('Reviewed original DC definition');
 await input(query,'DC');
 await wait('Edited filters clear selection and disable stale rows',absent+' && '+review+'.disabled && '+results+'.hasAttribute("data-stale") && '+title+'.value==="My original draft"');
 await activate(submit);
 await wait('Exact DC filter',loaded+' && '+results+'.querySelectorAll("[data-review-template]").length===1');
 await reviewCurrent();
 for(const scenario of ['wrongId','wrongRevision','wrongDigest','wrongPower','wrongSource','missing']){
  fault=scenario;
  await activate(review);
  await wait('Reject '+scenario+' detail',absent+' && '+status+'.textContent.includes("Review the selected original template") && '+title+'.value==="My original draft"');
  await focusCheck('Review failure '+scenario,status);
 }
 fault='';
 await reviewCurrent();
 await activate(customize);
 await wait('Draft replacement requires confirmation',confirmButton+' && '+title+'.value==="My original draft"');
 await focusCheck('Replacement warning focus',selector('#catalog-materialization-status'));
 await tab();
 await focusCheck('Confirm replacement reachable',confirmButton);
 await tab();
 await focusCheck('Keep current draft reachable',keep);
 await enter();
 await wait('Explicit keep preserves draft',title+'.value==="My original draft" && !'+confirmButton);
 await focusCheck('Return to customize',customize);
 await enter();
 await wait('Second replacement review',confirmButton+' && '+title+'.value==="My original draft"');
 await input(title,' edited');
 await activate(confirmButton);
 await wait('Late draft edit requires new confirmation',confirmButton+' && '+title+'.value==="My original draft edited"');
 await activate(confirmButton);
 await wait('Explicit replacement copies only authored fields',title+'.value==="Original DC lab 50" && document.querySelector("#model-power").value==="50" && document.querySelector("#model-connector").value==="CCS2" && document.querySelector("#model-parent").value==="" && document.querySelector("#model-context").textContent.includes("without an original-catalog binding")');
 await focusCheck('Replacement focuses authored field',title);
 await layout('Authored copy of reviewed template');
 for(const scenario of ['wrongQuery','badCount','omitted','outage']){
  fault=scenario;
  await activate(submit);
  await wait('Reject '+scenario+' catalog',status+'.textContent.includes("Retry the same catalog query") && '+absent+' && '+review+'.disabled && '+title+'.value==="Original DC lab 50"');
  await focusCheck('Catalog failure '+scenario,status);
  await retryQuery();
 }
 fault='denied';
 await activate(review);
 const recheck=selector('#catalog-recheck');
 await wait('Denied access clears catalog and hides authored draft',absent+' && '+draft+'.hidden && !'+review+' && '+recheck);
 await focusCheck('Access loss focuses status',status);
 await tab();
 await focusCheck('Check current access',recheck);
 fault='';
 principal='different';
 await enter();
 await wait('Another account cannot recover original draft',draft+'.hidden && !'+recheck+'.disabled && '+status+'.textContent.includes("Current account or role differs")');
 principal='fixture';
 role='Viewer';
 await activate(recheck);
 await wait('Viewer cannot recover editor in place',draft+'.hidden && !'+recheck+'.disabled && '+status+'.textContent.includes("Current account or role differs")');
 role='Administrator';
 await activate(recheck);
 await wait('Same principal and write role restore current draft',loaded+' && !'+draft+'.hidden && '+title+'.value==="Original DC lab 50" && '+absent);
 await reviewCurrent();
 role='Viewer';
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer gets read-only catalog',loaded+' && !'+draft);
 await reviewCurrent();
 await wait('No materialization actions for Viewer','!'+customize+' && !document.querySelector("#catalog-create-model")');
 await layout('Viewer provenance');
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
