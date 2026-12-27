import {OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_LOCAL_LIMITS} from '../../packages/contracts/ocpp201_runtime';
import type {Ocpp201CallResult,Ocpp201Clock,Ocpp201EventAttempt,Ocpp201EventCore,Ocpp201EventJournal,Ocpp201Fixture,Ocpp201IdentityPort,Ocpp201InternalAction,Ocpp201LifecycleHooks,Ocpp201LifecycleObservation,Ocpp201MeterSample,Ocpp201Object,Ocpp201OwnedContext,Ocpp201PeerPort,Ocpp201WrittenProof} from '../../packages/contracts/ocpp201_runtime';
import {immutableCore201,Ocpp201ProfileFault,sample201,transactionPayload201,wholeRegisterWh} from './transaction_events201';

type Delivery={core:Ocpp201EventCore;attempts:number;offline:boolean;acknowledged:boolean;disposed:boolean};
type Transaction={alias:string;identityAlias:string;seqNo:number;chargingState:'EVConnected'|'Charging'|'SuspendedEV';begin:Ocpp201MeterSample;ended:boolean;startAcknowledged:boolean;permission:boolean};
export type LocalOcpp201Options={peer:Ocpp201PeerPort;clock:Ocpp201Clock;journal:Ocpp201EventJournal;identities:Ocpp201IdentityPort;fixture:Ocpp201Fixture;seed?:number;chargingStation?:{model:string;vendorName:string;firmwareVersion?:string};hooks?:Ocpp201LifecycleHooks;deadlineMonotonicMs?:number;wait?:(milliseconds:number)=>Promise<void>};
export type LocalOcpp201Snapshot={profile:string;registration:'Unknown'|'Accepted'|'Pending'|'Rejected';connected:boolean;plugged:boolean;authorizedAlias:string|null;transaction:{alias:string;chargingState:string;ended:boolean;startAcknowledged:boolean;permission:boolean;nextSeqNo:number}|null;energyWh:number;eventCount:number;queued:number;acknowledged:number;disposed:number;interrupted:boolean;blocked:string|null;complete:boolean;epoch:number};
const object=(value:unknown):value is Ocpp201Object=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function fault(code:string):never{throw new Ocpp201ProfileFault(code);}
const sameContext=(a:Ocpp201OwnedContext,b:Ocpp201OwnedContext)=>a.workspaceId===b.workspaceId&&a.environmentId===b.environmentId&&a.runId===b.runId&&a.stationId===b.stationId;
const safeFaultCode=(error:unknown):string=>object(error)&&typeof error.code==='string'?error.code:'LIFECYCLE_CALL_FAILED';

