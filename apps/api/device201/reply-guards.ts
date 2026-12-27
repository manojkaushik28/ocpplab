/** Private completion of exact owned Station RPC metadata guards; no wire or effect receipt. */
import type {RuntimeTicket} from './runtime-ports';
import type {DeviceIncoming} from './transport-types';
import {DeviceFault,sameContext} from './types';
export type StationReplyGuard=Readonly<{wait:()=>Promise<void>;release:()=>void}>;
type Entry={ticket:RuntimeTicket;epoch:number;id:string;action:string;deadline:number;state:'Pending'|'Complete'|'Failed';error:DeviceFault|null;promise:Promise<void>;resolve:()=>void;reject:(error:DeviceFault)=>void;timer:ReturnType<typeof setTimeout>|null;released:boolean};
const selected=new Set(['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent']);
function fail(code:string):never{throw new DeviceFault(code);}
/** Raw correlation stays only in this bounded private memory, never a DTO/journal. */
export class StationReplyGuards{
 private entries=new Map<string,Entry>();private history=new Set<string>();
 constructor(private owner:()=>RuntimeTicket|null,private epoch:()=>number,private now:()=>number){if(typeof owner!=='function'||typeof epoch!=='function'||typeof now!=='function')fail('MANDATORY_REPLY_GUARD_OWNER');}
 get pendingCount(){return this.entries.size;}
 private time(){const now=this.now();if(!Number.isFinite(now)||now<0)fail('REPLY_GUARD_CLOCK_INVALID');return now;}
 private original(e:Entry){if(e.released||this.entries.get(e.id)!==e||this.owner()!==e.ticket||this.epoch()!==e.epoch)fail('REPLY_GUARD_SCOPE_EXPIRED');}
 private finish(e:Entry,error:DeviceFault|null){if(e.state!=='Pending')return;clearTimeout(e.timer!);e.timer=null;e.error=error;e.state=error?'Failed':'Complete';if(error)e.reject(error);else e.resolve();}
 private expire(e:Entry){if(e.released||e.state!=='Pending')return;const remaining=e.deadline-this.time();if(remaining>0){e.timer=setTimeout(()=>this.expire(e),Math.max(1,remaining));return;}this.finish(e,new DeviceFault('TIMEOUT'));}
 register(ticket:RuntimeTicket,epoch:number,id:string,action:string,deadline:number):StationReplyGuard{
  const now=this.time();if(this.owner()!==ticket||this.epoch()!==epoch||!Number.isSafeInteger(epoch)||epoch<1||epoch>999999||typeof id!=='string'||!id.length||id.length>36||/[\x00-\x1f\x7f]/.test(id)||!selected.has(action))fail('REPLY_GUARD_BINDING_INVALID');
  if(!Number.isFinite(deadline)||deadline<=now||deadline>ticket.runDeadlineMonotonicMs)fail('TIMEOUT');if(this.history.has(id))fail('REPLY_GUARD_ID_REUSED');if(this.history.size>=4096)fail('REPLY_GUARD_HISTORY_LIMIT');if(this.entries.size>=8)fail('REPLY_GUARD_OUTSTANDING_LIMIT');
  let resolve:()=>void=()=>{},reject:(error:DeviceFault)=>void=()=>{};const promise=new Promise<void>((yes,no)=>{resolve=yes;reject=no;});void promise.catch(()=>{});
  const entry:Entry={ticket,epoch,id,action,deadline,state:'Pending',error:null,promise,resolve,reject,timer:null,released:false};this.entries.set(id,entry);this.history.add(id);entry.timer=setTimeout(()=>this.expire(entry),Math.max(1,deadline-now));
  return Object.freeze({wait:async()=>{this.original(entry);if(this.time()>=entry.deadline){this.finish(entry,new DeviceFault('TIMEOUT'));throw new DeviceFault('TIMEOUT');}await entry.promise;this.original(entry);if(this.time()>=entry.deadline)throw new DeviceFault('TIMEOUT');if(entry.state!=='Complete')throw entry.error??new DeviceFault('REPLY_GUARD_REJECTED');},release:()=>{if(entry.released)return;this.finish(entry,new DeviceFault('REPLY_GUARD_CANCELLED'));clearTimeout(entry.timer!);entry.timer=null;entry.released=true;if(this.entries.get(id)===entry)this.entries.delete(id);}});
 }
 private incoming(ticket:RuntimeTicket,context:DeviceIncoming,action:string){const e=this.entries.get(context.messageId);if(!e)fail('REPLY_GUARD_UNKNOWN');this.original(e);if(e.ticket!==ticket||context.epoch!==e.epoch||action!==e.action||!sameContext(context.context,e.ticket.context))fail('REPLY_GUARD_CONTEXT_MISMATCH');if(this.time()>=e.deadline){this.finish(e,new DeviceFault('TIMEOUT'));throw new DeviceFault('TIMEOUT');}return e;}
 complete(ticket:RuntimeTicket,context:DeviceIncoming,action:string){const e=this.incoming(ticket,context,action);if(e.state!=='Pending')fail('REPLY_GUARD_ALREADY_SETTLED');this.finish(e,null);}
 reject(ticket:RuntimeTicket,context:DeviceIncoming,action:string,error:unknown){const e=this.incoming(ticket,context,action);if(e.state!=='Pending')return;const code=(error as any)?.code;this.finish(e,error instanceof DeviceFault?error:new DeviceFault(typeof code==='string'&&/^[A-Z_]{1,80}$/.test(code)?code:'REPLY_GUARD_REJECTED'));}
 closeEpoch(epoch:number){for(const e of this.entries.values())if(e.epoch===epoch){this.finish(e,new DeviceFault('REPLY_GUARD_CLOSED'));clearTimeout(e.timer!);e.timer=null;e.released=true;this.entries.delete(e.id);}}
 close(){for(const e of this.entries.values()){this.finish(e,new DeviceFault('REPLY_GUARD_CLOSED'));clearTimeout(e.timer!);e.timer=null;e.released=true;}this.entries.clear();}
}
