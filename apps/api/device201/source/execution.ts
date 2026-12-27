/** Private source repository composer. Its registry spans the outer COMMIT, not just the body. */
import {sameContext,type Context} from '../types';
import type {RuntimeTicket} from '../runtime-ports';
import {SourceFault,type Repository,type Transaction,type CurrentGuard} from './types';
import {hash} from './policy';
import {PgDeviceRepository,type DatabaseFactory} from './postgres';
import {PgExecutionTransactions,type ExecutionScope,type ExecutionSubject,type ExecutionEpochGuard} from '../authority/execution';
import {compiledCatalog} from '../authority/authority';
import type {CatalogPort} from '../authority/ports';
export interface SourceExecutionBinding {
 readonly classification:'OwnedRuntime';
 /** Returns the one original factory-owned RuntimeTicket object. */
 original():RuntimeTicket;
 initial(ticket:RuntimeTicket):Readonly<{subject:ExecutionSubject;epochs:ExecutionEpochGuard}>;
 /** Resolve exact retained origins for this actual source subject. Never accept a public authority DTO. */
 assert(scope:ExecutionScope,ticket:RuntimeTicket,seal:Parameters<CurrentGuard>[1],stage:Parameters<CurrentGuard>[2],subject:Parameters<CurrentGuard>[3]):Promise<void>;
}
export type SourceExecutionContext=Readonly<{scope:ExecutionScope;ticket:RuntimeTicket}>;
export class PgSourceExecutionRepository implements Repository {
 readonly classification='RetainedPort' as const;readonly guard:CurrentGuard;
 private execution:PgExecutionTransactions;private faults:PgDeviceRepository;private activeScopes=new WeakMap<Transaction,SourceExecutionContext>();
 constructor(database:DatabaseFactory,private binding:SourceExecutionBinding,catalog:CatalogPort=compiledCatalog){
  if(binding?.classification!=='OwnedRuntime'||typeof binding.original!=='function'||typeof binding.initial!=='function'||typeof binding.assert!=='function')throw new SourceFault('MANDATORY_SOURCE_EXECUTION_BINDING');
  this.execution=new PgExecutionTransactions(database,catalog);this.faults=new PgDeviceRepository(database);
  this.guard=async(tx,seal,stage,subject)=>{const current=this.context(tx);if(hash(seal)!==current.ticket.sourceFingerprint)throw new SourceFault('ORIGINAL_RUN_SOURCE_MISMATCH');const result:unknown=await this.binding.assert(current.scope,current.ticket,seal,stage,subject);if(result!==undefined)throw new SourceFault('AUTHORITY_GUARD_RETURN_INVALID');};
 }
 context(tx:Transaction):SourceExecutionContext{
  const current=this.activeScopes.get(tx);if(!current||current.scope.source!==tx||tx.authority.kind!=='PostgreSQL'||tx.authority.client!==current.scope.client)throw new SourceFault('SAME_SOURCE_EXECUTION_TRANSACTION_REQUIRED');
  if(this.binding.original()!==current.ticket)throw new SourceFault('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');return current;
 }
 async atomic<T>(context:Context,fence:string,body:(tx:Transaction)=>Promise<T>):Promise<T>{
  const ticket=this.binding.original();if(ticket.classification!=='RetainedPort'||!sameContext(context,ticket.context)||fence!==ticket.executionFence)throw new SourceFault('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');
  const original=this.binding.initial(ticket);let actual:Transaction|null=null;
  try{return await this.execution.active(ticket,original.epochs,original.subject,async scope=>{actual=scope.source;if(this.activeScopes.has(actual))throw new SourceFault('SOURCE_EXECUTION_ALREADY_BOUND');this.activeScopes.set(actual,Object.freeze({scope,ticket}));const tx=actual;scope.beforeCommit({afterFenceWait:async()=>{this.context(tx);},checkFresh:()=>{this.context(tx);}});return body(actual);});}
  finally{if(actual)this.activeScopes.delete(actual);}
 }
 async markSourceFailed(context:Context,fence:string,code:string){const ticket=this.binding.original();if(!sameContext(context,ticket.context)||fence!==ticket.executionFence)throw new SourceFault('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');await this.faults.markSourceFailed(context,fence,code);}
 /** These separate execution owners must use their original guarded factories. */
 async beginFirstExecution(..._args:Parameters<Repository['beginFirstExecution']>):ReturnType<Repository['beginFirstExecution']>{throw new SourceFault('ORIGINAL_BOOTSTRAP_REQUIRED');}
 async transitionRuntime(..._args:Parameters<Repository['transitionRuntime']>):ReturnType<Repository['transitionRuntime']>{throw new SourceFault('ORIGINAL_RUNTIME_TRANSITION_REQUIRED');}
}
