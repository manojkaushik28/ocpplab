/** Original independent internal counterpart; no legacy state or external URL. */
import {randomUUID,createHash} from 'node:crypto';
import WebSocket,{WebSocketServer} from 'ws';
import {Ocpp201Peer,Ocpp201TransportFault,ownedOcpp201Context} from './ocpp201_transport';
import {OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROTOCOL,OCPP201_INTERNAL_PROFILE,OCPP201_LOCAL_LIMITS,
 type Ocpp201Clock,type Ocpp201Fixture,type Ocpp201IdentityPort,type Ocpp201Object,type Ocpp201ReplyPlan,
 type Ocpp201ValidationPort,type Ocpp201PeerHooks,type Ocpp201InternalAction,type Ocpp201OwnedContext} from '../../packages/contracts/ocpp201_runtime';

const object=(value:any):boolean=>value!==null && typeof value==='object' && !Array.isArray(value);
const date=(value:any):boolean=>typeof value==='string' && Number.isFinite(Date.parse(value));
function canonical(value:any):string{
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(object(value))return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
 return JSON.stringify(value);
}
const fingerprint=(value:any)=>createHash('sha256').update(canonical(value)).digest('hex');
function energyWh(value:unknown,unit:unknown):number|null{
 if(typeof value!=='number' || !Number.isFinite(value) || value<0)return null;
 let wh:number;
 if(unit==='Wh')wh=value;
 else if(unit==='kWh'){
  const text=String(value),match=/^(\d+)(?:\.(\d{1,3}))?$/.exec(text);
  if(!match)return null;wh=Number(match[1])*1000+Number((match[2] || '').padEnd(3,'0'));
 }else return null;
 return Number.isSafeInteger(wh) && wh<=OCPP201_LOCAL_LIMITS.maxRegisterWh?wh:null;
}
type ObservedTransaction={alias:string;tokenKey:string|null;accepted:boolean;started:boolean;ended:boolean;
 events:Map<number,{fingerprint:string;offline:boolean;payload:any}>;faults:Set<string>;lastWh:number|null;complete:boolean};

