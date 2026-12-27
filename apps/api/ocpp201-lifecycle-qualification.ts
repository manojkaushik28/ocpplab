/** Original finite in-memory port fixtures. No database or physical interoperability proof. */
import {OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL} from '../../packages/contracts/ocpp201_runtime';
import type {Ocpp201CallOptions,Ocpp201CallResult,Ocpp201Clock,Ocpp201EventAttempt,Ocpp201EventCore,Ocpp201EventJournal,Ocpp201Fixture,Ocpp201IdentityPort,Ocpp201InternalAction,Ocpp201Object,Ocpp201OwnedContext,Ocpp201PeerPort,Ocpp201WireObservation} from '../../packages/contracts/ocpp201_runtime';
import {LocalOcpp201Identities} from './identity201';
import {LocalOcpp201Lifecycle} from './runner201';
import {Ocpp201Validation} from './ocpp201_validation';
import {encodeRegister201,immutableCore201,Ocpp201ProfileFault} from './transaction_events201';
import {NativeOcpp201Clock} from './ocpp201_clock';
import {openReference201} from './reference_csms201';
import {Reference201State} from './reference_csms201';
import {Ocpp201Peer} from './ocpp201_transport';
import WebSocket,{WebSocketServer} from 'ws';
import {randomUUID} from 'node:crypto';

function ensure(condition:unknown,name:string):asserts condition{if(!condition)throw new Error('FIXTURE_ASSERTION_'+name);}
class FixtureClock implements Ocpp201Clock {
 logical=Date.parse('2026-12-26T00:00:00Z');monotonic=1000;wall=Date.parse('2026-12-26T00:00:00Z');waits:number[]=[];
 wallNowMs(){return this.wall;}monotonicNowMs(){return this.monotonic;}logicalNowMs(){return this.logical;}logicalNowIso(){return new Date(this.logical).toISOString();}
 advanceLogicalMs(ms:number){ensure(Number.isSafeInteger(ms)&&ms>=0,'LOGICAL_ADVANCE');this.logical+=ms;}
 async wait(ms:number){this.waits.push(ms);this.monotonic+=ms;this.wall+=ms;}
}
class FixtureJournal implements Ocpp201EventJournal {
 cores:Ocpp201EventCore[]=[];attempts:Ocpp201EventAttempt[]=[];failCore=0;failAttempt=0;
 async appendCore(core:Ocpp201EventCore){if(this.failCore===this.cores.length+1)throw new Error('OWNED_STORAGE_FAULT');this.cores.push(JSON.parse(JSON.stringify(core)) as Ocpp201EventCore);}
 async appendAttempt(attempt:Ocpp201EventAttempt){if(this.failAttempt===this.attempts.length+1)throw new Error('OWNED_STORAGE_FAULT');this.attempts.push({...attempt});}
}
class FixtureWireFault extends Error {constructor(readonly code:string,readonly written:boolean){super('Owned fixture call failure.');}}
const context:Ocpp201OwnedContext={workspaceId:'fixture-workspace',environmentId:'fixture-environment',runId:'fixture-run',stationId:'fixture-station'};
const seed='7288b9abb125dce5a66f875837b4e336bd59e8f98005d35d1fdc4f24e25b1e90';
function fixture(unit:'Wh'|'kWh'='Wh'):Ocpp201Fixture{return {format:'local-ocpp201-reference@1',profile:OCPP201_INTERNAL_PROFILE,bootResponses:[{status:'Accepted',intervalSeconds:60}],identities:[{alias:'LocalDriver',decision:'Accepted',validUntil:null,cacheExpiry:null,evseIds:[1]}],logicalEpoch:'2026-12-26T00:00:00Z',meterUnit:unit,initialEnergyWh:1000};}
class FixturePeer implements Ocpp201PeerPort {
 readonly role='Station' as const;isOpen=true;readonly context:Ocpp201OwnedContext;calls:{action:Ocpp201InternalAction;payload:Ocpp201Object;id:string}[]=[];
 failures=0;failureCode='MESSAGE_TIMEOUT';failureWritten=true;revokeStarted=false;authStatus='Accepted';authEvse:unknown=[1];timeFault:string|null=null;bootIndex=0;conditionalInfo=true;
 constructor(readonly epoch:number,readonly clock:FixtureClock,readonly validator:Ocpp201Validation,readonly identities:Ocpp201IdentityPort,readonly schedule:Ocpp201Fixture['bootResponses'],readonly journal:FixtureJournal,ownedContext=context){this.context={...ownedContext};}
 async close(){this.isOpen=false;}
 async call(action:Ocpp201InternalAction,payload:Ocpp201Object,options?:Ocpp201CallOptions):Promise<Ocpp201CallResult>{
  if(options?.beforeDispatch)await options.beforeDispatch();
  ensure(this.isOpen,'PEER_OPEN');const id=this.identities.nextMessageId();
  const requestValidation=this.validator.validateApprovedAction({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,action,direction:'Request'},payload);ensure(requestValidation.valid,'REQUEST_SCHEMA_'+action);
  if(action==='TransactionEvent'){
   const core=this.journal.cores.find(core=>core.seqNo===payload.seqNo&&this.identities.wireTransactionId(core.transactionAlias)===(payload.transactionInfo as Ocpp201Object)?.transactionId);ensure(core,'CORE_COMMITTED_BEFORE_CALL');
   ensure(this.journal.attempts.some(a=>a.coreId===core.id&&a.outcome==='Prepared'),'ATTEMPT_COMMITTED_BEFORE_CALL');
  }
  if(action==='TransactionEvent'&&this.failures>0&&!this.failureWritten){this.failures--;throw new FixtureWireFault(this.failureCode,false);}
  this.calls.push({action,payload:JSON.parse(JSON.stringify(payload)) as Ocpp201Object,id});
  if(options?.onWritten)await options.onWritten({messageId:id,epoch:this.epoch,writtenAt:new Date(this.clock.wall).toISOString(),requestValidation,captureSequence:null});
  if(action==='TransactionEvent'&&this.failures>0){this.failures--;if(this.failureCode==='MESSAGE_TIMEOUT')this.clock.monotonic+=3000;throw new FixtureWireFault(this.failureCode,this.failureWritten);}
  let result:Ocpp201Object={};
  if(action==='BootNotification'){
   const choice=this.schedule[Math.min(this.bootIndex++,this.schedule.length-1)];result={status:choice.status,interval:choice.intervalSeconds,currentTime:this.clock.logicalNowIso()};
  }else if(action==='Heartbeat')result={currentTime:this.timeFault??this.clock.logicalNowIso()};
  else if(action==='Authorize'){
   const info:Ocpp201Object={status:this.authStatus};if(this.authStatus==='Accepted'&&this.authEvse!==undefined)info.evseId=this.authEvse;result={idTokenInfo:info};
  }else if(action==='TransactionEvent'&&payload.idToken!==undefined&&this.conditionalInfo)result={idTokenInfo:{status:payload.eventType==='Started'&&this.revokeStarted?'Invalid':'Accepted'}};
  const responseValidation=this.validator.validateApprovedAction({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,action,direction:'Response'},result);ensure(responseValidation.valid,'RESPONSE_SCHEMA_'+action);
  return {payload:result,messageId:id,epoch:this.epoch,writtenAt:new Date(this.clock.wall).toISOString(),receivedAt:new Date(this.clock.wall).toISOString(),requestValidation,responseValidation};
 }
}
type Harness={clock:FixtureClock;journal:FixtureJournal;ids:LocalOcpp201Identities;peer:FixturePeer;runner:LocalOcpp201Lifecycle;observations:string[]};
function harness(validator:Ocpp201Validation,custom=fixture(),authorizeHook?:()=>Promise<void>,executionSeed=0):Harness{
 const clock=new FixtureClock(),journal=new FixtureJournal(),ids=new LocalOcpp201Identities(seed,custom.identities.map(i=>i.alias)),peer=new FixturePeer(1,clock,validator,ids,custom.bootResponses,journal),observations:string[]=[];
 const runner=new LocalOcpp201Lifecycle({peer,clock,journal,identities:ids,fixture:custom,seed:executionSeed,wait:ms=>clock.wait(ms),hooks:{beforeDispatch:authorizeHook,observe:async observation=>{observations.push(JSON.stringify(observation));}}});
 return {clock,journal,ids,peer,runner,observations};
}
async function expectFault(run:()=>Promise<unknown>,code:string){try{await run();throw new Error('FIXTURE_EXPECTED_FAULT');}catch(error){ensure(error instanceof Ocpp201ProfileFault&&error.code===code,'FAULT_'+code);}}
async function started(h:Harness){await h.runner.register();await h.runner.plug();await h.runner.authorize('LocalDriver');}
function assertNoRaw(h:Harness){const safe=JSON.stringify({cores:h.journal.cores,attempts:h.journal.attempts,observations:h.observations,snapshot:h.runner.snapshot()});ensure(!safe.includes(h.ids.wireToken('LocalDriver').idToken),'NO_RAW_TOKEN');ensure(!safe.includes(h.ids.wireTransactionId('tx-1')),'NO_RAW_TX');for(const call of h.peer.calls)ensure(!safe.includes(call.id),'NO_RAW_MESSAGE');}
function result(h:Harness,extra:Ocpp201Object={}):Ocpp201Object{assertNoRaw(h);return {snapshot:h.runner.snapshot(),cores:h.journal.cores,attempts:h.journal.attempts,actions:h.peer.calls.map(c=>c.action),waits:h.clock.waits,...extra};}

