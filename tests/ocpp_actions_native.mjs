// Node owns only loopback test peers; both product adapter roles execute native Perry.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import WebSocket,{WebSocketServer} from 'ws';
const actions=['BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'];
const clock='2026-12-24T00:00:00Z',tag='owned-action-tag';
const payloads={BootNotification:{chargePointVendor:'Owned fixture',chargePointModel:'Native adapter',firmwareVersion:'qualification.1'},Heartbeat:{},
 StatusNotification:{connectorId:1,errorCode:'NoError',status:'Available',timestamp:clock},Authorize:{idTag:tag},
 StartTransaction:{connectorId:1,idTag:tag,meterStart:0,timestamp:clock},
 MeterValues:{connectorId:1,transactionId:1,meterValue:[{timestamp:clock,sampledValue:[{value:'123',measurand:'Energy.Active.Import.Register',unit:'Wh'}]}]},
 StopTransaction:{transactionId:1,meterStop:123,timestamp:clock,idTag:tag,reason:'Local'}};
const replies={BootNotification:{status:'Accepted',currentTime:clock,interval:60},Heartbeat:{currentTime:clock},StatusNotification:{},Authorize:{idTagInfo:{status:'Accepted'}},
 StartTransaction:{transactionId:1,idTagInfo:{status:'Accepted'}},MeterValues:{},StopTransaction:{idTagInfo:{status:'Accepted'}}};
