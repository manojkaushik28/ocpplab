import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev040-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/webhooks';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const collection=api+'/webhooks';
const id='11111111-1111-4111-8111-111111111111',runId='22222222-2222-4222-8222-222222222222';
const subscriptionId='33333333-3333-4333-8333-333333333333',newId='44444444-4444-4444-8444-444444444444';
const grant={id:'55555555-5555-4555-8555-555555555555',generation:1,name:'Review grant',scopes:['read'],allowedOperations:['runs.get'],
 revokedAt:null,expiresAt:'2099-01-01T00:00:00Z'};
const destination={alias:'owned-review',name:'Local review',revision:'a'.repeat(64),delivery:'approved-local-receiver'};
const other={...destination,alias:'second-review',name:'Second review',revision:'b'.repeat(64)};
const time='2026-12-29T10:00:00Z';
const item={id:subscriptionId,ownerId:'fixture',credentialId:grant.id,destinationAlias:destination.alias,
 destinationRevision:destination.revision,enabled:true,revision:1,activatedAt:time,createdAt:time,lastProblem:null};
const items=[item];
const result={state:'Passed',cleanup:'Complete',gate:'Passed',evidenceState:'Available',captureIntegrity:'Complete',gateBlockers:[]};
const event={id,runId,subscriptionId,subscriptionRevision:1,state:'Acknowledged',attempts:1,createdAt:time,finishedAt:time,lastCode:'ACK',observedAt:time,result};
const attempt={ordinal:1,state:'Acknowledged',httpStatus:200,code:'ACK',startedAt:time,finishedAt:time};
const observation={eventId:id,runId,workspaceId:'pilot',environmentId:'local',type:'run.result.observed',revision:'evlab-result-webhook@1',
 source:api+'/runs/'+runId,observedAt:time,result};
