/** Causality constraints on already independently loaded named branch cuts.
 * This does not make a checkpoint DTO its own protocol/effect proof. */
import type {State} from '../steps/types';import type {Command} from '../types';import {hash,canonical} from '../source/policy';import {freeze} from '../types';import {ResultFault} from './types';
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);function fail(c:string):never{throw new ResultFault(c);}
export function initialBranch(before:State){if(before.wireEpoch!==1||before.connection!=='Ready'||before.cable||before.authorizedAlias!==null||before.transactionAlias!==null||before.transactionIdentityAlias!==null||before.transaction!==null||before.pendingEffect!==null||!before.status)fail('RESULT_INITIAL_BRANCH_NOT_ORIGINAL');}
export function continueBranch(previous:State,before:State){if(!same(previous,before))fail('RESULT_CASE_BRANCH_CHAIN_GAP');}
export function commandBranch(command:Command,origin:{coreId:string;epoch:number},response:string,before:State,after:State,resetObserved:boolean,lastCore:any){
 if(before.connection!=='Ready'||origin.epoch!==before.wireEpoch)fail('RESULT_COMMAND_BEFORE_NOT_READY');
 for(const key of ['cable','authorizedAlias','transactionAlias','transactionIdentityAlias','identity'] as const)if(!same(before[key],after[key]))fail('RESULT_UNRELATED_COMMAND_BRANCH_MUTATION');
 if(command.kind==='ReadSettings'||command.kind==='WriteSettings'){if(!same(before,after))fail('RESULT_UNRELATED_COMMAND_BRANCH_MUTATION');return;}
 if(response==='Rejected'){if(!same(before,after))fail('RESULT_REJECTED_COMMAND_CHANGED_BRANCH');return;}
 if(response==='Scheduled'){if(!same({...before,pendingEffect:{kind:command.kind==='Reset'?'Reset':'Availability',origin}},after)||!before.transaction?.active)fail('RESULT_SCHEDULED_COMMAND_BRANCH_MISMATCH');return;}
 if(response!=='Accepted')fail('RESULT_COMMAND_BRANCH_UNCONFIRMED');
 if(command.kind==='Availability'){if(!same({...before,status:after.status,pendingEffect:null},after)||!after.status)fail('RESULT_UNRELATED_COMMAND_BRANCH_MUTATION');return;}
 if(!resetObserved||after.wireEpoch!==before.wireEpoch+1||after.connection!=='Ready'||!after.status||same(before.acceptedBoot,after.acceptedBoot)||after.pendingEffect!==null)fail('RESULT_RESET_BRANCH_UNCONFIRMED');
 if(before.transaction?.active){const a=after.transaction,b=before.transaction;if(!a||a.active||a.seqNo!==b.seqNo+1||a.energyWh!==b.energyWh||!lastCore||lastCore.eventType!=='Ended'||lastCore.triggerReason!=='ResetCommand'||lastCore.stoppedReason!=='ImmediateReset'||lastCore.seqNo!==a.seqNo||lastCore.energyWh!==a.energyWh)fail('RESULT_RESET_TRANSACTION_CAUSALITY_MISMATCH');}
 else if(!same(before.transaction,after.transaction))fail('RESULT_UNRELATED_COMMAND_BRANCH_MUTATION');
}