const clone=value=>JSON.parse(JSON.stringify(value));
const report={task:'DEV-015',startedAt:new Date().toISOString(),cases:[],passed:false,completeSelection:false};
function native(action,mode,extra={}){
 const child=spawn('.local/native/ocpp-action-qualification',[],{env:{...process.env,LAB_MODE:'local',LAB_ACTION_NAME:action,LAB_ACTION_CASE:mode,...extra}});
 let stderr='',parseError;const lines=[],waiters=[];child.stderr.on('data',data=>stderr+=data);
 const stream=createInterface({input:child.stdout});stream.on('line',line=>{try{lines.push(JSON.parse(line));for(const wake of waiters.splice(0))wake();}catch(error){parseError=error;}});
 const timer=setTimeout(()=>child.kill('SIGKILL'),8000);
 const exited=new Promise(resolve=>child.once('close',(code,signal)=>resolve({code,signal})));
 return {child,lines,async ready(){for(let i=0;i<200;i++){if(lines[0]?.port)return lines[0];if(child.exitCode!==null)break;await new Promise(resolve=>setTimeout(resolve,10));}throw Error('Owned native listener did not start: '+stderr);},
  async result(){const exit=await exited;assert.equal(exit.code,0,stderr);assert.equal(exit.signal,null);assert.equal(parseError,undefined);return lines.at(-1);},
  async close(){clearTimeout(timer);if(child.exitCode===null){child.kill('SIGKILL');await exited;}stream.close();}};
}
const manifest=JSON.parse(await readFile('docs/standards/ocpp16-baseline-candidate.json','utf8'));
const artifacts=new Map(manifest.artifacts.map(a=>[a.path,a]));
function metadata(records){
 const epochs=new Map();
 for(const r of records){
  const expected=(epochs.get(r.epoch)||0)+1;assert.equal(r.captureOrdinal,expected);epochs.set(r.epoch,expected);
  const ref=r.validationReference;assert.equal(ref.revision,'local-ocpp16-validation@2');assert.equal(ref.baseline,'ocpp16-ed2-errata-2025-04');
  if(r.frameType===4 || !artifacts.has('schemas/json/'+r.action+'.json')){
   assert.equal(ref.kind,r.frameType===4?'rpc-error-envelope':'unsupported-action');
   for(const k of ['schemaId','schemaPath','schemaSha256'])assert.equal(ref[k],null);
  }else{
   assert.equal(ref.kind,'payload-schema');const path='schemas/json/'+r.action+(r.frameType===3?'Response':'')+'.json';assert.equal(ref.schemaPath,path);
   assert.equal(ref.schemaSha256,artifacts.get(path).sha256);
   const schema=JSON.parse(awaitCache.get(path));assert.equal(ref.schemaId,schema.id);
  }
  assert.equal(r.schemaValid,r.schemaFaultCode===null);
 }
}
const awaitCache=new Map();for(const a of [...actions,'Reset'])for(const suffix of ['', 'Response']){
 const path='schemas/json/'+a+suffix+'.json';awaitCache.set(path,await readFile('.local/standards/OCPP_1.6_documentation/'+path,'utf8'));
}
function badRequest(action){const p=clone(payloads[action]);if(action==='Heartbeat')p.unexpected=true;else if(action==='BootNotification')p.chargePointVendor=12;else if(action==='Authorize')p.idTag=12;else if(action==='StopTransaction')p.meterStop='wrong-type';else p.connectorId='wrong-type';return p;}
function badReply(action){const p=clone(replies[action]);if(action==='BootNotification')p.interval='wrong-type';else if(action==='Heartbeat')p.currentTime='invalid-date';else if(['StatusNotification','MeterValues'].includes(action))p.unexpected=true;else if(action==='Authorize')delete p.idTagInfo;else if(action==='StartTransaction')p.transactionId='wrong-type';else p.idTagInfo.status='Unknown';return p;}
async function clientCase(action,mode){
 const server=new WebSocketServer({host:'127.0.0.1',port:0,handleProtocols:p=>p.has('ocpp1.6')?'ocpp1.6':false});
 await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
 let count=0,connections=0,oldId;const wire=[];
 server.on('connection',(socket,request)=>{connections++;assert.equal(request.url,'/owned-actions');socket.on('error',()=>{});socket.on('message',data=>{
  const frame=JSON.parse(data.toString());wire.push(frame);count++;assert.equal(frame[2],action);assert.deepEqual(frame[3],payloads[action]);
  if(mode==='client-reconnect' && count===1){oldId=frame[1];socket.terminate();return;}
  if(mode==='client-reconnect')socket.send(JSON.stringify([3,oldId,replies[action]]));
  socket.send(JSON.stringify([3,frame[1],mode==='client-invalid-response'?badReply(action):replies[action]]));
 });});
 const fixture=native(action,mode,{LAB_ACTION_PORT:String(server.address().port)});
 try{
  const result=await fixture.result();metadata(result.records);assert.equal(result.originalPreserved,true);assert.equal(result.nativeRole,'charge-point');
  if(mode==='client-invalid-request'){
   assert.equal(result.resultCode,action==='Heartbeat'?'FormationViolation':'TypeConstraintViolation');assert.equal(count,0);assert.equal(result.records.length,0);
  }else if(mode==='client-invalid-response'){
   assert.equal(result.resultCode,'INVALID_RESPONSE');assert.equal(result.records.length,2);assert.equal(result.records[1].schemaValid,false);assert.equal(count,1);
  }else if(['client-delayed-capture','client-drain-timeout'].includes(mode)){
   assert.equal(result.resultCode,'CONNECTION_CLOSED');assert.equal(result.settlements,1);assert.equal(result.records.length,2);assert.equal(result.drainTimeout,mode==='client-drain-timeout');
   assert.equal(result.diagnostics.includes('CAPTURE_DRAIN_TIMEOUT'),mode==='client-drain-timeout');
  }else{
   assert.equal(result.resultCode,'OK');assert.equal(result.shape,true);
   if(mode==='client-reconnect'){
    assert.equal(result.firstCode,'CONNECTION_CLOSED');assert.equal(connections,2);assert.equal(count,2);assert.equal(result.records.length,3);
    assert.equal(new Set(result.records.map(r=>r.epoch)).size,2);assert.notEqual(wire[0][1],wire[1][1]);assert.ok(result.diagnostics.includes('UNMATCHED_OR_DUPLICATE_RESPONSE'));
    assert.equal(result.records[0].direction,'out');assert.notEqual(result.records[0].correlationGroup,result.records[1].correlationGroup);
   }else{assert.equal(count,1);assert.equal(result.records.length,2);assert.equal(result.records[0].correlationGroup,result.records[1].correlationGroup);}
  }
  return {action,mode,wireCalls:count,connections,...result};
 }finally{
  await fixture.close();for(const socket of server.clients)socket.terminate();await new Promise(resolve=>server.close(resolve));
 }
}
async function serverCase(action,mode){
 const fixture=native(action,mode);let socket;const calls=[];let serial=0,meter=0,active=false,expectedFault;
 try{
  const address=await fixture.ready();socket=new WebSocket('ws://127.0.0.1:'+address.port+address.route,'ocpp1.6');socket.on('error',()=>{});
  await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
  async function call(name,payload){
   const id='owned-'+(++serial);const response=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Owned native action response timeout')),1500);
    socket.once('message',data=>{clearTimeout(timer);resolve(JSON.parse(data.toString()));});
   });socket.send(JSON.stringify([2,id,name,payload]));const reply=await response;assert.equal(reply[1],id);calls.push({action:name,frameType:reply[0],code:reply[0]===4?reply[2]:null});
   if(name==='StartTransaction' && reply[0]===3 && reply[2].idTagInfo.status==='Accepted'){active=true;meter=payload.meterStart;}
   if(name==='MeterValues' && reply[0]===3 && payload.meterValue.length)meter=Number(payload.meterValue[0].sampledValue[0].value);
   if(name==='StopTransaction' && reply[0]===3){active=false;meter=payload.meterStop;}
   return reply;
  }
  if(action!=='BootNotification')await call('BootNotification',payloads.BootNotification);
  if(['StartTransaction','MeterValues','StopTransaction'].includes(action) && !(mode==='server-business' && action==='StartTransaction'))await call('Authorize',payloads.Authorize);
  if(['MeterValues','StopTransaction'].includes(action))await call('StartTransaction',payloads.StartTransaction);
  if(action==='StopTransaction')await call('MeterValues',payloads.MeterValues);
  let request=clone(payloads[action]),name=action;
  if(mode==='server-invalid-request'){request=badRequest(action);expectedFault=action==='Heartbeat'?'FormationViolation':'TypeConstraintViolation';}
  if(mode==='server-required'){delete request.chargePointModel;expectedFault='ProtocolError';}
  if(mode==='server-property'){request.status='Unknown';expectedFault='PropertyConstraintViolation';}
  if(mode==='server-empty-array'){request.meterValue=[];}
  if(mode==='server-known-unsupported'){name='Reset';request={type:'Soft'};expectedFault='NotSupported';}
  if(mode==='server-unknown-action'){name='OwnedUnknown';request={};expectedFault='NotImplemented';}
  if(mode==='server-duplicate-start'){await call(action,request);expectedFault='OccurenceConstraintViolation';}
  if(mode==='server-business'){
   if(action==='Heartbeat')expectedFault='SecurityError';
   if(action==='StatusNotification'){request.connectorId=2;expectedFault='PropertyConstraintViolation';}
   if(['MeterValues','StopTransaction'].includes(action)){request.transactionId=2;expectedFault='PropertyConstraintViolation';}
  }
  const reply=await call(name,request);
  if(expectedFault){assert.equal(reply[0],4);assert.equal(reply[2],expectedFault);}
  else{
   assert.equal(reply[0],3);
   if(action==='BootNotification')assert.equal(reply[2].status,mode==='server-pending'?'Pending':mode==='server-business'?'Rejected':'Accepted');
   if(action==='Authorize')assert.equal(reply[2].idTagInfo.status,mode==='server-blocked'?'Blocked':mode==='server-business'?'Invalid':'Accepted');
   if(action==='StartTransaction')assert.equal(reply[2].idTagInfo.status,mode==='server-business'?'Invalid':'Accepted');
  }
  if(['server-invalid-request','server-required','server-property','server-empty-array'].includes(mode))assert.equal((await call(action,payloads[action]))[0],3);
  if(mode==='server-business' && action==='StartTransaction'){
   await call('Authorize',payloads.Authorize);assert.equal((await call(action,payloads[action]))[2].idTagInfo.status,'Accepted');
  }
  if(mode==='server-business' && ['StatusNotification','MeterValues','StopTransaction'].includes(action))assert.equal((await call(action,payloads[action]))[0],3);
  if(['server-known-unsupported','server-unknown-action','server-blocked'].includes(mode) || (mode==='server-business' && action==='Authorize'))assert.equal((await call('Heartbeat',{}))[0],3);
  if(mode==='server-pending' || (mode==='server-business' && action==='BootNotification'))assert.equal((await call('Heartbeat',{}))[2],'SecurityError');
  if(active)assert.equal((await call('StopTransaction',{...payloads.StopTransaction,meterStop:meter}))[0],3);
  await new Promise(resolve=>{socket.once('close',resolve);socket.close();});
  const result=await fixture.result();assert.equal(result.closed,true);assert.equal(result.nativeRole,'central-system');assert.equal(result.state.transactionActive,false);
  metadata(result.records);assert.equal(result.records.length,calls.length*2);
  for(let i=0;i<result.records.length;i+=2){const [req,res]=result.records.slice(i,i+2);assert.equal(req.direction,'in');assert.equal(res.direction,'out');assert.equal(req.correlationGroup,res.correlationGroup);assert.equal(req.frameType,2);}
  const invalidModes=['server-invalid-request','server-required','server-property','server-unknown-action'];
  assert.equal(result.handlerCalls,calls.length-(invalidModes.includes(mode) || mode==='server-known-unsupported'?1:0));
  if(invalidModes.includes(mode))assert.equal(result.records.find(r=>r.direction==='in' && r.schemaFaultCode===expectedFault)?.schemaValid,false);
  if(mode==='server-business')assert.ok(result.records.every(r=>r.schemaValid));
  return {action,mode,expectedFault:expectedFault||null,calls,...result};
 }finally{if(socket && socket.readyState!==WebSocket.CLOSED)socket.terminate();await fixture.close();}
}
try{
 const inventory=native('Heartbeat','inventory');try{
  report.inventory=await inventory.result();assert.deepEqual(report.inventory.localActions,actions);assert.equal(report.inventory.correctSpellingAccepted,true);assert.equal(report.inventory.alternativeSpellingRejected,true);
  assert.equal(report.inventory.bundleSha256,manifest.bundle_sha256);
 }finally{await inventory.close();}
 const selection=[];
 for(const action of actions)for(const mode of ['client-positive','client-invalid-request','client-invalid-response','client-reconnect','server-positive','server-invalid-request','server-business'])selection.push([action,mode]);
 selection.push(['BootNotification','server-pending'],['Authorize','server-blocked'],['Heartbeat','server-known-unsupported'],['Heartbeat','server-unknown-action'],['BootNotification','server-required'],['StatusNotification','server-property'],['MeterValues','server-empty-array'],['StartTransaction','server-duplicate-start'],['Heartbeat','client-delayed-capture'],['Heartbeat','client-drain-timeout']);
 assert.equal(selection.length,59);assert.equal(new Set(selection.map(v=>v.join(':'))).size,59);
 for(const [action,mode] of selection){const result=await (mode.startsWith('client-')?clientCase(action,mode):serverCase(action,mode));report.cases.push(result);console.log(action+' '+mode+' passed');}
 assert.equal(report.cases.length,59);report.completeSelection=true;report.passed=true;
}finally{
 report.finishedAt=new Date().toISOString();report.sources={};for(const path of ['apps/api/ocpp16.ts','apps/api/reference_csms.ts','apps/api/ocpp-action-qualification.ts','tests/ocpp_actions_native.mjs','docs/standards/ocpp16-baseline-candidate.json'])report.sources[path]=createHash('sha256').update(await readFile(path)).digest('hex');
 report.binarySha256=createHash('sha256').update(await readFile('.local/native/ocpp-action-qualification')).digest('hex');
 await mkdir('.local/qualification',{recursive:true});await writeFile('.local/qualification/dev015-actions.json',JSON.stringify(report,null,2)+'\n');
}
