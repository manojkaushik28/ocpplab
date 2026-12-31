import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const [previewPort,debug,out]=process.argv.slice(2);
const owned=port=>/^\d+$/.test(port) && ((port>=49152 && port<=60999) || (port>=64001 && port<=65535)) && Number(port)!==55439;
assert(owned(previewPort) && owned(debug) && previewPort!==debug);
assert(path.resolve(out).startsWith(process.cwd()+'/.local/qualification/dev053-cost-zoom-'));
const origin='http://127.0.0.1:'+previewPort;
const route='/w/pilot/e/local/sessions/11111111-1111-4111-8111-111111111111.5';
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
const sessionId=route.split('/').at(-1),runId=sessionId.split('.')[0],sessionPath=api+'/session-history/'+sessionId;
const collection=sessionPath+'/cost-estimates',id='22222222-2222-4222-8222-222222222222',detail=api+'/session-cost-estimates/'+id;
const association={...tariff,revisionId:'association-one@1',fingerprint:'b'.repeat(64),binding:{tariffFingerprint:tariff.fingerprint},
 definition:{format:'local-test-tariff-association@1',name:'Current association',description:'Scoped association',store:'StationTest',
 protocol:'OCPP 1.6J',stationId:station.id,expectedStationRevision:station.revision,evseId:1,connectorId:1,tariffRevisionId:tariff.revisionId,
 validFrom:tariff.definition.validFrom,validUntil:null}};
const basis={revision:'local-retained-cost-basis@1',scope,sessionId,runId,stationId:station.id,source:'Simulated',protocol:'OCPP 1.6J',
 energyWh:'1500',elapsedMs:'90000',clock:'ElapsedCaptureTime',startedAt:'2026-12-29T10:00:00.000Z',stoppedAt:'2026-12-29T10:01:30.000Z',
 wireIntegrity:'Complete',originalBinding:{state:'Known'},inventoryFingerprint:'c'.repeat(64)};
const breakdown=authoredCostPreview({definition:tariff.definition,quantities:{energyWh:basis.energyWh,elapsedMs:basis.elapsedMs}}).breakdown;
const preview={revision:'local-session-cost-preview@1',source:'Simulated',calculationKind:'RetrospectiveTest',sessionId,
 state:'Known',reasonCodes:[],association,tariff,basis,breakdown,evidenceFingerprint:'d'.repeat(64),
 components:breakdown.components.map(line=>({kind:line.kind,state:'Known',amount:line.amount,amountMinor:line.amountMinor,line}))};
const zeroTariff={...tariff,revisionId:'zero@1',fingerprint:'e'.repeat(64),definition:{...tariff.definition,
 components:[{kind:'Energy',rate:'0'}],tax:{mode:'Exclusive',basisPoints:0}}};
const zeroAssociation={...association,revisionId:'zero-association@1',fingerprint:'f'.repeat(64),
 binding:{tariffFingerprint:zeroTariff.fingerprint},definition:{...association.definition,tariffRevisionId:zeroTariff.revisionId}};
const zeroCost=authoredCostPreview({definition:zeroTariff.definition,quantities:{energyWh:basis.energyWh}}).breakdown;
const zero={...preview,tariff:zeroTariff,association:zeroAssociation,breakdown:zeroCost,
 evidenceFingerprint:'1'.repeat(64),components:preview.components.map(line=>line.kind==='Energy'?{...line,amount:'0.00',amountMinor:'0',line:zeroCost.components[0]}:
 {...line,state:'NotConfigured',amount:null,amountMinor:null,line:null})};
const unknown={...preview,state:'Unknown',reasonCodes:['NO_ASSOCIATION'],association:null,tariff:null,breakdown:null,
 components:preview.components.map(line=>({kind:line.kind,state:'NotConfigured',amount:null,amountMinor:null,line:null}))};
const metadata={revision:'local-session-cost-estimate@1',sessionId,id,createdBy:'fixture',createdAt:basis.stoppedAt,
 associationRevisionId:association.revisionId,evidenceFingerprint:preview.evidenceFingerprint};