let role='Administrator',principal='fixture',acr='2',fault='',release;
const posts=[],patches=[];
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
 const text=code==='Enter'?'\r':code==='KeyS'?'s':code==='KeyR'?'r':null;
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
  const controls=[...document.querySelectorAll('#webhook-workspace > button, #webhook-form button, #webhook-form select, #refresh-webhooks')]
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
 const target=url.pathname+url.search;
 if(paths.includes(target)&&request.method==='GET'){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const mode=fault;
 const list={configured:true,externalDelivery:false,items,destinations:[destination,other],events:[event],attempts:[{...attempt,eventId:id}],historyLimit:100};
 const controlled={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture',acr},
  [api]:{workspaceId:'pilot',environmentId:'local',role,canExport:false},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [api+'/credentials']:{items:[grant]},
  [collection]:list,
  [collection+'/events/'+id]:{externalDelivery:false,event:{...event,observation},attempts:[attempt]}
 };
 let status=200,body;
 if(request.method==='GET'){
  assert(Object.hasOwn(controlled,target));
  body=controlled[target];
  if(target===collection){
   if(mode==='hold'){
    body={...list,events:[],attempts:[]};
    await new Promise(resolve=>{release=resolve;});
   }
   if(mode==='offline'||mode==='denied'){
    status=mode==='offline'?503:403;
    body={error:{message:'Controlled access or service failure.'}};
   }
   if(mode==='olderAfterReceipt'&&item.revision===3)body={...list,items:[{...item,revision:2,enabled:false},items[1]]};
   if(mode==='changed')body={...list,destinations:[destination,{...other,revision:'c'.repeat(64)}]};
  }
  if(target===api+'/credentials'){
   if(mode==='grantsOffline'){status=503;body={error:{message:'Controlled outage.'}};}
   if(mode==='rotation')body={items:[{...grant,generation:2}]};
  }
  if(target===collection+'/events/'+id){
   if(mode==='wrongEvent')body={...body,event:{...body.event,id:newId}};
   if(mode==='wrongRun')body={...body,event:{...body.event,runId:newId,observation:{...observation,runId:newId,source:api+'/runs/'+newId}}};
   if(mode==='expired')body={...body,event:{...body.event,observation:null},attempts:[]};
  }
 }else{
  assert.equal(role,'Administrator');
  assert.equal(acr,'2');
  assert.equal(principal,'fixture');
  const input=JSON.parse(request.postData);
  if(request.method==='POST'){
   assert.equal(target,collection);
   assert.deepEqual(input,{destinationAlias:other.alias,destinationRevision:other.revision,credentialId:grant.id});
   const key=Object.entries(request.headers).find(([name])=>name.toLowerCase()==='idempotency-key')?.[1];
   assert.match(key,/^[0-9a-f-]{36}$/);
   posts.push({key,input});
   if(posts.length===1){
    items.push({...item,id:newId,destinationAlias:other.alias,destinationRevision:other.revision});
    status=503;
    body={error:{message:'Controlled lost response.'}};
   }else{
    assert.deepEqual(posts.at(-1),posts[0]);
    status=201;
    body=posts.length===2?{...items[1],destinationRevision:destination.revision}:items[1];
   }
  }else{
   assert.equal(request.method,'PATCH');
   assert.equal(target,collection+'/'+subscriptionId);
   patches.push(input);
   if(patches.length===1){
    assert.deepEqual(input,{revision:1,enabled:false});
    item.revision=2;item.enabled=false;
    status=503;
    body={error:{message:'Controlled lost response.'}};
   }else{
    assert.deepEqual(input,{revision:2,enabled:true,credentialId:grant.id,destinationRevision:destination.revision});
    item.revision=3;item.enabled=true;
    body=item;
   }
  }
 }
 requests.push({method:request.method,target,status,mode,role});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(body)).toString('base64')});
}
const list=selector('#webhook-history'),status=selector('#webhook-status'),retry=selector('#webhook-retry');
const toggle=selector('.webhook-toggle'),create=selector('#webhook-form button'),form=selector('#webhook-form');
const refresh=selector('#refresh-webhooks'),dest=selector('#webhook-destination'),grantBox=selector('#webhook-credential');
const binding=selector('.webhook-binding'),review=selector('.webhook-binding select'),replace=selector('.webhook-binding button');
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
async function choose(element,keyCode,letter,virtual){
 await focus(element);
 await key(letter,keyCode,virtual);
}
async function selectOriginal(){
 await choose(dest,'KeyS','s',83);
 await choose(grantBox,'KeyR','r',82);
 await wait('Explicit destination and grant',dest+'.value==="second-review" && '+grantBox+'.value==='+JSON.stringify(grant.id));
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
 await wait('Mounted delivery history',visible+' && !!'+toggle+' && !'+create+'.disabled');
 await layout('Delivery list');
 assert.equal(await evaluate(dest+'.value'),'');
 assert.equal(await evaluate(grantBox+'.value'),'');
 await activate(create);
 await wait('No silent default destination',dest+'.matches(":invalid") && document.activeElement==='+dest);
 assert.equal(writes,0);
 fault='grantsOffline';
 await activate(refresh);
 await wait('Credential failure preserves event history',has(list,'Credential choices unavailable')+' && '+has(list,'Acknowledged')+' && '+create+'.disabled');
 await focusCheck('History refresh focus',status);
 fault='hold';
 await activate(refresh);
 await wait('Stale links cleared during refresh','!'+list+'.querySelector("a")');
 for(let i=0;i<50&&!release;i++)await delay(20);
 assert(release);
 fault='';
 await activate(refresh);
 await wait('Newer history visible',has(list,'Acknowledged')+' && !'+create+'.disabled');
 release();
 await delay(100);
 assert(await evaluate(has(list,'Acknowledged')));
 checks.push('Older empty list cannot overwrite current history');
 const link=selector('a[href*="?event="]');
 await activate(link);
 await wait('Exact delivery detail',visible+' && '+has(list,'Delivery event '+id)+' && !!'+list+'.querySelector("pre")');
 assert.equal(await evaluate(list+'.querySelector("a[href*=runs]").pathname'),route.replace('webhooks','runs/'+runId));
 await layout('Selected event and attempts');
 fault='wrongEvent';
 await activate(refresh);
 await wait('Wrong event denied',has(list,'could not be verified')+' && !'+list+'.querySelector("pre")');
 assert.equal(await evaluate(list+'.querySelector("a[href*=runs]")'),null);
 fault='wrongRun';
 await activate(refresh);
 await wait('Wrong run denied',has(list,'could not be verified')+' && !'+list+'.querySelector("pre")');
 fault='expired';
 await activate(refresh);
 await wait('Expired payload omitted',has(list,'Result payload expired')+' && '+list+'.querySelector("pre").textContent.includes("null")');
 fault='offline';
 await activate(refresh);
 await wait('Detail survives a list outage',has(list,'Current counts are unknown')+' && !!'+list+'.querySelector("pre") && !'+form);
 fault='';
 await activate(refresh);
 await wait('List access restored','!!'+form+' && !'+create+'.disabled');
 await selectOriginal();
 fault='changed';
 await activate(create);
 await wait('Changed approved revision blocked',has(status,'original binding could not be verified')+' && '+create+'.disabled');
 assert.equal(writes,0);
 fault='';
 await activate(refresh);
 await wait('Fresh destination choice available','!!'+create+' && !'+create+'.disabled');
 await selectOriginal();
 fault='rotation';
 await activate(create);
 await wait('Changed generation blocked',has(status,'original binding could not be verified')+' && '+create+'.disabled');
 assert.equal(writes,0);
 fault='';
 await activate(refresh);
 await wait('Current grant restored','!!'+create+' && !'+create+'.disabled');
 await selectOriginal();
 await activate(create);
 await wait('Unconfirmed subscription locked',has(status,'outcome unconfirmed')+' && !'+retry+'.hidden && '+create+'.disabled');
 await focusCheck('Unconfirmed creation focus',status);
 await tab();
 await focusCheck('Original key retry focus',retry);
 await enter();
 await wait('Wrong binding receipt rejected',has(status,'outcome unconfirmed')+' && !'+retry+'.disabled');
 await activate(refresh);
 await wait('Refresh preserves original request',has(status,'remains unconfirmed')+' && !'+retry+'.disabled && '+create+'.disabled');
 await activate(retry);
 await wait('Same-key result confirmed',has(status,'Subscription revision 1 recorded')+' && '+retry+'.hidden && '+list+'.querySelectorAll(".webhook-toggle").length===2');
 assert.deepEqual(posts[0],posts[1]);
 assert.deepEqual(posts[0],posts[2]);
 await layout('Confirmed subscriptions');
 await activate(toggle);
 await wait('Uncertain PATCH locked',has(status,'change unconfirmed')+' && '+toggle+'.disabled');
 await focusCheck('Uncertain update focus',status);
 assert.equal(patches.length,1);
 await activate(refresh);
 await wait('Current subscription recovered','!!'+toggle+' && !'+toggle+'.disabled && '+has(toggle,'Enable'));
 await activate(selector('details summary'));
 await wait('Replacement requires explicit credential',review+'.checkVisibility() && '+review+'.value===""');
 await choose(review,'KeyR','r',82);
 await wait('Replacement grant chosen',review+'.value==='+JSON.stringify(grant.id));
 fault='olderAfterReceipt';
 await activate(replace);
 await wait('Old list cannot unlock confirmed replacement',has(status,'Subscription revision 3 recorded')+' && '+has(status,'latest subscription could not be verified')+' && '+toggle+'.disabled');
 fault='';
 await activate(refresh);
 await wait('Replacement receipt confirmed',has(status,'Current delivery history loaded')+' && !'+toggle+'.disabled && '+has(toggle,'Disable'));
 assert.equal(patches.length,2);
 fault='denied';
 await activate(refresh);
 await wait('Denied access clears all data',has(status,'Administrator access with MFA')+' && !'+list+'.querySelector("a") && !'+form);
 await focusCheck('Access denial focus',status);
 fault='';
 await reload('Administrator access restored','!!'+toggle);
 role='Viewer';
 await activate(toggle);
 await wait('Changed role refuses write',has(status,'Administrator access with MFA')+' && !'+toggle);
 role='Administrator';
 await reload('Current account restored','!!'+toggle);
 acr='1';
 await activate(refresh);
 await wait('Lost MFA clears delivery history',has(status,'Administrator access with MFA')+' && !'+toggle);
 acr='2';
 await reload('Current MFA restored','!!'+toggle);
 principal='new-account';
 await activate(toggle);
 await wait('Changed account refuses write',has(status,'Administrator access with MFA')+' && !'+toggle);
 assert.deepEqual([unauthorized,exceptions,protocolFailures,posts.length,patches.length,writes],[0,0,0,3,2,5]);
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
  controlledCreationAttempts:3,controlledUpdates:2,liveWrites:0},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
