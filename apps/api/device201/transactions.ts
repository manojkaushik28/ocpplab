import {RuntimeNewWorkSeal,requireRuntimeNewWorkSeal} from './runtime-new-work';
import {DeviceFault,LIMITS,freeze,wholeWh,contextCopy,type Context,type ClockPort,type JournalPort,type EventPeer,type TxCore,type TxAttempt} from './types';
/** Original logical transaction adapter. Base start/meter methods are controlled
 * preconditions here; production must bind the separately reviewed base actor. */
export class TransactionModel{
 private context:Context;private cores:TxCore[]=[];private attempts:TxAttempt[]=[];private next=1;private current:TxCore|null=null;private live=false;private pending:TxCore[]=[];private ordinals=new Map<string,number>();
 constructor(context:Context,private clock:ClockPort,private journal:JournalPort,private peer:EventPeer,private runDeadline=clock.monotonicMs()+LIMITS.runMs,private newWork=new RuntimeNewWorkSeal()){requireRuntimeNewWorkSeal(newWork);this.context=contextCopy(context);if(!journal?.append||!peer?.send)throw new DeviceFault('TRANSACTION_PORT_REQUIRED');}
 active(){return this.live;}uncertain(){return this.pending.length>0;}snapshot(){return freeze({active:this.live,queuedCores:this.pending.slice(),cores:this.cores.slice(),attempts:this.attempts.slice()});}
 private async core(type:TxCore['eventType'],wh:number,trigger:string,reason:string|null):Promise<TxCore>{
  this.newWork.assertOpen();wholeWh(wh);if(this.next>LIMITS.events)throw new DeviceFault('EVENT_LIMIT');const old=this.current;if(type!=='Started'&&!old)throw new DeviceFault('TRANSACTION_MISSING');
  const timestamp=this.clock.logicalIso(),value=freeze({format:'local-device201-transaction-core@1' as const,id:'device-event-'+this.next,transactionAlias:old?.transactionAlias??'tx-1',eventType:type,seqNo:old?old.seqNo+1:0,timestamp,energyWh:wh,triggerReason:trigger,stoppedReason:reason,begin:old?.begin??{timestamp,energyWh:wh}});
  await this.journal.append('TransactionCore',value.id,value);this.newWork.assertOpen();this.next++;this.current=value;this.cores.push(value);return value;
 }
 async begin(wh:number,epoch:number){this.newWork.assertOpen();if(this.live||this.pending.length||this.current)throw new DeviceFault('TRANSACTION_ALREADY_BOUND');const core=await this.core('Started',wh,'Authorized',null);this.newWork.assertOpen();this.live=true;await this.deliver(core,epoch,false);}
 /** Queue one new original measurement while the caller's actual disconnected Step is witnessed.
  * This method creates no delivery intent, RPC allocation or write receipt. */
 async queueMeter(wh:number){this.newWork.assertOpen();if(this.clock.monotonicMs()>=this.runDeadline)throw new DeviceFault('RUN_UNAVAILABLE');if(!this.live||this.pending.length||!this.current)throw new DeviceFault('TRANSACTION_NOT_READY');wholeWh(wh);if(wh<this.current.energyWh)throw new DeviceFault('METER_DECREASED');const core=await this.core('Updated',wh,'MeterValuePeriodic',null);this.newWork.assertOpen();this.pending.push(core);return core;}
 async meter(wh:number,epoch:number){this.newWork.assertOpen();if(!this.live||this.pending.length)throw new DeviceFault('TRANSACTION_NOT_READY');if(wh<this.current!.energyWh)throw new DeviceFault('METER_DECREASED');const core=await this.core('Updated',wh,'MeterValuePeriodic',null);await this.deliver(core,epoch,false);}
 private async attempt(value:TxAttempt){await this.journal.append('TransactionAttempt',value.coreId+':'+value.ordinal+':'+value.outcome,value);this.attempts.push(freeze({...value}));}
 private async deliver(core:TxCore,epoch:number,offline:boolean):Promise<boolean>{this.newWork.assertOpen();
  if(this.clock.monotonicMs()>=this.runDeadline)throw new DeviceFault('RUN_UNAVAILABLE');const ordinal=(this.ordinals.get(core.id)??0)+1;if(ordinal>LIMITS.attempts)throw new DeviceFault('EVENT_INTENTS_EXHAUSTED');const base={coreId:core.id,ordinal,attemptAlias:core.id+':'+ordinal,epoch,offline};
  await this.attempt({...base,outcome:'Prepared',source:null});this.newWork.assertOpen();this.ordinals.set(core.id,ordinal);let written=false;
  try{const result=await this.peer.send(core,this.context,epoch,offline,Math.min(this.runDeadline,this.clock.monotonicMs()+LIMITS.rpcMs),async source=>{await this.attempt({...base,outcome:'Written',source});written=true;});if(!written)throw new DeviceFault('EVENT_WRITE_PROOF_MISSING');if(!result.accepted)throw new DeviceFault('RPC_REJECTED');await this.attempt({...base,outcome:'Acknowledged',source:result.source});this.pending=this.pending.filter(value=>value.id!==core.id);return true;
  }catch(error){if(!(error instanceof DeviceFault)||!['TIMEOUT','DISCONNECTED','RPC_REJECTED','EVENT_WRITE_PROOF_MISSING'].includes(error.code))throw error;await this.attempt({...base,outcome:written&&error.code==='TIMEOUT'?'TimedOut':'Unconfirmed',source:null});if(!this.pending.some(value=>value.id===core.id))this.pending.push(core);return false;}
 }
 async endNormally(epoch:number){this.newWork.assertOpen();if(!this.live)throw new DeviceFault('TRANSACTION_NOT_ACTIVE');const core=await this.core('Ended',this.current!.energyWh,'StopAuthorized','Local');this.newWork.assertOpen();this.live=false;if(this.pending.length)this.pending.push(core);else await this.deliver(core,epoch,false);return core;}
 async endForUnplug(epoch:number){this.newWork.assertOpen();if(!this.live)throw new DeviceFault('TRANSACTION_NOT_ACTIVE');const core=await this.core('Ended',this.current!.energyWh,'EVDeparted','EVDisconnected');this.newWork.assertOpen();this.live=false;if(this.pending.length)this.pending.push(core);else await this.deliver(core,epoch,false);return core;}
 async endForReset(epoch:number){this.newWork.assertOpen();if(!this.live)return null;const core=await this.core('Ended',this.current!.energyWh,'ResetCommand','ImmediateReset');this.newWork.assertOpen();this.live=false;if(this.pending.length)this.pending.push(core);else await this.deliver(core,epoch,false);return core;}
 async replayAfterReset(epoch:number){return this.replay(epoch);}
 async replayAfterReconnect(epoch:number){return this.replay(epoch);}
 private async replay(epoch:number){this.newWork.assertOpen();for(const core of this.pending.slice()){if(!await this.deliver(core,epoch,true))return false;}return true;}
}
/** Independent CSMS transaction state. Actual delivery calls this before any
 * controlled response-loss hook; replay cannot apply another termination. */
export class ReferenceTransactions{
 private seen=new Map<string,string>();private last:TxCore|null=null;private active=false;private ended=0;
 constructor(private fingerprint:(value:unknown)=>string){}
 receive(core:TxCore):boolean{
  const fingerprint=this.fingerprint(core),old=this.seen.get(core.id);if(old!==undefined){if(old!==fingerprint)throw new DeviceFault('CORE_CHANGED_ON_REPLAY');return true;}
  if(core.eventType==='Started'){if(this.last||core.seqNo!==0)throw new DeviceFault('CONCURRENT_TRANSACTION');this.active=true;}
  else{if(!this.last||!this.active||core.transactionAlias!==this.last.transactionAlias||core.seqNo!==this.last.seqNo+1||core.energyWh<this.last.energyWh)throw new DeviceFault('EVENT_SEQUENCE_INVALID');if(core.eventType==='Ended'){this.active=false;this.ended++;}}
  this.seen.set(core.id,fingerprint);this.last=core;return true;
 }
 snapshot(){return {active:this.active,appliedEnds:this.ended,uniqueCores:this.seen.size,last:this.last};}
}
