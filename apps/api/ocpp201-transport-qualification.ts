/** Original isolated native fixtures. Emits aggregate checks, never raw frames. */
import {randomUUID} from 'node:crypto';
import WebSocket,{WebSocketServer} from 'ws';
import {NativeOcpp201Clock} from './ocpp201_clock';
import {Ocpp201Validation} from './ocpp201_validation';
import {Ocpp201Peer,Ocpp201TransportFault,parseOcpp201Frame,OCPP201_KNOWN_ACTION_NAMES} from './ocpp201_transport';
import {openReference201} from './reference_csms201';
import {OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROTOCOL,OCPP201_INTERNAL_PROFILE,
 type Ocpp201Fixture,type Ocpp201IdentityPort,type Ocpp201Object,type Ocpp201WireObservation,type Ocpp201PeerHooks} from '../../packages/contracts/ocpp201_runtime';
const mode=process.argv[2],root=process.argv[3];
if(process.env.LAB_MODE!=='local' || !mode || !root)throw new Error('Owned local qualification required.');
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const assert=(value:unknown,message:string):void=>{if(!value)throw new Error(message);};
let checks=0;
const check=(value:unknown,message:string):void=>{assert(value,message);checks++;};
const clock=new NativeOcpp201Clock('2026-12-26T00:00:00.000Z');
const context={workspaceId:'owned-workspace',environmentId:'owned-environment',runId:'owned-run',stationId:'owned-station'};
const ids:Ocpp201IdentityPort={nextMessageId:()=>randomUUID(),wireToken:alias=>({type:'Local',idToken:'owned-local-'+alias}),wireTransactionId:alias=>'owned-tx-'+alias};
const fixture:Ocpp201Fixture={format:'local-ocpp201-reference@1',profile:OCPP201_INTERNAL_PROFILE,
 bootResponses:[{status:'Accepted',intervalSeconds:60}],identities:[{alias:'driver',decision:'Accepted',validUntil:null,cacheExpiry:null,evseIds:[1]}],
 logicalEpoch:clock.logicalNowIso(),meterUnit:'Wh',initialEnergyWh:1001};
