import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev039-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/schedules';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const id='schedule-one',collection=api+'/schedules';
const schedule={id,name:'Morning charge',intervalSeconds:3600,revision:1,enabled:true,lastState:'Admitted',lastReason:null,
 stationId:'station-one',suiteRevisionId:'suite-one@1',credentialId:'grant-one',nextAt:'2030-01-01T11:00:00Z'};
const ticks=[
 {scheduleId:id,tickAt:'2030-01-01T10:00:00Z',state:'Admitted',reason:null,runId:'run-one'},
 {scheduleId:id,tickAt:'2030-01-01T09:00:00Z',state:'Skipped',reason:'SCHEDULE_OVERLAP',runId:null},
 {scheduleId:id,tickAt:'2030-01-01T08:00:00Z',state:'Pending',reason:null,runId:null}
];
const grant={id:'grant-one',generation:1,name:'Owner grant',roleCeiling:'Operator',scopes:['write'],allowedOperations:['runs.create'],
 revokedAt:null,expiresAt:'2099-01-01T00:00:00Z'};
let role='Operator',principal='fixture',fault='',release;
const patches=[];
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
 const text=code==='Enter'?'\r':null;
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
  const controls=[...document.querySelectorAll('#schedule-workspace > button, #schedule-form button, #schedule-form input, #schedule-form select, #refresh-schedules')]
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
 assert.equal(url.origin,origin);
 if(paths.includes(url.pathname)&&request.method==='GET'&&!url.search){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const target=url.pathname+url.search;
 const controlled={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture'},
  [api]:{workspaceId:'pilot',environmentId:'local',role,canExport:false},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[{id:schedule.stationId,identity:'Virtual station',archivedAt:null}],nextCursor:null},
  [api+'/suites?limit=200']:{items:[{revisionId:schedule.suiteRevisionId,name:'Charge test'}],nextCursor:null},
  [api+'/credentials']:{items:[grant]},
  [collection]:{items:[schedule],ticks}
 };
 let status=200,body;
 const mode=fault;
 if(request.method==='GET'){
  assert(Object.hasOwn(controlled,target));
  if(role==='Viewer')assert(![api+'/credentials',api+'/stations',api+'/suites?limit=200'].includes(target));
  body=controlled[target];
  if(target===collection){
   if(mode==='holdList')await new Promise(resolve=>{release=resolve;});
   if(mode==='offline'||mode==='denied'){
    status=mode==='offline'?503:403;
    body={error:{message:'Controlled failure.'}};
   }
   if(mode==='fullInventory')body={items:Array.from({length:100},(_,i)=>({...schedule,id:'schedule-'+i})),ticks:[{...ticks[0],scheduleId:'older-schedule'}]};
   if(mode==='orphan')body={items:[schedule],ticks:[{...ticks[0],scheduleId:'unknown'}]};
  }
  if(target===api+'/credentials'){
   if(mode==='holdGrant')await new Promise(resolve=>{release=resolve;});
   if(mode==='generation')body={items:[{...grant,generation:2}]};
   if(mode==='holdGrant')body={items:[{...grant,id:'grant-two',name:'Rotated grant'}]};
  }
 }else{
  assert.equal(request.method,'PATCH');
  assert.equal(target,collection+'/'+id);
  assert.equal(role,'Operator');
  assert.deepEqual(JSON.parse(request.postData),{enabled:false,revision:1});
  patches.push(target);
  schedule.revision=2;
  schedule.enabled=false;
  status=503;
  body={error:{message:'Controlled lost response.'}};
 }
 requests.push({method:request.method,target,status,mode,role});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(body)).toString('base64')});
}
const list=selector('#schedule-list'),listStatus=selector('#schedule-list-status'),retry=selector('#schedule-list-retry');
const toggle=selector('.schedule-toggle'),create=selector('#schedule-create'),form=selector('#schedule-form');
const refresh=selector('#refresh-schedules'),choices=selector('#schedule-inventory-retry'),grantBox=selector('#schedule-grant');
const name=selector('#schedule-name'),change=selector('#schedule-change-status'),authority=selector('#schedule-inventory-status');
const visible='!document.hidden && document.querySelector("[data-console-screen]")?.dataset.loadState==="ready"';
const has=(element,text)=>element+'.textContent.includes('+JSON.stringify(text)+')';
async function activate(element){
 await focus(element);
 await enter();
}
async function reload(label,condition){
 await send('Page.reload',{ignoreCache:true});
 await wait(label,visible+' && !!'+list+' && '+condition);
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
 await wait('Mounted schedule screen',visible+' && !!'+toggle+' && !'+create+'.disabled');
 await layout('Schedule editor and retained ticks');
 assert(await evaluate(has(list,'Morning charge')+' && '+has(list,'schedule-one')+' && '+has(list,'SCHEDULE_OVERLAP')));
 assert.equal(await evaluate(list+'.querySelectorAll("a").length'),1);
 assert.equal(await evaluate(list+'.querySelector("a").pathname'),route.replace('schedules','runs/run-one'));
 checks.push('Only admitted tick links to its own run');
 await focus(name);
 await send('Input.insertText',{text:'Retained schedule draft'});
 for(const [node,value] of [[selector('#schedule-station'),schedule.stationId],[selector('#schedule-suite'),schedule.suiteRevisionId],[grantBox,grant.id]]){
  await evaluate(node+'.value='+JSON.stringify(value));
 }
 await evaluate(grantBox+'.dispatchEvent(new Event("change",{bubbles:true}))');
 fault='generation';
 await activate(choices);
 await wait('In-place rotation requires explicit re-selection',has(authority,'credential rotated')+' && '+grantBox+'.value===""');
 await focus(grantBox);
 await evaluate(grantBox+'.value="grant-one";'+grantBox+'.dispatchEvent(new Event("change",{bubbles:true}))');
 fault='holdGrant';
 await activate(choices);
 await wait('Inventory refresh blocks stale authoring',create+'.disabled && '+toggle+'.disabled');
 for(let i=0;i<50 && !release;i++)await delay(20);
 assert(release);
 release();
 await wait('Rotated grant requires explicit selection',has(grantBox,'Selected original unavailable')+' && !'+create+'.disabled');
 assert.equal(await evaluate(grantBox+'.value'),grant.id);
 assert.equal(await evaluate(name+'.value'),'Retained schedule draft');
 await focusCheck('Inventory recovery focus',authority);
 await activate(create);
 await wait('Unavailable grant rejected before creation',grantBox+'.getAttribute("aria-invalid")==="true"');
 await focusCheck('Original grant field focus',grantBox);
 assert.equal(writes,0);
 fault='holdList';release=undefined;
 await activate(refresh);
 await wait('Stale history loses run links',list+'.hasAttribute("data-stale") && !'+list+'.querySelector("a[href]")');
 for(let i=0;i<50 && !release;i++)await delay(20);
 assert(release);
 fault='offline';
 await activate(refresh);
 await wait('Failed list read offers explicit retry','!'+retry+'.hidden && '+has(listStatus,'Prior counts/state remain stale'));
 release();
 await delay(100);
 assert(await evaluate(list+'.hasAttribute("data-stale") && !'+list+'.querySelector("a[href]")'));
 checks.push('Late response cannot restore stale links');
 await layout('Unavailable list and retained draft');
 fault='orphan';
 await activate(retry);
 await wait('Unknown tick parent rejected','!'+retry+'.hidden && '+has(listStatus,'Prior counts/state remain stale'));
 await focusCheck('Schedule read failure focus',listStatus);
 await tab();
 await focusCheck('Retry schedule read',retry);
 fault='';
 await enter();
 await wait('Fresh tick link restored',list+'.querySelector("a[href]") && !'+toggle+'.disabled');
 await focusCheck('Fresh list focus',listStatus);
 fault='fullInventory';
 await activate(refresh);
 await wait('Full inventory retains older tick without an unverified link',has(list,'Outside the latest 100 schedules')+' && !'+list+'.querySelector("a[href]")');
 fault='';
 await activate(refresh);
 await wait('Current parent restores verified run link',list+'.querySelector("a[href]") && !'+toggle+'.disabled');
 await activate(toggle);
 await wait('Lost toggle response locks changes',toggle+'.disabled && !'+retry+'.hidden && '+has(change,'Outcome unconfirmed'));
 await focusCheck('Uncertain state focus',change);
 assert.equal(patches.length,1);
 fault='offline';
 await activate(retry);
 await wait('Retry failure stays locked','!'+retry+'.hidden && '+toggle+'.disabled');
 fault='';
 await activate(retry);
 await wait('Fresh revision visible',toggle+'.dataset.revision==="2" && !'+toggle+'.disabled && '+has(toggle,'Enable'));
 assert.equal(patches.length,1);
 await layout('Disabled schedule after explicit read');
 fault='denied';
 await activate(refresh);
 await wait('Denied list clears previous ticks',has(list,'unavailable for this identity')+' && !'+list+'.querySelector("a")');
 fault='';
 await activate(retry);
 await wait('Recovered list after denial','!!'+toggle+' && !'+toggle+'.disabled');
 role='Viewer';
 await activate(refresh);
 await wait('Role change clears prior actions',has(list,'access unavailable')+' && '+create+'.disabled && !'+list+'.querySelector("a")');
 assert.equal(await evaluate(grantBox+'.textContent'),'');
 assert.equal(await evaluate(name+'.value'),'');
 await focusCheck('Access change focus',listStatus);
 await reload('Viewer read-only mount','!'+form+' && !'+toggle+' && !!'+list+'.querySelector("a[href]")');
 await activate(refresh);
 await wait('Viewer refresh leaves no form',has(listStatus,'Current schedules/ticks loaded')+' && !'+form);
 assert(!requests.some(r=>r.role==='Viewer' && r.target===api+'/credentials'));
 role='Administrator';
 await reload('Administrator access restored','!!'+form+' && !!'+toggle);
 principal='different-account';
 await activate(toggle);
 await wait('Changed principal blocks a new PATCH',has(list,'access unavailable')+' && '+create+'.disabled');
 assert.deepEqual([unauthorized,exceptions,protocolFailures,patches.length,writes],[0,0,0,1,1]);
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
  controlledToggleAttempts:1,simulatedRevision:2,liveWrites:0},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
