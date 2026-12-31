/** Execution aids only: never retained authority or SQL getters. */
import {performance} from 'node:perf_hooks';
import type {Ocpp201Clock} from '../../../packages/contracts/ocpp201_runtime';
import {DeviceFault} from './types';
export class LiveClock implements Ocpp201Clock{
 private started:number|null=null;private origin:number;private last=0;
 constructor(epoch:string){this.origin=Date.parse(epoch);if(!Number.isSafeInteger(this.origin)||new Date(this.origin).toISOString()!==epoch)throw new DeviceFault('CLOCK_ORIGIN_INVALID');}
 start(){if(this.started!==null)throw new DeviceFault('CLOCK_ALREADY_STARTED');this.started=this.monotonicNowMs();}
 wallNowMs(){return Date.now();}
 monotonicNowMs(){const now=performance.now();if(now<this.last||!Number.isFinite(now))throw new DeviceFault('MONOTONIC_UNAVAILABLE');this.last=now;return now;}
 logicalNowMs(){return this.origin+(this.started===null?0:Math.floor(this.monotonicNowMs()-this.started));}
 logicalNowIso(){return new Date(this.logicalNowMs()).toISOString();}
 advanceLogicalMs(_ms:number):void{throw new DeviceFault('LIVE_CLOCK_ADVANCE_UNSUPPORTED');}
}
export class MutationLane{
 private held=false;private waiters:{resolve:(release:()=>void)=>void;reject:(error:unknown)=>void}[]=[];private disposed=false;
 acquire():Promise<()=>void>{if(this.disposed)return Promise.reject(new DeviceFault('RUNTIME_DISPOSED'));if(this.waiters.length>=8)return Promise.reject(new DeviceFault('MUTATION_QUEUE_LIMIT'));return new Promise((resolve,reject)=>{if(this.held)this.waiters.push({resolve,reject});else{this.held=true;resolve(this.releaseToken());}});}
 private releaseToken(){let released=false;return ()=>{if(released)return;released=true;const next=this.waiters.shift();if(next&&!this.disposed)next.resolve(this.releaseToken());else this.held=false;};}
 /** Synchronous private-lane observation; never authority or closure proof. */
 assertIdleForFinish():void{if(this.disposed||this.held||this.waiters.length)throw new DeviceFault('RUNTIME_FINISH_BUSY');}
 close(){this.disposed=true;for(const waiter of this.waiters)waiter.reject(new DeviceFault('RUNTIME_DISPOSED'));this.waiters=[];}
}
/** Original monotonic activity anchors survive asynchronous persistence waits. */
export class HeartbeatLoop{
 private timer:ReturnType<typeof setTimeout>|null=null;private generation=0;private epoch=0;private interval=0;private lastActivity=0;private enabled=false;private inFlight=false;private failure:string|null=null;
 constructor(private clock:Ocpp201Clock,private guard:()=>Promise<void>,private send:()=>Promise<{activityAt:number}>,private onFailure:(code:string)=>Promise<void>){}
 configure(epoch:number,seconds:number,activityAt:number){if(!Number.isSafeInteger(seconds)||seconds<1||seconds>86400||!Number.isSafeInteger(epoch)||epoch<1||!Number.isFinite(activityAt)||activityAt>this.clock.monotonicNowMs())throw new DeviceFault('HEARTBEAT_SOURCE_UNSUPPORTED');this.stop();this.epoch=epoch;this.interval=seconds*1000;this.lastActivity=activityAt;this.enabled=true;this.failure=null;this.arm();}
 activity(epoch:number,originalMono:number){if(epoch!==this.epoch||!Number.isFinite(originalMono)||originalMono>this.clock.monotonicNowMs())return;this.lastActivity=Math.max(this.lastActivity,originalMono);if(this.enabled&&!this.inFlight)this.arm();}
 private arm(){if(this.timer)clearTimeout(this.timer);if(!this.enabled||this.inFlight)return;const generation=this.generation;this.timer=setTimeout(()=>{this.timer=null;void this.tick(generation);},Math.max(1,this.lastActivity+this.interval-this.clock.monotonicNowMs()));}
 private async tick(generation:number){if(!this.enabled||generation!==this.generation||this.inFlight)return;if(this.clock.monotonicNowMs()<this.lastActivity+this.interval){this.arm();return;}this.inFlight=true;
  try{await this.guard();if(!this.enabled||generation!==this.generation)return;const result=await this.send();if(this.enabled&&generation===this.generation)this.lastActivity=Math.max(this.lastActivity,result.activityAt);}catch(error){if(generation===this.generation){this.failure=error instanceof DeviceFault?error.code:'HEARTBEAT_UNCERTAIN';this.enabled=false;await this.onFailure(this.failure);}}finally{this.inFlight=false;if(this.enabled&&generation===this.generation)this.arm();}
 }
 stop(){this.enabled=false;this.generation++;if(this.timer)clearTimeout(this.timer);this.timer=null;}
 snapshot(){return {enabled:this.enabled,inFlight:this.inFlight,epoch:this.epoch,intervalMs:this.interval,lastActivity:this.lastActivity,failure:this.failure};}
}
