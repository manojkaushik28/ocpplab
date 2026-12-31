import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev052-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/test-authorizations';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const scope={workspaceId:'pilot',environmentId:'local'};
const catalog=api+'/authorization-catalogs';
const revision={revisionId:'catalog-one',revision:1,familyId:'family-one',parentRevisionId:null,
 createdAt:'2026-01-01T00:00:00.000Z',createdBy:'fixture',fingerprint:'a'.repeat(64),
 definition:{revision:'local-authorization-catalog@1',name:'Fixture authorization',description:'Synthetic aliases',
  protocol:'OCPP 1.6J',store:'StationTest',cacheEnabled:true,entries:['LAB_FIRST','LAB_NEW_2','LAB_THIRD'].map(alias=>({alias,status:'Accepted',concurrency:'single-active'}))}};
let role='Operator',fault='',held=null,detailComplete=0;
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
  const controls=[...document.querySelectorAll('.authorization-panel button, .authorization-panel input, .authorization-panel select, #authorization-form button, #authorization-form input, #authorization-form select')]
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
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{...scope,role,canExport:false,supportsAuthorizationCatalog:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null}
 };
 let value=data[url.pathname],status=200;
 if(url.pathname===catalog){
  const store=query.store,available=store==='StationTest',items=available?[revision]:[];
  value={revision:'local-authorization-catalog@1',query:{store,q:query.q??''},source:{store,status:available?'Available':'NotImplemented',meaning:'Controlled catalog'},
   items,matchedCount:available?items.length:null,returnedCount:items.length,limit:200,truncated:false};
  if(fault==='badCount')value.returnedCount=0;
  if(fault==='wrongQuery')value.query.q='other';
  if(fault==='duplicate'){value.items=[revision,revision];value.returnedCount=2;value.matchedCount=2;}
 }else if(url.pathname===catalog+'/'+revision.revisionId){
  value=structuredClone(revision);
  if(fault==='wrongId')value.revisionId='another-catalog';
  if(fault==='wrongFingerprint')value.fingerprint='b'.repeat(64);
  if(fault==='changedAlias')value.definition.entries[0].alias='LAB_CHANGED';
  if(fault==='unavailable'){status=503;value={error:{message:'Controlled review unavailable'}};}
  if(fault==='denied'){status=403;value={error:{message:'Controlled role loss'}};}
  if(fault==='hold')await new Promise(resolve=>{held=resolve;});
 }else assert(value);
 requests.push({path:url.pathname,verb:request.method,status,role,fault});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});
 if(url.pathname===catalog+'/'+revision.revisionId)detailComplete++;

}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const review=selector('#authorization-results [data-review]'),revise=selector('#authorization-results [data-revise]');
const detail=selector('#authorization-detail'),status=selector('#authorization-query-status'),retry=selector('#authorization-query-retry');
const parent=selector('#authorization-parent-status'),title=selector('#authorization-name'),saveStatus=selector('#authorization-save-status');
const submit=selector('#authorization-query button[type="submit"]'),query=selector('#authorization-query-text');
const loaded=visible+' && !!'+review+' && '+status+'.textContent.includes("query loaded")';
const absent=detail+'.textContent===""';
async function activate(element){
 await focus(element);
 await enter();
}
async function reviewCurrent(){
 await activate(review);
 await wait('Exact catalog details',detail+'.textContent.includes("catalog-one") && '+detail+'.textContent.includes("LAB_NEW_2")');
 await focusCheck('Review focuses exact revision',selector('#authorization-detail h3'));
}
async function releaseDetail(){
 for(let n=0;n<70 && !held;n++)await delay(20);
 assert(held);
 const before=detailComplete;
 held();
 held=null;
 for(let n=0;n<70 && before===detailComplete;n++)await delay(20);
 assert.equal(detailComplete,before+1);
 await delay(70);
}
async function retryQuery(){
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await focusCheck('Reverse Tab reaches query retry',retry);
 fault='';
 await enter();
 await wait('Exact query recovered',loaded+' && '+retry+'.hidden');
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
 await wait('Operator catalog loaded',loaded+' && !!'+revise);
 await layout('Mounted catalog and alias editor');
 await reviewCurrent();
 await tab();
 await focusCheck('Keyboard reaches immutable definition',selector('#authorization-detail pre'));
 for(const scenario of ['wrongId','wrongFingerprint','changedAlias','unavailable']){
  fault=scenario;
  await activate(revise);
  await wait('Reject '+scenario,absent+' && '+status+'.textContent.includes("No current detail") && '+parent+'.textContent.includes("New catalog family")');
  await focusCheck('Review error '+scenario,status);
 }
 fault='';
 await activate(revise);
 await wait('Exact parent selected',parent+'.textContent.includes("catalog-one") && '+title+'.value==="Fixture authorization"');
 await focusCheck('Revise focuses draft title',title);
 await layout('Three project aliases');
 await activate(selector('[data-remove="0"]'));
 await focusCheck('Removal moves to the new first alias',selector('#test-alias-0'));
 await activate(selector('#authorization-add'));
 await focusCheck('Add focuses new alias',selector('#test-alias-2'));
 await wait('Generated alias avoids existing name',selector('#test-alias-2')+'.value==="LAB_NEW_3"');
 await focus(title);
 await send('Input.insertText',{text:' updated'});
 await wait('Exact draft edit retained',title+'.value==="Fixture authorization updated"');
 fault='hold';
 await activate(revise);
 await wait('Delayed detail in flight',status+'.textContent.includes("Checking exact revision")');
 await focus(title);
 await send('Input.insertText',{text:' again'});
 await releaseDetail();
 await wait('Late review cannot overwrite draft',title+'.value==="Fixture authorization updated again" && '+saveStatus+'.textContent.includes("Your edits")');
 await focusCheck('Delayed review preserves editor focus',title);
 await activate(revise);
 await wait('Second delayed detail underway',status+'.textContent.includes("Checking exact revision")');
 fault='';
 await activate(submit);
 await wait('Newer query clears old detail',loaded+' && '+absent);
 await releaseDetail();
 await wait('Old detail cannot replace a newer query',absent+' && '+title+'.value==="Fixture authorization updated again"');
 await focusCheck('Query focus preserved after late response',status);
 for(const scenario of ['badCount','wrongQuery','duplicate']){
  fault=scenario;
  await activate(submit);
  await wait('Reject '+scenario+' list',status+'.textContent.includes("Store count is Unknown") && !'+review+' && '+absent);
  await focusCheck('Failed list '+scenario,status);
  await retryQuery();
 }
 await focus(query);
 await send('Input.insertText',{text:'Fixture'});
 await activate(submit);
 await wait('Exact filter applied',loaded+' && '+query+'.value==="Fixture"');
 fault='denied';
 await activate(review);
 const heading=selector('.authorization-panel h2'),recovery=selector('.authorization-panel a');
 await wait('Denied access clears catalog and editor',heading+'.textContent.includes("access is unavailable") && !document.querySelector("#authorization-form,[data-review],[data-revise]")');
 await focusCheck('Access recovery message',heading);
 await tab();
 await focusCheck('Check access link',recovery);
 fault='';
 role='Viewer';
 await enter();
 await wait('Viewer has review access only',loaded+' && !'+revise+' && !document.querySelector("#authorization-form")');
 await reviewCurrent();
 await layout('Viewer immutable review');
 role='Administrator';
 await send('Page.reload',{ignoreCache:true});
 await wait('Administrator recovers original scoped draft',loaded+' && '+title+'.value==="Fixture authorization updated again" && '+parent+'.textContent.includes("catalog-one") && '+selector('#test-alias-2')+'.value==="LAB_NEW_3"');
 await layout('Restored exact draft');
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
