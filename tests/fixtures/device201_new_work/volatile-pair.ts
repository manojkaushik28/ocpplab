/** CONTROLLED in-memory transport port. No sockets, negotiated handshake or retained proof. */
import type {OpenDevicePair} from '../../../apps/api/device201/owned-pair';
import type {DeviceCallOptions,DeviceCallResult,DevicePeerHooks} from '../../../apps/api/device201/transport-types';
import type {DeviceAction} from '../../../apps/api/device201/profile';
import type {SourceRef} from '../../../apps/api/device201/types';
export const observations={opens:0,sends:0,closes:0,beforeCapture:null as null|((o:any)=>Promise<void>),beforeOpen:null as null|(()=>Promise<void>)};
export function reset(){observations.opens=observations.sends=observations.closes=0;observations.beforeCapture=observations.beforeOpen=null;}
export async function openDevicePair(input:OpenDevicePair){
 observations.opens++;if(observations.beforeOpen)await observations.beforeOpen();input.newWorkSeal?.assertOpen();
 let open=true;const pending=new Set<Promise<unknown>>(),captures=new Set<Promise<unknown>>();
 class VolatilePeer{
  readonly classification='VolatileFixture';readonly socket={protocol:'ocpp2.0.1'};readonly context=input.context;readonly epoch=input.epoch;readonly negotiatedCompression=false;
  other!:VolatilePeer;
  constructor(readonly role:'Station'|'CSMS',readonly hooks:DevicePeerHooks){}
  get isOpen(){return open;}
  capture(frame:any[],action:DeviceAction,stage:'Written'|'Received'):Promise<{frameSequence:string;source:SourceRef}>{const p=this.captureWork(frame,action,stage);captures.add(p);p.then(()=>captures.delete(p),()=>captures.delete(p));return p;}
  private async captureWork(frame:any[],action:DeviceAction,stage:'Written'|'Received'):Promise<{frameSequence:string;source:SourceRef}>{
   const verdict=input.validation.validateAction({protocol:input.protocol,baselineId:input.baselineId,profile:input.profile,action,direction:frame[0]===2?'Request':'Response'},frame[frame[0]===2?3:2]);
   if(!verdict.valid)throw Object.assign(Error('controlled invalid payload'),{code:'CONTROLLED_SCHEMA_INVALID'});
   const o:any={format:'local-ocpp201-wire-observation@1',role:this.role,direction:stage==='Written'?'Outbound':'Inbound',stage,epoch:input.epoch,context:input.context,action,messageId:frame[1],frame,validation:verdict,reason:null,wallTimestamp:new Date(input.clock.wallNowMs()).toISOString(),logicalTimestamp:input.clock.logicalNowIso(),monotonicMs:input.clock.monotonicNowMs()};
   if(observations.beforeCapture)await observations.beforeCapture(o);const receipt=await this.hooks.observe(o);if(!('source'in receipt))throw Error('controlled capture receipt missing');return receipt;
  }
  call(action:DeviceAction,payload:any,options:DeviceCallOptions={}):Promise<DeviceCallResult>{const work=this.perform(action,payload,options);pending.add(work);work.then(()=>pending.delete(work),()=>pending.delete(work));return work;}
  private async perform(action:DeviceAction,payload:any,options:DeviceCallOptions):Promise<DeviceCallResult>{
   if(!open)throw Object.assign(Error('controlled closed'),{code:'CONNECTION_CLOSED'});
   await this.hooks.beforeDispatch();if(options.beforeDispatch)await options.beforeDispatch();
   const id=input.identities.nextMessageId();if(options.onAllocated)await options.onAllocated(id);
   // Repeats the actual dispatch guard after allocation before this controlled send.
   await this.hooks.beforeDispatch();input.newWorkSeal?.assertOpen();observations.sends++;
   const request=[2,id,action,payload],written=await this.capture(request,action,'Written');
   if(options.onWritten)await options.onWritten({messageId:id,epoch:input.epoch,writtenAt:new Date(input.clock.wallNowMs()).toISOString(),requestValidation:input.validation.validateAction({protocol:input.protocol,baselineId:input.baselineId,profile:input.profile,action,direction:'Request'},payload),captureSequence:written.frameSequence});
   const received=await this.other.capture(request,action,'Received');await this.other.hooks.beforeDispatch();
   const context={context:input.context,epoch:input.epoch,messageId:id,wallTimestamp:new Date(input.clock.wallNowMs()).toISOString(),logicalTimestamp:input.clock.logicalNowIso(),requestSource:received.source};
   await this.other.hooks.onReceive(action,payload,context);const plan=await this.other.hooks.onCall(action,payload,context);
   if(plan.kind!=='Result')throw Object.assign(Error('controlled non-result'),{code:'CONTROLLED_NON_RESULT'});
   await this.other.hooks.beforeDispatch();input.newWorkSeal?.assertOpen();observations.sends++;const response=[3,id,plan.payload],replyWritten=await this.other.capture(response,action,'Written'),replyReceived=await this.capture(response,action,'Received');
   await this.other.hooks.onReplyWritten(action,context,replyWritten.source);
   if(plan.afterWritten)await plan.afterWritten({context:input.context,epoch:input.epoch,messageId:id,writtenAt:new Date(input.clock.wallNowMs()).toISOString(),source:replyWritten.source});
   return {messageId:id,epoch:input.epoch,payload:plan.payload,requestSource:written.source,responseSource:replyReceived.source,requestValidation:input.validation.validateAction({protocol:input.protocol,baselineId:input.baselineId,profile:input.profile,action,direction:'Request'},payload),responseValidation:input.validation.validateAction({protocol:input.protocol,baselineId:input.baselineId,profile:input.profile,action,direction:'Response'},plan.payload),writtenAt:new Date(input.clock.wallNowMs()).toISOString(),receivedAt:new Date(input.clock.wallNowMs()).toISOString()} as DeviceCallResult;
  }
  async close(){if(open){open=false;observations.closes++;this.hooks.onClosed?.('CONTROLLED_PAIR_CLOSED');this.other.hooks.onClosed?.('CONTROLLED_PAIR_CLOSED');}}
  async drain(){await Promise.allSettled([...captures]);}
 }
 const station=new VolatilePeer('Station',input.stationHooks),csms=new VolatilePeer('CSMS',input.csmsHooks);station.other=csms;csms.other=station;
 return {station,csms,close:async()=>{await station.close();await Promise.allSettled([...captures]);}};
}
