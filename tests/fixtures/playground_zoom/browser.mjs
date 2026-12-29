import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev027-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/playground';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const baseline='controlled-ui-fixture';
const reference={schemaPath:'fixture/BootNotification',schemaSha256:'a'.repeat(64),kind:'payload-schema'};
const catalog={
 revision:'local-offline-form@1',baseline,executionActions:['BootNotification'],items:[{
  action:'BootNotification',reference,
  fields:[{name:'chargePointVendor',required:true,type:'string',maxLength:20,example:'Fixture'},
   {name:'chargePointModel',required:true,type:'string',maxLength:20,example:'Test'},
   {name:'firmwareVersion',required:false,type:'string',maxLength:50,example:'One'}],
  example:[2,'synthetic-001','BootNotification',{chargePointVendor:'Fixture',chargePointModel:'Test'}]
 },{action:'MeterValues',reference:{...reference,schemaPath:'fixture/MeterValues'},
  fields:[{name:'connectorId',required:true,type:'integer',example:1},{name:'meterValue',required:true,type:'array',example:[]}],
  example:[2,'synthetic-001','MeterValues',{connectorId:1,meterValue:[{timestamp:'2026-12-29T00:00:00Z',sampledValue:[{value:'10'}]}]}]
 },{action:'Heartbeat',reference:{...reference,schemaPath:'fixture/Heartbeat'},fields:[],example:[2,'synthetic-001','Heartbeat',{}]}]
};
let attempt=0;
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
 assert(url.origin===origin&&!url.search);
 if(request.method==='POST'){
  assert.equal(url.pathname,api+'/protocol/validate');
  const body=JSON.parse(request.postData);
  assert.equal(body.action,body.frame[2]);
  assert.deepEqual(Object.keys(body).sort(),['action','frame']);
  const valid={valid:true,offline:true,behavioralQualification:false,diagnostics:[],validationReference:reference};
  const error={error:{message:'Controlled validation unavailable.'}};
  const response=attempt===0?error:attempt===1?valid:{...valid,valid:false,diagnostics:[{field:'meterValue[0].sampledValue[0].value',message:'This field is required.'}]};
  const status=attempt++===0?503:200;
  requests.push(url.pathname);
  await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'}],
   body:Buffer.from(JSON.stringify(response)).toString('base64')});
  return;
 }
 assert.equal(request.method,'GET');
 if(paths.includes(url.pathname)){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const controlled={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role:'Operator',canExport:false,supportsOfflineForms:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [api+'/protocol/actions']:catalog
 };
 assert(Object.hasOwn(controlled,url.pathname));
 requests.push(url.pathname);
 await send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(controlled[url.pathname])).toString('base64')});
}
const action=selector('#offline-action'),editor=selector('#offline-json');
const vendor=selector('#offline-field-chargePointVendor'),model=selector('#offline-field-chargePointModel');
const optional=selector('#offline-fields summary'),check=selector('[data-offline-include="firmwareVersion"]');
const firmware=selector('#offline-field-firmwareVersion'),convert=selector('#fields-to-json');
const result=selector('#offline-result'),errorLink=selector('#offline-result a'),validate=selector('#validate-offline');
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
   if(request.method!=='GET' && request.url!==origin+api+'/protocol/validate')writes++;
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
 await wait('Mounted offline playground',visible+' && !!'+action+' && !!'+vendor+' && !!'+optional);
 await wait('No dispatch or target','!document.querySelector("[data-send],#send-offline,#offline-target") && ![...document.querySelectorAll("button")].some(b=>b.textContent==="Send")');
 await layout('Generated request fields');
 await focus(vendor);
 await tab();
 await focusCheck('Required model keyboard focus',model);
 await tab();
 await focusCheck('Optional disclosure keyboard focus',optional);
 await enter();
 await wait('Optional fields opened',optional+'.parentElement.open && '+firmware+'.disabled');
 await tab();
 await focusCheck('Inclusion checkbox',check);
 await key(' ','Space',32);
 await wait('Optional field enabled',check+'.checked && !'+firmware+'.disabled');
 await tab();
 await focusCheck('Optional field keyboard focus',firmware);
 await replaceInput('');
 await wait('Optional field left blank',firmware+'.value===""');
 await focus(optional);
 await enter();
 await wait('Optional disclosure closed','!'+optional+'.parentElement.open');
 const original=await evaluate(editor+'.value');
 await tab();
 await focusCheck('Field conversion keyboard focus',convert);
 await enter();
 await wait('Blank optional value blocks conversion',result+'===document.activeElement && '+errorLink+'?.textContent.includes("firmwareVersion")');
 assert.equal(await evaluate(editor+'.value'),original);
 await layout('Optional diagnostic');
 await tab();
 await focusCheck('Field diagnostic link',errorLink);
 await enter();
 await wait('Diagnostic reveals exact control',optional+'.parentElement.open && '+firmware+'===document.activeElement && '+firmware+'.getAttribute("aria-invalid")==="true" && '+firmware+'.getAttribute("aria-errormessage")==='+errorLink+'.id');
 await focusCheck('Reopened optional field focus',firmware);
 await replaceInput('Fixture version');
 await wait('Repair clears diagnostic markers','!'+firmware+'.hasAttribute("aria-invalid") && !'+firmware+'.hasAttribute("aria-errormessage")');
 await tab();
 await enter();
 await wait('Explicit field conversion','JSON.parse('+editor+'.value)[3].firmwareVersion==="Fixture version"');
 const edited=await evaluate(editor+'.value');
 await layout('Repaired request');
 await focus(validate);
 await enter();
 await wait('Unavailable validation preserves draft',result+'===document.activeElement && '+result+'.textContent.includes("retry explicitly")');
 assert.equal(await evaluate(editor+'.value'),edited);
 await focusCheck('Validation failure focus',result);
 await focus(validate);
 await enter();
 await wait('Explicit validation retry','document.querySelector("#offline-result").textContent.includes("no protocol message was sent")');
 assert.equal(attempt,2);
 await focus(editor);
 await send('Input.insertText',{text:' '});
 await wait('Edit clears prior verdict',result+'.textContent.includes("Draft changed")');
 await evaluate(`(()=>{const control=${action};control.value='MeterValues';control.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 const nested=selector('#offline-field-meterValue');
 const before=await evaluate(editor+'.value');
 await focus(nested);
 await replaceInput('{}');
 await tab();
 await enter();
 await wait('Wrong array shape cannot replace JSON',result+'===document.activeElement && '+errorLink+'?.textContent.includes("valid array")');
 assert.equal(await evaluate(editor+'.value'),before);
 await tab();
 await enter();
 await focusCheck('Nested field diagnostic focus',nested);
 await replaceInput('[{"timestamp":"2026-12-29T00:00:00Z","sampledValue":[{}]}]');
 await tab();
 await enter();
 await wait('Edited nested value synchronized','JSON.parse('+editor+'.value)[3].meterValue[0].sampledValue.length===1');
 await focus(validate);
 await enter();
 await wait('Controlled nested diagnostic',errorLink+'?.textContent.includes("meterValue[0].sampledValue[0].value") && '+result+'===document.activeElement');
 await tab();
 await enter();
 await focusCheck('JSON diagnostic focus',editor);
 await layout('Nested diagnostic');
 await evaluate(`(()=>{const control=${action};control.value='Heartbeat';control.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await wait('Empty request fields explicit','document.querySelector("#offline-fields").textContent.includes("no request fields") && JSON.parse('+editor+'.value)[2]==="Heartbeat"');
 await layout('Empty payload');
 assert.equal(attempt,3);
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
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,unauthorized,writes,exceptions,protocolFailures,validationRequests:attempt},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
