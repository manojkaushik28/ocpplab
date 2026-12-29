import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev042-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/suites';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const draftKey='evlab:workflow-draft@1:/w/pilot/e/local:fixture';
const fillerKey='owned-quota-probe';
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
  const controls=[...document.querySelectorAll('#suite-form button, #suite-form input, #suite-form select, #suite-form textarea')]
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
  [api]:{workspaceId:'pilot',environmentId:'local',role:'Operator',canExport:false},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [api+'/suites']:{items:[],nextCursor:null}
 };
 assert(Object.hasOwn(controlled,url.pathname));
 requests.push(url.pathname);
 await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(controlled[url.pathname])).toString('base64')});
}
const editor=selector('#suite-json'),restore=selector('#workflow-restore'),retry=selector('#workflow-retry');
const discard=selector('#workflow-discard'),status=selector('#workflow-autosave-status'),parent=selector('#suite-parent');
const currentDraft='sessionStorage.getItem('+JSON.stringify(draftKey)+')';
const stored=async()=>await evaluate(currentDraft);
const visible='!document.hidden && !!'+editor+' && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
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
 await wait('Mounted suite editor',visible);
 await layout('Initial viewport');
 assert.equal(await stored(),null);
 const fill=await evaluate(`(()=>{
  const store=sessionStorage,key=${JSON.stringify(fillerKey)};
  let low=0,high=6*1024*1024,refusals=0;
  while(high-low>1){
   const size=Math.floor((low+high)/2);
   try{store.setItem(key,'x'.repeat(size));low=size;}
   catch(error){if(error.name!=='QuotaExceededError')throw error;refusals++;high=size;}
  }
  let refusal='';
  try{store.setItem('owned-quota-check','y'.repeat(1024));store.removeItem('owned-quota-check');}
  catch(error){refusal=error.name;}
  return {fillChars:low,refusals,refusal};
 })()`);
 stage='Native quota refusal';
 samples.push(fill);
 assert(fill.fillChars>0&&fill.refusals>0&&fill.refusal==='QuotaExceededError');
 checks.push(stage);
 const name=selector('#workflow-name');
 await focus(name);
 await send('Input.insertText',{text:' local revision'});
 await wait('Quota refusal retained edits',status+'.textContent.includes("Draft storage unavailable") && !'+retry+'.hidden');
 assert.equal(await stored(),null);
 const original=await evaluate(editor+'.value');
 assert(JSON.parse(original).name.includes('local revision'));
 await layout('Quota refusal');
 await focus(status);
 await tab();
 await focusCheck('Retry at quota limit',retry);
 await enter();
 await wait('Repeated refusal retains focus',retry+'===document.activeElement && !'+retry+'.hidden');
 assert.equal(await stored(),null);
 await evaluate('sessionStorage.removeItem('+JSON.stringify(fillerKey)+')');
 await enter();
 await wait('Quota released and retry persisted',retry+'.hidden && '+status+'===document.activeElement && '+currentDraft+'!==null');
 await focusCheck('Recovery status after retry hides',status);
 const saved=JSON.parse(await stored());
 assert.equal(saved.text,original);
 assert.equal(saved.parent,'');
 await layout('Recovered quota');

 // Seed an original parent for a controlled one-shot read refusal. Browser
 // quota above used the native Storage API without a wrapper or override.
 const seeded=JSON.stringify({...saved,parent:'original-suite@7'});
 await evaluate('sessionStorage.setItem('+JSON.stringify(draftKey)+','+JSON.stringify(seeded)+')');
 const inject=await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{
  if(location.origin!==${JSON.stringify(origin)} || location.pathname!==${JSON.stringify(route)})return;
  const descriptor=Object.getOwnPropertyDescriptor(Storage.prototype,'getItem');
  Object.defineProperty(Storage.prototype,'getItem',{...descriptor,value:function(key){
   if(this===sessionStorage&&key===${JSON.stringify(draftKey)}){
    Object.defineProperty(Storage.prototype,'getItem',descriptor);
    window.ownedReadRefusals=1;
    throw new DOMException('Controlled refusal','SecurityError');
   }
   return descriptor.value.call(this,key);
  }});
 })()`});
 await send('Page.reload',{ignoreCache:true});
 await wait('Single controlled read refusal',visible+' && window.ownedReadRefusals===1 && !'+retry+'.hidden');
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:inject.identifier});
 assert.equal(await stored(),seeded);
 assert.equal(await evaluate(parent+'.value'),'');
 const initial=await evaluate(editor+'.value');
 assert.notEqual(initial,original);
 await focus(status);
 await tab();
 await focusCheck('Retry after controlled denial',retry);
 await enter();
 await wait('Regrant reveals earlier record for review',retry+'.hidden && !'+restore+'.hidden && '+status+'===document.activeElement');
 assert.equal(await stored(),seeded);
 assert.equal(await evaluate(editor+'.value'),initial);
 await layout('Explicit review');
 await focus(name);
 await send('Input.insertText',{text:' pending changes'});
 await delay(650);
 assert.equal(await stored(),seeded);
 assert(await evaluate(status+'.textContent.includes("in memory")'));
 checks.push('Editing preserves previous tab draft');
 await focus(status);
 await tab();
 await focusCheck('Explicit restore control',restore);
 await enter();
 await wait('Restored original text and parent',restore+'.hidden && '+parent+'.value==="original-suite@7" && '+editor+'===document.activeElement');
 await focusCheck('Restored editor focus',editor);
 await delay(650);
 assert.equal(await stored(),seeded);
 assert.equal(await evaluate(editor+'.value'),original);
 assert(await evaluate('document.querySelector("#suite-parent-status").textContent.includes("original-suite@7")'));
 await layout('Restored original draft');
 await focus(status);
 await tab();
 await focusCheck('Discard stored draft',discard);
 await enter();
 await wait('Discard transfers focus without changing editor',discard+'.hidden && '+status+'===document.activeElement && '+currentDraft+'===null');
 await focusCheck('Discard status focus',status);
 assert.equal(await evaluate(editor+'.value'),original);
 await layout('Discarded tab record');

 await focus(editor);
 await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4,commands:['selectAll']});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:4});
 await wait('Full JSON selection',editor+'.selectionStart===0 && '+editor+'.selectionEnd==='+editor+'.value.length');
 await send('Input.insertText',{text:'{'});
 await wait('Malformed JSON retained',editor+'.value==="{" && '+editor+'.getAttribute("aria-invalid")==="true" && '+currentDraft+'!==null');
 const invalid=await stored();
 assert.equal(JSON.parse(invalid).text,'{');
 await send('Page.reload',{ignoreCache:true});
 await wait('Malformed draft requires explicit restore',visible+' && !'+restore+'.hidden && '+editor+'.value!=="{"');
 const canvas=await evaluate('document.querySelector("#workflow-steps").textContent');
 await focus(status);
 await tab();
 await enter();
 await wait('Invalid text and original disabled canvas',editor+'.value==="{" && document.querySelector("#workflow-structured").disabled && '+editor+'.getAttribute("aria-invalid")==="true"');
 assert.equal(await evaluate('document.querySelector("#workflow-steps").textContent'),canvas);
 assert.equal(await stored(),invalid);
 await layout('Invalid restored draft');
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
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,unauthorized,writes,exceptions,protocolFailures,
  nativeQuota:true,controlledReadRefusal:true},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