/** Actual owned sockets around the real independent state; only stale-wire faults are injected. */
async function combinedWrittenLoss(validator:Ocpp201Validation,advanceBeforeAck=false):Promise<Ocpp201Object>{
 const custom=fixture();custom.logicalEpoch='2026-12-26T00:00:00.000Z';
 const clock=new NativeOcpp201Clock(custom.logicalEpoch),ids=new LocalOcpp201Identities(seed,['LocalDriver']),journal=new FixtureJournal(),state=new Reference201State(custom,clock,ids,context,'fixture-station');
 const wire:Ocpp201WireObservation[]=[],observations:string[]=[],timers:ReturnType<typeof setTimeout>[]=[];
 const connections:{station:Ocpp201Peer;close:()=>Promise<void>}[]=[];
 let oldMessageId:string|null=null,oldResponse:Ocpp201Object|null=null,staleReplyIgnored=false,unacknowledgedBeforeFreshResult=false,runner:LocalOcpp201Lifecycle|null=null;
 const startedAt=clock.monotonicNowMs();let reconnectFactoryDelay=0;
 async function open(epoch:number):Promise<{station:Ocpp201Peer;close:()=>Promise<void>}>{
  const usedIds=state.attach(custom,clock,ids,context,'fixture-station',epoch),route='/owned-combined/'+randomUUID();
  let accepted:WebSocket|null=null,counterpart:Ocpp201Peer|null=null,admitted=false;
  const server=new WebSocketServer({host:'127.0.0.1',port:0,maxPayload:65536,maxFragments:64,maxBufferedChunks:64,
   perMessageDeflate:{threshold:0,serverNoContextTakeover:true,clientNoContextTakeover:true,concurrencyLimit:1},
   handleProtocols:protocols=>protocols.has('ocpp2.0.1')?'ocpp2.0.1':false,
   verifyClient:(info,done)=>{const valid=!admitted&&info.req.url===route&&info.req.headers['sec-websocket-protocol']==='ocpp2.0.1'&&['127.0.0.1','::ffff:127.0.0.1'].includes(info.req.socket.remoteAddress??'');if(valid)admitted=true;done(valid,valid?101:404);}});
  server.on('connection',socket=>{
   accepted=socket;counterpart=new Ocpp201Peer(socket,{protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,role:'CSMS',stationIdentity:'fixture-station',epoch,context,validation:validator,clock,identities:ids,hooks:{onCall:async(action,payload,incoming)=>{
    const actual=await state.handle(action,payload);
    if(action==='TransactionEvent'&&payload.eventType==='Started'&&epoch===1){
     ensure(actual.kind==='Result','COMBINED_REAL_FIRST_RESULT');oldMessageId=incoming.messageId;oldResponse=actual.payload;
     timers.push(setTimeout(()=>socket.terminate(),25));return {kind:'Drop'};
    }
    if(action==='TransactionEvent'&&payload.eventType==='Started'&&epoch===2){
     ensure(oldMessageId!==null&&oldResponse!==null&&incoming.messageId!==oldMessageId,'COMBINED_FRESH_CORRELATION');
     // Inject the retained prior-epoch result over a real new socket. It must
     // remain a stale unmatched reply while the fresh attempt is still pending.
     await new Promise<void>((resolve,reject)=>socket.send(JSON.stringify([3,oldMessageId,oldResponse]),{binary:false,compress:true},error=>error?reject(error):resolve()));
     await new Promise<void>(resolve=>setTimeout(resolve,60));
     staleReplyIgnored=wire.some(w=>w.epoch===2&&w.direction==='Inbound'&&w.stage==='Ignored'&&w.reason==='UNMATCHED_OR_LATE_REPLY'&&w.messageId===oldMessageId);
     unacknowledgedBeforeFreshResult=runner!==null&&runner.snapshot().transaction?.startAcknowledged===false&&!journal.attempts.some(a=>a.coreId==='event-1'&&a.outcome==='Acknowledged');
     ensure(staleReplyIgnored&&unacknowledgedBeforeFreshResult,'COMBINED_STALE_CANNOT_ACK');
    }
    return actual;
   }}});
  });
  await new Promise<void>((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const address=server.address();ensure(address&&typeof address!=='string','COMBINED_OWNED_LISTENER');
  const socket=new WebSocket('ws://127.0.0.1:'+address.port+route,'ocpp2.0.1',{maxPayload:65536,handshakeTimeout:3000,followRedirects:false,perMessageDeflate:{threshold:0,serverNoContextTakeover:true,clientNoContextTakeover:true}});
  await new Promise<void>((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
  const station=new Ocpp201Peer(socket,{protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,role:'Station',stationIdentity:'fixture-station',epoch,context,validation:validator,clock,identities:ids,messageIds:usedIds,hooks:{observe:async observation=>{wire.push(observation);return {frameSequence:String(wire.length)};}}});
  let closed=false;
  const close=async()=>{if(closed)return;closed=true;try{await station.close();if(counterpart)await counterpart.close();await station.drain();if(counterpart)await counterpart.drain();}finally{socket.terminate();if(accepted)(accepted as WebSocket).terminate();for(const client of server.clients)client.terminate();state.detach();await new Promise<void>(resolve=>server.close(()=>resolve()));}};
  const connection={station,close};connections.push(connection);return connection;
 }
 try{
  const first=await open(1);runner=new LocalOcpp201Lifecycle({peer:first.station,clock,journal,identities:ids,fixture:custom,hooks:{observe:async observation=>{observations.push(JSON.stringify(observation));}}});
  await runner.register();await runner.plug();await runner.authorize('LocalDriver');
  ensure(journal.cores.length===1&&journal.attempts.some(a=>a.outcome==='Written')&&!journal.attempts.some(a=>a.outcome==='Acknowledged'),'COMBINED_WRITTEN_UNACKNOWLEDGED');
  ensure(runner.snapshot().transaction?.startAcknowledged===false,'COMBINED_START_UNCONFIRMED');
  const originalCore=JSON.stringify(journal.cores[0]);await first.close();await runner.disconnected();
  if(advanceBeforeAck){await runner.advanceLogical(10000);ensure(journal.cores.length===1&&runner.snapshot().energyWh===1000,'NO_SAMPLE_BEFORE_STARTED_ACK');}
  const beforeFactory=clock.monotonicNowMs();
  await runner.reconnect(async()=>{reconnectFactoryDelay=clock.monotonicNowMs()-beforeFactory;ensure(reconnectFactoryDelay>=1000,'COMBINED_BACKOFF_BEFORE_SOCKET');return (await open(2)).station;});
  ensure(journal.cores.length===1&&JSON.stringify(journal.cores[0])===originalCore,'COMBINED_IDENTICAL_CORE');
  const sends=wire.filter(w=>w.action==='TransactionEvent'&&w.stage==='Written'&&w.direction==='Outbound');ensure(sends.length===2,'COMBINED_TWO_WRITES');
  const a=sends[0].frame?.[3] as Ocpp201Object,b=sends[1].frame?.[3] as Ocpp201Object,withoutOffline={...b};delete withoutOffline.offline;
  ensure(a.offline===undefined&&b.offline===true&&JSON.stringify(a)===JSON.stringify(withoutOffline),'COMBINED_ONLY_OFFLINE_CHANGED');
  ensure(sends[0].messageId!==sends[1].messageId&&sends[0].epoch===1&&sends[1].epoch===2,'COMBINED_NEW_ATTEMPT_ID_EPOCH');
  ensure(runner.snapshot().transaction?.startAcknowledged===true&&state.summary().transactions[0].eventCount===1,'COMBINED_ONE_COUNTERPART_CORE');
  await runner.beginCharging();await runner.sample(1003);await runner.stop('LocalDriver');await runner.unplug();
  ensure(runner.snapshot().complete&&state.summary().transactions[0].complete,'COMBINED_FINAL_COMPLETENESS');
  if(advanceBeforeAck)ensure(journal.cores.find(c=>c.triggerReason==='MeterValuePeriodic')?.timestamp==='2026-12-26T00:00:15.000Z','PERIODIC_ANCHOR_AFTER_LATE_ACK');
  const safe={snapshot:runner.snapshot(),reference:state.summary(),cores:journal.cores,attempts:journal.attempts,staleReplyIgnored,unacknowledgedBeforeFreshResult,reconnectFactoryDelay,onlyOfflineChanged:true,originalCoreUnchanged:true,independentCoreDeduplicated:true,advanceBeforeAck,elapsedMs:clock.monotonicNowMs()-startedAt,wire:wire.map(w=>({direction:w.direction,stage:w.stage,action:w.action,epoch:w.epoch,reason:w.reason})),observations};
  const text=JSON.stringify(safe);ensure(!text.includes(ids.wireToken('LocalDriver').idToken)&&!text.includes(ids.wireTransactionId('tx-1')),'COMBINED_NO_RAW_IDENTITY');for(const w of wire)if(w.messageId)ensure(!text.includes(w.messageId),'COMBINED_NO_RAW_MESSAGE');return safe;
 }finally{for(const timer of timers)clearTimeout(timer);for(const connection of connections)await connection.close();state.close();}
}

async function loopback(name:string,validator:Ocpp201Validation):Promise<Ocpp201Object>{
 if(name==='loopback-written-loss-replay')return combinedWrittenLoss(validator);
 if(name==='loopback-scheduler-uncertain')return combinedWrittenLoss(validator,true);
 const custom=fixture(name==='loopback-kwh'?'kWh':'Wh');custom.logicalEpoch='2026-12-26T00:00:00.000Z';
 if(name==='loopback-deauthorized')custom.identities=[{...custom.identities[0],validUntil:'2026-12-26T00:00:01.000Z'}];
 if(name==='loopback-registration')custom.bootResponses=[{status:'Pending',intervalSeconds:0},{status:'Rejected',intervalSeconds:1},{status:'Accepted',intervalSeconds:60}];
 const clock=new NativeOcpp201Clock(custom.logicalEpoch),journal=new FixtureJournal(),ids=new LocalOcpp201Identities(seed,['LocalDriver']);
 const wire:Ocpp201WireObservation[]=[],observations:string[]=[],connections:Awaited<ReturnType<typeof openReference201>>[]=[];
 let dropCount=0,allowed=true,reconnectFactoryElapsed:number|null=null,prewriteLosses=0;
 const startedAt=clock.monotonicNowMs();
 const responseFault=async(action:Ocpp201InternalAction,payload:Ocpp201Object,actual:import('../../packages/contracts/ocpp201_runtime').Ocpp201ReplyPlan):Promise<import('../../packages/contracts/ocpp201_runtime').Ocpp201ReplyPlan>=>{
  if(action==='Authorize'&&name==='loopback-deauthorized')clock.advanceLogicalMs(2000);
  if(action==='Authorize'&&name==='loopback-authority')allowed=false;
  const selected=name==='loopback-updated-timeout'?payload.eventType==='Updated'&&payload.triggerReason==='MeterValuePeriodic':name==='loopback-ended-timeout'?payload.eventType==='Ended':payload.eventType==='Started';
  if(action==='TransactionEvent'&&selected){
   if(name==='loopback-retry-exhausted'||['loopback-started-timeout','loopback-updated-timeout','loopback-ended-timeout'].includes(name)&&dropCount===0){dropCount++;return {kind:'Drop'};}
   if(name==='loopback-rpc-retry'&&dropCount===0){dropCount++;return {kind:'Error',code:'GenericError'};}
  }
  return actual;
 };
 const common={protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,stationIdentity:'fixture-station',context,validation:validator,clock,fixture:custom,identities:ids,responseFault,hooks:{observe:async(observation:Ocpp201WireObservation)=>{wire.push(observation);return {frameSequence:String(wire.length)};}}};
 let connection=await openReference201({...common,epoch:1});connections.push(connection);
 const runner=new LocalOcpp201Lifecycle({peer:connection.station,clock,journal,identities:ids,fixture:custom,hooks:{beforeDispatch:async()=>{
  if(!allowed)throw new Error('OWNED_AUTHORITY_DENIED');
  const prepared=journal.attempts.filter(a=>a.outcome==='Prepared');
  if(['loopback-prewrite-loss','loopback-prewrite-exhausted'].includes(name)&&prepared.length>prewriteLosses&&(name==='loopback-prewrite-exhausted'||prewriteLosses===0)){
   prewriteLosses++;connection.interrupt();await new Promise<void>(resolve=>setTimeout(resolve,40));
  }
 },observe:async observation=>{observations.push(JSON.stringify(observation));}}});
 try{
  await runner.register();
  if(name==='loopback-registration')ensure(wire.filter(w=>w.direction==='Outbound'&&w.stage==='Written'&&w.action==='BootNotification').length===3,'ACTUAL_THREE_BOOTS');
  else if(name==='loopback-scheduler-idle-heartbeat'){
   await runner.advanceLogical(120000);ensure(wire.filter(w=>w.action==='Heartbeat'&&w.direction==='Outbound'&&w.stage==='Written').length===2&&journal.cores.length===0,'ONLY_IDLE_HEARTBEATS');
  }
  else{
   if(name==='loopback-token-first'){await runner.authorize('LocalDriver');ensure(journal.cores.length===0,'ACTUAL_TOKEN_ONLY_NO_START');await runner.plug();}
   else{await runner.plug();
    if(name==='loopback-authority')await expectFault(()=>runner.authorize('LocalDriver'),'EVENT_DELIVERY_UNCONFIRMED');
    else{if(name==='loopback-written-barrier')journal.failAttempt=2;await (name==='loopback-written-barrier'?expectFault(()=>runner.authorize('LocalDriver'),'EVENT_ATTEMPT_COMMIT_FAILED'):runner.authorize('LocalDriver'));}
   }
   if(['loopback-prewrite-loss','loopback-prewrite-exhausted'].includes(name)){
    ensure(journal.cores.length===1&&journal.attempts.length===2&&journal.attempts[0].outcome==='Prepared'&&journal.attempts[1].outcome==='Unconfirmed','ACTUAL_PREWRITE_INTENT_RETAINED');
    ensure(!wire.some(w=>w.action==='TransactionEvent'&&w.direction==='Outbound'&&w.stage==='Written'),'ACTUAL_PREWRITE_NO_WRITTEN');
    const original=JSON.stringify(journal.cores[0]);
    const reconnects=name==='loopback-prewrite-exhausted'?2:1;
    for(let i=0;i<reconnects;i++){
     await connection.close();await runner.disconnected();const prior=connection.state,epoch=i+2;
     await runner.reconnect(async()=>{connection=await openReference201({...common,epoch,state:prior});connections.push(connection);return connection.station;});
    }
    ensure(journal.cores.length===1&&JSON.stringify(journal.cores[0])===original,'ACTUAL_PREWRITE_SAME_CORE');
    if(name==='loopback-prewrite-exhausted'){
     ensure(prewriteLosses===3&&runner.snapshot().disposed===1&&Number(journal.attempts.length)===6&&!journal.attempts.some(a=>a.outcome==='Written'),'ACTUAL_THREE_PREWRITE_INTENTS');
     await expectFault(()=>runner.beginCharging(),'TRANSACTION_PERMISSION_UNCONFIRMED');
    }else ensure(journal.attempts.filter(a=>a.outcome==='Prepared').map(a=>a.ordinal).join(',')==='1,2'&&journal.attempts.some(a=>a.outcome==='Written'&&a.ordinal===2&&a.offline)&&runner.snapshot().transaction?.startAcknowledged,'ACTUAL_PREWRITE_NEXT_ORDINAL');
   }
   if(name==='loopback-retry-exhausted'){await expectFault(()=>runner.beginCharging(),'TRANSACTION_PERMISSION_UNCONFIRMED');ensure(journal.cores.length===1&&runner.snapshot().disposed===1,'ACTUAL_RETRY_DISPOSAL');}
   else if(name==='loopback-prewrite-exhausted'){ensure(connection.state.summary().transactions.length===0,'NO_PREWRITE_COUNTERPART_TX');}
   else if(name==='loopback-authority'){ensure(!wire.some(w=>w.action==='TransactionEvent'&&w.direction==='Outbound'&&w.stage==='Written'),'ACTUAL_NO_STALE_AUTHORITY_WRITE');}
   else if(name==='loopback-written-barrier'){ensure(journal.attempts.every(a=>a.outcome!=='Acknowledged'),'NO_ACK_AFTER_WRITTEN_RECORDING_FAILURE');}
   else if(name==='loopback-deauthorized'){ensure(journal.cores.length===2&&journal.cores[1].stoppedReason==='DeAuthorized','ACTUAL_DEAUTHORIZED_END');ensure(runner.snapshot().energyWh===1000,'NO_REJECTED_ENERGY');}
   else{
    await runner.beginCharging();
    if(name==='loopback-scheduler-partial'){
     await runner.advanceLogical(1000);ensure(journal.cores.length===2&&clock.logicalNowIso()==='2026-12-26T00:00:01.000Z','PARTIAL_SECOND_NO_SAMPLE');
     await runner.advanceLogical(4000);ensure(journal.cores.filter(c=>c.triggerReason==='MeterValuePeriodic').length===1,'ONE_SAMPLE_FIFTH_SECOND');
     await runner.sample(1003);await runner.stop('LocalDriver');await runner.unplug();
     ensure(journal.cores.filter(c=>c.triggerReason==='MeterValuePeriodic').map(c=>c.timestamp).join(',')==='2026-12-26T00:00:05.000Z,2026-12-26T00:00:10.000Z','METER_TARGETS_NEXT_DUE');
    }else if(name==='loopback-scheduler-offline'){
     await connection.close();await runner.disconnected();await runner.advanceLogical(10000);ensure(runner.snapshot().queued===2,'TWO_OFFLINE_SCHEDULED_CORES');const before=JSON.stringify(journal.cores),prior=connection.state;
     await runner.reconnect(async()=>{connection=await openReference201({...common,epoch:2,state:prior});connections.push(connection);return connection.station;});ensure(JSON.stringify(journal.cores)===before,'OFFLINE_SCHEDULE_CORE_STABLE');
     await runner.stop('LocalDriver');await runner.unplug();const count=journal.cores.length;await runner.advanceLogical(10000);ensure(journal.cores.length===count,'STOP_CLEARS_SCHEDULE');
    }else if(name==='loopback-scheduler-suspended'){
     await runner.suspend();await runner.advanceLogical(10000);ensure(journal.cores.filter(c=>c.triggerReason==='MeterValuePeriodic').every(c=>c.chargingState==='SuspendedEV'&&c.samples[0].energyWh===1000),'SUSPENDED_RAW_REGISTER_UNCHANGED');await runner.stop('LocalDriver');await runner.unplug();
    }else if(name==='loopback-scheduler-storage'){
     journal.failCore=3;await expectFault(()=>runner.advanceLogical(10000),'EVENT_CORE_COMMIT_FAILED');ensure(journal.cores.length===2&&runner.snapshot().acknowledged===2&&clock.logicalNowIso()==='2026-12-26T00:00:05.000Z','NO_STORAGE_FAILURE_FAKE_ACK_REMAINDER');
    }else if(name==='loopback-scheduler-authority'){
     await runner.advanceLogical(1000);allowed=false;await expectFault(()=>runner.advanceLogical(4000),'PERIODIC_AUTHORITY_UNAVAILABLE');ensure(journal.cores.length===2&&runner.snapshot().acknowledged===2,'NO_AUTHORITY_FAILURE_FAKE_ACK');
    }else if(name==='loopback-scheduler-gap'){
     clock.advanceLogicalMs(6000);await expectFault(()=>runner.advanceLogical(0),'PERIODIC_SCHEDULE_GAP');ensure(journal.cores.length===2,'NO_RETROACTIVE_GENERATED_SAMPLE');
    }else if(name==='loopback-offline'){
     await connection.close();await runner.disconnected();const before=clock.monotonicNowMs();await runner.sample(1010);await runner.sample(1020);await runner.stop('LocalDriver');const beforeCores=JSON.stringify(journal.cores);
     await runner.reconnect(async()=>{reconnectFactoryElapsed=clock.monotonicNowMs()-before;ensure(reconnectFactoryElapsed>=1000,'ACTUAL_BACKOFF_BEFORE_SOCKET');connection=await openReference201({...common,epoch:2,state:connection.state});connections.push(connection);return connection.station;});
     ensure(JSON.stringify(journal.cores)===beforeCores,'ACTUAL_OFFLINE_CORE_STABLE');ensure(runner.snapshot().complete,'ACTUAL_OFFLINE_COMPLETE');
    }else if(name==='loopback-interruption'){await runner.sample(1003);await runner.interrupt();ensure(!journal.cores.some(c=>c.eventType==='Ended'),'ACTUAL_NO_FAKE_END');}
    else{await runner.sample(1003);await runner.suspend();await runner.sample(1003);await runner.resume();await runner.sample(1006);await runner.stop('LocalDriver');await runner.unplug();ensure(runner.snapshot().complete,'ACTUAL_WORKFLOW_COMPLETE');}
   }
  }
  const snapshot=runner.snapshot(),reference=connection.state.summary();
  if(['loopback-wh','loopback-kwh','loopback-token-first','loopback-offline','loopback-started-timeout','loopback-updated-timeout','loopback-ended-timeout','loopback-rpc-retry','loopback-prewrite-loss','loopback-scheduler-partial','loopback-scheduler-offline','loopback-scheduler-suspended'].includes(name))ensure(reference.transactions.length===1&&reference.transactions[0].complete&&reference.transactions[0].diagnostics.length===0,'INDEPENDENT_COUNTERPART_COMPLETE');
  const written=wire.filter(w=>w.direction==='Outbound'&&w.stage==='Written'&&w.action==='TransactionEvent'),wireIds=written.map(w=>w.messageId);ensure(new Set(wireIds).size===wireIds.length,'ACTUAL_FRESH_ATTEMPT_IDS');
  for(const attempt of journal.attempts){if(attempt.outcome==='Written'||attempt.outcome==='Acknowledged')ensure(attempt.sourceFrameSequence!==null&&attempt.sourceFrameSequence!==undefined,'ACTUAL_CAPTURE_RECEIPT_BOUND');}
  for(const event of journal.cores){const deliveries=written.filter(w=>(w.frame?.[3] as Ocpp201Object)?.seqNo===event.seqNo);const semantics=deliveries.map(w=>{const copy={...(w.frame?.[3] as Ocpp201Object)};delete copy.offline;return JSON.stringify(copy);});ensure(new Set(semantics).size<=1,'ACTUAL_STABLE_CORE_REDELIVERY');}
  const safe={snapshot,reference,cores:journal.cores,attempts:journal.attempts,wire:wire.map(w=>({direction:w.direction,stage:w.stage,action:w.action,epoch:w.epoch,logicalTimestamp:w.logicalTimestamp,frameSequence:String(wire.indexOf(w)+1)})),observations,dropCount,reconnectFactoryElapsed,prewriteLosses,logicalNow:clock.logicalNowIso(),elapsedMs:clock.monotonicNowMs()-startedAt,compressionNegotiated:connection.station.negotiatedCompression};
  const text=JSON.stringify(safe);ensure(!text.includes(ids.wireToken('LocalDriver').idToken)&&!text.includes(ids.wireTransactionId('tx-1')),'ACTUAL_SAFE_EVIDENCE');for(const id of wireIds)if(id)ensure(!text.includes(id),'ACTUAL_NO_RAW_MESSAGE_ID');return safe;
 }finally{for(const owned of connections)await owned.close();}
}

async function scenario(name:string,validator:Ocpp201Validation):Promise<Ocpp201Object>{
 if(name==='scheduler-bounds'){
  const h=harness(validator);await started(h);await h.runner.beginCharging();
  for(const value of [-1,0.5,1000001,NaN,Infinity])await expectFault(()=>h.runner.advanceLogical(value),'LOGICAL_ADVANCE_UNSUPPORTED');
  await h.runner.advanceLogical(1000000);const count=h.journal.cores.length,time=h.clock.logical;
  await expectFault(()=>h.runner.advanceLogical(300000),'EVENT_JOURNAL_LIMIT');ensure(h.journal.cores.length===count&&h.clock.logical===time&&count===202,'SCHEDULE_PREFLIGHT_NO_PARTIAL_OVERFLOW');
  ensure(!h.peer.calls.some(c=>c.action==='Heartbeat'),'PERIODIC_TRAFFIC_RESETS_HEARTBEAT');return result(h,{periodicCount:h.journal.cores.filter(c=>c.triggerReason==='MeterValuePeriodic').length,logicalNow:h.clock.logicalNowIso()});
 }
 if(name==='seeded-backoff'){
  const runs=[];
  for(const executionSeed of [0,0,1,2147483647]){
   const h=harness(validator,fixture(),undefined,executionSeed);await h.runner.register();await h.peer.close();await h.runner.disconnected();
   const next=new FixturePeer(2,h.clock,validator,h.ids,fixture().bootResponses,h.journal);await h.runner.reconnect(async()=>next);
   const mirror=new LocalOcpp201Identities(seed,['LocalDriver']);mirror.nextMessageId();mirror.nextMessageId();ensure(h.ids.nextMessageId()===mirror.nextMessageId(),'JITTER_DOES_NOT_CONSUME_WIRE_ID');
   ensure(h.clock.waits.length===1&&h.clock.waits[0]>=1000&&h.clock.waits[0]<=2000,'BOUNDED_SEEDED_JITTER');runs.push({seed:executionSeed,wait:h.clock.waits[0]});
  }
  ensure(runs[0].wait===runs[1].wait&&runs[0].wait!==runs[2].wait,'EXECUTION_SEED_REPRODUCIBILITY');
  const h=harness(validator);for(const bad of [-1,0.5,2147483648,NaN,Infinity])await expectFault(async()=>{new LocalOcpp201Lifecycle({peer:h.peer,clock:h.clock,journal:h.journal,identities:h.ids,fixture:fixture(),seed:bad});},'EXECUTION_SEED_INVALID');
  return {runs,privateIdentityAllocatorUnconsumed:true};
 }
 if(name==='identity-allocation'){
  const ids=new LocalOcpp201Identities(seed,['LocalDriver']),messages=new Set<string>(),transactions=new Set<string>();
  for(let i=0;i<1024;i++){const value=ids.nextMessageId();ensure(value.length<=36&&!messages.has(value),'NO_MESSAGE_DUPLICATE');messages.add(value);}
  for(let i=1;i<=256;i++){const alias='tx-'+String(i),value=ids.wireTransactionId(alias);ensure(value===ids.wireTransactionId(alias)&&!transactions.has(value),'STABLE_NONREUSED_TRANSACTION_ID');transactions.add(value);}
  ensure(ids.wireToken('LocalDriver').idToken===ids.wireToken('LocalDriver').idToken,'STABLE_TOKEN');
  const other=new LocalOcpp201Identities('8'+seed.slice(1),['LocalDriver']);ensure(ids.wireTransactionId('tx-1')!==other.wireTransactionId('tx-1'),'DIFFERENT_RUN_NAMESPACE');
  return {messages:messages.size,transactions:transactions.size,stableToken:true};
 }
 if(name==='immutable-core'){
  const source={format:'local-ocpp201-event-core@1' as const,id:'event-1',transactionAlias:'tx-1',eventType:'Started' as const,seqNo:0,timestamp:'2026-12-26T00:00:00.000Z',triggerReason:'Authorized',chargingState:'EVConnected',identityAlias:'LocalDriver',stoppedReason:null,samples:[{timestamp:'2026-12-26T00:00:00.000Z',energyWh:1000,context:'Transaction.Begin' as const}]};
  const core=immutableCore201(source);source.samples[0].energyWh=1001;
  try{(core as unknown as {seqNo:number}).seqNo=9;}catch{}
  try{(core.samples[0] as {energyWh:number}).energyWh=1002;}catch{}
  ensure(core.seqNo===0&&core.samples[0].energyWh===1000,'DEEP_CORE_IMMUTABILITY');return {immutable:true};
 }
 if(name==='sequential-transactions'){
  const h=harness(validator);await started(h);await h.runner.beginCharging();await h.runner.sample(1003);await h.runner.stop('LocalDriver');
  await h.runner.authorize('LocalDriver');await h.runner.beginCharging();await h.runner.sample(1006);await h.runner.stop('LocalDriver');
  ensure(h.journal.cores.filter(c=>c.eventType==='Started').length===2,'TWO_SEQUENTIAL_STARTS');ensure(h.journal.cores[4].transactionAlias==='tx-2'&&h.journal.cores[4].seqNo===0,'NEW_TX_NAMESPACE');ensure(h.journal.cores[4].samples[0].energyWh===1003,'REGISTER_NOT_REBASED');return result(h);
 }
 if(name==='meter-conversions'){
  const values=[0,1,2,3,9,10,99,100,999,1000,1001,1000000000];let register=17;
  for(let i=0;i<256;i++){register=(register*48271)%1000000001;values.push(register);}
  return {conversions:values.map(value=>({wh:value,kwh:encodeRegister201(value,'kWh')}))};
 }
 if(['cable-wh','cable-kwh','token-first'].includes(name)){
  const h=harness(validator,fixture(name==='cable-kwh'?'kWh':'Wh'));await h.runner.register();
  if(name==='token-first'){await h.runner.authorize('LocalDriver');ensure(h.journal.cores.length===0,'NO_TOKEN_ONLY_START');await h.runner.plug();}else{await h.runner.plug();await h.runner.authorize('LocalDriver');}
  await expectFault(()=>h.runner.authorize('LocalDriver'),'TRANSACTION_ALREADY_PRESENT');await h.runner.beginCharging();await h.runner.sample(1003);await h.runner.suspend();await h.runner.sample(1003);await h.runner.resume();await h.runner.sample(1006);await h.runner.stop('LocalDriver');await h.runner.unplug();
  ensure(h.runner.snapshot().complete,'COMPLETE');ensure(h.journal.cores.length===8,'EIGHT_EVENTS');ensure(h.journal.cores.every((core,i)=>core.seqNo===i),'SEQUENCE');
  const calls=h.peer.calls.filter(c=>c.action==='TransactionEvent');const ids=calls.map(c=>(c.payload.transactionInfo as Ocpp201Object).transactionId);ensure(new Set(ids).size===1,'ONE_WIRE_TRANSACTION');
  return result(h,{unit:name==='cable-kwh'?'kWh':'Wh',lastWireValue:encodeRegister201(1006,name==='cable-kwh'?'kWh':'Wh'),startTrigger:h.journal.cores[0].triggerReason,wireUniqueMessages:new Set(h.peer.calls.map(c=>c.id)).size});
 }
 if(name==='registration'){
  const custom=fixture();custom.bootResponses=[{status:'Pending',intervalSeconds:0},{status:'Rejected',intervalSeconds:1},{status:'Accepted',intervalSeconds:60}];const h=harness(validator,custom);
  await h.runner.boot();await expectFault(()=>h.runner.authorize('LocalDriver'),'REGISTRATION_NOT_ACCEPTED');await expectFault(()=>h.runner.boot(),'BOOT_RETRY_NOT_DUE');h.clock.advanceLogicalMs(1000);await h.runner.boot();await expectFault(()=>h.runner.heartbeatIfDue(),'REGISTRATION_NOT_ACCEPTED');h.clock.advanceLogicalMs(1000);await h.runner.boot();
  ensure(h.peer.calls.map(c=>c.action).join(',')==='BootNotification,BootNotification,BootNotification,StatusNotification','BOOT_GATES');return result(h);
 }
 if(name==='negative-auth'){
  const rows=[];for(const status of ['Blocked','Invalid','Expired','Unknown']){const h=harness(validator);await h.runner.register();await h.runner.plug();h.peer.authStatus=status;ensure(!await h.runner.authorize('LocalDriver'),'DENIED_'+status);ensure(h.journal.cores.length===0,'NO_DENIED_CORE');rows.push({status,snapshot:h.runner.snapshot()});assertNoRaw(h);}return {rows};
 }
 if(name==='retry-success'||name==='rpc-retry'||name==='retry-exhausted'){
  const h=harness(validator);await h.runner.register();await h.runner.plug();h.peer.failures=name==='retry-exhausted'?3:2;if(name==='rpc-retry')h.peer.failureCode='RPC_CALL_ERROR';await h.runner.authorize('LocalDriver');
  const calls=h.peer.calls.filter(c=>c.action==='TransactionEvent');ensure(calls.length===3,'THREE_SENDS');ensure(new Set(calls.map(c=>c.id)).size===3,'FRESH_ATTEMPT_IDS');ensure(new Set(calls.map(c=>JSON.stringify(c.payload))).size===1,'STABLE_RETRY_CORE');ensure(h.clock.waits.join(',')==='1000,2000','MULTIPLIED_RETRY_WAIT');
  if(name==='retry-exhausted'){await expectFault(()=>h.runner.beginCharging(),'TRANSACTION_PERMISSION_UNCONFIRMED');await expectFault(()=>h.runner.authorize('LocalDriver'),'TRANSACTION_ALREADY_PRESENT');ensure(h.runner.snapshot().disposed===1,'RETRY_DISPOSED');}
  else ensure(h.runner.snapshot().transaction?.startAcknowledged,'START_ACKNOWLEDGED');return result(h);
 }
 if(name==='offline-reconnect'){
  const h=harness(validator);await started(h);await h.runner.beginCharging();await h.peer.close();await h.runner.disconnected();await h.runner.sample(1010);await h.runner.sample(1020);await h.runner.stop('LocalDriver');ensure(h.runner.snapshot().queued===3,'THREE_OFFLINE_CORES');
  const before=JSON.stringify(h.journal.cores);const next=new FixturePeer(2,h.clock,validator,h.ids,fixture().bootResponses,h.journal);
  const wrong=new FixturePeer(2,h.clock,validator,h.ids,fixture().bootResponses,h.journal,{...context,runId:'foreign-run'});await expectFault(()=>h.runner.reconnect(async()=>wrong),'RECONNECT_CONTEXT_MISMATCH');ensure(wrong.calls.length===0,'NO_FOREIGN_CALL');
  const monotonicBefore=h.clock.monotonic;await h.runner.reconnect(async()=>{ensure(h.clock.monotonic>monotonicBefore,'BACKOFF_BEFORE_FACTORY');return next;});ensure(JSON.stringify(h.journal.cores)===before,'CORE_RETAINED');ensure(next.calls.length===3&&next.calls.every(c=>c.action==='TransactionEvent'&&c.payload.offline===true),'REPLAY_ONLY_EXISTING');ensure(h.runner.snapshot().complete,'OFFLINE_ENDED_COMPLETE');
  const rawTx=(h.peer.calls.find(c=>c.action==='TransactionEvent')?.payload.transactionInfo as Ocpp201Object).transactionId;ensure(next.calls.every(c=>(c.payload.transactionInfo as Ocpp201Object).transactionId===rawTx),'TX_ID_STABLE_RECONNECT');
  assertNoRaw(h);return result(h,{replayActions:next.calls.map(c=>c.action),replayOffline:next.calls.map(c=>c.payload.offline===true),replayMessageIdsUnique:new Set([...h.peer.calls,...next.calls].map(c=>c.id)).size===h.peer.calls.length+next.calls.length});
 }
 if(name==='journal-core'||name==='journal-attempt'||name==='journal-ack'){
  const h=harness(validator);await h.runner.register();await h.runner.plug();if(name==='journal-core')h.journal.failCore=1;else h.journal.failAttempt=name==='journal-attempt'?1:3;
  await expectFault(()=>h.runner.authorize('LocalDriver'),name==='journal-core'?'EVENT_CORE_COMMIT_FAILED':'EVENT_ATTEMPT_COMMIT_FAILED');
  const eventCalls=h.peer.calls.filter(c=>c.action==='TransactionEvent').length;ensure(eventCalls===(name==='journal-ack'?1:0),'COMMIT_BARRIER');await expectFault(()=>h.runner.authorize('LocalDriver'),name==='journal-core'?'EVENT_CORE_COMMIT_FAILED':'EVENT_ATTEMPT_COMMIT_FAILED');return result(h,{eventCalls});
 }
 if(name==='revoked-start'){
  const h=harness(validator);h.peer.revokeStarted=true;await started(h);ensure(h.journal.cores.length===2,'REVOKED_START_END');ensure(h.journal.cores[1].triggerReason==='Deauthorized'&&h.journal.cores[1].stoppedReason==='DeAuthorized','DEAUTHORIZED_CAUSE');ensure(h.runner.snapshot().transaction===null,'LOCALLY_ENDED');return result(h);
 }
 if(name==='interruption'||name==='cleanup'){
  const h=harness(validator);await started(h);const count=h.journal.cores.length;if(name==='interruption')await h.runner.interrupt();else await h.runner.close();ensure(h.journal.cores.length===count&&!h.journal.cores.some(c=>c.eventType==='Ended'),'NO_FAKE_END');ensure(h.runner.snapshot().transaction!==null,'UNCERTAIN_TX_RETAINED');return result(h);
 }
 if(name==='meter-bounds'){
  const h=harness(validator);await started(h);await h.runner.beginCharging();const before=JSON.stringify(h.runner.snapshot());
  for(const value of [-1,0.5,1000000001,NaN,Infinity])await expectFault(()=>h.runner.sample(value),'METER_REGISTER_UNSUPPORTED');await expectFault(()=>h.runner.sample(999),'METER_REGISTER_DECREASE');ensure(JSON.stringify(h.runner.snapshot())===before,'INVALID_SAMPLE_NO_MUTATION');
  await h.runner.sample(1000000000);return result(h,{conversions:[0,1,999,1000,1001,999999999,1000000000].map(value=>({wh:value,kwh:encodeRegister201(value,'kWh')}))});
 }
 if(name==='event-bound'){
  const h=harness(validator);await started(h);await h.runner.beginCharging();for(let i=0;i<254;i++)await h.runner.sample(1000+i);ensure(h.journal.cores.length===256,'EVENT_LIMIT_EXACT');const before=h.runner.snapshot();await expectFault(()=>h.runner.sample(2000),'EVENT_JOURNAL_LIMIT');ensure(h.runner.snapshot().energyWh===before.energyWh,'OVERFLOW_NO_METER_MUTATION');return {snapshot:h.runner.snapshot(),eventCount:h.journal.cores.length};
 }
 if(name==='heartbeat'){
  const h=harness(validator);await h.runner.register();h.clock.advanceLogicalMs(59000);ensure(!await h.runner.heartbeatIfDue(),'HEARTBEAT_NOT_DUE');await h.runner.plug();h.clock.advanceLogicalMs(59000);ensure(!await h.runner.heartbeatIfDue(),'ACTIVITY_RESETS_TIMER');h.clock.advanceLogicalMs(1000);ensure(await h.runner.heartbeatIfDue(),'HEARTBEAT_DUE');return result(h);
 }
 if(name==='accepted-zero'){
  const custom=fixture();custom.bootResponses=[{status:'Accepted',intervalSeconds:0}];const h=harness(validator,custom);await expectFault(()=>h.runner.boot(),'ACCEPTED_ZERO_INTERVAL_UNSUPPORTED');ensure(h.peer.calls.length===1,'NO_ZERO_HEARTBEAT_LOOP');return result(h);
 }
 if(name==='time-backward'){
  const h=harness(validator);await h.runner.register();h.clock.advanceLogicalMs(60000);h.peer.timeFault='2026-12-25T23:59:59Z';await expectFault(()=>h.runner.heartbeatIfDue(),'TIME_SOURCE_BACKWARD');return result(h);
 }
 if(name==='authority'){
  let allowed=true;const h=harness(validator,fixture(),async()=>{if(!allowed)throw new Error('OWNED_AUTHORITY_DENIED');});await h.runner.register();await h.runner.plug();const original=h.peer.call.bind(h.peer);h.peer.call=async(action,payload,options)=>{if(action==='TransactionEvent')allowed=false;return original(action,payload,options);};
  await expectFault(()=>h.runner.authorize('LocalDriver'),'EVENT_DELIVERY_UNCONFIRMED');ensure(!h.peer.calls.some(c=>c.action==='TransactionEvent'),'NO_STALE_AUTHORITY_FRAME');return result(h);
 }
 if(name==='prewire-timeout'){
  const h=harness(validator);await h.runner.register();await h.runner.plug();h.peer.failures=1;h.peer.failureWritten=false;await expectFault(()=>h.runner.authorize('LocalDriver'),'EVENT_DELIVERY_UNCONFIRMED');ensure(h.clock.waits.length===0,'NO_PREWIRE_RETRY');return result(h);
 }
 throw new Error('FIXTURE_SCENARIO_UNKNOWN');
}

async function main(){
 try{
  const name=process.argv[3];const validator=new Ocpp201Validation(process.argv[2]);
  const actual=name.startsWith('loopback-'),body=actual?await loopback(name,validator):await scenario(name,validator);
  console.log(JSON.stringify({ok:true,scenario:name,qualification:actual?'native-owned-loopback-with-in-memory-journal':'in-memory-peer-and-journal-fixture',databaseDurabilityProven:false,physicalInteroperabilityProven:false,baseline:validator.provenance.baselineId,buildId:validator.provenance.buildId,validationCalls:validator.validationCalls,result:body}));
 }catch(error){console.log(JSON.stringify({ok:false,code:error instanceof Ocpp201ProfileFault?error.code:error instanceof Error&&/^FIXTURE_[A-Za-z0-9_]+$/.test(error.message)?error.message:'OWNED_LIFECYCLE_QUALIFICATION_FAILED',qualification:'in-memory-peer-and-journal-fixture',databaseDurabilityProven:false,physicalInteroperabilityProven:false}));process.exit(2);}
}
main();