const observations:Ocpp201WireObservation[]=[];
const hooks:Ocpp201PeerHooks={observe:async value=>{observations.push(value);}};
const counterpartHooks:Ocpp201PeerHooks={observe:async value=>{observations.push(value);}};
const validator=new Ocpp201Validation(root);
const boot={reason:'PowerUp',chargingStation:{model:'Owned201',vendorName:'EV Charging Lab'}};
const token=ids.wireToken('driver');
let connection:Awaited<ReturnType<typeof openReference201>>|null=null;
let closes=0;
async function open(extra:any={}):Promise<Awaited<ReturnType<typeof openReference201>>>{
 const result=await openReference201({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,stationIdentity:'owned-station',epoch:1,
  context,validation:validator,clock,fixture,identities:ids,hooks,counterpartHooks,...extra});connection=result;return result;
}
async function close():Promise<void>{if(connection){const current=connection;connection=null;try{await current.close();}catch(error){if(mode!=='recording-failure')throw error;check(!current.station.isOpen,'Failed recorder prevented owned closure');}closes++;}}
async function accepted():Promise<Awaited<ReturnType<typeof openReference201>>>{const value=await open();const reply=await value.station.call('BootNotification',boot);check(reply.payload.status==='Accepted','Boot not accepted');return value;}
async function fault(run:()=>Promise<unknown>,code:string,written?:boolean,rpcCode?:string):Promise<void>{
 let error:unknown;try{await run();}catch(value){error=value;}
 check(error instanceof Ocpp201TransportFault && error.code===code,'Wrong transport fault '+code);
 if(written!==undefined)check((error as Ocpp201TransportFault).written===written,'Wrong written flag');
 if(rpcCode!==undefined)check((error as Ocpp201TransportFault).rpcCode===rpcCode,'Wrong RPC code');
}
function event(type:'Started'|'Updated'|'Ended',seq:number,id:string,value:number,unit='Wh'):Ocpp201Object{
 const now=clock.logicalNowIso(),encode=(wh:number)=>unit==='Wh'?wh:wh/1000;
 const sample=(wh:number,kind:string)=>({timestamp:now,sampledValue:[{value:encode(wh),context:kind,measurand:'Energy.Active.Import.Register',unitOfMeasure:{unit,multiplier:0}}]});
 return {eventType:type,timestamp:now,triggerReason:type==='Started'?'Authorized':type==='Ended'?'StopAuthorized':'MeterValuePeriodic',seqNo:seq,
  transactionInfo:{transactionId:id,chargingState:type==='Updated'?'Charging':'EVConnected',...(type==='Ended'?{stoppedReason:'Local'}:{})},
  evse:{id:1,connectorId:1},...(type!=='Updated'?{idToken:token}:{}),
  meterValue:type==='Ended'?[sample(1001,'Transaction.Begin'),sample(value,'Transaction.End')]:[sample(value,type==='Started'?'Transaction.Begin':'Sample.Periodic')]};
}
async function wire(text:string|Buffer,binary=false):Promise<void>{
 const socket=(connection!.station as any).socket;
 await new Promise<void>((resolve,reject)=>socket.send(text,{binary,compress:true},(error:any)=>error?reject(error):resolve()));
 await wait(35);
}
async function controlled(run:(peer:Ocpp201Peer,listen:(handler:(frame:any,socket:WebSocket)=>void)=>void)=>Promise<void>):Promise<void>{
 // An explicitly owned inert fault peer, never a product endpoint/URL input.
 let handler:(frame:any,socket:WebSocket)=>void=()=>{};const timers:ReturnType<typeof setTimeout>[]=[];
 const server=new WebSocketServer({host:'127.0.0.1',port:0,maxPayload:65536,maxFragments:64,maxBufferedChunks:64,
  handleProtocols:protocols=>protocols.has('ocpp2.0.1')?'ocpp2.0.1':false});
 server.on('connection',socket=>{socket.on('error',()=>{});socket.on('message',bytes=>handler(JSON.parse(bytes.toString()),socket));});
 await new Promise<void>(resolve=>server.once('listening',resolve));const address=server.address();if(!address || typeof address==='string')throw new Error('No owned fault listener');
 const socket=new WebSocket('ws://127.0.0.1:'+address.port+'/owned-fault','ocpp2.0.1',{maxPayload:65536});socket.on('error',()=>{});
 await new Promise<void>(resolve=>socket.once('open',resolve));
 const peer=new Ocpp201Peer(socket,{protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,role:'Station',stationIdentity:'owned-station',epoch:1,context,validation:validator,clock,identities:ids,hooks});
 try{await run(peer,value=>{handler=value;});}finally{
  for(const timer of timers)clearTimeout(timer);await peer.close();await peer.drain();for(const client of server.clients)client.terminate();
  await new Promise<void>(resolve=>server.close(()=>resolve()));closes++;
 }
}
async function main():Promise<void>{
 if(mode==='clock'){
  const first=clock.monotonicNowMs(),wall=clock.wallNowMs();clock.advanceLogicalMs(60000);
  check(clock.logicalNowIso()==='2026-12-26T00:01:00.000Z','Logical time did not advance');
  check(clock.monotonicNowMs()-first<100,'Logical acceleration changed transport clock');
  await wait(90);const elapsed=clock.monotonicNowMs()-first;
  check(elapsed>=60 && elapsed<2000,'Native monotonic timer not observed');check(clock.wallNowMs()-wall>=60,'Real timer not observed');
  let refused=false;try{clock.advanceLogicalMs(-1);}catch{refused=true;}check(refused,'Backward logical advance accepted');
 }else if(mode==='workflow' || mode==='workflow-kwh'){
  const value=await accepted();check(value.station.negotiatedCompression,'Compression not negotiated');
  await value.station.call('StatusNotification',{timestamp:clock.logicalNowIso(),connectorStatus:'Occupied',evseId:1,connectorId:1});
  const auth=await value.station.call('Authorize',{idToken:token});check((auth.payload.idTokenInfo as any).status==='Accepted','Authorization denied');
  const unit=mode==='workflow-kwh'?'kWh':'Wh',tx=ids.wireTransactionId('one');
  await value.station.call('TransactionEvent',event('Started',0,tx,1001,unit));clock.advanceLogicalMs(5000);
  await value.station.call('TransactionEvent',event('Updated',1,tx,1002,unit));clock.advanceLogicalMs(5000);
  await value.station.call('TransactionEvent',event('Ended',2,tx,1011,unit));
  const heartbeat=await value.station.call('Heartbeat',{});check(heartbeat.payload.currentTime===clock.logicalNowIso(),'Wrong logical heartbeat');
  const summary=value.state.summary();check(summary.transactions[0].complete,'Counterpart event sequence incomplete');check(summary.transactions[0].lastEnergyWh===1011,'Energy conversion wrong');check(summary.activeTransaction===null,'Ended still active');
  check(observations.filter(item=>item.validation?.valid===true).length>=20,'Missing independent schema observations');
  check(observations.every(item=>item.context.runId===context.runId),'Observation context missing');
 }else if(mode==='no-compression'){
  const value=await open({compression:false});await value.station.call('BootNotification',boot);check(!value.station.negotiatedCompression,'Unexpected compression');await value.station.call('Heartbeat',{});checks++;
 }else if(mode==='pending' || mode==='rejected'){
  fixture.bootResponses=[{status:mode==='pending'?'Pending':'Rejected',intervalSeconds:10},{status:'Accepted',intervalSeconds:60}];
  const value=await open();const reply=await value.station.call('BootNotification',boot);check(reply.payload.status===fixture.bootResponses[0].status,'Wrong registration');
  await fault(()=>value.station.call('Heartbeat',{}),'RPC_CALL_ERROR',true,'SecurityError');
  await fault(()=>value.station.call('BootNotification',boot),'RPC_CALL_ERROR',true,'SecurityError');
  clock.advanceLogicalMs(10000);const next=await value.station.call('BootNotification',boot);check(next.payload.status==='Accepted','Retry not accepted');
 }else if(mode==='zero-interval'){
  fixture.bootResponses=[{status:'Pending',intervalSeconds:0},{status:'Accepted',intervalSeconds:0}];
  const value=await open();await value.station.call('BootNotification',boot);await fault(()=>value.station.call('BootNotification',boot),'RPC_CALL_ERROR',true,'SecurityError');
  clock.advanceLogicalMs(1000);const result=await value.station.call('BootNotification',boot);check(result.payload.interval===0,'Zero negative fixture absent');check(value.state.summary().diagnostics.includes('UNSUPPORTED_ACCEPTED_ZERO_INTERVAL'),'Unsupported timing not diagnosed');
 }else if(mode==='identities'){
  fixture.identities=[{alias:'driver',decision:'Accepted',validUntil:'2026-12-26T00:00:02.000Z',cacheExpiry:'2026-12-25T00:00:00.000Z',evseIds:null},{alias:'blocked',decision:'Blocked',validUntil:null,cacheExpiry:null,evseIds:null}];
  const value=await accepted();
  const same=await value.station.call('Authorize',{idToken:{...token,idToken:token.idToken.toUpperCase()}});check((same.payload.idTokenInfo as any).status==='Accepted','Typed case equality failed');check((same.payload.idTokenInfo as any).evseId===undefined,'Unrestricted permission did not omit list');
  const other=await value.station.call('Authorize',{idToken:{...token,type:'Central'}});check((other.payload.idTokenInfo as any).status==='Unknown','Wrong type silently matched');
  const blocked=await value.station.call('Authorize',{idToken:ids.wireToken('blocked')});check((blocked.payload.idTokenInfo as any).status==='Blocked','Business rejection not normal');
  clock.advanceLogicalMs(2000);const expired=await value.station.call('Authorize',{idToken:token});check((expired.payload.idTokenInfo as any).status==='Expired','Token expiry not derived');
 }else if(mode==='concurrent'){
  const value=await accepted();await value.station.call('Authorize',{idToken:token});
  await value.station.call('TransactionEvent',event('Started',0,ids.wireTransactionId('one'),1001));
  const response=await value.station.call('TransactionEvent',event('Started',0,ids.wireTransactionId('two'),1001));
  check((response.payload.idTokenInfo as any).status==='ConcurrentTx','No actual-busy rejection');const summary=value.state.summary();
  check(summary.activeTransaction==='observed-transaction-1','Rejected transaction replaced original');check(summary.transactions[1].accepted===false,'Rejected transaction accepted');
 }else if(mode==='semantic-event'){
  const value=await accepted();await value.station.call('Authorize',{idToken:token});const request=event('Started',0,ids.wireTransactionId('one'),1001);request.evse={id:2,connectorId:1};
  const response=await value.station.call('TransactionEvent',request);check(response.responseValidation.valid,'Semantic fault did not receive normal result');const summary=value.state.summary();
  check(summary.activeTransaction===null,'Wrong topology became active');check(summary.transactions[0].diagnostics.includes('UNSUPPORTED_EVENT_TOPOLOGY'),'Semantic diagnostic missing');
 }else if(mode==='duplicate-events'){
  const value=await accepted();await value.station.call('Authorize',{idToken:token});const start=event('Started',0,ids.wireTransactionId('one'),1001);
  await value.station.call('TransactionEvent',start);await value.station.call('TransactionEvent',{...start,offline:true});
  check(value.state.summary().transactions[0].eventCount===1,'Permitted replay doubled event');
  await value.station.call('TransactionEvent',{...start,offline:true,triggerReason:'CablePluggedIn'});
  check(value.state.summary().transactions[0].diagnostics.includes('CONFLICTING_EVENT_REDELIVERY'),'Conflicting duplicate not diagnosed');
 }else if(mode==='serialization'){
  let active=0,maximum=0;
  counterpartHooks.onCall=async action=>{
   if(action==='BootNotification')return {kind:'Result',payload:{status:'Accepted',currentTime:clock.logicalNowIso(),interval:60}};
   active++;maximum=Math.max(maximum,active);await wait(15);active--;return {kind:'Result',payload:{currentTime:clock.logicalNowIso()}};
  };
  const value=await open();await value.station.call('BootNotification',boot);
  // Outbound observation count establishes actual same-direction serialization.
  const jobs=Array.from({length:8},()=>value.station.call('Heartbeat',{}));
  await fault(()=>value.station.call('Heartbeat',{}),'OUTSTANDING_LIMIT',false);
  const results=await Promise.all(jobs);check(results.length===8,'Queued calls lost');check(maximum===1,'Counterpart handlers overlapped');
  const calls=observations.filter(item=>item.role==='Station' && item.direction==='Outbound' && item.frame?.[0]===2);
  const replies=observations.filter(item=>item.role==='Station' && item.direction==='Inbound' && item.frame?.[0]===3);
  check(new Set(calls.map(item=>item.messageId)).size===9,'Message IDs reused');
  for(let i=1;i<calls.length;i++)check(calls[i].monotonicMs>=replies[i-1].monotonicMs,'Outgoing calls pipelined');
 }else if(mode==='timeout'){
  const value=await open({counterpartHooks:{...counterpartHooks,onCall:async(action:string)=>action==='BootNotification'?{kind:'Result',payload:{status:'Accepted',currentTime:clock.logicalNowIso(),interval:60}}:{kind:'Drop'}}});
  await value.station.call('BootNotification',boot);const before=clock.monotonicNowMs();clock.advanceLogicalMs(600000);
  await fault(()=>value.station.call('Heartbeat',{}, {deadlineMonotonicMs:before+90}),'MESSAGE_TIMEOUT',true);
  check(clock.monotonicNowMs()-before>=70,'Logical advance accelerated timeout');
 }else if(mode==='queued-deadline'){
  const value=await open({counterpartHooks:{...counterpartHooks,onCall:async(action:string)=>action==='BootNotification'?{kind:'Result',payload:{status:'Accepted',currentTime:clock.logicalNowIso(),interval:60}}:{kind:'Result',payload:{currentTime:clock.logicalNowIso()},delayMs:120}}});
  await value.station.call('BootNotification',boot);const first=value.station.call('Heartbeat',{});
  await fault(()=>value.station.call('Heartbeat',{}, {deadlineMonotonicMs:clock.monotonicNowMs()+40}),'MESSAGE_TIMEOUT',false);
  await first;check(observations.filter(item=>item.role==='Station' && item.stage==='Written' && item.action==='Heartbeat').length===1,'Expired queued call written');
 }else if(mode==='authority'){
  const value=await accepted();let allowed=true;const before=observations.length;
  await fault(()=>value.station.call('Heartbeat',{}, {beforeDispatch:async()=>{allowed=false;throw new Ocpp201TransportFault('DISPATCH_REVOKED');}}),'DISPATCH_REVOKED',false);
  check(!allowed && observations.length===before,'Revoked call reached wire');
 }else if(mode==='source-failure'){
  const value=await accepted();validator.validateApprovedAction=()=>{throw new Ocpp201TransportFault('PINNED_SOURCE_CHANGED');};const before=observations.length;
  await fault(()=>value.station.call('Heartbeat',{}),'PINNED_SOURCE_CHANGED',false);check(observations.length===before,'Unavailable source reached wire');
 }else if(mode==='recording-failure'){
  const value=await accepted();hooks.observe=async()=>{throw new Error('Owned recorder unavailable');};
  await fault(()=>value.station.call('Heartbeat',{}),'RECORDING_FAILED',true);check(!value.station.isOpen,'Recorder failure retained readiness');
 }else if(mode==='reconnect'){
  const value=await accepted();await value.station.call('Authorize',{idToken:token});await value.station.call('TransactionEvent',event('Started',0,ids.wireTransactionId('one'),1001));const previous=value.station;
  await close();const second=await open({state:value.state,epoch:2});check(second.station.context.runId===previous.context.runId && second.station.epoch>previous.epoch,'Context/epoch not bound');
  await second.station.call('Heartbeat',{});check(second.state.summary().activeTransaction==='observed-transaction-1','Same owned state lost');
  const calls=observations.filter(item=>item.role==='Station' && item.frame?.[0]===2);check(new Set(calls.map(item=>item.messageId)).size===calls.length,'IDs reused across epochs');
 }else if(mode==='wrong-context'){
  await fault(()=>open({protocol:'OCPP 1.6'}),'EXPLICIT_OWNED_CONTEXT_REQUIRED',false);
  const value=await accepted();await close();await fault(()=>open({state:value.state,epoch:2,context:{...context,runId:'foreign-run'}}),'OWNED_RECONNECT_CONTEXT_INVALID',false);
 }else if(mode==='unknown-actions'){
  await accepted();await wire(JSON.stringify([2,'owned-known','Reset',{}]));await wire(JSON.stringify([2,'owned-unknown','OriginalUnknown',{}]));
  const errors=observations.filter(item=>item.role==='CSMS' && item.direction==='Outbound' && item.frame?.[0]===4).map(item=>item.frame?.[2]);
  check(errors.includes('NotSupported') && errors.includes('NotImplemented'),'Action classification wrong');
 }else if(mode==='unknown-type'){
  const value=await accepted();const before=observations.filter(item=>item.role==='CSMS' && item.direction==='Outbound').length;
  await wire(JSON.stringify([99,{arbitrary:'ignored'},'removed-extension']));
  check(observations.some(item=>item.reason==='UNKNOWN_MESSAGE_TYPE' && item.frame===null),'Unknown type not ignored');
  check(observations.filter(item=>item.role==='CSMS' && item.direction==='Outbound').length===before,'Unknown type emitted reply');await value.station.call('Heartbeat',{});checks++;
 }else if(mode==='schema-errors'){
  await accepted();for(const [id,action,payload] of [['required','Authorize',{}],['additional','Heartbeat',{extra:true}],['type','Authorize',{idToken:false}],['format','StatusNotification',{timestamp:'bad-time',connectorStatus:'Available',evseId:1,connectorId:1}]])await wire(JSON.stringify([2,'owned-'+id,action,payload]));
  const codes=observations.filter(item=>item.role==='CSMS' && item.direction==='Outbound' && item.frame?.[0]===4).map(item=>item.frame?.[2]);
  check(codes[0]==='ProtocolError' && codes[1]==='ProtocolError' && codes[2]==='TypeConstraintViolation' && codes[3]==='PropertyConstraintViolation','Schema error classes wrong');
 }else if(mode==='fragmentation' || mode==='boundary'){
  await accepted();const socket=(connection!.station as any).socket;
  let text=JSON.stringify([2,'owned-fragment','OriginalUnknown',{text:'नमस्ते ⚡'}]);
  if(mode==='boundary'){
   const empty=JSON.stringify([2,'owned-boundary','OriginalUnknown',{text:''}]);const count=Math.floor((65536-Buffer.byteLength(empty))/2);
   text=JSON.stringify([2,'owned-boundary','OriginalUnknown',{text:'é'.repeat(count)+'a'.repeat(65536-Buffer.byteLength(empty)-count*2)}]);check(Buffer.byteLength(text)===65536,'Boundary fixture not exact');
  }
  if(mode==='fragmentation'){
   const bytes=Buffer.from(text),cut=Math.floor(bytes.length/2);
   await new Promise<void>((resolve,reject)=>socket.send(bytes.subarray(0,cut),{binary:false,fin:false,compress:true},(error:any)=>error?reject(error):resolve()));
   await new Promise<void>((resolve,reject)=>socket.send(bytes.subarray(cut),{binary:false,fin:true,compress:true},(error:any)=>error?reject(error):resolve()));await wait(40);
  }else await wire(text);
  check(observations.some(item=>item.role==='CSMS' && item.direction==='Outbound' && item.frame?.[0]===4 && item.frame[2]==='NotImplemented'),'Bounded text not decoded as one RPC frame');
 }else if(['oversize','invalid-utf8','malformed','binary'].includes(mode)){
  await accepted();const socket=(connection!.station as any).socket;let closeCode=0;socket.once('close',(code:number)=>{closeCode=code;});
  const data=mode==='oversize'?'é'.repeat(35840):mode==='invalid-utf8'?Buffer.from([0xc3,0x28]):mode==='binary'?Buffer.from('original'):'{invalid';
  await wire(data,mode==='binary');await wait(60);
  check(closeCode===(mode==='oversize'?1009:mode==='binary'?1003:1007),'Wrong transport refusal close code');
  check(!connection!.station.isOpen,'Invalid input retained readiness');
 }else if(mode==='duplicate-reply'){
  const value=await accepted();const response=await value.station.call('Heartbeat',{});const before=observations.length;
  // An old station-directed result cannot satisfy a new call. Inject it from
  // the private counterpart socket through the actual owned server.
  const written=observations.find(item=>item.role==='CSMS' && item.direction==='Outbound' && item.messageId===response.messageId);
  check(!!written,'Original reply absent');
  // Parser plus an actual unknown response from station tests no accidental
  // cross-direction matching; ordinary Station call IDs remain independent.
  await wire(JSON.stringify([3,response.messageId,{currentTime:clock.logicalNowIso()}]));
  check(observations.slice(before).some(item=>item.reason==='UNMATCHED_OR_LATE_REPLY'),'Cross-direction reply matched');
 }else if(mode==='inventory'){
  check(OCPP201_KNOWN_ACTION_NAMES.length===64 && new Set(OCPP201_KNOWN_ACTION_NAMES).size===64,'Known action inventory invalid');
  check(parseOcpp201Frame('[88,{"ignore":true}]')===null,'Unknown type parser mismatch');
  let denied=false;try{parseOcpp201Frame('[4,"id","FormationViolation","",{}]');}catch{denied=true;}check(denied,'1.6 error spelling accepted');
 }else if(mode==='written-proof'){
  let sequence=0,seenWritten=false,proofSequence:string|null=null;
  hooks.observe=async value=>{observations.push(value);return {frameSequence:String(++sequence)};};
  const value=await accepted();const result=await value.station.call('Heartbeat',{}, {onWritten:async proof=>{
   check(proof.requestValidation.valid && proof.epoch===1,'Invalid written proof');
   check(observations.some(item=>item.role==='Station' && item.stage==='Written' && item.messageId===proof.messageId),'Proof preceded observed write');
   await wait(30);seenWritten=true;proofSequence=proof.captureSequence;
  }});
  check(seenWritten && result.requestCaptureSequence===proofSequence && proofSequence!==null,'Reply bypassed write persistence');
  check(result.responseCaptureSequence!==null && result.responseCaptureSequence!==undefined,'Response source sequence missing');
 }else if(mode==='written-failure'){
  const value=await accepted();await fault(()=>value.station.call('Heartbeat',{}, {onWritten:async()=>{throw new Error('Owned journal failed');}}),'RECORDING_FAILED',true);
  check(!value.station.isOpen,'Failed Written journal retained readiness');
 }else if(mode==='fragment-limit'){
  await accepted();const socket=(connection!.station as any).socket;let code=0;socket.once('close',(value:number)=>{code=value;});
  for(let index=0;index<65 && socket.readyState===WebSocket.OPEN;index++)await new Promise<void>((resolve,reject)=>socket.send(' ',{binary:false,fin:false,compress:false},(error:any)=>error?reject(error):resolve()));
  await wait(70);check(code===1008,'Fragment-count ceiling not enforced');check(!connection!.station.isOpen,'Fragment overflow retained readiness');
 }else if(mode==='crossing-call'){
  await controlled(async(peer,listen)=>{
   let pending='';listen((frame,socket)=>{
    if(frame[0]===2){pending=frame[1];socket.send(JSON.stringify([2,'owned-cross','OriginalUnknown',{}]));}
    else if(frame[0]===4){check(frame[1]==='owned-cross' && frame[2]==='NotImplemented','Crossing reply miscorrelated');socket.send(JSON.stringify([3,pending,{currentTime:clock.logicalNowIso()}]));}
   });
   const result=await peer.call('Heartbeat',{});check(result.payload.currentTime===clock.logicalNowIso(),'Crossing CALL consumed original reply');
  });
 }else if(mode==='late-reply'){
  await controlled(async(peer,listen)=>{
   let ordinal=0;listen((frame,socket)=>{if(frame[0]!==2)return;const delay=++ordinal===1?120:200;setTimeout(()=>{if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify([3,frame[1],{currentTime:clock.logicalNowIso()}]));},delay);});
   await fault(()=>peer.call('Heartbeat',{}, {deadlineMonotonicMs:clock.monotonicNowMs()+40}),'MESSAGE_TIMEOUT',true);
   const next=await peer.call('Heartbeat',{});check(next.responseValidation.valid,'New call did not resolve');
   check(observations.some(item=>item.reason==='UNMATCHED_OR_LATE_REPLY'),'Late reply not retained as unmatched');
  });
 }else if(mode==='invalid-response'){
  await controlled(async(peer,listen)=>{
   listen((frame,socket)=>{if(frame[0]===2)socket.send(JSON.stringify([3,frame[1],{currentTime:'invalid-date'}]));});
   await fault(()=>peer.call('Heartbeat',{}),'PropertyConstraintViolation',true);
   check(observations.some(item=>item.stage==='Rejected' && item.validation?.valid===false),'Invalid response not observed');
  });
 }else if(mode==='global-crossing-limit'){
  await controlled(async(peer,listen)=>{
   listen((frame,socket)=>{if(frame[0]===2)socket.send(JSON.stringify([2,'owned-cross-overflow','OriginalUnknown',{}]));});
   const jobs=Array.from({length:8},()=>peer.call('Heartbeat',{}).then(()=>null,error=>error));
   const results=await Promise.all(jobs);
   check(results.every(error=>error instanceof Ocpp201TransportFault && error.code==='OUTSTANDING_LIMIT'),'Global crossing ceiling did not terminate original pending set');
   check(observations.some(item=>item.stage==='Rejected' && item.reason==='OUTSTANDING_LIMIT'),'Crossing ninth request not rejected');
   check(!peer.isOpen,'Global outstanding overflow retained readiness');
  });
 }else if(mode==='boot-plan-boundary'){
  fixture.bootResponses=Array.from({length:64},(_,index)=>({status:index===63?'Accepted' as const:'Pending' as const,intervalSeconds:index===63?60:10}));
  const value=await open();
  for(let index=0;index<64;index++){
   const reply=await value.station.call('BootNotification',boot);check(reply.payload.status===(index===63?'Accepted':'Pending'),'Admitted boot-plan boundary did not execute');
   if(index<63)clock.advanceLogicalMs(10000);
  }
  check(value.state.summary().registration==='Accepted','Final bounded boot did not register');await close();
  fixture.bootResponses=[...fixture.bootResponses,{status:'Pending',intervalSeconds:10}];
  await fault(()=>open(),'REFERENCE_FIXTURE_INVALID',false);
 }else if(mode==='received-proof-time'){
  const value=await accepted();let observedAt:string|null=null;
  hooks.observe=async observation=>{
   observations.push(observation);
   if(observation.direction==='Inbound' && observation.stage==='Received' && observation.action==='Heartbeat'){
    observedAt=observation.wallTimestamp;await wait(45);return {frameSequence:'81'};
   }
  };
  const before=clock.monotonicNowMs(),reply=await value.station.call('Heartbeat',{});
  check(observedAt!==null && reply.receivedAt===observedAt,'Returned acknowledgment timestamp differs from original receive observation');
  check(clock.monotonicNowMs()-before>=35,'Receipt persistence delay not exercised');
  check(reply.responseCaptureSequence==='81','Receive source receipt lost');
 }else throw new Error('Unknown owned qualification case.');
 await close();
 console.log(JSON.stringify({ok:true,mode,checks,closed:true,ownedClosures:closes,validationCalls:validator.validationCalls,observations:observations.length,protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,phase:'isolated-transport-counterpart',platformIntegrated:false}));
}
main().catch(async error=>{try{await close();}catch{}console.log(JSON.stringify({ok:false,mode,checks,code:error instanceof Ocpp201TransportFault?error.code:'QUALIFICATION_FAILED',message:error instanceof Ocpp201TransportFault?'Bounded transport case failed.':error instanceof Error?error.message:'Unknown failure',platformIntegrated:false}));process.exitCode=1;});
