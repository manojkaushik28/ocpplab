import {RuntimeNewWorkSeal,requireRuntimeNewWorkSeal} from './runtime-new-work';
/** Separate device-profile peer; runtime activation remains explicit. Does not alter the old five-action peer. */
import WebSocket from 'ws';
import {OCPP201_LOCAL_LIMITS,type Ocpp201Clock,type Ocpp201PayloadVerdict,type Ocpp201Frame,type Ocpp201Role,type Ocpp201Object,type Ocpp201RpcCode,type Ocpp201IdentityPort,type Ocpp201WireObservation,type Ocpp201OwnedContext} from '../../../packages/contracts/ocpp201_runtime';
import {Ocpp201TransportFault,ownedOcpp201Context,parseOcpp201Frame,OCPP201_KNOWN_ACTION_NAMES} from '../ocpp201_transport';
import {DEVICE_PROFILE,DEVICE_PROTOCOL,DEVICE_BASELINE,allowedForRole,type DeviceAction} from './profile';
import type {DeviceIncoming,DeviceCallOptions,DeviceCallResult,DevicePeerConfiguration,DevicePeerHooks,DevicePeerPort} from './transport-types';
import type {SourceRef} from './types';
const RPC_CODES=['NotImplemented','NotSupported','InternalError','ProtocolError','SecurityError','FormatViolation','PropertyConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation','RpcFrameworkError','GenericError'];
const MAX_RECEIPTS=64,MAX_RECEIPT_BYTES=524288,MAX_HISTORY=4096;
const validSource=(v:any):v is SourceRef=>!!v&&Object.keys(v).sort().join(',')==='classification,fingerprint,id,kind'&&typeof v.kind==='string'&&/^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(v.kind)&&typeof v.id==='string'&&/^[A-Za-z0-9:_.-]{1,128}$/.test(v.id)&&/^[a-f0-9]{64}$/.test(v.fingerprint)&&['VolatileFixture','RetainedPort'].includes(v.classification);
type Job={action:DeviceAction;payload:Ocpp201Object;deadline:number;options:DeviceCallOptions;
 resolve:(value:DeviceCallResult)=>void;reject:(error:unknown)=>void;timer:ReturnType<typeof setTimeout>;
 id:string|null;requestValidation:Ocpp201PayloadVerdict|null;writtenAt:string;captureSequence:string|null;written:boolean;sendStarted:boolean;callbackCompleted:boolean;settled:boolean;replyIngress:object|null;writeDone:Promise<void>};
