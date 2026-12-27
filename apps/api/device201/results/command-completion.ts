/** Private causal completion aid for an actually received original control.
 * Not a source receipt, effect grant, controller outcome, or transport ACK. */
import {DeviceFault,commandAuthorityBinding,type CommandAuthorityBinding,type SourceRef} from '../types';
import {requireSourceRef} from '../source/policy';
type Cell={reply:SourceRef|null;settled:boolean;error:string|null;promise:Promise<void>;resolve:()=>void;reject:(e:DeviceFault)=>void};
export class OriginalCommandCompletions{
 private cells=new Map<string,Cell>();
 private key(binding:CommandAuthorityBinding){const b=commandAuthorityBinding(binding);return b.coreId+'@'+b.epoch;}
 received(binding:CommandAuthorityBinding){const key=this.key(binding);if(this.cells.has(key)||this.cells.size>=32)throw new DeviceFault('COMMAND_RECEIVER_COMPLETION_CONFLICT');let resolve!:()=>void,reject!:(e:DeviceFault)=>void;const promise=new Promise<void>((yes,no)=>{resolve=yes;reject=no;});void promise.catch(()=>{});this.cells.set(key,{reply:null,settled:false,error:null,promise,resolve,reject});}
 replyWritten(binding:CommandAuthorityBinding,source:SourceRef){const c=this.cells.get(this.key(binding));if(!c||c.settled||c.reply)throw new DeviceFault('COMMAND_RECEIVER_REPLY_UNPROVEN');requireSourceRef(source,source.classification);if(source.kind!=='DeviceFrame')throw new DeviceFault('COMMAND_RECEIVER_REPLY_UNPROVEN');c.reply=Object.freeze({...source});}
 complete(binding:CommandAuthorityBinding){const c=this.cells.get(this.key(binding));if(!c||c.settled||!c.reply)throw new DeviceFault('COMMAND_RECEIVER_REPLY_UNPROVEN');c.settled=true;c.resolve();}
 fail(binding:CommandAuthorityBinding,error:unknown){const c=this.cells.get(this.key(binding));if(c&&!c.settled){const code=typeof(error as any)?.code==='string'&&/^[A-Z][A-Z0-9_]{0,79}$/.test((error as any).code)?(error as any).code:'COMMAND_RECEIVER_COMPLETION_UNCONFIRMED';c.error=code;c.settled=true;c.reject(new DeviceFault(code));}}
 failAll(code:string){for(const key of this.cells.keys()){const c=this.cells.get(key)!;if(!c.settled){c.error=code;c.settled=true;c.reject(new DeviceFault(code));}}}
 async wait(binding:CommandAuthorityBinding,replyRequired:boolean){const c=this.cells.get(this.key(binding));if(!c){if(replyRequired)throw new DeviceFault('COMMAND_RECEIVER_COMPLETION_MISSING');return;}await c.promise;if(c.error||!c.reply)throw new DeviceFault(c.error??'COMMAND_RECEIVER_REPLY_UNPROVEN');}
}
