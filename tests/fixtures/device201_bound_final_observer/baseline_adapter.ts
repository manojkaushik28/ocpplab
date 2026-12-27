/** Historical adapter f0f409879b9fb999af2dcb6125a6e0c7872b83a96e4cdf38f39715be8a1dead0; imports rebound only. */
/** Private same-client composition only. No default authority, independent repository or identity reconstruction. */
import type {PgRuntimeExecution} from '../../../apps/api/device201/runtime-execution';
import type {PgOwnedDeviceIdentityLoader} from '../../../apps/api/device201/identity-owned';
import type {RuntimeBoundCurrentPort,RuntimeTicket,RuntimeSubject,PrivateIdentityBinding} from '../../../apps/api/device201/runtime-ports';
import {SourceFault} from '../../../apps/api/device201/source/types';
import {canonical,closed} from '../../../apps/api/device201/source/policy';
import {freeze} from '../../../apps/api/device201/types';
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
export class RetainedRuntimeBoundCurrent implements RuntimeBoundCurrentPort{
 constructor(private execution:Pick<PgRuntimeExecution,'withCurrentScope'>,private identity:Pick<PgOwnedDeviceIdentityLoader,'requireBound'>){
  if(typeof execution?.withCurrentScope!=='function'||typeof identity?.requireBound!=='function')fail('MANDATORY_BOUND_CURRENT_COMPOSITION');
 }
 async assertCurrent(ticket:RuntimeTicket,binding:PrivateIdentityBinding,subject:RuntimeSubject):Promise<void>{
  closed(subject,['stage','wireEpoch','origin']);const selected=freeze(JSON.parse(canonical(subject))) as RuntimeSubject;
  let entered=0,finished=false,finalChecked=false,finalTailRan=false;
  const result=await this.execution.withCurrentScope(ticket,selected,async scope=>{
   if(++entered!==1||scope.source.authority.kind!=='PostgreSQL'||scope.source.authority.client!==scope.client)fail('SAME_BOUND_CURRENT_TRANSACTION_REQUIRED');
   noReturn(await this.identity.requireBound(scope,ticket,binding));
   noReturn(scope.beforeCommit({afterFenceWait:async()=>{noReturn(await this.identity.requireBound(scope,ticket,binding));finalChecked=true;},checkFresh:()=>{if(!finalChecked)fail('BOUND_CURRENT_FINAL_CHECK_REQUIRED');finalTailRan=true;}}));
   finished=true;
  });
  if(result!==undefined||entered!==1||!finished||!finalChecked||!finalTailRan)fail('BOUND_CURRENT_SCOPE_INCOMPLETE');
 }
}