const record={...metadata,observation:preview},items=[],saves=[];
let fault='',role='Operator',principal='fixture',release,previewCount=0;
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
  const controls=[...document.querySelectorAll('#session-test-cost button, #session-test-cost select, #session-test-cost a')]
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
 assert.equal(url.origin,origin);
 if(paths.includes(url.pathname)&&request.method==='GET'&&!url.search){
  await send('Fetch.continueRequest',{requestId});
  return;
 }
 const target=url.pathname,mode=fault;
 const data={
  '/api/auth/config':{mode:'development'},
  '/api/auth/session':{identity:principal,name:'Local fixture'},
  [api]:{...scope,role,canExport:true,supportsSessionHistory:true,supportsTestTariffs:true},
  '/v1/workspaces/pilot/environments':{projects:[{id:'fixture'}],environments:[{id:'local',projectId:'fixture',projectName:'Fixture',name:'Local'}]},
  [api+'/stations']:{items:[station],nextCursor:null},
  [sessionPath]:{id:sessionId,revision:'local-session-history@1',scope,source:'Simulated',evaluatedAt:basis.stoppedAt,
   summary:{stationId:station.id,stationIdentity:station.identity,runId,state:'Completed',captureIntegrity:'Complete',
    runState:'Passed',cleanup:'Complete',startRequestSequence:'5',energyWh:basis.energyWh,meterStartWh:'0',meterRegisterWh:'1500'},
   range:{from:'',to:'',returnedPoints:0,availablePoints:0,meaning:'Controlled measurements'},
   measurements:{points:[],truncated:false,clock:'ElapsedCaptureTime',gapPolicy:'Controlled attempt'}},
  [collection]:{revision:'local-session-cost-list@1',source:'Simulated',sessionId,items,matchedCount:items.length,
   returnedCount:items.length,limit:200,truncated:false},
  [detail]:record,[detail+'/export']:record
 };
 let value=data[target],status=200;
 if(request.method==='POST'){
  const input=JSON.parse(request.postData);
  const key=Object.entries(request.headers).find(([name])=>name.toLowerCase()==='idempotency-key')?.[1];
  if(target===sessionPath+'/cost-preview'){
   assert.equal(key,undefined);
   assert.deepEqual(input,{associationRevisionId:input.associationRevisionId===null?null:mode==='zero'?zeroAssociation.revisionId:association.revisionId});
   previewCount++;
   value=input.associationRevisionId===null?unknown:mode==='zero'?zero:preview;
   if(mode==='wrongScope')value={...preview,basis:{...basis,scope:{...scope,workspaceId:'other'}}};
   if(mode==='wrongAmount')value={...preview,breakdown:{...breakdown,total:'0.00'}};
   if(mode==='partial')value={...preview,state:'Unknown',reasonCodes:['ENERGY_UNAVAILABLE'],breakdown:null,
    components:preview.components.map(line=>line.kind==='Energy'?{...line,amount:null,amountMinor:null,line:null,state:'Unknown'}:line)};
  }else{
   assert.equal(target,collection);
   assert.equal(role,'Operator');
   assert.deepEqual(input,{associationRevisionId:association.revisionId,expectedEvidenceFingerprint:preview.evidenceFingerprint});
   assert.match(key,/^[a-f0-9-]{36}$/);
   saves.push({key,input});
   if(saves.length===1){
    items.push({...metadata,payloadState:'Available'});
    status=503;
    value={error:{message:'Controlled interrupted save.'}};
   }else{
    assert.deepEqual(saves[0],saves.at(-1));
    status=201;
    value=saves.length===2?{...record,evidenceFingerprint:'e'.repeat(64)}:record;
   }
  }
 }else{
  assert.equal(request.method,'GET');
  if(target===api+'/test-tariff-associations'){
   assert.deepEqual(Object.fromEntries(url.searchParams),{store:'StationTest',stationId:station.id});
   const row=structuredClone(mode==='zero'?zeroAssociation:association);
   if(mode==='retired')row.availability={revision:1,state:'Retired',retiredAt:basis.stoppedAt};
   if(mode==='wrongStation')row.definition.stationId='foreign';
   value={revision:'local-test-price-catalog@1',query:{store:'StationTest',q:'',stationId:station.id},source:{store:'StationTest',status:'Available'},
    items:[row],returnedCount:1,matchedCount:1,truncated:false,limit:200};
   if(mode==='hold')await new Promise(resolve=>{release=resolve;});
  }else{
   assert(value);
   if(target===collection&&mode==='wrongList')value={...value,sessionId:sessionId.replace('.5','.6')};
   if(target===detail&&mode==='holdDetail')await new Promise(resolve=>{release=resolve;});
   if(target===detail&&mode==='wrongDetail')value={...record,observation:{...preview,evidenceFingerprint:'e'.repeat(64)}};
   if(target===detail+'/export'&&mode==='deniedExport'){status=403;value={error:{message:'Controlled export denial.'}};}
   if(target===detail+'/export'&&mode==='wrongExport')value={...record,associationRevisionId:'other@1'};
   if(target===detail&&mode==='expired'){status=410;value={error:{message:'Controlled expiry.'}};}
  }
 }
 requests.push({path:target,verb:request.method,status,role,fault:mode});
 await send('Fetch.fulfillRequest',{requestId,responseCode:status,responseHeaders:[
  {name:'Content-Type',value:'application/json'},{name:'Cache-Control',value:'no-store'}
 ],body:Buffer.from(JSON.stringify(value)).toString('base64')});
}
const root=selector('#session-test-cost'),choice=selector('#session-cost-association'),refresh=selector('#session-cost-refresh');
const save=selector('#session-cost-save'),resolve=selector('#session-cost-resolve'),previewAction=selector('#session-cost-preview');
const status=selector('#session-cost-status'),source=selector('#session-cost-sources'),result=selector('#session-cost-preview-result');
const original=selector('#session-cost-original'),inspect=selector('[data-cost-detail]'),download=selector('[data-cost-export]');
const visible='!document.hidden && document.querySelector("[data-console-screen]")?.dataset.loadState==="ready"';
const has=(element,text)=>element+'.textContent.includes('+JSON.stringify(text)+')';
async function activate(element){await focus(element);await enter();}
async function reload(label,condition){
 await send('Page.reload',{ignoreCache:true});
 await wait(label,visible+' && !!'+root+' && '+condition);
}
async function choose(){
 await evaluate('(()=>{const select='+choice+';select.value='+JSON.stringify(association.revisionId)+';select.dispatchEvent(new Event("change",{bubbles:true}));})()');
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
 await wait('Mounted session cost',visible+' && !!'+choice+' && '+choice+'.options.length===2 && !'+previewAction+'.disabled');
 await layout('Session investigation');
 await activate(previewAction);
 await wait('No association yields Unknown',has(result,'Total: Unknown (null)')+' && '+save+'.disabled');
 await focusCheck('Unknown preview focus',status);
 fault='zero';
 await activate(refresh);
 await wait('Explicit zero-price tariff available',has(choice,'zero-association@1')+' && !'+refresh+'.disabled');
 await evaluate('(()=>{const select='+choice+';select.value="zero-association@1";select.dispatchEvent(new Event("change",{bubbles:true}));})()');
 await activate(previewAction);
 await wait('Qualified zero is a Known amount',has(result,'INR 0.00')+' && !'+save+'.disabled');
 fault='';
 await activate(refresh);
 await wait('Original association available',has(choice,'association-one@1')+' && !'+refresh+'.disabled');
 await choose();
 assert.equal(await evaluate(result+'.textContent'),'');
 await activate(previewAction);
 await wait('Reviewed exact amount',has(result,'INR 18.00')+' && !'+save+'.disabled');
 await layout('Verified amount');
 fault='hold';
 await activate(refresh);
 await wait('Refreshing removes the old total',save+'.disabled && '+result+'.textContent===""');
 for(let i=0;i<50&&!release;i++)await delay(20);
 assert(release);release();
 await wait('Current association refreshed','!'+refresh+'.disabled && '+save+'.disabled');
 await focusCheck('Refresh completion focus',source);
 fault='retired';
 await activate(refresh);
 await wait('Retired association cannot seal',has(source,'unavailable or retired')+' && '+previewAction+'.disabled && '+save+'.disabled');
 assert.equal(await evaluate(choice+'.value'),association.revisionId);
 fault='wrongStation';
 await activate(refresh);
 await wait('Wrong station rejected',has(source,'Association choices unavailable')+' && '+previewAction+'.disabled');
 fault='';
 await activate(refresh);
 await wait('Active exact association restored','!'+previewAction+'.disabled && '+save+'.disabled');
 fault='wrongScope';
 await activate(previewAction);
 await wait('Wrong scope hides amount',has(status,'No current total')+' && '+save+'.disabled && '+result+'.textContent===""');
 fault='wrongAmount';
 await activate(previewAction);
 await wait('Incorrect amount rejected',has(status,'No current total')+' && '+save+'.disabled && '+result+'.textContent===""');
 fault='partial';
 await activate(previewAction);
 await wait('Partial components stay Unknown',has(result,'Partial component')+' && '+has(result,'Total: Unknown (null)')+' && '+save+'.disabled');
 await layout('Partial amount');
 fault='';
 await activate(previewAction);
 await wait('Exact estimate reviewed again','!'+save+'.disabled && '+has(result,'INR 18.00'));
 await activate(save);
 await wait('Lost receipt keeps original key',has(status,'Save outcome unconfirmed')+' && !'+resolve+'.hidden && !'+resolve+'.disabled');
 await focusCheck('Uncertain receipt focus',status);
 await reload('Original request restored','!!'+resolve+' && !'+resolve+'.hidden && !'+resolve+'.disabled');
 await activate(refresh);
 await wait('Pending save survives refreshed metadata','!!'+inspect+' && !'+resolve+'.disabled && '+choice+'.matches(":disabled")');
 await activate(resolve);
 await wait('Wrong receipt keeps original key',has(status,'Save outcome unconfirmed')+' && !'+resolve+'.disabled');
 await activate(resolve);
 await wait('Original estimate sealed',has(status,'Original immutable estimate saved')+' && '+resolve+'.hidden && !!'+inspect);
 assert.deepEqual(saves[0],saves[1]);assert.deepEqual(saves[0],saves[2]);
 await layout('Original saved document');
 await activate(inspect);
 await wait('Original verified',has(original,'INR 18.00')+' && document.activeElement==='+original+'.querySelector("h4")');
 await focusCheck('Original estimate heading',selector('#session-cost-original h4'));
 fault='wrongDetail';
 await activate(inspect);
 await wait('Wrong original hides amount',has(status,'could not be verified')+' && '+original+'.textContent===""');
 await evaluate('window.exportCount=0;URL.createObjectURL=blob=>{window.exportCount++;window.exportBlob=blob;return "blob:controlled";}; HTMLAnchorElement.prototype.click=function(){window.downloadName=this.download;};');
 fault='wrongExport';
 await activate(download);
 await wait('Mismatched export refused',has(status,'could not be verified')+' && '+original+'.textContent===""');
 fault='deniedExport';
 await activate(download);
 await wait('Denied export refused',has(status,'Current export entitlement is unavailable'));
 assert.equal(await evaluate('window.exportCount'),0);
 fault='';
 await activate(download);
 await wait('Exact entitled export prepared',has(status,'JSON download requested')+' && window.exportCount===1');
 assert.equal(await evaluate('window.downloadName'),'session-test-estimate-'+id+'.json');
 assert.deepEqual(await evaluate('window.exportBlob.text().then(JSON.parse)'),record);
 checks.push('Export uses only the returned original record');
 fault='holdDetail';release=undefined;
 await activate(inspect);
 for(let i=0;i<50&&!release;i++)await delay(20);
 assert(release);
 fault='wrongList';
 await activate(refresh);
 await wait('Wrong list clears controls',has(source,'Saved estimate metadata unavailable')+' && !'+inspect+' && '+original+'.textContent===""');
 release();await delay(100);
 assert.equal(await evaluate(original+'.textContent'),'');
 checks.push('Stale detail cannot reappear');
 fault='';
 await activate(refresh);
 await wait('Fresh list recovered','!!'+inspect);
 fault='expired';
 await activate(inspect);
 await wait('Expired evidence cleared',has(root,'Current session cost access is unavailable')+' && !'+inspect);
 await focusCheck('Expired evidence focus',selector('#session-test-cost h2'));
 fault='';role='Viewer';
 await reload('Viewer inspection only','!!'+inspect+' && !'+save+' && !'+resolve);
 await activate(inspect);
 await wait('Viewer sees original',has(original,'INR 18.00'));
 role='Operator';
 await activate(refresh);
 await wait('Role change clears original',has(root,'Current session cost access is unavailable')+' && !'+original);
 await reload('Operator access recovered','!!'+inspect+' && !!'+save);
 principal='other-user';
 await activate(inspect);
 await wait('Changed identity blocked',has(root,'Current session cost access is unavailable')+' && !'+original);
 assert.deepEqual([unauthorized,exceptions,protocolFailures,saves.length],[0,0,0,3]);
 stage='Complete';passed=true;
}catch(error){
 problem=error?.code==='ERR_ASSERTION'?'CHECK_FAILED':/^[A-Z_]{1,45}$/.test(error?.message||'')?error.message:'BROWSER_FAILURE';
}finally{
 if(socket?.readyState===WebSocket.OPEN){
  try{await send('Browser.close',{},null);}catch{}
  socket.close();
 }
 fs.writeFileSync(out+'/browser.json',JSON.stringify({passed,stage,problem,checks,samples,requests,unauthorized,writes,exceptions,protocolFailures,previewCount,controlledSaves:saves.length,liveWrites:0},null,2)+'\n');
 if(!passed)process.exitCode=1;
}
