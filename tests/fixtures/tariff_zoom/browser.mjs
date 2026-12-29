import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [preview,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(preview) && owned(debug) && preview!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev053-zoom-'));
const origin='http://127.0.0.1:'+preview;
const route='/w/pilot/e/local/test-tariffs';
const paths=Object.keys(JSON.parse(fs.readFileSync(out+'/site-manifest.json')));
const api='/v1/workspaces/pilot/environments/local';
const {authoredCostPreview}=createRequire(import.meta.url)(out+'/cost.cjs');
const scope={workspaceId:'pilot',environmentId:'local'};
const tariff={revisionId:'tariff-one',revision:1,familyId:'tariff-family',parentRevisionId:null,createdAt:'2026-01-01T00:00:00.000Z',
 createdBy:'fixture',partyContext:{kind:'WorkspaceTest',...scope},currentHead:true,fingerprint:'a'.repeat(64),
 availability:{revision:0,state:'Active',retiredAt:null},definition:{format:'local-test-tariff@1',name:'Fixture tariff',
 description:'Controlled virtual price',store:'StationTest',protocol:'OCPP 1.6J',currency:'INR',validFrom:'2026-01-01T00:00:00.000Z',
 validUntil:null,components:[{kind:'Energy',rate:'8.5'},{kind:'ElapsedTime',rate:'60'},{kind:'Flat',rate:'1'}],
 tax:{mode:'Exclusive',basisPoints:1800},calculationRevision:'local-test-cost@1'}};
const station={id:'station-one',identity:'Fixture-01',source:'Simulated',protocol:'OCPP 1.6J',revision:3,archivedAt:null,
 definitionState:'Available',modelRevisionId:'model-one',targetRevisionId:'target-one'};
let fault='',role='Operator',previewCount=0;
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
  const controls=[...document.querySelectorAll('#tariff-panel button, #tariff-panel input, #tariff-panel select, #association-panel button, #association-panel input, #association-panel select')]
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
 const query=Object.fromEntries(url.searchParams);
 const tariffs=api+'/test-tariffs',associations=api+'/test-tariff-associations',inventory=api+'/inventory/stations';
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:'fixture',name:'Local fixture'},
  [api]:{...scope,role,canExport:false,supportsTestTariffs:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[],nextCursor:null}
 };
 let value=data[url.pathname],status=200;
 if(request.method==='POST'){
  assert.equal(url.pathname,tariffs+'/preview');
  assert(!request.headers['Idempotency-Key']);
  value=authoredCostPreview(JSON.parse(request.postData));
  previewCount++;
  if(fault==='missingPrice')value.breakdown=null;
 }else if(url.pathname===tariffs || url.pathname===associations){
  assert.equal(query.store,'StationTest');
  const items=url.pathname===tariffs && fault!=='missingTariff'?[structuredClone(tariff)]:[];
  if(fault==='retired' && items.length)items[0].availability={revision:1,state:'Retired',retiredAt:'2026-03-01T00:00:00.000Z'};
  value={revision:'local-test-price-catalog@1',query:{q:'',...(url.pathname===associations?{stationId:''}:{}),...query},
   source:{store:query.store,status:'Available',meaning:'Controlled test prices'},items,limit:200,
   matchedCount:items.length,returnedCount:items.length,truncated:false};
  if(fault==='count')value.returnedCount=0;
  if(fault==='scope' && items.length)items[0].partyContext.environmentId='other';
 }else if(url.pathname===inventory){
  assert.deepEqual(query,{source:'Simulated',q:'',limit:'200'});
  value={revision:'local-fleet-inventory@1',scope,completeness:'Complete',query:{...query,limit:200,sort:'created-desc'},
   matchedCount:1,returnedCount:1,items:[{...station,revision:fault==='revision'?4:3}],nextCursor:null,
   sources:[{source:'Simulated',status:'Available',matchedCount:1}]};
  if(fault==='incomplete')value.completeness='Partial';
  if(fault==='denied'){status=403;value={error:{message:'Controlled authority loss'}};}
 }else if(url.pathname===tariffs+'/'+tariff.revisionId){
  value=tariff;
  if(fault==='detailFailure'){status=503;value={error:{message:'Controlled read unavailable'}};}
  if(fault==='mismatch')value={...tariff,revisionId:'different'};
 }else assert(value);
 requests.push({path:url.pathname,verb:request.method,status,role,fault});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});
}
const visible='!document.hidden && document.querySelector("[data-console-screen]").dataset.loadState==="ready"';
const review=selector('#tariff-results [data-review]'),detail=selector('#tariff-detail'),queryStatus=selector('#tariff-query-status');
const error=selector('#association-choices-status'),refresh=selector('#association-choices'),save=selector('#association-save');
const chosen=selector('#association-tariff'),stationChoice=selector('#association-station'),revision=selector('#association-station-revision');
const previewAction=selector('#selected-tariff-preview'),previewStatus=selector('#selected-tariff-preview-status'),result=selector('#selected-tariff-preview-result');
const loaded=visible+' && !!'+review+' && document.querySelector("#association-query-status").textContent.includes("Current scoped")';
const choices=error+'.textContent.includes("eligible station choices") && !'+refresh+'.disabled';
async function activate(element){
 await focus(element);
 await enter();
}
async function choose(element,value){
 await evaluate('(()=>{const select='+element+';select.value='+JSON.stringify(value)+';select.dispatchEvent(new Event("change",{bubbles:true}));})()');
}
async function refreshChoices(label,condition){
 await activate(refresh);
 await wait(label,'!'+refresh+'.disabled && '+condition);
 await focusCheck(label+' focus',error);
}
async function reviewCurrent(){
 await activate(review);
 await wait('Exact revision review',detail+'.querySelector("h3") && '+detail+'.textContent.includes("Fixture tariff")');
 await focusCheck('Review moves to exact revision',selector('#tariff-detail h3'));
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
   if(request.method!=='GET' && !(request.method==='POST' && request.url===origin+api+'/test-tariffs/preview'))writes++;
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
 await wait('Operator tariff editor',loaded+' && '+choices);
 await layout('Mounted local test-price editors');
 await reviewCurrent();
 await focus(selector('#selected-tariff-energy'));
 await send('Input.insertText',{text:'1500'});
 await tab();
 await focusCheck('Elapsed input after energy',selector('#selected-tariff-elapsed'));
 await send('Input.insertText',{text:'90000'});
 await tab();
 await focusCheck('Preview after quantities',previewAction);
 await enter();
 await wait('Exact authored total',result+'.textContent.includes("INR 18.00")');
 await layout('Exact selected-revision arithmetic');
 await focus(selector('#selected-tariff-energy'));
 await send('Input.insertText',{text:'1'});
 await wait('Edited quantity clears prior total',result+'.textContent==="" && '+result+'.hasAttribute("data-stale")');
 fault='missingPrice';
 await activate(previewAction);
 await wait('Incomplete arithmetic has no total',previewStatus+'.textContent.includes("No total is available") && '+result+'.textContent===""');
 await focusCheck('Missing calculation status',previewStatus);
 fault='detailFailure';
 await activate(review);
 await wait('Failed detail read removes stale retirement',queryStatus+'.textContent.includes("Retry Review") && '+detail+'.textContent==="" && !document.querySelector("[data-retire]")');
 await focusCheck('Detail error focus',queryStatus);
 fault='mismatch';
 await activate(review);
 await wait('Wrong revision rejected',queryStatus+'.textContent.includes("exact selected revision") && '+detail+'.textContent===""');
 fault='';
 await reviewCurrent();
 await choose(stationChoice,station.id);
 await choose(chosen,tariff.revisionId);
 await wait('Current selections allow a draft save','!'+save+'.disabled && '+revision+'.value==="3"');
 fault='revision';
 await refreshChoices('Changed revision requires adoption',choices+' && '+save+'.disabled && '+revision+'.value==="3" && document.querySelector("#association-binding").textContent.includes("Explicitly adopt")');
 await tab();
 await focusCheck('Station choice reachable after refresh',stationChoice);
 await tab();
 await focusCheck('Reviewed revision keyboard path',revision);
 await tab();
 const adopt=selector('#association-adopt-station');
 await focusCheck('Explicit adoption control',adopt);
 await enter();
 await wait('Explicitly adopted station revision',revision+'.value==="4" && !'+save+'.disabled');
 await layout('Revised station binding');
 for(const scenario of ['retired','missingTariff','incomplete','count','scope']){
  fault=scenario;
  await refreshChoices('Block '+scenario+' choices',save+'.disabled && '+chosen+'.value==="tariff-one" && '+revision+'.value==="4" && '+error+'.textContent.includes('+JSON.stringify(['retired','missingTariff'].includes(scenario)?'eligible station choices':'Choices remain stale')+')');
 }
 fault='';
 await refreshChoices('Fresh observations do not replace the draft',choices+' && '+save+'.disabled && '+revision+'.value==="4"');
 await activate(adopt);
 await wait('Matching revisions ready again',revision+'.value==="3" && !'+save+'.disabled');
 fault='retired';
 await activate(selector('#tariff-query button[type="submit"]'));
 await wait('Tariff list retirement disables the existing association choice',loaded+' && '+save+'.disabled && '+chosen+'.selectedOptions[0].disabled && '+chosen+'.value==="tariff-one"');
 fault='count';
 await activate(selector('#tariff-query button[type="submit"]'));
 await wait('Incomplete list removes old detail and rows',queryStatus+'.textContent.includes("Store count is Unknown") && !'+review+' && '+detail+'.textContent===""');
 await focusCheck('Incomplete list focus',queryStatus);
 const retry=selector('#tariff-query-retry');
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8});
 await focusCheck('Reverse Tab reaches exact retry',retry);
 fault='';
 await enter();
 await wait('Exact query restored',loaded+' && '+retry+'.hidden');
 fault='denied';
 await activate(refresh);
 const denied=selector('#tariff-panel h2');
 await wait('Denied access removes both editors',denied+'.textContent.includes("access is unavailable") && !document.querySelector("#association-panel,#tariff-form,[data-review]")');
 await focusCheck('Access loss focuses recovery',denied);
 await tab();
 const recover=selector('#tariff-panel a');
 await focusCheck('Access recovery link',recover);
 fault='';
 role='Viewer';
 await enter();
 await wait('Viewer can only review',loaded+' && !document.querySelector("#tariff-form,#association-form,[data-revise],[data-retire]")');
 await reviewCurrent();
 await layout('Viewer review');
 assert.equal(previewCount,2);
 assert.equal(requests.filter(r=>r.verb==='POST').length,2);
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
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,unauthorized,writes,exceptions,protocolFailures,previewCount},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
