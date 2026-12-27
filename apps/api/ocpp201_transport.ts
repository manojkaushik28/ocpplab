/** Separate owned 2.0.1 transport. Raw observations remain ephemeral. */
import WebSocket from 'ws';
import {OCPP201_INTERNAL_ACTIONS,OCPP201_INTERNAL_PROTOCOL,OCPP201_INTERNAL_BASELINE,OCPP201_LOCAL_LIMITS,
 type Ocpp201Clock,type Ocpp201ValidationPort,type Ocpp201PayloadVerdict,type Ocpp201Frame,type Ocpp201Role,
 type Ocpp201InternalAction,type Ocpp201Object,type Ocpp201RpcCode,type Ocpp201PeerPort,type Ocpp201PeerHooks,
 type Ocpp201CallOptions,type Ocpp201CallResult,type Ocpp201IdentityPort,type Ocpp201WireObservation,type Ocpp201OwnedContext} from '../../packages/contracts/ocpp201_runtime';

// Names are metadata, not schema bodies or execution authority. Tests compare
// this inventory with the exact pinned candidate's request-schema names.
export const OCPP201_KNOWN_ACTION_NAMES=['Authorize','BootNotification','CancelReservation','CertificateSigned','ChangeAvailability','ClearCache','ClearChargingProfile','ClearDisplayMessage','ClearedChargingLimit','ClearVariableMonitoring','CostUpdated','CustomerInformation','DataTransfer','DeleteCertificate','FirmwareStatusNotification','Get15118EVCertificate','GetBaseReport','GetCertificateStatus','GetChargingProfiles','GetCompositeSchedule','GetDisplayMessages','GetInstalledCertificateIds','GetLocalListVersion','GetLog','GetMonitoringReport','GetReport','GetTransactionStatus','GetVariables','Heartbeat','InstallCertificate','LogStatusNotification','MeterValues','NotifyChargingLimit','NotifyCustomerInformation','NotifyDisplayMessages','NotifyEVChargingNeeds','NotifyEVChargingSchedule','NotifyEvent','NotifyMonitoringReport','NotifyReport','PublishFirmware','PublishFirmwareStatusNotification','ReportChargingProfiles','RequestStartTransaction','RequestStopTransaction','ReservationStatusUpdate','ReserveNow','Reset','SecurityEventNotification','SendLocalList','SetChargingProfile','SetDisplayMessage','SetMonitoringBase','SetMonitoringLevel','SetNetworkProfile','SetVariableMonitoring','SetVariables','SignCertificate','StatusNotification','TransactionEvent','TriggerMessage','UnlockConnector','UnpublishFirmware','UpdateFirmware'] as const;
const RPC_CODES=['NotImplemented','NotSupported','InternalError','ProtocolError','SecurityError','FormatViolation','PropertyConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation','RpcFrameworkError','GenericError'];
const selected=(action:string):action is Ocpp201InternalAction=>(OCPP201_INTERNAL_ACTIONS as readonly string[]).includes(action);
const object=(value:unknown):value is Ocpp201Object=>value!==null && typeof value==='object' && !Array.isArray(value);
const MAX_RECEIPTS=64,MAX_RECEIPT_BYTES=524288,MAX_HISTORY=4096;
export function ownedOcpp201Context(value:Ocpp201OwnedContext):Ocpp201OwnedContext{
 if(!value || Object.keys(value).sort().join(',')!=='environmentId,runId,stationId,workspaceId' || Object.values(value).some(item=>typeof item!=='string' || item.length<1 || item.length>128))throw new Ocpp201TransportFault('OWNED_CONTEXT_INVALID');
 return Object.freeze({...value});
}
export class Ocpp201TransportFault extends Error {
 constructor(public readonly code:string,public readonly written=false,public readonly rpcCode:Ocpp201RpcCode|null=null){super('Owned OCPP 2.0.1 transport: '+code);}
}
type Job={action:Ocpp201InternalAction;payload:Ocpp201Object;deadline:number;options:Ocpp201CallOptions;
 resolve:(value:Ocpp201CallResult)=>void;reject:(error:unknown)=>void;timer:ReturnType<typeof setTimeout>;
 id:string|null;requestValidation:Ocpp201PayloadVerdict|null;writtenAt:string;captureSequence:string|null;written:boolean;settled:boolean;writeDone:Promise<void>};
