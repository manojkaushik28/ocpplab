import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev047-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/stations';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const scope={workspaceId:'pilot',environmentId:'local'};
const back=route+'?source=All&q=LAB';
const handoff=route+'/station-one?inventoryReturn='+encodeURIComponent(back);
const station={id:'station-one',identity:'LAB-01',source:'Simulated',archivedAt:null,revision:1,tags:['night'],
 siteId:null,siteName:null,connectionState:'NeverConnected',recordedConnectionState:'NeverConnected',
 modelRevisionId:'model-one',targetRevisionId:'target-one',topology:{state:'Unavailable'},protocol:null,
 modelName:null,targetName:'Fixture target',lastSeenAt:null};
const inventory=api+'/inventory/stations';
let role='Operator',principal='fixture',fault='',release=null;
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
  const controls=[...document.querySelectorAll('#fleet-query-form button, #fleet-query-form input, #fleet-query-form select, #fleet-previous, #fleet-next')]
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
  assert(request.method==='GET' && (!url.search || url.pathname+url.search===back || url.pathname+url.search===handoff));
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 assert.equal(request.method,'GET');
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture'},
  [api]:{...scope,role,canExport:false,supportsFleetInventory:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[station],nextCursor:null},
  [api+'/sites']:{items:[]},[api+'/stations/'+station.id]:station
 };
 let value=data[url.pathname],status=200;
 if(url.pathname===inventory){
  const params=Object.fromEntries(url.searchParams);
  const query={source:'Simulated',q:'',connection:'',modelRevisionId:'',targetRevisionId:'',siteId:'',tag:'',sort:'created-desc',...params,limit:Number(params.limit??25)};
  delete query.cursor;
  const names=query.source==='All'?['Simulated','Physical','Proxy']:[query.source];
  const virtual=names.includes('Simulated');
  const rows=virtual && station.identity.toLowerCase().includes(query.q.toLowerCase())?[{...station}]:[];
  const sources=names.map(name=>({source:name,status:name==='Simulated'?'Available':'NotImplemented',
   meaning:'Controlled source availability',matchedCount:name==='Simulated'?rows.length:null}));
  value={revision:'local-fleet-inventory@1',scope,query,items:rows,sources,returnedCount:rows.length,
   matchedCount:query.source==='Simulated'?rows.length:null,completeness:query.source==='Simulated'?'Complete':'Partial',
   evaluatedAt:new Date().toISOString(),nextCursor:null,pagingMeaning:'Controlled inventory'};
  if(fault==='wrongQuery')value.query.q='different';
  if(fault==='wrongCount')value.returnedCount=0;
  if(fault==='wrongScope')value.scope={...scope,environmentId:'other'};
  if(fault==='wrongSource')value.sources[0].status='Unavailable';
  if(fault==='wrongRow')rows[0].identity='Unmatched';
  if(fault==='unsafeRow')rows[0].id='../stations';
  if(fault==='duplicate'){rows.push(rows[0]);value.returnedCount=2;value.sources[0].matchedCount=2;}
  if(fault==='unavailable' || fault==='denied'){
   status=fault==='denied'?403:503;
   value={error:{message:'Controlled inventory read unavailable'}};
  }
  if(fault==='hold')await new Promise(resolve=>{release=resolve;});
 }else assert(value);
 requests.push({path:url.pathname,verb:request.method,status,role,fault});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});


}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const status=selector('#fleet-query-status'),query=selector('#fleet-q'),source=selector('#fleet-source'),results=selector('#fleet-results');
const sources=selector('#fleet-source-status'),apply=selector('#fleet-query-form button[type="submit"]'),retry=selector('#fleet-retry');
const link=selector('#fleet-results a[href]'),row=selector('#fleet-results a');
const current=visible+' && '+status+'.textContent.includes("Page 1") && !'+results+'.hasAttribute("data-stale")';
const mixed=current+' && !!'+link+' && '+sources+'.textContent.includes("Partial") && '+sources+'.textContent.includes("Physical · NotImplemented") && '+sources+'.textContent.includes("Proxy · NotImplemented")';
const stale=results+'.hasAttribute("data-stale") && !'+link+' && '+row+'.getAttribute("aria-disabled")==="true"';
const denied=results+'.textContent==="" && '+sources+'.textContent==="" && !'+retry+'.hidden && !'+retry+'.disabled';
async function activate(element){await focus(element);await enter();}
async function selectSource(name){
 await evaluate('(()=>{const select='+source+';select.value='+JSON.stringify(name)+';select.dispatchEvent(new Event("change",{bubbles:true}));})()');
}
async function recovery(label,condition){
 await wait(label,condition);
 await focusCheck(label+' focus',status);
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await focusCheck('Reverse Tab reaches retry',retry);
 fault='';
 await enter();
 await wait('Current scoped inventory restored',mixed+' && '+retry+'.hidden');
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
 await wait('Operator virtual inventory',current+' && !!'+link+' && '+results+'.textContent.includes("Never connected") && '+results+'.textContent.includes("No observed fault count")');
 await layout('Original virtual inventory');
 await focus(query);
 await send('Input.insertText',{text:'LAB'});
 await wait('Unapplied filters suspend navigation','!'+link+' && '+row+'.getAttribute("aria-disabled")==="true" && '+status+'.textContent.includes("Unapplied")');
 await selectSource('All');
 await activate(apply);
 await wait('Mixed availability keeps only authorized virtual rows',mixed+' && '+link+'.getAttribute("href")==='+JSON.stringify(handoff));
 await focusCheck('Filter apply focuses query status',status);
 await layout('Partial mixed sources');
 await activate(link);
 const returnLink=selector('a[href="'+back+'"]');
 await wait('Station detail preserves the exact inventory return',visible+' && location.pathname==='+JSON.stringify(route+'/station-one')+' && '+returnLink+' && '+returnLink+'.textContent.includes("Return to inventory query")');
 await activate(returnLink);
 await wait('Return restores exact applied filters',mixed+' && '+query+'.value==="LAB" && '+source+'.value==="All" && location.pathname+location.search==='+JSON.stringify(back));
 fault='hold';
 await activate(apply);
 await wait('Old navigation disabled during pending read',stale+' && '+apply+'.disabled');
 for(let n=0;n<60 && !release;n++)await delay(20);
 assert(release);
 release();
 await wait('Fresh successful read restores navigation',mixed);
 for(const scenario of ['unavailable','wrongQuery','wrongCount','wrongSource','wrongRow','duplicate','unsafeRow']){
  fault=scenario;
  await activate(apply);
  await recovery('Reject '+scenario+' response',stale+' && !'+retry+'.hidden && !'+retry+'.disabled && location.pathname+location.search==='+JSON.stringify(back));
 }
 fault='wrongScope';
 await activate(apply);
 await recovery('Foreign scope clears prior observations',denied);
 fault='denied';
 await activate(apply);
 await wait('Denied inventory clears protected rows',denied);
 await focusCheck('Denied inventory status',status);
 const before=requests.filter(row=>row.path===inventory).length;
 fault='';
 principal='different';
 await activate(retry);
 await wait('Different account cannot restart previous inventory',denied+' && '+status+'.textContent.includes("account, workspace or role")');
 principal='fixture';
 role='Viewer';
 await activate(retry);
 await wait('Changed role must reopen the workspace',denied+' && '+status+'.textContent.includes("account, workspace or role")');
 assert.equal(requests.filter(row=>row.path===inventory).length,before);
 role='Operator';
 await activate(retry);
 await wait('Same account and authority recover the original filters',mixed+' && '+retry+'.hidden');
 await selectSource('Physical');
 await activate(apply);
 await wait('Unavailable physical-only source stays unknown',current+' && !'+link+' && '+status+'.textContent.includes("Complete fleet total unavailable") && '+sources+'.textContent.includes("Count unknown")');
 await activate(selector('#fleet-reset'));
 await wait('Reset restores the virtual inventory',current+' && !!'+link+' && '+query+'.value==="" && '+source+'.value==="Simulated"');
 role='Viewer';
 await send('Page.reload',{ignoreCache:true});
 await wait('Viewer can inspect virtual stations without write controls',current+' && !!'+link+' && !'+selector('#fleet-energy,#deployment-panel,a[href$="/stations/new"]:not([hidden])'));
 await layout('Viewer virtual inventory');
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