/** Separate bounded virtual-station controller; no 1.6 translation or restart recovery. */
export class LocalOcpp201Lifecycle {
 private peer:Ocpp201PeerPort;
 private readonly clock:Ocpp201Clock;
 private readonly context:Ocpp201OwnedContext;
 private readonly options:LocalOcpp201Options;
 private readonly deadline:number;
 private readonly meterUnit:'Wh'|'kWh';
 private readonly identityAliases:readonly string[];
 private readonly bootPlanLength:number;
 private readonly chargingStation:Ocpp201Object;
 private registration:'Unknown'|'Accepted'|'Pending'|'Rejected'='Unknown';
 private connected=true;
 private plugged=false;
 private authorizedAlias:string|null=null;
 private transaction:Transaction|null=null;
 private events:Delivery[]=[];
 private txOrdinal=0;
 private eventOrdinal=0;
 private attemptOrdinal=0;
 private reconnectOrdinal=0;
 private jitterState:number;
 private heartbeatIntervalMs=0;
 private bootNotBefore=0;
 private lastActivity=0;
 private lastTimeSource:number|null=null;
 private nextPeriodicAt:number|null=null;
 private energyWh:number;
 private busy=false;
 private interrupted=false;
 private blocked:string|null=null;
 constructor(options:LocalOcpp201Options){
  this.options=options;this.peer=options.peer;this.clock=options.clock;
  const executionSeed=options.seed??0;if(!Number.isSafeInteger(executionSeed)||executionSeed<0||executionSeed>2147483647)fault('EXECUTION_SEED_INVALID');this.jitterState=executionSeed%2147483646+1;
  if(this.peer.role!=='Station'||!this.peer.isOpen||!Number.isSafeInteger(this.peer.epoch)||this.peer.epoch<1)fault('STATION_PEER_REQUIRED');
  this.context={...this.peer.context};
  if(Object.keys(this.context).sort().join(',')!=='environmentId,runId,stationId,workspaceId'||Object.values(this.context).some(v=>typeof v!=='string'||!v||v.length>128))fault('OWNED_CONTEXT_REQUIRED');
  if(!options.journal||typeof options.journal.appendCore!=='function'||typeof options.journal.appendAttempt!=='function')fault('EVENT_JOURNAL_REQUIRED');
  if(options.fixture.profile!==OCPP201_INTERNAL_PROFILE||options.fixture.format!=='local-ocpp201-reference@1'||!['Wh','kWh'].includes(options.fixture.meterUnit)||options.fixture.identities.length>64)fault('LIFECYCLE_FIXTURE_UNSUPPORTED');
  if(!options.fixture.bootResponses.length||options.fixture.bootResponses.length>64)fault('BOOT_SCHEDULE_UNSUPPORTED');
  this.meterUnit=options.fixture.meterUnit;this.identityAliases=options.fixture.identities.map(item=>item.alias);this.bootPlanLength=options.fixture.bootResponses.length;
  const station=options.chargingStation??{model:'EVLabVirtual201',vendorName:'EV Charging Lab'};
  if(!object(station)||Object.keys(station).some(key=>!['model','vendorName','firmwareVersion'].includes(key))||typeof station.model!=='string'||station.model.length<1||station.model.length>20||typeof station.vendorName!=='string'||station.vendorName.length<1||station.vendorName.length>50||station.firmwareVersion!==undefined&&(typeof station.firmwareVersion!=='string'||station.firmwareVersion.length<1||station.firmwareVersion.length>50))fault('CHARGING_STATION_METADATA_INVALID');
  const metadata:Ocpp201Object={model:station.model,vendorName:station.vendorName};if(station.firmwareVersion!==undefined)metadata.firmwareVersion=station.firmwareVersion;this.chargingStation=Object.freeze(metadata);
  this.energyWh=wholeRegisterWh(options.fixture.initialEnergyWh);
  const now=this.clock.monotonicNowMs();this.deadline=options.deadlineMonotonicMs??now+OCPP201_LOCAL_LIMITS.stepTimeoutMs;
  if(!Number.isFinite(now)||!Number.isFinite(this.deadline)||this.deadline<=now)fault('LIFECYCLE_DEADLINE_EXCEEDED');
  this.lastActivity=this.clock.logicalNowMs();
 }
 snapshot():LocalOcpp201Snapshot{
  const tx=this.transaction;
  return {profile:OCPP201_INTERNAL_PROFILE,registration:this.registration,connected:this.connected&&this.peer.isOpen,plugged:this.plugged,authorizedAlias:this.authorizedAlias,transaction:tx?{alias:tx.alias,chargingState:tx.chargingState,ended:tx.ended,startAcknowledged:tx.startAcknowledged,permission:tx.permission,nextSeqNo:tx.seqNo}:null,energyWh:this.energyWh,eventCount:this.events.length,queued:this.events.filter(e=>!e.acknowledged&&!e.disposed).length,acknowledged:this.events.filter(e=>e.acknowledged).length,disposed:this.events.filter(e=>e.disposed).length,interrupted:this.interrupted,blocked:this.blocked,complete:!this.interrupted&&!this.blocked&&this.events.length>0&&this.events.every(e=>e.acknowledged)&&this.transaction===null,epoch:this.peer.epoch};
 }
 private check(deadline:number):void{
  if(this.interrupted)fault('RUN_INTERRUPTED');
  if(this.blocked)fault(this.blocked);
  if(this.clock.monotonicNowMs()>=Math.min(deadline,this.deadline))fault('LIFECYCLE_DEADLINE_EXCEEDED');
 }
 private async operation<T>(run:(deadline:number)=>Promise<T>):Promise<T>{
  if(this.busy)fault('LIFECYCLE_OPERATION_PENDING');this.busy=true;
  const deadline=Math.min(this.deadline,this.clock.monotonicNowMs()+OCPP201_LOCAL_LIMITS.stepTimeoutMs);
  try{this.check(deadline);return await run(deadline);}finally{this.busy=false;}
 }
 private accepted():void{if(this.registration!=='Accepted')fault('REGISTRATION_NOT_ACCEPTED');}
 private async observe(kind:string,delivery:Ocpp201LifecycleObservation['delivery'],meaning:string,core?:Ocpp201EventCore):Promise<void>{
  if(!this.options.hooks?.observe)return;
  try{await this.options.hooks.observe({kind,logicalTimestamp:this.clock.logicalNowIso(),wallTimestamp:new Date(this.clock.wallNowMs()).toISOString(),registration:this.registration,transactionAlias:core?.transactionAlias??this.transaction?.alias??null,seqNo:core?.seqNo??null,delivery,meaning});}
  catch{this.blocked='LIFECYCLE_RECORDING_FAILED';fault(this.blocked);}
 }
 private async wait(milliseconds:number,deadline:number):Promise<void>{
  this.check(deadline);
  if(!Number.isSafeInteger(milliseconds)||milliseconds<0||this.clock.monotonicNowMs()+milliseconds>=Math.min(this.deadline,deadline))fault('LIFECYCLE_DEADLINE_EXCEEDED');
  const end=this.clock.monotonicNowMs()+milliseconds;
  if(this.options.wait){await this.options.wait(milliseconds);this.check(deadline);if(this.clock.monotonicNowMs()<end)fault('MONOTONIC_WAIT_UNPROVED');return;}
  while(true){this.check(deadline);const remaining=end-this.clock.monotonicNowMs();if(remaining<=0)break;await new Promise<void>(resolve=>setTimeout(resolve,Math.max(1,Math.min(50,remaining))));}
  this.check(deadline);
 }
 private async call(action:Ocpp201InternalAction,payload:Ocpp201Object,deadline:number,onWritten?:(proof:Ocpp201WrittenProof)=>Promise<void>):Promise<Ocpp201CallResult>{
  this.check(deadline);if(!this.connected||!this.peer.isOpen)fault('STATION_DISCONNECTED');
  const result=await this.peer.call(action,payload,{deadlineMonotonicMs:Math.min(deadline,this.deadline),onWritten,beforeDispatch:async()=>{this.check(deadline);if(this.options.hooks?.beforeDispatch)await this.options.hooks.beforeDispatch();this.check(deadline);}});
  this.check(deadline);
  if(result.epoch!==this.peer.epoch||!result.requestValidation.valid||!result.responseValidation.valid||result.requestValidation.baselineId!==OCPP201_INTERNAL_BASELINE||result.responseValidation.baselineId!==OCPP201_INTERNAL_BASELINE||result.requestValidation.buildId!==result.responseValidation.buildId)fault('CALL_SOURCE_CONTEXT_MISMATCH');
  this.lastActivity=this.clock.logicalNowMs();return result;
 }
 private timeObservation(value:unknown):void{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)||!Number.isFinite(Date.parse(value))){this.blocked='TIME_SOURCE_INVALID';fault(this.blocked);}
  const millis=Date.parse(value);
  if((this.lastTimeSource!==null&&millis<this.lastTimeSource)||millis<this.clock.logicalNowMs()){this.blocked='TIME_SOURCE_BACKWARD';fault(this.blocked);}
  this.lastTimeSource=millis;if(millis>this.clock.logicalNowMs())this.clock.advanceLogicalMs(millis-this.clock.logicalNowMs());this.lastActivity=this.clock.logicalNowMs();
 }
 private async status(deadline:number):Promise<void>{
  await this.call('StatusNotification',{timestamp:this.clock.logicalNowIso(),connectorStatus:this.plugged?'Occupied':'Available',evseId:1,connectorId:1},deadline);
  await this.observe('ConnectorStatus','Acknowledged','Synthetic E1/C1 status received a normal response.');
 }
 private async bootOnce(reason:string,deadline:number):Promise<void>{
  if(this.registration==='Accepted')fault('REGISTRATION_ALREADY_ACCEPTED');
  if(this.clock.logicalNowMs()<this.bootNotBefore)fault('BOOT_RETRY_NOT_DUE');
  if(!['PowerUp','ApplicationReset','LocalReset'].includes(reason))fault('BOOT_REASON_UNSUPPORTED');
  const result=(await this.call('BootNotification',{reason,chargingStation:{...this.chargingStation}},deadline)).payload;
  if(!['Accepted','Pending','Rejected'].includes(String(result.status))||!Number.isSafeInteger(result.interval)||Number(result.interval)<0)fault('BOOT_RESPONSE_SEMANTIC_INVALID');
  this.timeObservation(result.currentTime);this.registration=result.status as 'Accepted'|'Pending'|'Rejected';
  const interval=Number(result.interval);
  if(this.registration==='Accepted'){
   if(interval===0){this.blocked='ACCEPTED_ZERO_INTERVAL_UNSUPPORTED';fault(this.blocked);}
   this.heartbeatIntervalMs=interval*1000;await this.observe('Registration','Acknowledged','Boot was accepted; connector status remains separately observed.');await this.status(deadline);
  }else{this.bootNotBefore=this.clock.logicalNowMs()+(interval===0?1000:interval*1000);await this.observe('Registration','Acknowledged','Non-Accepted registration blocks ordinary traffic until a permitted boot retry.');}
 }
 boot(reason='PowerUp'):Promise<void>{return this.operation(deadline=>this.bootOnce(reason,deadline));}
 register():Promise<void>{return this.operation(async deadline=>{
  for(let i=0;i<this.bootPlanLength;i++){
   if(this.clock.logicalNowMs()<this.bootNotBefore)this.clock.advanceLogicalMs(this.bootNotBefore-this.clock.logicalNowMs());
   await this.bootOnce('PowerUp',deadline);if(this.registration==='Accepted')return;
  }
  fault('REGISTRATION_PLAN_EXHAUSTED');
 });}
 private async heartbeatDue(deadline:number):Promise<boolean>{
  this.accepted();if(this.clock.logicalNowMs()-this.lastActivity<this.heartbeatIntervalMs)return false;
  const result=(await this.call('Heartbeat',{},deadline)).payload;this.timeObservation(result.currentTime);await this.observe('Heartbeat','Acknowledged','Application heartbeat response observed; no connector state inferred.');return true;
 }
 heartbeatIfDue():Promise<boolean>{return this.operation(deadline=>this.heartbeatDue(deadline));}
 plug():Promise<void>{return this.operation(async deadline=>{
  this.accepted();if(this.plugged)fault('EV_ALREADY_CONNECTED');this.plugged=true;await this.status(deadline);
  if(this.authorizedAlias!==null)await this.start('CablePluggedIn',deadline);
 });}
 unplug():Promise<void>{return this.operation(async deadline=>{
  this.accepted();if(!this.plugged)fault('EV_NOT_CONNECTED');
  if(this.transaction&&!this.transaction.ended)await this.end('EVDeparted','EVDisconnected',null,deadline);
  this.plugged=false;this.authorizedAlias=null;if(this.connected&&this.peer.isOpen)await this.status(deadline);
 });}
 private permission(result:Ocpp201Object,tokenPresent:boolean):'Accepted'|'Rejected'|'Unknown'{
  if(!tokenPresent)return 'Unknown';
  const info=result.idTokenInfo;
  if(!object(info)||typeof info.status!=='string')fault('TOKEN_INFO_REQUIRED');
  if(info.status==='ConcurrentTx')fault('CONCURRENT_TX_CONTEXT_UNSUPPORTED');
  if(info.status!=='Accepted'){
   if(!['Blocked','Invalid','Expired','Unknown','NotAtThisLocation'].includes(String(info.status)))fault('TOKEN_PERMISSION_CONTEXT_UNSUPPORTED');
   return 'Rejected';
  }
  if(info.evseId!==undefined&&(!Array.isArray(info.evseId)||info.evseId.length!==1||info.evseId[0]!==1))fault('TOKEN_EVSE_PERMISSION_INVALID');
  return 'Accepted';
 }
 authorize(alias:string):Promise<boolean>{return this.operation(async deadline=>{
  this.accepted();if(this.transaction)fault('TRANSACTION_ALREADY_PRESENT');
  if(!this.identityAliases.includes(alias))fault('IDENTITY_ALIAS_UNKNOWN');
  const result=(await this.call('Authorize',{idToken:this.options.identities.wireToken(alias)},deadline)).payload;
  const permission=this.permission(result,true);this.authorizedAlias=permission==='Accepted'?alias:null;
  await this.observe('Authorization','Acknowledged',permission==='Accepted'?'Online Local authorization accepted for E1.':'Online Local authorization denied; no transaction created.');
  if(this.authorizedAlias!==null&&this.plugged)await this.start('Authorized',deadline);
  return permission==='Accepted';
 });}
 private async core(type:Ocpp201EventCore['eventType'],trigger:string,identity:string|null,reason:string|null,samples:readonly Ocpp201MeterSample[]):Promise<Delivery>{
  const tx=this.transaction;if(!tx)fault('TRANSACTION_REQUIRED');
  if(this.events.length>=OCPP201_LOCAL_LIMITS.maxTransactionEvents)fault('EVENT_JOURNAL_LIMIT');
  const core=immutableCore201({format:'local-ocpp201-event-core@1',id:'event-'+String(++this.eventOrdinal),transactionAlias:tx.alias,eventType:type,seqNo:tx.seqNo,timestamp:this.clock.logicalNowIso(),triggerReason:trigger,chargingState:tx.chargingState,identityAlias:identity,stoppedReason:reason,samples});
  try{await this.options.journal.appendCore(core);}catch{this.blocked='EVENT_CORE_COMMIT_FAILED';fault(this.blocked);}
  tx.seqNo++;const delivery={core,attempts:0,offline:!this.connected||!this.peer.isOpen,acknowledged:false,disposed:false};this.events.push(delivery);
  await this.observe('EventCommitted','Queued','Immutable logical core committed before any delivery attempt.',core);return delivery;
 }
 private async attempt(delivery:Delivery,outcome:Ocpp201EventAttempt['outcome'],ordinal:number,attemptAlias:string,permission:'Accepted'|'Rejected'|'Unknown'='Unknown',sourceFrameSequence:string|null=null,wallTimestamp?:string):Promise<void>{
  if(sourceFrameSequence!==null&&(!/^[1-9][0-9]{0,18}$/.test(sourceFrameSequence)||sourceFrameSequence.length===19&&sourceFrameSequence>'9223372036854775807'))fault('CAPTURE_RECEIPT_INVALID');
  const attempt:Ocpp201EventAttempt={coreId:delivery.core.id,attemptAlias,ordinal,epoch:this.peer.epoch,offline:delivery.offline,wallTimestamp:wallTimestamp??new Date(this.clock.wallNowMs()).toISOString(),logicalTimestamp:this.clock.logicalNowIso(),outcome,responsePermission:permission,sourceFrameSequence};
  try{await this.options.journal.appendAttempt(Object.freeze(attempt));}catch{this.blocked='EVENT_ATTEMPT_COMMIT_FAILED';fault(this.blocked);}
 }
 private finishIfComplete():void{
  const tx=this.transaction;if(tx?.ended&&this.events.filter(e=>e.core.transactionAlias===tx.alias).every(e=>e.acknowledged)){this.transaction=null;this.authorizedAlias=null;}
 }
 private async deliver(delivery:Delivery,deadline:number):Promise<void>{
  if(delivery.acknowledged||delivery.disposed)return;
  if(!this.connected||!this.peer.isOpen){delivery.offline=true;await this.observe('EventQueued','Queued','Existing transaction event retained while its connection is unavailable.',delivery.core);return;}
  this.accepted();
  while(delivery.attempts<OCPP201_LOCAL_LIMITS.eventAttempts){
   this.check(deadline);
   const ordinal=delivery.attempts+1,attemptAlias='attempt-'+String(++this.attemptOrdinal);
   await this.attempt(delivery,'Prepared',ordinal,attemptAlias);
   // The sealed local budget counts committed dispatch intents. A failed
   // prewrite intent remains immutable and cannot reuse its ordinal on replay.
   delivery.attempts++;
   let result:Ocpp201Object,reply:Ocpp201CallResult,writtenProof=false;
   try{
    reply=await this.call('TransactionEvent',transactionPayload201(delivery.core,this.options.identities,this.meterUnit,delivery.offline),deadline,async proof=>{
     if(writtenProof||proof.epoch!==this.peer.epoch||!proof.requestValidation.valid)fault('EVENT_WRITE_PROOF_INVALID');
     writtenProof=true;
     await this.attempt(delivery,'Written',ordinal,attemptAlias,'Unknown',proof.captureSequence,proof.writtenAt);
     await this.observe('EventWritten','Written','Actual socket-write proof recorded; response remains unconfirmed.',delivery.core);
    });
    if(!writtenProof)fault('EVENT_WRITE_PROOF_MISSING');result=reply.payload;
   }
   catch(error){
    const code=safeFaultCode(error);
    const written=writtenProof&&object(error)&&error.written===true;
    const timeout=code==='MESSAGE_TIMEOUT'&&written,rpc=code==='RPC_CALL_ERROR'&&written;
    await this.attempt(delivery,timeout?'TimedOut':rpc?'RpcRejected':'Unconfirmed',ordinal,attemptAlias);
    if(!this.peer.isOpen||!this.connected){
     delivery.offline=true;this.connected=false;await this.markOffline();
     if(delivery.attempts>=OCPP201_LOCAL_LIMITS.eventAttempts){delivery.disposed=true;await this.observe('EventDisposed','Unconfirmed','Three committed dispatch intents exhausted after connection loss; no acknowledgment invented.',delivery.core);}
     return;
    }
    if(!timeout&&!rpc){this.blocked='EVENT_DELIVERY_UNCONFIRMED';fault(this.blocked);}
    if(delivery.attempts>=OCPP201_LOCAL_LIMITS.eventAttempts){delivery.disposed=true;await this.observe('EventDisposed','Unconfirmed','Three committed dispatch intents exhausted; retained gap blocks completeness.',delivery.core);return;}
    await this.wait(OCPP201_LOCAL_LIMITS.retryBaseMs*delivery.attempts,deadline);continue;
   }
   let permission:'Accepted'|'Rejected'|'Unknown';
   try{permission=this.permission(result,delivery.core.identityAlias!==null);}catch(error){await this.attempt(delivery,'Acknowledged',ordinal,attemptAlias,'Unknown',reply.responseCaptureSequence??null,reply.receivedAt);this.blocked=safeFaultCode(error);fault(this.blocked);}
   await this.attempt(delivery,'Acknowledged',ordinal,attemptAlias,permission,reply.responseCaptureSequence??null,reply.receivedAt);delivery.acknowledged=true;
   const tx=this.transaction;
   if(tx&&tx.alias===delivery.core.transactionAlias&&delivery.core.eventType==='Started'){
    tx.startAcknowledged=true;tx.permission=permission==='Accepted';
    if(tx.permission)this.nextPeriodicAt=this.clock.logicalNowMs()+5000;
    if(!tx.permission){this.authorizedAlias=null;tx.chargingState='EVConnected';await this.observe('TransactionDeauthorized','Acknowledged','Started token rejection ended permission; no energy allowance.',delivery.core);await this.end('Deauthorized','DeAuthorized',null,deadline);}
   }
   await this.observe('EventAcknowledged','Acknowledged','Normal event response observed; semantic assertion completeness remains independent.',delivery.core);this.finishIfComplete();return;
  }
 }
 private async start(trigger:'Authorized'|'CablePluggedIn',deadline:number):Promise<void>{
  this.accepted();if(!this.connected||!this.peer.isOpen)fault('OFFLINE_START_UNSUPPORTED');
  if(this.transaction)fault('TRANSACTION_ALREADY_PRESENT');if(!this.plugged||this.authorizedAlias===null)fault('POWER_PATH_CONDITIONS_NOT_MET');
  if(this.events.some(e=>!e.acknowledged))fault('PRIOR_TRANSACTION_UNCONFIRMED');
  const alias='tx-'+String(++this.txOrdinal),begin=sample201(this.clock.logicalNowIso(),this.energyWh,'Transaction.Begin');
  this.options.identities.wireTransactionId(alias);
  this.transaction={alias,identityAlias:this.authorizedAlias,seqNo:0,chargingState:'EVConnected',begin,ended:false,startAcknowledged:false,permission:false};
  const delivery=await this.core('Started',trigger,this.authorizedAlias,null,[begin]);await this.deliver(delivery,deadline);
 }
 private async changeCharging(state:Transaction['chargingState'],deadline:number):Promise<void>{
  this.accepted();const tx=this.transaction;if(!tx||tx.ended)fault('ACTIVE_TRANSACTION_REQUIRED');
  if(!tx.startAcknowledged||!tx.permission)fault('TRANSACTION_PERMISSION_UNCONFIRMED');
  if(tx.chargingState===state)fault('CHARGING_STATE_UNCHANGED');tx.chargingState=state;
  const delivery=await this.core('Updated','ChargingStateChanged',null,null,[]);await this.deliver(delivery,deadline);
 }
 beginCharging():Promise<void>{return this.operation(deadline=>this.changeCharging('Charging',deadline));}
 suspend():Promise<void>{return this.operation(deadline=>this.changeCharging('SuspendedEV',deadline));}
 resume():Promise<void>{return this.beginCharging();}
 private periodicDue():number|null{
  const tx=this.transaction;
  if(!tx||tx.ended||!tx.startAcknowledged||!tx.permission)return null;
  if(this.nextPeriodicAt===null)fault('PERIODIC_SCHEDULE_UNINITIALIZED');
  if(this.clock.logicalNowMs()>this.nextPeriodicAt){this.blocked='PERIODIC_SCHEDULE_GAP';fault(this.blocked);}
  return this.nextPeriodicAt;
 }
 private advanceClockTo(target:number):void{
  if(target<this.clock.logicalNowMs()){this.blocked='LOGICAL_SCHEDULE_SOURCE_JUMP';fault(this.blocked);}
  this.clock.advanceLogicalMs(target-this.clock.logicalNowMs());
 }
 private async periodic(value:number,deadline:number):Promise<void>{
  const due=this.periodicDue();if(due===null||due!==this.clock.logicalNowMs())fault('PERIODIC_SAMPLE_NOT_DUE');
  this.check(deadline);
  try{if(this.options.hooks?.beforeDispatch)await this.options.hooks.beforeDispatch();}catch{this.blocked='PERIODIC_AUTHORITY_UNAVAILABLE';fault(this.blocked);}
  this.check(deadline);this.energyWh=value;
  const delivery=await this.core('Updated','MeterValuePeriodic',null,null,[sample201(this.clock.logicalNowIso(),value,'Sample.Periodic')]);
  this.nextPeriodicAt=due+5000;await this.deliver(delivery,deadline);
 }
 /** Advance only owned fixture time; physical waits/deadlines remain monotonic. */
 advanceLogical(milliseconds:number):Promise<void>{return this.operation(async deadline=>{
  if(!Number.isSafeInteger(milliseconds)||milliseconds<0||milliseconds>1000000)fault('LOGICAL_ADVANCE_UNSUPPORTED');
  const target=this.clock.logicalNowMs()+milliseconds;if(!Number.isSafeInteger(target)||target>8640000000000000)fault('LOGICAL_ADVANCE_UNSUPPORTED');
  const due=this.periodicDue(),count=due!==null&&target>=due?Math.floor((target-due)/5000)+1:0;
  if(count>OCPP201_LOCAL_LIMITS.maxTransactionEvents-this.events.length)fault('EVENT_JOURNAL_LIMIT');
  while(true){
   this.check(deadline);const next=this.periodicDue();
   const heartbeat=this.registration==='Accepted'&&this.connected&&this.peer.isOpen&&this.heartbeatIntervalMs>0?Math.max(this.clock.logicalNowMs(),this.lastActivity+this.heartbeatIntervalMs):Infinity;
   const selected=Math.min(next??Infinity,heartbeat);if(selected>target)break;
   this.advanceClockTo(selected);
   if(next!==null&&next<=heartbeat)await this.periodic(this.energyWh,deadline);else await this.heartbeatDue(deadline);
  }
  this.advanceClockTo(target);
 });}
 sample(energyWh:number):Promise<void>{return this.operation(async deadline=>{
  this.accepted();const tx=this.transaction;if(!tx||tx.ended||!tx.startAcknowledged||!tx.permission)fault('TRANSACTION_PERMISSION_UNCONFIRMED');
  const value=wholeRegisterWh(energyWh);if(value<this.energyWh)fault('METER_REGISTER_DECREASE');
  if(tx.chargingState!=='Charging'&&value!==this.energyWh)fault('ENERGY_WITHOUT_CHARGING');
  if(this.events.length>=OCPP201_LOCAL_LIMITS.maxTransactionEvents)fault('EVENT_JOURNAL_LIMIT');
  const due=this.periodicDue();if(due===null)fault('TRANSACTION_PERMISSION_UNCONFIRMED');this.advanceClockTo(due);await this.periodic(value,deadline);
 });}
 private async end(trigger:string,reason:string,identity:string|null,deadline:number):Promise<void>{
  const tx=this.transaction;if(!tx||tx.ended)fault('ACTIVE_TRANSACTION_REQUIRED');
  tx.chargingState='EVConnected';tx.ended=true;tx.permission=false;this.authorizedAlias=null;this.nextPeriodicAt=null;
  const delivery=await this.core('Ended',trigger,identity??tx.identityAlias,reason,[tx.begin,sample201(this.clock.logicalNowIso(),this.energyWh,'Transaction.End')]);await this.deliver(delivery,deadline);
 }
 stop(originalAlias:string):Promise<void>{return this.operation(async deadline=>{
  this.accepted();const tx=this.transaction;if(!tx||tx.ended)fault('ACTIVE_TRANSACTION_REQUIRED');
  if(originalAlias!==tx.identityAlias)fault('ORIGINAL_STOP_IDENTITY_REQUIRED');
  await this.end('StopAuthorized','Local',originalAlias,deadline);
 });}
 private async markOffline():Promise<void>{
  for(const delivery of this.events){if(!delivery.acknowledged&&!delivery.disposed){delivery.offline=true;await this.observe('OfflineTransition','Queued','Delivery flag marked offline; original event core retained.',delivery.core);}}
 }
 async disconnected():Promise<void>{this.connected=false;await this.markOffline();await this.observe('ConnectionLost','Unconfirmed','Socket loss does not end or replace the transaction.');}
 reconnect(factory:()=>Promise<Ocpp201PeerPort>):Promise<void>{return this.operation(async deadline=>{
  if(this.connected&&this.peer.isOpen)fault('RECONNECT_WHILE_CONNECTED');
  this.connected=false;await this.markOffline();
  // Public execution seed controls reproducible local jitter. The private wire
  // identity allocator is never consumed for delay selection.
  this.jitterState=(this.jitterState*48271)%2147483647;
  const jitter=this.jitterState%1001,backoff=Math.min(4000,1000*Math.pow(2,Math.min(this.reconnectOrdinal,2)))+jitter;this.reconnectOrdinal++;
  const before=this.clock.monotonicNowMs();await this.wait(backoff,deadline);const actual=this.clock.monotonicNowMs()-before;
  if(this.options.hooks?.beforeDispatch)await this.options.hooks.beforeDispatch();this.check(deadline);
  await this.observe('ReconnectBackoff','None','Before owned socket creation: requested '+String(backoff)+'ms, observed '+String(actual)+'ms monotonic delay.');
  let peer:Ocpp201PeerPort;
  try{peer=await factory();}catch{await this.observe('ReconnectFailed','Unconfirmed','Owned connection factory failed; original transaction retained.');fault('RECONNECT_FACTORY_FAILED');}
  if(peer.role!=='Station'||!peer.isOpen||peer.epoch<=this.peer.epoch||!sameContext(this.context,peer.context)){await peer.close('owned-reconnect-context-refused');fault('RECONNECT_CONTEXT_MISMATCH');}
  try{this.check(deadline);}catch(error){await peer.close('owned-reconnect-deadline');throw error;}
  this.peer=peer;this.connected=true;
  await this.observe('Reconnect','None','Same owned context resumed at epoch '+String(peer.epoch)+' after prepared backoff; no Boot or Started fabricated.');
  await this.replay(deadline);
 });}
 private async replay(deadline:number):Promise<void>{for(const event of this.events){if(!event.acknowledged&&!event.disposed){await this.deliver(event,deadline);if(!this.connected)return;}}this.finishIfComplete();}
 replayQueued():Promise<void>{return this.operation(deadline=>this.replay(deadline));}
 async interrupt():Promise<void>{this.interrupted=true;this.connected=false;try{await this.observe('Interrupted','Unconfirmed','Run worker interrupted; no protocol resumption or synthetic Ended.');}finally{await this.peer.close('owned-run-interrupted');}}
 async close():Promise<void>{this.connected=false;try{await this.observe('Cleanup','Unconfirmed','Owned socket cleanup does not establish a transaction end.');}finally{await this.peer.close('owned-run-cleanup');}}
}