export type Ocpp201PeerConfiguration={protocol:string;baselineId:string;role:Ocpp201Role;stationIdentity:string;epoch:number;
 context:Ocpp201OwnedContext;
 validation:Ocpp201ValidationPort;clock:Ocpp201Clock;identities:Ocpp201IdentityPort;hooks?:Ocpp201PeerHooks;
 /** Same owned runtime supplies this set across reconnect, never a global cache. */
 messageIds?:Set<string>};

function structure(value:unknown,depth=0):number{
 if(depth>16)throw new Ocpp201TransportFault('FRAME_STRUCTURE_LIMIT');
 if(value===null || typeof value!=='object')return 1;
 let count=1;for(const child of Object.values(value)){count+=structure(child,depth+1);if(count>4096)throw new Ocpp201TransportFault('FRAME_STRUCTURE_LIMIT');}return count;
}
/** Unknown message types are ignored before interpreting any other member. */
export function parseOcpp201Frame(text:string):Ocpp201Frame|null {
 if(Buffer.byteLength(text,'utf8')>OCPP201_LOCAL_LIMITS.expandedTextBytes)throw new Ocpp201TransportFault('FRAME_LIMIT');
 let frame:unknown;try{frame=JSON.parse(text);}catch{throw new Ocpp201TransportFault('FormatViolation');}
 if(!Array.isArray(frame) || frame.length===0)throw new Ocpp201TransportFault('RpcFrameworkError');
 if(![2,3,4].includes(frame[0]))return null;
 structure(frame);
 if(typeof frame[1]!=='string' || frame[1].length<1 || frame[1].length>36 || /[\x00-\x1f\x7f]/.test(frame[1]))throw new Ocpp201TransportFault('RpcFrameworkError');
 if(frame[0]===2 && frame.length===4 && typeof frame[2]==='string' && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(frame[2]) && object(frame[3]))return frame as Ocpp201Frame;
 if(frame[0]===3 && frame.length===3 && object(frame[2]))return frame as Ocpp201Frame;
 if(frame[0]===4 && frame.length===5 && RPC_CODES.includes(frame[2]) && typeof frame[3]==='string' && frame[3].length<=512 && object(frame[4]))return frame as Ocpp201Frame;
 throw new Ocpp201TransportFault('RpcFrameworkError');
}