export class Reference201State {
 private fixture:Ocpp201Fixture;private bootOrdinal=0;private nextBootAt=0;
 private registration:'Unknown'|'Accepted'|'Pending'|'Rejected'='Unknown';
 private connectorStatus='Unknown';private connectorAt:number|null=null;
 private transactions=new Map<string,ObservedTransaction>();private activeId:string|null=null;
 private diagnostics=new Set<string>();private closed=false;private messageIds=new Set<string>();
 private lastEpoch=0;private connected=false;private fixtureHash:string;
 private tokenRows=new Map<string,Ocpp201Fixture['identities'][number]>();
 private authorizedTokens=new Set<string>();
 constructor(fixture:Ocpp201Fixture,private clock:Ocpp201Clock,private identities:Ocpp201IdentityPort,private owned:Ocpp201OwnedContext,private stationIdentity:string){
  if(!fixture || fixture.format!=='local-ocpp201-reference@1' || fixture.profile!==OCPP201_INTERNAL_PROFILE ||
   !Array.isArray(fixture.bootResponses) || fixture.bootResponses.length<1 || fixture.bootResponses.length>64 ||
   !Array.isArray(fixture.identities) || fixture.identities.length>OCPP201_LOCAL_LIMITS.maxIdentities ||
   !['Wh','kWh'].includes(fixture.meterUnit) || !Number.isSafeInteger(fixture.initialEnergyWh) || fixture.initialEnergyWh<0 || fixture.initialEnergyWh>OCPP201_LOCAL_LIMITS.maxRegisterWh ||
   !date(fixture.logicalEpoch) || Date.parse(fixture.logicalEpoch)!==clock.logicalNowMs())throw new Ocpp201TransportFault('REFERENCE_FIXTURE_INVALID');
  for(const boot of fixture.bootResponses)if(!['Accepted','Pending','Rejected'].includes(boot.status) || !Number.isInteger(boot.intervalSeconds) || boot.intervalSeconds<0 || boot.intervalSeconds>86400)throw new Ocpp201TransportFault('REFERENCE_FIXTURE_INVALID');
  const aliases=new Set<string>();
  for(const row of fixture.identities){
   if(!row || !/^[A-Za-z0-9_.-]{1,64}$/.test(row.alias) || aliases.has(row.alias) || !['Accepted','Blocked','Invalid','Expired','Unknown'].includes(row.decision) ||
    row.validUntil!==null && !date(row.validUntil) || row.cacheExpiry!==null && !date(row.cacheExpiry) || row.decision==='Expired' && row.validUntil===null ||
    row.evseIds!==null && (!Array.isArray(row.evseIds) || row.evseIds.length!==1 || row.evseIds[0]!==1))throw new Ocpp201TransportFault('REFERENCE_IDENTITY_INVALID');
   aliases.add(row.alias);const token=identities.wireToken(row.alias);
   if(token.type!=='Local' || typeof token.idToken!=='string' || !/^[A-Za-z0-9_.:-]{1,36}$/.test(token.idToken))throw new Ocpp201TransportFault('REFERENCE_SYNTHETIC_TOKEN_INVALID');
   const key=token.type+':'+token.idToken.toLowerCase();if(this.tokenRows.has(key))throw new Ocpp201TransportFault('REFERENCE_IDENTITY_DUPLICATE');
   this.tokenRows.set(key,JSON.parse(JSON.stringify(row)));
  }
  this.fixture=JSON.parse(JSON.stringify(fixture));this.fixtureHash=fingerprint(fixture);this.owned=Object.freeze({...owned});
 }
 /** Reuse requires the actual same owned instance and increasing epoch. */
 attach(fixture:Ocpp201Fixture,clock:Ocpp201Clock,identities:Ocpp201IdentityPort,owned:Ocpp201OwnedContext,stationIdentity:string,epoch:number):Set<string>{
  if(this.closed || this.connected || clock!==this.clock || identities!==this.identities || fingerprint(fixture)!==this.fixtureHash || canonical(owned)!==canonical(this.owned) || stationIdentity!==this.stationIdentity || !Number.isSafeInteger(epoch) || epoch<=this.lastEpoch)throw new Ocpp201TransportFault('OWNED_RECONNECT_CONTEXT_INVALID');
  this.connected=true;this.lastEpoch=epoch;return this.messageIds;
 }
 detach():void{this.connected=false;}
 close():void{this.closed=true;this.connected=false;}
 summary():any{return {format:'local-ocpp201-reference-summary@1',source:'Simulated',profile:OCPP201_INTERNAL_PROFILE,registration:this.registration,
  connected:this.connected,connectorStatus:this.connectorStatus,connectorTimestamp:this.connectorAt===null?null:new Date(this.connectorAt).toISOString(),
  activeTransaction:this.activeId===null?null:this.transactions.get(this.activeId)?.alias || null,
  transactions:[...this.transactions.values()].map(tx=>({alias:tx.alias,accepted:tx.accepted,started:tx.started,ended:tx.ended,eventCount:tx.events.size,
   complete:tx.complete,lastEnergyWh:tx.lastWh,diagnostics:[...tx.faults].sort()})),diagnostics:[...this.diagnostics].sort(),logicalTime:this.clock.logicalNowIso()};}
 private tokenKey(token:any):string|null{return object(token) && typeof token.idToken==='string' && typeof token.type==='string'?token.type+':'+token.idToken.toLowerCase():null;}
 private info(token:any):any{
  const key=this.tokenKey(token),row=key===null?undefined:this.tokenRows.get(key);
  if(!row)return {status:'Unknown'};
  let status:string=row.decision;
  if(row.validUntil!==null && this.clock.logicalNowMs()>=Date.parse(row.validUntil))status='Expired';
  else if(status==='Expired')status='Accepted'; // expiry is derived, never a switch
  const info:any={status};
  if(row.cacheExpiry!==null)info.cacheExpiryDateTime=row.cacheExpiry;
  if(status==='Accepted' && row.evseIds!==null)info.evseId=[...row.evseIds];
  return info;
 }
 async handle(action:Ocpp201InternalAction,payload:Ocpp201Object):Promise<Ocpp201ReplyPlan>{
  if(this.closed)return {kind:'Error',code:'InternalError'};
  if(action==='BootNotification'){
   if(this.clock.logicalNowMs()<this.nextBootAt)return {kind:'Error',code:'SecurityError'};
   const choice=this.fixture.bootResponses[Math.min(this.bootOrdinal++,this.fixture.bootResponses.length-1)];this.registration=choice.status;
   this.nextBootAt=this.clock.logicalNowMs()+(choice.status==='Accepted'?0:Math.max(1,choice.intervalSeconds)*1000);
   if(choice.status==='Accepted' && choice.intervalSeconds===0)this.diagnostics.add('UNSUPPORTED_ACCEPTED_ZERO_INTERVAL');
   return {kind:'Result',payload:{status:choice.status,currentTime:this.clock.logicalNowIso(),interval:choice.intervalSeconds}};
  }
  if(this.registration!=='Accepted')return {kind:'Error',code:'SecurityError'};
  if(action==='Heartbeat')return {kind:'Result',payload:{currentTime:this.clock.logicalNowIso()}};
  if(action==='Authorize'){
   const info=this.info(payload.idToken),key=this.tokenKey(payload.idToken);
   if(key!==null){if(info.status==='Accepted')this.authorizedTokens.add(key);else this.authorizedTokens.delete(key);}
   return {kind:'Result',payload:{idTokenInfo:info}};
  }
  if(action==='StatusNotification'){
   if(payload.evseId!==1 || payload.connectorId!==1 || !date(payload.timestamp))return {kind:'Error',code:'PropertyConstraintViolation'};
   const timestamp=Date.parse(payload.timestamp as string);
   if(this.connectorAt!==null && timestamp<this.connectorAt){this.diagnostics.add('STALE_CONNECTOR_STATUS');return {kind:'Result',payload:{}};}
   this.connectorAt=timestamp;this.connectorStatus=String(payload.connectorStatus);return {kind:'Result',payload:{}};
  }
  return this.event(payload);
 }
 private event(payload:Ocpp201Object):Ocpp201ReplyPlan{
  const event:any=payload,info=event.idToken?this.info(event.idToken):null,reply:any=info?{idTokenInfo:info}:{};
  const id=event.transactionInfo?.transactionId;
  if(typeof id!=='string' || !Number.isInteger(event.seqNo) || event.seqNo<0 || event.seqNo>=OCPP201_LOCAL_LIMITS.maxTransactionEvents || !date(event.timestamp)){
   this.diagnostics.add('INVALID_TRANSACTION_EVENT_CORE');return {kind:'Result',payload:reply};
  }
  let tx=this.transactions.get(id);
  if(!tx){
   if(this.transactions.size>=OCPP201_LOCAL_LIMITS.maxTransactionEvents){this.diagnostics.add('TRANSACTION_HISTORY_LIMIT');return {kind:'Result',payload:reply};}
   tx={alias:'observed-transaction-'+(this.transactions.size+1),tokenKey:null,accepted:false,started:false,ended:false,events:new Map(),faults:new Set(),lastWh:null,complete:false};this.transactions.set(id,tx);
  }
  const faults:string[]=[];
  if(event.evse && (event.evse.id!==1 || event.evse.connectorId!==1))faults.push('UNSUPPORTED_EVENT_TOPOLOGY');
  if(event.eventType==='Started' && (!event.evse || !event.idToken || !event.transactionInfo.chargingState || event.seqNo!==0))faults.push('MISSING_START_CONDITIONAL_FIELDS');
  if(event.eventType==='Started' && !this.authorizedTokens.has(this.tokenKey(event.idToken) || ''))faults.push('MISSING_OBSERVED_AUTHORIZATION');
  if(event.idToken && info.status==='Accepted' && event.eventType==='Started' && this.activeId!==null && this.activeId!==id){
   const other=this.transactions.get(this.activeId);
   if(other?.accepted && other.tokenKey===this.tokenKey(event.idToken)){reply.idTokenInfo={status:'ConcurrentTx'};faults.push('ANOTHER_OBSERVED_TRANSACTION_ACTIVE');}
   else faults.push('EVSE_ALREADY_OCCUPIED');
  }
  const core={...event};delete core.offline;
  const hash=fingerprint(core),previous=tx.events.get(event.seqNo);
  if(previous){
   if(previous.fingerprint!==hash || previous.offline && event.offline===false){tx.faults.add('CONFLICTING_EVENT_REDELIVERY');tx.complete=false;}
   else if(event.offline===true)previous.offline=true;
   return {kind:'Result',payload:reply};
  }
  const total=[...this.transactions.values()].reduce((sum,item)=>sum+item.events.size,0);
  if(total>=OCPP201_LOCAL_LIMITS.maxTransactionEvents){tx.faults.add('EVENT_HISTORY_LIMIT');return {kind:'Result',payload:reply};}
  if(event.eventType==='Started' && tx.started)faults.push('SECOND_STARTED');
  if(event.eventType==='Ended' && tx.ended)faults.push('SECOND_ENDED');
  const readings:{timestamp:string;context:string;wh:number}[]=[];
  if(Array.isArray(event.meterValue))for(const meter of event.meterValue){
   if(!date(meter.timestamp) || Date.parse(meter.timestamp)>Date.parse(event.timestamp))faults.push('INVALID_METER_TIME');
   for(const sample of meter.sampledValue || []){
    const unit=sample.unitOfMeasure?.unit,multiplier=sample.unitOfMeasure?.multiplier ?? 0;
    if(sample.measurand!=='Energy.Active.Import.Register' || sample.phase!==undefined || sample.signedMeterValue!==undefined || !['Wh','kWh'].includes(unit) || multiplier!==0 || typeof sample.value!=='number' || !Number.isFinite(sample.value)){
     faults.push('UNSUPPORTED_METER_PROFILE');continue;
    }
    const wh=energyWh(sample.value,unit);
    if(wh===null){faults.push('UNSUPPORTED_ENERGY_REGISTER');continue;}
    readings.push({timestamp:meter.timestamp,context:sample.context,wh});
   }
  }
  if(event.eventType==='Started' && !readings.some(sample=>sample.context==='Transaction.Begin'))faults.push('MISSING_BEGIN_SAMPLE');
  if(event.eventType==='Ended' && (!readings.some(sample=>sample.context==='Transaction.Begin') || !readings.some(sample=>sample.context==='Transaction.End')))faults.push('MISSING_END_SAMPLES');
  if(event.eventType==='Ended' && (!event.idToken || !event.transactionInfo.stoppedReason))faults.push('MISSING_END_CONDITIONAL_FIELDS');
  if(event.eventType==='Ended' && tx.tokenKey!==null && this.tokenKey(event.idToken)!==tx.tokenKey)faults.push('STOP_IDENTITY_MISMATCH');
  if(event.triggerReason==='MeterValuePeriodic' && !readings.some(sample=>sample.context==='Sample.Periodic'))faults.push('MISSING_PERIODIC_SAMPLE');
  for(const fault of faults)tx.faults.add(fault);
  tx.events.set(event.seqNo,{fingerprint:hash,offline:event.offline===true,payload:JSON.parse(JSON.stringify(event))});
  if(event.eventType==='Started' && !tx.started){
   tx.started=true;tx.tokenKey=this.tokenKey(event.idToken);tx.accepted=reply.idTokenInfo?.status==='Accepted' && faults.length===0;
   if(tx.accepted)this.activeId=id;
  }
  if(event.eventType==='Ended'){tx.ended=true;if(faults.length===0 && tx.accepted && this.activeId===id)this.activeId=null;}
  const ordered=[...tx.events.entries()].sort((a,b)=>a[0]-b[0]);let last=-1,lastTime=-Infinity,highestWh:number|null=null;
  for(const [seq,row] of ordered){
   if(seq!==last+1)tx.faults.add('SEQUENCE_GAP');last=seq;
   const time=Date.parse(row.payload.timestamp);if(time<lastTime)tx.faults.add('EVENT_TIME_REGRESSION');lastTime=time;
   const values:any[]=row.payload.meterValue || [];
   for(const meter of values)for(const sample of meter.sampledValue || []){
    if(sample.measurand!=='Energy.Active.Import.Register' || sample.context==='Transaction.Begin' && row.payload.eventType==='Ended')continue;
    const wh=energyWh(sample.value,sample.unitOfMeasure?.unit);
    if(wh!==null && Number.isSafeInteger(wh)){if(highestWh!==null && wh<highestWh)tx.faults.add('ENERGY_REGISTER_DECREASE');highestWh=wh;}
   }
  }
  if(ordered.every(([seq],index)=>seq===index))tx.faults.delete('SEQUENCE_GAP');
  tx.lastWh=tx.faults.size===0?highestWh:null;tx.complete=tx.started && tx.ended && tx.accepted && tx.faults.size===0;
  return {kind:'Result',payload:reply};
 }
}