export class Device201Peer implements DevicePeerPort {
 readonly role:Ocpp201Role;readonly epoch:number;
 readonly context:Ocpp201OwnedContext;
 private readonly newWorkSeal:RuntimeNewWorkSeal|undefined;
 private hooks:DevicePeerHooks;private queue:Job[]=[];private active:Job|null=null;
 private closed=false;private inboundBusy=false;private inboundUntil=0;private incomingOrdinal=0;private receipts=0;private receiptBytes=0;private recordings=0;
 private receiving:Promise<void>=Promise.resolve();private recording:Promise<void>=Promise.resolve();
 private seen=new Set<string>();private ids:Set<string>;private closing:Promise<void>|null=null;
 private delays=new Set<()=>void>();
 private orphanedSends=new Set<Job>();private pendingWrites=new Set<Promise<string|null>>();
 private sources=new Map<string,SourceRef>();private stamps=new Map<string,string>();
 constructor(private socket:WebSocket,private config:DevicePeerConfiguration){
  const originalSeal=config.newWorkSeal;this.newWorkSeal=originalSeal===undefined?undefined:requireRuntimeNewWorkSeal(originalSeal);this.newWorkSeal?.assertOpen();
  const address=(socket as any)._socket?.remoteAddress;
  if(config.protocol!==DEVICE_PROTOCOL || config.baselineId!==DEVICE_BASELINE || !['Station','CSMS'].includes(config.role) ||
    !/^[A-Za-z0-9_.-]{1,64}$/.test(config.stationIdentity) || !Number.isSafeInteger(config.epoch) || config.epoch<1 ||
    config.profile!==DEVICE_PROFILE || !config.hooks || ['observe','beforeDispatch','onReceive','onCall','onReplyWritten'].some(key=>typeof (config.hooks as any)[key]!=='function') || socket.readyState!==WebSocket.OPEN || socket.protocol!=='ocpp2.0.1' || !['127.0.0.1','::ffff:127.0.0.1'].includes(address))throw new Ocpp201TransportFault('EXPLICIT_OWNED_CONTEXT_REQUIRED');
  this.context=ownedOcpp201Context(config.context);this.role=config.role;this.epoch=config.epoch;this.hooks=config.hooks;this.ids=config.messageIds || new Set<string>();
  socket.on('message',(bytes,binary)=>{
   if(this.closed)return;
   const data=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes as any),size=data.length;
   if(binary){this.fail('BINARY_NOT_SUPPORTED',1003);return;}
   if(size>OCPP201_LOCAL_LIMITS.expandedTextBytes || ++this.receipts>MAX_RECEIPTS || (this.receiptBytes+=size)>MAX_RECEIPT_BYTES){this.fail('RECEIVE_QUEUE_LIMIT',1009);return;}
   // ws validates incoming UTF-8 before emitting a text message; do not disable
   // that validator or accept a replacement-character decode as proof.
   const text=data.toString('utf8'),ingress=this.replyIngress(text);
   this.receiving=this.receiving.then(()=>this.receive(text,ingress)).catch(()=>this.fail('RECORDING_OR_RECEIVE_FAILED',1011)).finally(()=>{this.receipts--;this.receiptBytes-=size;});
  });
  socket.on('error',()=>this.fail('SOCKET_ERROR'));
  socket.on('close',()=>this.fail('CONNECTION_CLOSED'));
 }
 get isOpen():boolean{return !this.closed && this.socket.readyState===WebSocket.OPEN;}
 get negotiatedCompression():boolean{return this.socket.extensions.split(',').some(value=>value.trim()==='permessage-deflate');}
 /** Actual peer frontier only: a successful check neither closes the socket nor grants traffic. */
 assertIdleForFinish():void{if(!this.isOpen||this.closing||this.queue.length||this.active||this.inboundBusy||this.receipts||this.receiptBytes||this.recordings||this.orphanedSends.size||this.pendingWrites.size||this.delays.size)throw new Ocpp201TransportFault('RUNTIME_FINISH_BUSY');}
 private now():number{return this.config.clock.monotonicNowMs();}
 private observe(direction:'Outbound'|'Inbound',stage:Ocpp201WireObservation['stage'],frame:Ocpp201Frame|null,action:string|null,validation:Ocpp201PayloadVerdict|null,reason:string|null,eventTimestamp?:string):Promise<string|null>{
  const observation:Ocpp201WireObservation={format:'local-ocpp201-wire-observation@1',role:this.role,epoch:this.epoch,context:{...this.context},direction,stage,
   wallTimestamp:eventTimestamp ?? new Date(this.config.clock.wallNowMs()).toISOString(),monotonicMs:this.now(),logicalTimestamp:this.config.clock.logicalNowIso(),
   action,messageId:frame?.[1] || null,frame:frame?JSON.parse(JSON.stringify(frame)):null,validation,reason};
  // Evaluate before awaiting the external observer: it cannot relabel a
  // positive observation to manufacture eligibility for a diagnostic receipt.
  const diagnosticAllowed=stage==='Rejected'||stage==='Ignored'||reason==='ACTION_NOT_SELECTED_FOR_ROLE'&&(direction==='Inbound'&&stage==='Received'&&frame?.[0]===2||direction==='Outbound'&&stage==='Written'&&frame?.[0]===4)||reason==='SCHEMA_REJECTED'&&direction==='Outbound'&&stage==='Written'&&frame?.[0]===4;
  let sequence:string|null=null;
  this.recordings++;
  this.recording=this.recording.then(async()=>{
   const receipt=this.hooks.observe?await this.hooks.observe(observation):undefined;
   if(receipt&&'diagnostic' in receipt){if(!diagnosticAllowed||Object.keys(receipt).length!==1||!validSource(receipt.diagnostic))throw new Ocpp201TransportFault('CAPTURE_RECEIPT_INVALID');return;}
   if(!receipt || Object.keys(receipt).sort().join(',')!=='frameSequence,source' || typeof receipt.frameSequence!=='string' || !/^[1-9][0-9]{0,18}$/.test(receipt.frameSequence) || !validSource(receipt.source) || this.sources.has(receipt.frameSequence) || this.sources.size>=MAX_HISTORY)throw new Ocpp201TransportFault('CAPTURE_RECEIPT_INVALID');sequence=receipt.frameSequence;this.sources.set(sequence,receipt.source);this.stamps.set(sequence,observation.wallTimestamp);
  });
  return this.recording.then(()=>{this.recordings--;return sequence;},error=>{this.recordings--;throw error;});
 }
 private source(sequence:string|null):SourceRef{const value=sequence===null?undefined:this.sources.get(sequence);if(!value)throw new Ocpp201TransportFault('CAPTURE_SOURCE_MISSING');return value;}
 private delay(milliseconds:number):Promise<void>{return new Promise<void>(resolve=>{const done=()=>{clearTimeout(timer);this.delays.delete(done);resolve();};const timer=setTimeout(done,Math.max(0,milliseconds));this.delays.add(done);});}
 private validate(action:DeviceAction,payload:unknown,direction:'Request'|'Response'):Ocpp201PayloadVerdict {
  return this.config.validation.validateAction({protocol:this.config.protocol,baselineId:this.config.baselineId,profile:this.config.profile,action,direction},payload);
 }
 call(action:DeviceAction,payload:Ocpp201Object,options:DeviceCallOptions={}):Promise<DeviceCallResult>{
  try{this.newWorkSeal?.assertOpen();}catch(error){return Promise.reject(error);}
  if(!this.isOpen)return Promise.reject(new Ocpp201TransportFault('CONNECTION_CLOSED'));
  if(!allowedForRole(this.role,action))return Promise.reject(new Ocpp201TransportFault('ACTION_NOT_APPROVED'));
  const now=this.now();
  if(this.queue.length+(this.active?1:0)+(this.inboundBusy?1:0)+this.orphanedSends.size>=OCPP201_LOCAL_LIMITS.outstandingRequests)return Promise.reject(new Ocpp201TransportFault('OUTSTANDING_LIMIT'));
  const deadline=options.deadlineMonotonicMs===undefined?now+OCPP201_LOCAL_LIMITS.messageTimeoutMs:Math.min(now+OCPP201_LOCAL_LIMITS.messageTimeoutMs,options.deadlineMonotonicMs);
  if(!Number.isFinite(deadline) || deadline<=now)return Promise.reject(new Ocpp201TransportFault('MESSAGE_TIMEOUT'));
  let snapshot:Ocpp201Object;try{const verdict=this.validate(action,payload,'Request');if(!verdict.valid)throw new Ocpp201TransportFault(verdict.code || 'ProtocolError');snapshot=JSON.parse(JSON.stringify(payload));}catch(error){return Promise.reject(error);}
  return new Promise<DeviceCallResult>((resolve,reject)=>{
   const job:Job={action,payload:snapshot,deadline,options,resolve,reject,timer:setTimeout(()=>this.expire(job),Math.max(1,deadline-this.now())),id:null,requestValidation:null,writtenAt:'',captureSequence:null,written:false,sendStarted:false,callbackCompleted:false,settled:false,replyIngress:null,writeDone:Promise.resolve()};
   this.queue.push(job);this.pump();
  });
 }
 private expire(job:Job):void{
  if(job.settled)return;
  const remaining=job.deadline-this.now();if(remaining>0){job.timer=setTimeout(()=>this.expire(job),Math.max(1,remaining));return;}
  this.finish(job,new Ocpp201TransportFault('MESSAGE_TIMEOUT',job.sendStarted||job.written));
 }
 private finish(job:Job,error?:unknown,result?:DeviceCallResult):void{
  if(job.settled)return;if(job.sendStarted&&!job.callbackCompleted)this.orphanedSends.add(job);job.settled=true;clearTimeout(job.timer);
  if(this.active===job)this.active=null;else this.queue=this.queue.filter(value=>value!==job);
  if(error)job.reject(error);else job.resolve(result!);this.pump();
 }
 private pump():void{
  if(this.active || !this.isOpen)return;
  const job=this.queue.shift();if(!job)return;
  this.active=job;
  job.writeDone=this.dispatch(job).catch(error=>{const failure=job.sendStarted?(error instanceof Ocpp201TransportFault?new Ocpp201TransportFault(error.code,true,error.rpcCode):new Ocpp201TransportFault('WRITE_OR_RECORDING_FAILED',true)):error;this.finish(job,failure);});
 }
 private async dispatch(job:Job):Promise<void>{
  if(this.hooks.beforeDispatch)await this.hooks.beforeDispatch();
  if(job.options.beforeDispatch)await job.options.beforeDispatch();
  if(job.settled || !this.isOpen)return;
  if(this.now()>=job.deadline){this.expire(job);return;}
  const verdict=this.validate(job.action,job.payload,'Request');if(!verdict.valid)throw new Ocpp201TransportFault(verdict.code || 'ProtocolError');
  this.newWorkSeal?.assertOpen();
  const id=this.config.identities.nextMessageId();
  if(typeof id!=='string' || id.length<1 || id.length>36 || /[\x00-\x1f\x7f]/.test(id) || this.ids.has(id))throw new Ocpp201TransportFault('MESSAGE_ID_REUSED');
  if(this.ids.size>=MAX_HISTORY)throw new Ocpp201TransportFault('MESSAGE_ID_HISTORY_LIMIT');
  this.ids.add(id);job.id=id;job.requestValidation=verdict;
  if(job.options.onAllocated)await job.options.onAllocated(id);
  if(job.settled || !this.isOpen)return;if(this.now()>=job.deadline){this.expire(job);return;}
  const frame:Ocpp201Frame=[2,id,job.action,job.payload];
  job.captureSequence=await this.write(frame,job.action,verdict,writtenAt=>{job.written=true;job.writtenAt=writtenAt;},()=>{job.sendStarted=true;},()=>{job.callbackCompleted=true;this.orphanedSends.delete(job);});
  // A successful late callback is real capture evidence, never permission to
  // mutate an already returned/frozen logical command outcome.
  if(job.settled)return;if(this.now()>=job.deadline){this.expire(job);return;}
  try{if(job.options.onWritten)await job.options.onWritten({messageId:id,epoch:this.epoch,writtenAt:job.writtenAt,requestValidation:verdict,captureSequence:job.captureSequence});}
  catch{this.fail('RECORDING_FAILED',1011);throw new Ocpp201TransportFault('RECORDING_FAILED',true);}
 }
 private write(frame:Ocpp201Frame,action:string|null,validation:Ocpp201PayloadVerdict|null,written?:(timestamp:string)=>void,started?:()=>void,completed?:()=>void,reason:string|null=null):Promise<string|null>{
  const operation=this.performWrite(frame,action,validation,written,started,completed,reason);this.pendingWrites.add(operation);
  void operation.then(()=>{this.pendingWrites.delete(operation);},()=>{this.pendingWrites.delete(operation);});return operation;
 }
 private async performWrite(frame:Ocpp201Frame,action:string|null,validation:Ocpp201PayloadVerdict|null,written?:((timestamp:string)=>void),started?:()=>void,completed?:()=>void,reason:string|null=null):Promise<string|null>{
  if(!this.isOpen)throw new Ocpp201TransportFault('CONNECTION_CLOSED');
  const text=JSON.stringify(frame);if(Buffer.byteLength(text,'utf8')>OCPP201_LOCAL_LIMITS.expandedTextBytes)throw new Ocpp201TransportFault('FRAME_LIMIT');
  let writtenAt='';
  await new Promise<void>((resolve,reject)=>{
   let callbackCompleted=false;
   const callback=(error?:Error|null)=>{
    if(callbackCompleted)return;callbackCompleted=true;if(completed)completed();
    if(error){reject(new Ocpp201TransportFault('WRITE_FAILED',true));return;}
    writtenAt=new Date(this.config.clock.wallNowMs()).toISOString();if(written)written(writtenAt);resolve();
   };
   // Invocation proves uncertainty, not successful delivery or capture. Even a
   // synchronous throw cannot retrospectively prove that no bytes escaped.
   this.newWorkSeal?.assertOpen();
   if(started)started();try{this.socket.send(text,{binary:false,compress:true},callback);}catch{callback(new Error('Write invocation failed.'));}
  });
  try{return await this.observe('Outbound','Written',frame,action,validation,reason,writtenAt);}catch{this.fail('RECORDING_FAILED',1011);throw new Ocpp201TransportFault('RECORDING_FAILED',true);}
 }
 /** This is eligibility to finish existing capture, never schema/write/response proof. */
 private replyIngress(text:string):{job:Job;token:object}|null{
  const job=this.active;if(!job||job.settled||!job.sendStarted||job.replyIngress||this.now()>=job.deadline)return null;
  let frame:Ocpp201Frame|null;try{frame=parseOcpp201Frame(text);}catch{return null;}
  if(!frame||frame[0]===2||frame[1]!==job.id)return null;const token=Object.freeze({});job.replyIngress=token;return {job,token};
 }
 private async receive(text:string,ingress:{job:Job;token:object}|null=null):Promise<void>{
  if(this.closed&&(!ingress||ingress.job.settled||ingress.job.replyIngress!==ingress.token))return;
  let frame:Ocpp201Frame|null;
  try{frame=parseOcpp201Frame(text);}catch(error){await this.observe('Inbound','Rejected',null,null,null,error instanceof Ocpp201TransportFault?error.code:'FormatViolation');this.fail('MALFORMED_FRAME',1007);return;}
  if(frame===null){await this.observe('Inbound','Ignored',null,null,null,'UNKNOWN_MESSAGE_TYPE');return;}
  if(frame[0]===2){
   // Graceful close drains only existing replies/capture, never admits a CALL.
   if(!this.isOpen)return;
   if(this.inboundBusy){await this.observe('Inbound','Rejected',frame,frame[2],null,'SAME_DIRECTION_SERIALIZATION');this.fail('SAME_DIRECTION_SERIALIZATION',1008);return;}
   if(this.queue.length+(this.active?1:0)+this.orphanedSends.size>=OCPP201_LOCAL_LIMITS.outstandingRequests){await this.observe('Inbound','Rejected',frame,frame[2],null,'OUTSTANDING_LIMIT');this.fail('OUTSTANDING_LIMIT',1008);return;}
   this.inboundBusy=true;this.inboundUntil=this.now()+OCPP201_LOCAL_LIMITS.messageTimeoutMs;const ordinal=++this.incomingOrdinal;
   void this.incoming(frame).catch(()=>this.fail('INCOMING_HANDLER_FAILED',1011)).finally(()=>{if(this.incomingOrdinal===ordinal)this.inboundBusy=false;});return;
  }
  const job=ingress?.job??this.active;
  if(!job || ingress&&job.replyIngress!==ingress.token || frame[1]!==job.id || job.settled){await this.observe('Inbound','Ignored',frame,null,null,'UNMATCHED_OR_LATE_REPLY');return;}
  await job.writeDone;
  if(job.settled || this.now()>=job.deadline){await this.observe('Inbound','Ignored',frame,job.action,null,'LATE_REPLY');this.expire(job);return;}
  if(frame[0]===4){await this.observe('Inbound','Received',frame,job.action,null,'RPC_REJECTION');if(job.settled)return;if(this.now()>=job.deadline){this.expire(job);return;}this.finish(job,new Ocpp201TransportFault('RPC_CALL_ERROR',job.written,frame[2]));return;}
  const verdict=this.validate(job.action,frame[2],'Response');
  const receivedAt=new Date(this.config.clock.wallNowMs()).toISOString();
  const responseSequence=await this.observe('Inbound',verdict.valid?'Received':'Rejected',frame,job.action,verdict,verdict.valid?null:'SCHEMA_REJECTED',receivedAt);
  if(job.settled)return;if(this.now()>=job.deadline){this.expire(job);return;}
  if(!verdict.valid){this.finish(job,new Ocpp201TransportFault(verdict.code || 'ProtocolError',job.written));return;}
  this.finish(job,undefined,{payload:frame[2],messageId:frame[1],epoch:this.epoch,writtenAt:job.writtenAt,receivedAt,requestValidation:job.requestValidation!,responseValidation:verdict,requestCaptureSequence:job.captureSequence,responseCaptureSequence:responseSequence,requestSource:this.source(job.captureSequence),responseSource:this.source(responseSequence)});
 }
 private async incoming(frame:Extract<Ocpp201Frame,[2,string,string,Ocpp201Object]>):Promise<void>{
  const action=frame[2];
  if(this.seen.has(frame[1])){await this.observe('Inbound','Rejected',frame,action,null,'REUSED_INBOUND_ID');this.fail('REUSED_INBOUND_ID',1008);return;}
  if(this.seen.size>=MAX_HISTORY){this.fail('MESSAGE_ID_HISTORY_LIMIT',1008);return;}this.seen.add(frame[1]);
  if(!allowedForRole(this.role==='Station'?'CSMS':'Station',action)){
   await this.observe('Inbound','Received',frame,action,null,'ACTION_NOT_SELECTED_FOR_ROLE');
   const known=(OCPP201_KNOWN_ACTION_NAMES as readonly string[]).includes(action);
   await this.write([4,frame[1],known?'NotSupported':'NotImplemented','Action is outside the selected local role.',{}],action,null,undefined,undefined,undefined,'ACTION_NOT_SELECTED_FOR_ROLE');return;
  }
  const verdict=this.validate(action,frame[3],'Request');
  const receivedAt=new Date(this.config.clock.wallNowMs()).toISOString();
  const requestSequence=await this.observe('Inbound',verdict.valid?'Received':'Rejected',frame,action,verdict,verdict.valid?null:'SCHEMA_REJECTED',receivedAt);
  if(!verdict.valid){await this.write([4,frame[1],verdict.code as Ocpp201RpcCode,'Payload does not match the selected schema.',{}],action,null,undefined,undefined,undefined,'SCHEMA_REJECTED');return;}
  if(this.hooks.beforeDispatch)await this.hooks.beforeDispatch();
  const context:DeviceIncoming={context:{...this.context},epoch:this.epoch,messageId:frame[1],wallTimestamp:receivedAt,logicalTimestamp:this.config.clock.logicalNowIso(),requestSource:this.source(requestSequence)};
  await this.hooks.onReceive(action,frame[3],context);
  const plan=await this.hooks.onCall(action,frame[3],context);
  if(plan.kind==='Drop'){await this.delay(Math.max(0,this.inboundUntil-this.now()));return;}
  if(plan.delayMs!==undefined){
   if(!Number.isInteger(plan.delayMs) || plan.delayMs<0 || plan.delayMs>OCPP201_LOCAL_LIMITS.stepTimeoutMs)throw new Ocpp201TransportFault('REPLY_DELAY_INVALID');
   await new Promise<void>(resolve=>{const done=()=>{clearTimeout(timer);this.delays.delete(done);resolve();};const timer=setTimeout(done,plan.delayMs);this.delays.add(done);});
  }
  if(!this.isOpen)return;
  if(this.hooks.beforeDispatch)await this.hooks.beforeDispatch();
  if(plan.kind==='Error'){if(!RPC_CODES.includes(plan.code))throw new Ocpp201TransportFault('RPC_ERROR_CODE_INVALID');await this.write([4,frame[1],plan.code,'Selected local operation was rejected.',{}],action,null);return;}
  const response=this.validate(action,plan.payload,'Response');if(!response.valid)throw new Ocpp201TransportFault('RESPONSE_SCHEMA_INVALID');
  const replySequence=await this.write([3,frame[1],plan.payload],action,response);
  const writtenAt=this.stamps.get(replySequence!)!,source=this.source(replySequence);
  await this.hooks.onReplyWritten(action,context,source);
  this.inboundBusy=false;
  if(plan.afterWritten)await plan.afterWritten({context:{...this.context},epoch:this.epoch,messageId:frame[1],writtenAt,source});
 }
 private fail(reason:string,closeCode?:number):void{
  const wasClosed=this.closed;if(wasClosed&&!this.active)return;this.closed=true;
  for(const cancel of this.delays)cancel();this.delays.clear();
  const active=this.active,preserve=reason==='CONNECTION_CLOSED'&&active!==null&&active.written&&!active.settled&&active.replyIngress!==null&&this.now()<active.deadline;
  const jobs=[...(!preserve&&active?[active]:[]),...this.queue];this.active=preserve?active:null;this.queue=[];
  for(const job of jobs)this.finish(job,new Ocpp201TransportFault(reason,job.sendStarted||job.written));
  if(closeCode && this.socket.readyState===WebSocket.OPEN)this.socket.close(closeCode,'Owned local transport closed.');
  if(!wasClosed&&this.hooks.onClosed)this.hooks.onClosed(reason);
 }
 async drain():Promise<void>{
  await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Ocpp201TransportFault('RECORDING_DRAIN_TIMEOUT')),1000);
   Promise.all([this.receiving,...this.pendingWrites]).then(()=>this.recording).then(()=>{clearTimeout(timer);resolve();},error=>{clearTimeout(timer);reject(error);});});
 }
 close(_reason='OWNED_CLEANUP'):Promise<void>{
  if(this.closing)return this.closing;
  this.closing=new Promise<void>((resolve,reject)=>{
   // Calling close makes ws CLOSING, denying new calls immediately. Keep the
   // existing receive lane alive until actual close so complete frames ordered
   // before the close handshake are not discarded before their message event.
   if(this.socket.readyState===WebSocket.CLOSED){this.fail('CONNECTION_CLOSED');resolve();return;}
   const timer=setTimeout(()=>{this.socket.terminate();reject(new Ocpp201TransportFault('CLEANUP_FORCED'));},1000);
   this.socket.once('close',()=>{clearTimeout(timer);resolve();});
   this.socket.close(1000,'Owned local cleanup.');
  });return this.closing;
 }
}
