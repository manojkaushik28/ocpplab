import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev048-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/sites';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const scope={workspaceId:'pilot',environmentId:'local'};
const sites=api+'/sites';
const site={id:'north',name:'North lab',source:'Simulated',revision:1,archivedAt:null,countryCode:'IN',operatorLabel:null,
 latitude:null,longitude:null,stationCount:1,archivedStationCount:0,connectionCounts:{NeverConnected:1},
 favorite:false,favoriteRevision:0,createdAt:'2026-01-01T00:00:00.000Z'};
const other={...site,id:'south',name:'South lab'};
const station={id:'station-one',identity:'Fixture-01',source:'Simulated',revision:2,archivedAt:null,siteId:null,siteName:null};
let role='Operator',principal='fixture',fault='',revision=1;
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
  const controls=[...document.querySelectorAll('#site-management button, #site-management input, #site-management select, #site-editor-form button, #site-editor-form input, #site-editor-form select')]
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
  assert(request.method==='GET' && (!url.search || url.pathname===route && url.search==='?q=North'));
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 assert.equal(request.method,'GET');
 assert.equal(request.method,'GET');
 assert.equal(request.method,'GET');
 const query=Object.fromEntries(url.searchParams);
 const page={scope,completeness:'Complete',nextCursor:null,evaluatedAt:new Date().toISOString(),pagingMeaning:'Controlled local site inventory'};
 const sources=count=>[{source:'Simulated',status:'Available',matchedCount:count,meaning:'Controlled virtual configurations'}];
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture'},
  [api]:{...scope,role,canExport:false,supportsFleetInventory:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null}
 };
 let value=data[url.pathname],status=200;
 if(url.pathname===sites){
  const items=[{...site,revision},other].filter(item=>item.name.toLowerCase().includes((query.q??'').toLowerCase()));
  value={...page,revision:'local-virtual-sites@1',personalPreferences:'Available',query:{source:'Simulated',q:'',countryCode:'',
   operatorLabel:'',connection:'',sort:'created-asc',...query,hasCoordinates:null,favoritesOnly:false,includeArchived:false,limit:Number(query.limit??200)},
   sources:sources(items.length),matchedCount:items.length,items};
  if(fault==='siteScope')value.scope={...scope,environmentId:'other'};
 }else if(url.pathname===sites+'/'+site.id || url.pathname===sites+'/'+other.id){
  value={...(url.pathname.endsWith(site.id)?{...site,revision}:other),scope,personalPreferences:'Available'};
  if(fault==='wrongId')value.id='different';
  if(fault==='wrongScope')value.scope={...scope,workspaceId:'other'};
  if(fault==='denied'){status=403;value={error:{message:'Controlled role loss'}};}
 }else if(url.pathname===api+'/inventory/stations'){
  const assigned=query.siteId===site.id;
  const row={...station,siteId:assigned?site.id:null,siteName:assigned?site.name:null};
  value={...page,revision:'local-fleet-inventory@1',query:{...query,limit:100,sort:'created-desc',siteId:query.siteId??''},
   sources:sources(1),matchedCount:1,returnedCount:1,items:[row]};
  if(fault==='inventoryFailure'){status=503;value={error:{message:'Controlled station read unavailable'}};}
  if(fault==='partial')value.completeness='Partial';
  if(fault==='wrongCount')value.returnedCount=0;
  if(fault==='wrongAssignment')row.siteId=other.id;
  if(fault==='wrongInventoryScope')value.scope={...scope,workspaceId:'other'};
  if(fault==='revisionDuringRead')revision++;
 }else assert(value);
 requests.push({path:url.pathname,verb:request.method,status,role,fault,siteId:query.siteId??''});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});


}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const status=selector('#site-query-status'),query=selector('#sites-q'),submit=selector('#site-query-form button[type="submit"]');
const edit=selector('[data-site-edit="north"]'),assign=selector('[data-site-assign="north"]'),otherEdit=selector('[data-site-edit="south"]');
const editor=selector('#site-editor'),nameField=selector('#site-edit-name'),editStatus=selector('#site-edit-status'),save=selector('#site-edit-save');
const action=selector('#site-assignment-mode'),siteTarget=selector('#site-assignment-target'),assignment=selector('#site-assignment');
const scopeChoice=selector('#site-assignment-scope'),choiceStatus=selector('#site-assignment-status');
const apply=selector('#site-assignment-apply'),loadChoices=selector('#site-assignment-query button[type="submit"]');
const checkbox=selector('[data-assignment-station]'),selectionStatus=selector('#site-assignment-selection');
const loaded=visible+' && '+status+'.textContent.includes("Site page 1") && !document.querySelector("#site-list").hasAttribute("data-stale")';
const choices='!'+assignment+'.hidden && '+checkbox+' && '+choiceStatus+'.textContent.includes("Current station choices loaded")';
const cleared='!'+checkbox+' && '+apply+'.disabled && '+selectionStatus+'.textContent.includes("No station selected")';
async function activate(element){await focus(element);await enter();}
async function input(element,text){await focus(element);await send('Input.insertText',{text});}
async function select(element,value){
 await evaluate('(()=>{const select='+element+';select.value='+JSON.stringify(value)+';select.dispatchEvent(new Event("change",{bubbles:true}));})()');
}
async function chooseStation(){
 await focus(checkbox);
 await key(' ','Space',32);
 await wait('Explicit station checked',checkbox+'.checked && !'+apply+'.disabled');
 await focusCheck('Current virtual station focus',checkbox);
}
async function reloadChoices(){
 await activate(loadChoices);
 await wait('Fresh choices clear selection',choices+' && !'+checkbox+'.checked && '+apply+'.disabled');
 await focusCheck('Choice refresh status',choiceStatus);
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
 await wait('Operator site inventory',loaded+' && !!'+edit+' && !!'+assign);
 await layout('Coordinate-free virtual sites');
 for(const scenario of ['wrongId','wrongScope']){
  fault=scenario;
  await activate(edit);
  await wait('Reject '+scenario+' site detail',editor+'.hidden && '+status+'.textContent.includes("exact current virtual site")');
  await focusCheck('Exact site detail error '+scenario,status);
 }
 fault='';
 await activate(edit);
 await wait('Correct editor opened',nameField+'.value==="North lab" && !'+editor+'.hidden');
 await focusCheck('Editor receives keyboard focus',nameField);
 await input(nameField,' draft');
 await activate(otherEdit);
 await wait('Different site cannot replace authored draft',nameField+'.value==="North lab draft" && '+editStatus+'.textContent.includes("unsaved changes")');
 await focusCheck('Unsaved draft warning',editStatus);
 await layout('Edited site configuration');
 revision=2;
 await activate(submit);
 await wait('New revision preserves old draft and disables save',loaded+' && '+nameField+'.value==="North lab draft" && '+save+'.disabled && '+editStatus+'.textContent.includes("retained")');
 await activate(selector('#site-edit-reload'));
 await wait('Explicit reload discards old edits',nameField+'.value==="North lab" && !'+save+'.disabled && document.querySelector("#site-edit-revision").textContent.includes("revision 2")');
 await input(nameField,' retained');
 fault='denied';
 await activate(selector('#site-edit-reload'));
 const access=selector('#site-access-status'),recheck=selector('#site-recheck-access');
 await wait('Denied editor hides previous site and draft',editor+'.hidden && !'+edit+' && !document.querySelector("#site-access").hidden');
 await focusCheck('Access loss focuses recovery',access);
 await tab();
 await focusCheck('Check current access',recheck);
 fault='';
 principal='other';
 await enter();
 await wait('Different principal denied',editor+'.hidden && !'+recheck+'.disabled && '+access+'.textContent.includes("Current account or role differs")');
 principal='fixture';
 role='Viewer';
 await activate(recheck);
 await wait('Viewer cannot recover editor',editor+'.hidden && !'+recheck+'.disabled && '+access+'.textContent.includes("Current account or role differs")');
 role='Administrator';
 await activate(recheck);
 await wait('Same account recovers its retained draft',loaded+' && !'+editor+'.hidden && '+nameField+'.value==="North lab retained" && '+save+'.disabled');
 await activate(selector('#site-edit-reload'));
 await wait('Review current site after access restoration',nameField+'.value==="North lab" && !'+save+'.disabled');
 await activate(selector('#site-edit-close'));
 await focusCheck('Editor close returns to query',status);
 await activate(assign);
 await wait('Assignments show exact site revision',choices+' && '+siteTarget+'.textContent.includes("Revision 2") && '+apply+'.disabled');
 await chooseStation();
 await layout('Explicit station choices');
 for(const scenario of ['inventoryFailure','partial','wrongCount','wrongInventoryScope']){
  fault=scenario;
  await activate(loadChoices);
  await wait('Failed refresh clears checked stations '+scenario,cleared+' && '+choiceStatus+'.textContent.includes('+JSON.stringify(scenario==='inventoryFailure'?'Controlled station read unavailable':'incomplete')+')');
  await focusCheck('Failed station read '+scenario,choiceStatus);
  fault='';
  await reloadChoices();
  await chooseStation();
 }
 await select(action,'unassign');
 await wait('Unassignment locks scope to current site',scopeChoice+'.value==="here" && '+scopeChoice+'.disabled && '+cleared);
 fault='wrongAssignment';
 await activate(loadChoices);
 await wait('Foreign station cannot be unassigned',cleared+' && '+choiceStatus+'.textContent.includes("incomplete")');
 fault='';
 await reloadChoices();
 assert.equal(requests.at(-2).siteId,site.id);
 await chooseStation();
 await input(query,'North');
 await wait('Pending site filter clears old station choices',cleared+' && '+assign+'.disabled');
 await activate(submit);
 await wait('Fresh filtered site list',loaded+' && !'+assign+'.disabled && !'+otherEdit);
 await reloadChoices();
 await chooseStation();
 fault='revisionDuringRead';
 await activate(loadChoices);
 await wait('Target revision drift blocks station choices',cleared+' && '+choiceStatus+'.textContent.includes("target site changed")');
 fault='';
 await activate(submit);
 await wait('Refresh observes new site revision',loaded+' && '+assignment+'.hidden && document.querySelector("#site-list").textContent.includes("Revision 3")');
 await activate(assign);
 await wait('Fresh target requires new selection',choices+' && '+apply+'.disabled && '+siteTarget+'.textContent.includes("Revision 3")');
 await activate(selector('#site-assignment-close'));
 await focusCheck('Assignment close returns to query',status);
 role='Viewer';
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer site inventory',loaded+' && !'+edit+' && !'+assign+' && !document.querySelector("#site-new")');
 await layout('Viewer read-only virtual sites');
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