export class Ocpp201Peer implements Ocpp201PeerPort {
 readonly role:Ocpp201Role;readonly epoch:number;
 readonly context:Ocpp201OwnedContext;
 private hooks:Ocpp201PeerHooks;private queue:Job[]=[];private active:Job|null=null;
 private closed=false;private inboundBusy=false;private inboundUntil=0;private incomingOrdinal=0;private receipts=0;private receiptBytes=0;
 private receiving:Promise<void>=Promise.resolve();private recording:Promise<void>=Promise.resolve();
 private seen=new Set<string>();private ids:Set<string>;private closing:Promise<void>|null=null;
 private delays=new Set<()=>void>();
 constructor(private socket:WebSocket,private config:Ocpp201PeerConfiguration){
  const address=(socket as any)._socket?.remoteAddress;
  if(config.protocol!==OCPP201_INTERNAL_PROTOCOL || config.baselineId!==OCPP201_INTERNAL_BASELINE || !['Station','CSMS'].includes(config.role) ||
    !/^[A-Za-z0-9_.-]{1,64}$/.test(config.stationIdentity) || !Number.isSafeInteger(config.epoch) || config.epoch<1 ||
    socket.readyState!==WebSocket.OPEN || socket.protocol!=='ocpp2.0.1' || !['127.0.0.1','::ffff:127.0.0.1'].includes(address))throw new Ocpp201TransportFault('EXPLICIT_OWNED_CONTEXT_REQUIRED');
  this.context=ownedOcpp201Context(config.context);this.role=config.role;this.epoch=config.epoch;this.hooks=config.hooks || {};this.ids=config.messageIds || new Set<string>();
  socket.on('message',(bytes,binary)=>{
   if(this.closed)return;
   const data=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes as any),size=data.length;
   if(binary){this.fail('BINARY_NOT_SUPPORTED',1003);return;}
   if(size>OCPP201_LOCAL_LIMITS.expandedTextBytes || ++this.receipts>MAX_RECEIPTS || (this.receiptBytes+=size)>MAX_RECEIPT_BYTES){this.fail('RECEIVE_QUEUE_LIMIT',1009);return;}
   // ws validates incoming UTF-8 before emitting a text message; do not disable
   // that validator or accept a replacement-character decode as proof.
   this.receiving=this.receiving.then(()=>this.receive(data.toString('utf8'))).catch(()=>this.fail('RECORDING_OR_RECEIVE_FAILED',1011)).finally(()=>{this.receipts--;this.receiptBytes-=size;});
  });
  socket.on('error',()=>this.fail('SOCKET_ERROR'));
  socket.on('close',()=>this.fail('CONNECTION_CLOSED'));
 }
 get isOpen():boolean{return !this.closed && this.socket.readyState===WebSocket.OPEN;}
 get negotiatedCompression():boolean{return this.socket.extensions.split(',').some(value=>value.trim()==='permessage-deflate');}
 private now():number{return this.config.clock.monotonicNowMs();}
 private observe(direction:'Outbound'|'Inbound',stage:Ocpp201WireObservation['stage'],frame:Ocpp201Frame|null,action:string|null,validation:Ocpp201PayloadVerdict|null,reason:string|null,eventTimestamp?:string):Promise<string|null>{
  const observation:Ocpp201WireObservation={format:'local-ocpp201-wire-observation@1',role:this.role,epoch:this.epoch,context:{...this.context},direction,stage,
   wallTimestamp:eventTimestamp ?? new Date(this.config.clock.wallNowMs()).toISOString(),monotonicMs:this.now(),logicalTimestamp:this.config.clock.logicalNowIso(),
   action,messageId:frame?.[1] || null,frame:frame?JSON.parse(JSON.stringify(frame)):null,validation,reason};
  let sequence:string|null=null;
  this.recording=this.recording.then(async()=>{
   const receipt=this.hooks.observe?await this.hooks.observe(observation):undefined;
   if(receipt!==undefined){if(!receipt || Object.keys(receipt).length!==1 || typeof receipt.frameSequence!=='string' || !/^[1-9][0-9]{0,18}$/.test(receipt.frameSequence))throw new Ocpp201TransportFault('CAPTURE_RECEIPT_INVALID');sequence=receipt.frameSequence;}
  });
  return this.recording.then(()=>sequence);
 }
 private validate(action:Ocpp201InternalAction,payload:unknown,direction:'Request'|'Response'):Ocpp201PayloadVerdict {
  return this.config.validation.validateApprovedAction({protocol:this.config.protocol,baselineId:this.config.baselineId,action,direction},payload);
 }
 call(action:Ocpp201InternalAction,payload:Ocpp201Object,options:Ocpp201CallOptions={}):Promise<Ocpp201CallResult>{
  if(!this.isOpen)return Promise.reject(new Ocpp201TransportFault('CONNECTION_CLOSED'));
  if(this.role!=='Station' || !selected(action))return Promise.reject(new Ocpp201TransportFault('ACTION_NOT_APPROVED'));
  const now=this.now();
  if(this.queue.length+(this.active?1:0)+(this.inboundBusy && now<this.inboundUntil?1:0)>=OCPP201_LOCAL_LIMITS.outstandingRequests)return Promise.reject(new Ocpp201TransportFault('OUTSTANDING_LIMIT'));
  const deadline=options.deadlineMonotonicMs===undefined?now+OCPP201_LOCAL_LIMITS.messageTimeoutMs:Math.min(now+OCPP201_LOCAL_LIMITS.messageTimeoutMs,options.deadlineMonotonicMs);
  if(!Number.isFinite(deadline) || deadline<=now)return Promise.reject(new Ocpp201TransportFault('MESSAGE_TIMEOUT'));
  let snapshot:Ocpp201Object;try{const verdict=this.validate(action,payload,'Request');if(!verdict.valid)throw new Ocpp201TransportFault(verdict.code || 'ProtocolError');snapshot=JSON.parse(JSON.stringify(payload));}catch(error){return Promise.reject(error);}
  return new Promise<Ocpp201CallResult>((resolve,reject)=>{
   const job:Job={action,payload:snapshot,deadline,options,resolve,reject,timer:setTimeout(()=>this.expire(job),Math.max(1,deadline-this.now())),id:null,requestValidation:null,writtenAt:'',captureSequence:null,written:false,settled:false,writeDone:Promise.resolve()};
   this.queue.push(job);this.pump();
  });
 }
 private expire(job:Job):void{
  if(job.settled)return;
  const remaining=job.deadline-this.now();if(remaining>0){job.timer=setTimeout(()=>this.expire(job),Math.max(1,remaining));return;}
  this.finish(job,new Ocpp201TransportFault('MESSAGE_TIMEOUT',job.written));
 }
 private finish(job:Job,error?:unknown,result?:Ocpp201CallResult):void{
  if(job.settled)return;job.settled=true;clearTimeout(job.timer);
  if(this.active===job)this.active=null;else this.queue=this.queue.filter(value=>value!==job);
  if(error)job.reject(error);else job.resolve(result!);this.pump();
 }
 private pump():void{
  if(this.active || !this.isOpen)return;
  const job=this.queue.shift();if(!job)return;
  this.active=job;
  job.writeDone=this.dispatch(job).catch(error=>{this.finish(job,error);});
 }
 private async dispatch(job:Job):Promise<void>{
  if(this.hooks.beforeDispatch)await this.hooks.beforeDispatch();
  if(job.options.beforeDispatch)await job.options.beforeDispatch();
  if(job.settled || !this.isOpen)return;
  if(this.now()>=job.deadline){this.expire(job);return;}
  const verdict=this.validate(job.action,job.payload,'Request');if(!verdict.valid)throw new Ocpp201TransportFault(verdict.code || 'ProtocolError');
  const id=this.config.identities.nextMessageId();
  if(typeof id!=='string' || id.length<1 || id.length>36 || /[\x00-\x1f\x7f]/.test(id) || this.ids.has(id))throw new Ocpp201TransportFault('MESSAGE_ID_REUSED');
  if(this.ids.size>=MAX_HISTORY)throw new Ocpp201TransportFault('MESSAGE_ID_HISTORY_LIMIT');
  this.ids.add(id);job.id=id;job.requestValidation=verdict;
  const frame:Ocpp201Frame=[2,id,job.action,job.payload];
  job.captureSequence=await this.write(frame,job.action,verdict,writtenAt=>{job.written=true;job.writtenAt=writtenAt;});
  try{if(job.options.onWritten)await job.options.onWritten({messageId:id,epoch:this.epoch,writtenAt:job.writtenAt,requestValidation:verdict,captureSequence:job.captureSequence});}
  catch{this.fail('RECORDING_FAILED',1011);throw new Ocpp201TransportFault('RECORDING_FAILED',true);}
 }
 private async write(frame:Ocpp201Frame,action:string|null,validation:Ocpp201PayloadVerdict|null,written?:(timestamp:string)=>void):Promise<string|null>{
  if(!this.isOpen)throw new Ocpp201TransportFault('CONNECTION_CLOSED');
  const text=JSON.stringify(frame);if(Buffer.byteLength(text,'utf8')>OCPP201_LOCAL_LIMITS.expandedTextBytes)throw new Ocpp201TransportFault('FRAME_LIMIT');
  let writtenAt='';
  await new Promise<void>((resolve,reject)=>this.socket.send(text,{binary:false,compress:true},error=>{if(error)reject(new Ocpp201TransportFault('WRITE_FAILED'));else{writtenAt=new Date(this.config.clock.wallNowMs()).toISOString();if(written)written(writtenAt);resolve();}}));
  try{return await this.observe('Outbound','Written',frame,action,validation,null,writtenAt);}catch{this.fail('RECORDING_FAILED',1011);throw new Ocpp201TransportFault('RECORDING_FAILED',true);}
 }
 private async receive(text:string):Promise<void>{
  if(this.closed)return;
  let frame:Ocpp201Frame|null;
  try{frame=parseOcpp201Frame(text);}catch(error){await this.observe('Inbound','Rejected',null,null,null,error instanceof Ocpp201TransportFault?error.code:'FormatViolation');this.fail('MALFORMED_FRAME',1007);return;}
  if(frame===null){await this.observe('Inbound','Ignored',null,null,null,'UNKNOWN_MESSAGE_TYPE');return;}
  if(frame[0]===2){
   if(this.inboundBusy && this.now()<this.inboundUntil){await this.observe('Inbound','Rejected',frame,frame[2],null,'SAME_DIRECTION_SERIALIZATION');this.fail('SAME_DIRECTION_SERIALIZATION',1008);return;}
   if(this.queue.length+(this.active?1:0)>=OCPP201_LOCAL_LIMITS.outstandingRequests){await this.observe('Inbound','Rejected',frame,frame[2],null,'OUTSTANDING_LIMIT');this.fail('OUTSTANDING_LIMIT',1008);return;}
   this.inboundBusy=true;this.inboundUntil=this.now()+OCPP201_LOCAL_LIMITS.messageTimeoutMs;const ordinal=++this.incomingOrdinal;
   void this.incoming(frame).catch(()=>this.fail('INCOMING_HANDLER_FAILED',1011)).finally(()=>{if(this.incomingOrdinal===ordinal)this.inboundBusy=false;});return;
  }
  const job=this.active;
  if(!job || frame[1]!==job.id || job.settled){await this.observe('Inbound','Ignored',frame,null,null,'UNMATCHED_OR_LATE_REPLY');return;}
  await job.writeDone;
  if(job.settled || this.now()>=job.deadline){await this.observe('Inbound','Ignored',frame,job.action,null,'LATE_REPLY');this.expire(job);return;}
  if(frame[0]===4){await this.observe('Inbound','Received',frame,job.action,null,'RPC_REJECTION');this.finish(job,new Ocpp201TransportFault('RPC_CALL_ERROR',job.written,frame[2]));return;}
  const verdict=this.validate(job.action,frame[2],'Response');
  const receivedAt=new Date(this.config.clock.wallNowMs()).toISOString();
  const responseSequence=await this.observe('Inbound',verdict.valid?'Received':'Rejected',frame,job.action,verdict,verdict.valid?null:'SCHEMA_REJECTED',receivedAt);
  if(!verdict.valid){this.finish(job,new Ocpp201TransportFault(verdict.code || 'ProtocolError',job.written));return;}
  this.finish(job,undefined,{payload:frame[2],messageId:frame[1],epoch:this.epoch,writtenAt:job.writtenAt,receivedAt,requestValidation:job.requestValidation!,responseValidation:verdict,requestCaptureSequence:job.captureSequence,responseCaptureSequence:responseSequence});
 }
 private async incoming(frame:Extract<Ocpp201Frame,[2,string,string,Ocpp201Object]>):Promise<void>{
  const action=frame[2];
  if(this.seen.has(frame[1])){await this.observe('Inbound','Rejected',frame,action,null,'REUSED_INBOUND_ID');this.fail('REUSED_INBOUND_ID',1008);return;}
  if(this.seen.size>=MAX_HISTORY){this.fail('MESSAGE_ID_HISTORY_LIMIT',1008);return;}this.seen.add(frame[1]);
  if(!selected(action) || this.role!=='CSMS'){
   await this.observe('Inbound','Received',frame,action,null,'ACTION_NOT_SELECTED_FOR_ROLE');
   const known=(OCPP201_KNOWN_ACTION_NAMES as readonly string[]).includes(action);
   await this.write([4,frame[1],known?'NotSupported':'NotImplemented','Action is outside the selected local role.',{}],action,null);return;
  }
  const verdict=this.validate(action,frame[3],'Request');
  await this.observe('Inbound',verdict.valid?'Received':'Rejected',frame,action,verdict,verdict.valid?null:'SCHEMA_REJECTED');
  if(!verdict.valid){await this.write([4,frame[1],verdict.code as Ocpp201RpcCode,'Payload does not match the selected schema.',{}],action,null);return;}
  if(this.hooks.beforeDispatch)await this.hooks.beforeDispatch();
  const plan=this.hooks.onCall?await this.hooks.onCall(action,frame[3],{epoch:this.epoch,messageId:frame[1],wallTimestamp:new Date(this.config.clock.wallNowMs()).toISOString(),logicalTimestamp:this.config.clock.logicalNowIso()}):{kind:'Error' as const,code:'NotSupported' as const};
  if(plan.kind==='Drop')return;
  if(plan.delayMs!==undefined){
   if(!Number.isInteger(plan.delayMs) || plan.delayMs<0 || plan.delayMs>OCPP201_LOCAL_LIMITS.stepTimeoutMs)throw new Ocpp201TransportFault('REPLY_DELAY_INVALID');
   await new Promise<void>(resolve=>{const done=()=>{clearTimeout(timer);this.delays.delete(done);resolve();};const timer=setTimeout(done,plan.delayMs);this.delays.add(done);});
  }
  if(!this.isOpen)return;
  if(this.hooks.beforeDispatch)await this.hooks.beforeDispatch();
  if(plan.kind==='Error'){if(!RPC_CODES.includes(plan.code))throw new Ocpp201TransportFault('RPC_ERROR_CODE_INVALID');await this.write([4,frame[1],plan.code,'Selected local operation was rejected.',{}],action,null);return;}
  const response=this.validate(action,plan.payload,'Response');if(!response.valid)throw new Ocpp201TransportFault('RESPONSE_SCHEMA_INVALID');
  await this.write([3,frame[1],plan.payload],action,response);
 }
 private fail(reason:string,closeCode?:number):void{
  if(this.closed)return;this.closed=true;
  for(const cancel of this.delays)cancel();this.delays.clear();
  const jobs=[...(this.active?[this.active]:[]),...this.queue];this.active=null;this.queue=[];
  for(const job of jobs)this.finish(job,new Ocpp201TransportFault(reason,job.written));
  if(closeCode && this.socket.readyState===WebSocket.OPEN)this.socket.close(closeCode,'Owned local transport closed.');
  if(this.hooks.onClosed)this.hooks.onClosed(reason);
 }
 async drain():Promise<void>{
  await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Ocpp201TransportFault('RECORDING_DRAIN_TIMEOUT')),1000);
   Promise.all([this.receiving,this.recording]).then(()=>{clearTimeout(timer);resolve();},error=>{clearTimeout(timer);reject(error);});});
 }
 close(_reason='OWNED_CLEANUP'):Promise<void>{
  if(this.closing)return this.closing;
  this.closing=new Promise<void>((resolve,reject)=>{
   this.fail('CONNECTION_CLOSED');
   if(this.socket.readyState===WebSocket.CLOSED){resolve();return;}
   const timer=setTimeout(()=>{this.socket.terminate();reject(new Ocpp201TransportFault('CLEANUP_FORCED'));},1000);
   this.socket.once('close',()=>{clearTimeout(timer);resolve();});
   this.socket.close(1000,'Owned local cleanup.');
  });return this.closing;
 }
}
