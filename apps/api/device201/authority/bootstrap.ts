/** Inactive original-session bootstrap; no route/catalog/default epoch or permission port. */
import {PgDeviceRepository,type DatabaseFactory,type BeforeCommitCheck} from '../source/postgres';
import {SourceFault,type CurrentGuard,type Transaction,type ExecutionMetadata,type SourceSeal} from '../source/types';
import {firstExecutionSealRows,sealRows,hash,digest,identity} from '../source/policy';
import {contextCopy,sameContext} from '../types';
import {OriginalAuthority,AuthorityFault,record,compiledCatalog} from './authority';
import {EstablishedAuthority} from './established_ports';
import {PgAuthorityTransaction,type CurrentEpochGuard} from './postgres';
import {captureExecutionBudget,assertExecutionBudget,type ExecutionBudget} from './session_source';
import {requireCompiledWrite} from './capture';
import type {Ticket,CatalogPort,Operation} from './ports';
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
class BootstrapScope{
 private latest:Readonly<{transaction:Transaction;guard:OriginalAuthority;budget:ExecutionBudget}>|null=null;
 constructor(readonly ticket:Ticket,private epochs:CurrentEpochGuard,private catalog:CatalogPort,private operation:Operation){if(epochs?.classification!=='OwnedRuntime'||typeof epochs.assertCurrent!=='function')fail('OWNED_RUNTIME_EPOCH_REQUIRED');}
 readonly guard:CurrentGuard=async(tx,seal,_stage,subject)=>{
  if(subject.kind!=='FirstExecution'||subject.id!=='execution'||subject.controlAlias!==null||subject.epoch!==null)fail('FIRST_EXECUTION_SUBJECT_REQUIRED');
  await this.check(tx,seal);
 };
 async check(tx:Transaction,expected?:SourceSeal):Promise<void>{
  this.latest=null;
  try{
   if(tx.classification!=='RetainedPort'||tx.authority.kind!=='PostgreSQL')fail('SAME_TRANSACTION_REQUIRED');
   const ticket=this.ticket,rows=await tx.loadAdmission(),initial=rows.execution===null;
   const seal=initial?firstExecutionSealRows(rows,ticket.context,ticket.executionFence):sealRows(rows,ticket.context,ticket.executionFence);
   if(hash(seal)!==ticket.sourceFingerprint||expected&&hash(expected)!==ticket.sourceFingerprint)fail('ORIGINAL_RUN_SOURCE_MISMATCH');
   const reader=new PgAuthorityTransaction(tx.authority.client,ticket,tx,this.epochs),original=record(await reader.session(ticket.context),'Session',ticket,ticket.context.runId),guard=new OriginalAuthority(new EstablishedAuthority(tx.authority.client),this.catalog);
   if(original.snapshot.operation!==this.operation)fail('ORIGINAL_SESSION_OPERATION_MISMATCH');requireCompiledWrite(this.operation,this.catalog);
   if(initial){
    const row=(await tx.authority.client.query(`SELECT r.created_by,r.snapshot->>'authority' AS authority,r.snapshot->>'admittedAcr' AS acr,
     r.snapshot->>'membershipRevision' AS admitted_membership_revision,m.revision,m.active,m.role,
     q.state,q.fence,q.station_id,q.quality,q.online_released_at,
     (SELECT count(*)::int FROM evlab.run_reservations x WHERE x.workspace_id=r.workspace_id AND x.state='Executing') AS executing_count,
     (SELECT count(*)::int FROM evlab.run_reservations x WHERE x.workspace_id=r.workspace_id AND x.online_reserved_at IS NOT NULL AND x.online_released_at IS NULL) AS online_count
     FROM evlab.runs r JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id)=(r.workspace_id,r.environment_id,r.id)
     JOIN evlab.members m ON(m.workspace_id,m.identity)=(r.workspace_id,r.created_by)
     WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) FOR SHARE OF m,q`,[ticket.context.workspaceId,ticket.context.environmentId,ticket.context.runId])).rows[0],s=original.snapshot;
    if(!row||row.created_by!==s.principal||row.authority!==s.authorityRef||row.acr!==s.acr||row.admitted_membership_revision!==String(s.membershipRevision)||row.revision!==s.membershipRevision||!row.active||!['Administrator','Operator'].includes(row.role)||row.state!=='Executing'||row.fence!==ticket.executionFence||row.station_id!==ticket.context.stationId||row.quality!=='Observed'||row.online_released_at!==null||row.executing_count>2||row.online_count>10)fail('CURRENT_RUN_SOURCE_UNAVAILABLE');
    await guard.assertAdmissionIdentity(s);
    if(hash(firstExecutionSealRows(await tx.loadAdmission(),ticket.context,ticket.executionFence))!==ticket.sourceFingerprint)fail('ORIGINAL_RUN_SOURCE_MISMATCH');
   }else await guard.assertSession(reader,ticket,'BeforeCommit',null);
   // The source may have been removed during policy/registry waits. Final active
   // checks also hold the original private source rows until this transaction commits.
   const fresh=await tx.loadAdmission(),again=initial?firstExecutionSealRows(fresh,ticket.context,ticket.executionFence):sealRows(fresh,ticket.context,ticket.executionFence);
   if(hash(again)!==ticket.sourceFingerprint)fail('ORIGINAL_RUN_SOURCE_MISMATCH');
   const budget=captureExecutionBudget(fresh,ticket,initial?'BeforeFirstExecution':'Active');
   guard.checkFreshTail();assertExecutionBudget(budget,ticket,Date.now());this.latest={transaction:tx,guard,budget};
  }catch(error){if(error instanceof AuthorityFault)throw new SourceFault(error.code);throw error;}
 }
 fresh(tx:Transaction){if(!this.latest||this.latest.transaction!==tx)fail('AUTHORITY_TAIL_UNAVAILABLE');try{noReturn(this.latest.guard.checkFreshTail());assertExecutionBudget(this.latest.budget,this.ticket,Date.now());}catch(error){if(error instanceof AuthorityFault)throw new SourceFault(error.code);throw error;}}
}
/** Claims exactly once through the existing first-execution implementation. */
export async function claimOriginalDeviceExecution(database:DatabaseFactory,input:Ticket,epochs:CurrentEpochGuard,catalog:CatalogPort=compiledCatalog,operation:'deviceRuns201.create'|'deviceTests201.create'='deviceRuns201.create'):Promise<ExecutionMetadata>{
 if(operation!=='deviceRuns201.create'&&operation!=='deviceTests201.create')fail('ORIGINAL_SESSION_OPERATION_MISMATCH');requireCompiledWrite(operation,catalog);const ticket:Ticket=Object.freeze({context:contextCopy(input.context),executionFence:input.executionFence,sourceFingerprint:input.sourceFingerprint});identity(ticket.executionFence);if(!digest(ticket.sourceFingerprint))fail('EXECUTION_BINDING_INVALID');
 const scope=new BootstrapScope(ticket,epochs,catalog,operation);
 class BootstrapRepository extends PgDeviceRepository{
  async atomic<T>(context:Ticket['context'],fence:string,body:(tx:Transaction)=>Promise<T>,extra?:BeforeCommitCheck):Promise<T>{
   if(!sameContext(context,ticket.context)||fence!==ticket.executionFence)fail('FIRST_EXECUTION_CONTEXT_MISMATCH');let actual:Transaction|null=null;
   return super.atomic(context,fence,async tx=>{actual=tx;return body(tx);},{assertCurrent:async()=>{if(extra)noReturn(await extra.assertCurrent());if(!actual)fail('SAME_TRANSACTION_REQUIRED');await scope.check(actual);},checkFresh:()=>{if(extra)noReturn(extra.checkFresh());if(!actual)fail('SAME_TRANSACTION_REQUIRED');scope.fresh(actual);}});
  }
 }
 return new BootstrapRepository(database).beginFirstExecution(ticket.context,ticket.executionFence,scope.guard);
}
