import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev093-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/stations';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const scope={workspaceId:'pilot',environmentId:'local'};
const site={id:'site-one',name:'Fixture site',source:'Simulated',revision:3,archivedAt:null,stationCount:1};
const row={id:'station-one',identity:'Fixture-01',source:'Simulated',siteId:site.id,archivedAt:null,
 definitionState:'Available',protocol:'OCPP 1.6J',targetName:'Internal reference',targetRevisionId:'internal-reference@1',
 connectionState:'NeverConnected',topology:{state:'SavedDefinition',evses:[{evseId:1,connectors:[{connectorId:1,powerUnit:'kW',maxPowerKw:1}]}]}};
let role='Operator',fault='',offlineReads=null;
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
  const controls=[...document.querySelectorAll('#fleet-energy button, #fleet-energy input, #fleet-energy select, #fleet-query-form button, #fleet-query-form input, #fleet-query-form select')]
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
 const query=Object.fromEntries(url.searchParams);
 const source=count=>[{source:'Simulated',status:'Available',meaning:'Controlled virtual inventory',matchedCount:count}];
 const page={scope,completeness:'Complete',nextCursor:null,evaluatedAt:new Date().toISOString(),pagingMeaning:'Controlled inventory'};
 const inventory=api+'/inventory/stations',sites=api+'/sites';
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{...scope,role,canExport:false,supportsFleetInventory:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null},
  [inventory]:{...page,revision:'local-fleet-inventory@1',items:[],returnedCount:0,matchedCount:0,
   query:{source:'Simulated',q:'',connection:'',modelRevisionId:'',targetRevisionId:'',siteId:'',tag:'',sort:'created-desc',limit:25},sources:source(0)}
 };
 let value=data[url.pathname],status=200;
 if(url.pathname===sites){
  assert.deepEqual(query,{source:'Simulated',sort:'name-asc',limit:'200'});
  value={...page,revision:'local-virtual-sites@1',query:{...query,limit:200},items:[site],matchedCount:1,sources:source(1)};
  if(fault==='siteCount')value.sources[0].matchedCount=0;
  if(fault==='missingSite'){value.matchedCount=2;value.sources[0].matchedCount=2;}
 }else if(url.pathname===inventory && query.siteId){
  assert.deepEqual(query,{source:'Simulated',siteId:site.id,sort:'identity-asc',limit:'10'});
  value={...page,revision:'local-fleet-inventory@1',query:{...query,limit:10},items:[row],returnedCount:1,matchedCount:1,sources:source(1)};
  if(fault==='partial')value.completeness='Partial';
  if(fault==='unavailable')value.sources[0].status='Unavailable';
  if(fault==='count')value.returnedCount=0;
  if(fault==='filtered')value.query.tag='unexpected';
  if(fault==='denied'){status=403;value={error:{message:'Controlled access denied'}};}
 }else if(url.pathname===sites+'/'+site.id){
  value={...site,scope};
  if(fault==='stale')value.revision++;
  if(fault==='roleChange')role='Viewer';
 }else assert(value);
 requests.push({path:url.pathname,verb:'GET',status,role,fault,planner:!!query.siteId||url.pathname.startsWith(sites)});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});
}
const panel=selector('#fleet-energy'),summary=selector('#fleet-energy > summary');
const siteChoice=selector('#energy-site'),refresh=selector('#energy-refresh'),status=selector('#energy-source-status');
const form=selector('[data-energy="form"]'),result=selector('[data-energy="result"]');
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const ready=visible+' && document.querySelector("#fleet-query-status").textContent.includes("Page 1")';
const options=siteChoice+'.options.length===2 && !'+siteChoice+'.disabled';
const cleared=siteChoice+'.disabled && '+siteChoice+'.options.length===1 && !'+form;
const mounted=form+' && '+status+'.textContent.includes("Using the saved configuration")';
async function openSiteList(){
 await focus(summary);
 await enter();
 await wait('Current virtual sites available',panel+'.open && '+options);
 await tab();
 await focusCheck('Site selection by keyboard',siteChoice);
}
async function selectSite(){
 await evaluate('(()=>{const select='+siteChoice+';select.value="site-one";select.dispatchEvent(new Event("change",{bubbles:true}));})()');
}
async function reloadSnapshot(){
 await focus(refresh);
 await enter();
}
async function failure(label,message,condition=''){
 await wait(label,'!'+form+' && '+status+'.textContent.includes('+JSON.stringify(message)+')'+condition);
 await focusCheck(label+' focus',status);
}
async function fill(key,value){
 const input=selector('[data-energy="'+key+'"],[data-ev="'+key+'"]');
 await focus(input);
 await send('Input.insertText',{text:String(value)});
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
 await wait('Operator fleet inventory',ready+' && !!'+panel);
 await openSiteList();
 await layout('Virtual site list');
 await selectSite();
 await wait('Operator virtual snapshot mounted',mounted);
 await layout('Operator simulation form');
 for(const [scenario,message] of [['partial','complete virtual inventory'],['unavailable','complete virtual inventory'],
  ['count','complete virtual inventory'],['filtered','does not match this site query'],['stale','site changed while loading']]){
  fault=scenario;
  await reloadSnapshot();
  await failure('Decline '+scenario+' snapshot',message);
 }
 fault='roleChange';
 await reloadSnapshot();
 await failure('Role lost during a site read','current Operator or Administrator',' && '+cleared);
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await focusCheck('Reverse Tab reaches refresh after denial',refresh);
 fault='';
 role='Administrator';
 await enter();
 await wait('Regrant requires explicit site choice',options+' && '+siteChoice+'.value==="" && !'+form);
 await focus(siteChoice);
 fault='denied';
 await selectSite();
 await failure('Denied inventory clears site names','Current site access is unavailable',' && '+cleared);
 fault='siteCount';
 await reloadSnapshot();
 await failure('Inconsistent site list rejected','complete virtual inventory',' && '+cleared);
 fault='missingSite';
 await reloadSnapshot();
 await failure('Unpaged missing site rejected','virtual site list is inconsistent',' && '+cleared);
 fault='';
 await reloadSnapshot();
 await wait('Current site choices restored',options);
 await focus(siteChoice);
 role='Viewer';
 const beforeLoss=requests.length;
 await selectSite();
 await failure('Role lost before a site read','current Operator or Administrator',' && '+cleared);
 assert.equal(requests.slice(beforeLoss).filter(r=>r.planner).length,0);
 const beforeViewer=requests.length;
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer cannot open planner',ready+' && !'+panel+' && document.querySelector("#current-role").textContent.includes("Viewer")');
 assert.equal(requests.slice(beforeViewer).filter(r=>r.planner).length,0);
 await layout('Viewer fleet inventory');
 role='Administrator';
 await send('Page.reload',{ignoreCache:true});
 await wait('Administrator fleet inventory',ready+' && !!'+panel+' && document.querySelector("#current-role").textContent.includes("Administrator")');
 await openSiteList();
 await selectSite();
 await wait('Administrator virtual snapshot mounted',mounted);
 const beforeSimulation=requests.length;
 for(const [name,value] of Object.entries({siteLimitW:1000,seed:7,durationSeconds:60,stepSeconds:30}))await fill(name,value);
 await focus(selector('[data-energy="add"]'));
 await enter();
 await focusCheck('Adding an EV focuses its identifier',selector('[data-ev="id"]'));
 for(const [name,value] of Object.entries({arrivalSeconds:0,arrivalSpreadSeconds:0,departureSeconds:60,capacityWh:1000,initialWh:0,targetWh:100,maxPowerW:1000,curve:'0:1000'}))await fill(name,value);
 await layout('EV input table');
 await focus(selector('[data-energy="form"] button[type="submit"]'));
 await enter();
 await wait('Local simulated delivery',result+'.textContent.includes("60000 watt-seconds delivered in the model")');
 await layout('Offline simulation result');
 await focus(selector('[data-energy="next"]'));
 await enter();
 await wait('Keyboard advances the timeline',selector('[data-energy="position"]')+'.textContent.includes("Interval 2 of 2")');
 offlineReads=requests.length-beforeSimulation;
 assert.equal(offlineReads,0);
 await focus(summary);
 await enter();
 await wait('Closing clears the plan and site choices','!'+panel+'.open && '+cleared+' && !'+result);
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
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,unauthorized,writes,exceptions,protocolFailures,offlineReads},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