export type OpenReference201Options={protocol:string;baselineId:string;stationIdentity:string;epoch:number;context:Ocpp201OwnedContext;
 validation:Ocpp201ValidationPort;clock:Ocpp201Clock;fixture:Ocpp201Fixture;identities:Ocpp201IdentityPort;
 hooks?:Ocpp201PeerHooks;counterpartHooks?:Ocpp201PeerHooks;state?:Reference201State;compression?:boolean;
 /** Explicit isolated fault seam, after the independent counterpart effect. */
 responseFault?:(action:Ocpp201InternalAction,payload:Ocpp201Object,actual:Ocpp201ReplyPlan)=>Promise<Ocpp201ReplyPlan>};
export async function openReference201(options:OpenReference201Options):Promise<{station:Ocpp201Peer;state:Reference201State;interrupt:()=>void;close:()=>Promise<void>}>{
 options={...options,context:ownedOcpp201Context(options.context)};
 if(options.protocol!==OCPP201_INTERNAL_PROTOCOL || options.baselineId!==OCPP201_INTERNAL_BASELINE || !/^[A-Za-z0-9_.-]{1,64}$/.test(options.stationIdentity))throw new Ocpp201TransportFault('EXPLICIT_OWNED_CONTEXT_REQUIRED');
 const state=options.state || new Reference201State(options.fixture,options.clock,options.identities,options.context,options.stationIdentity);
 const ids=state.attach(options.fixture,options.clock,options.identities,options.context,options.stationIdentity,options.epoch);
 const route='/internal-ocpp201/'+randomUUID()+'/'+encodeURIComponent(options.stationIdentity);
 const deflate=options.compression===false?false:{threshold:0,serverNoContextTakeover:true,clientNoContextTakeover:true,concurrencyLimit:1};
 let admitted=false,counterpart:Ocpp201Peer|null=null,socket:WebSocket|null=null;
 const server=new WebSocketServer({host:'127.0.0.1',port:0,maxPayload:OCPP201_LOCAL_LIMITS.expandedTextBytes,maxFragments:64,maxBufferedChunks:64,perMessageDeflate:deflate,
  handleProtocols:protocols=>protocols.has('ocpp2.0.1')?'ocpp2.0.1':false,
  verifyClient:(info,done)=>{
   const protocols=String(info.req.headers['sec-websocket-protocol'] || '').split(',').map(value=>value.trim());
   const valid=!admitted && info.req.url===route && protocols.length===1 && protocols[0]==='ocpp2.0.1' && ['127.0.0.1','::ffff:127.0.0.1'].includes(info.req.socket.remoteAddress || '');
   if(valid)admitted=true;done(valid,valid?101:404,valid?'Accepted':'Not found');
  }});
 server.on('connection',accepted=>{
  counterpart=new Ocpp201Peer(accepted,{...options,role:'CSMS',hooks:{...options.counterpartHooks,onCall:async(action,payload,context)=>{
   const actual=await state.handle(action,payload);
   if(options.responseFault)return options.responseFault(action,payload,actual);
   return options.counterpartHooks?.onCall?options.counterpartHooks.onCall(action,payload,context):actual;
  }}});
 });
 try{
  await new Promise<void>((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const address=server.address();if(!address || typeof address==='string')throw new Ocpp201TransportFault('OWNED_LISTENER_UNAVAILABLE');
  socket=new WebSocket('ws://127.0.0.1:'+address.port+route,'ocpp2.0.1',{maxPayload:OCPP201_LOCAL_LIMITS.expandedTextBytes,maxFragments:64,maxBufferedChunks:64,perMessageDeflate:deflate,handshakeTimeout:3000,followRedirects:false,maxRedirects:0});
  const accepted=socket;
  await new Promise<void>((resolve,reject)=>{accepted.once('open',resolve);accepted.once('error',()=>reject(new Ocpp201TransportFault('HANDSHAKE_REJECTED')));});
  const station=new Ocpp201Peer(accepted,{...options,role:'Station',hooks:options.hooks,messageIds:ids});
  let closing:Promise<void>|null=null;
  const close=():Promise<void>=>{
   if(closing)return closing;
   closing=(async()=>{
    let fault:unknown;
    try{await station.close();if(counterpart)await counterpart.close();await station.drain();if(counterpart)await counterpart.drain();}catch(error){fault=error;}
    finally{accepted.terminate();for(const client of server.clients)client.terminate();state.detach();}
    await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Ocpp201TransportFault('LISTENER_CLEANUP_TIMEOUT')),1000);server.close(()=>{clearTimeout(timer);resolve();});});
    if(fault)throw fault;
   })();return closing;
  };
  return {station,state,interrupt:()=>{accepted.terminate();for(const client of server.clients)client.terminate();},close};
 }catch(error){socket?.terminate();for(const client of server.clients)client.terminate();server.close();state.detach();throw error;}
}
