/** Private same-client composition only. No default authority, independent repository or identity reconstruction. */
import type {PgRuntimeExecution} from './runtime-execution';
import type {PgOwnedDeviceIdentityLoader,OriginalBoundFinalObserver} from './identity-owned';
import type {RuntimeBoundCurrentPort,RuntimeTicket,RuntimeSubject,PrivateIdentityBinding} from './runtime-ports';
import {SourceFault} from './source/types';
import {canonical,closed} from './source/policy';
import {freeze} from './types';
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
export class RetainedRuntimeBoundCurrent implements RuntimeBoundCurrentPort{
 constructor(private execution:Pick<PgRuntimeExecution,'withCurrentScope'>,private identity:Pick<PgOwnedDeviceIdentityLoader,'requireBound'|'observeBoundFinal'>){
  if(typeof execution?.withCurrentScope!=='function'||typeof identity?.requireBound!=='function'||typeof identity?.observeBoundFinal!=='function')fail('MANDATORY_BOUND_CURRENT_COMPOSITION');
 }
 async assertCurrent(ticket:RuntimeTicket,binding:PrivateIdentityBinding,subject:RuntimeSubject):Promise<void>{
  closed(subject,['stage','wireEpoch','origin']);const selected=freeze(JSON.parse(canonical(subject))) as RuntimeSubject;
  let entered=0,finished=false,finalChecked=false,finalTailRan=false;const completion:{observer:OriginalBoundFinalObserver|null}={observer:null};
  try{const result=await this.execution.withCurrentScope(ticket,selected,async scope=>{
   if(++entered!==1||scope.source.authority.kind!=='PostgreSQL'||scope.source.authority.client!==scope.client)fail('SAME_BOUND_CURRENT_TRANSACTION_REQUIRED');
   noReturn(await this.identity.requireBound(scope,ticket,binding));const observer=this.identity.observeBoundFinal(scope,ticket,binding);
   if(typeof observer?.assertFinal!=='function'||typeof observer.close!=='function')fail('MANDATORY_BOUND_FINAL_OBSERVER');completion.observer=observer;
   noReturn(scope.beforeCommit({afterFenceWait:async()=>{noReturn(observer.assertFinal());finalChecked=true;},checkFresh:()=>{if(!finalChecked)fail('BOUND_CURRENT_FINAL_CHECK_REQUIRED');noReturn(observer.assertFinal());finalTailRan=true;}}));finished=true;
  });
  if(result!==undefined||entered!==1||!finished||!finalChecked||!finalTailRan)fail('BOUND_CURRENT_SCOPE_INCOMPLETE');
  }finally{completion.observer?.close();}
 }
}
