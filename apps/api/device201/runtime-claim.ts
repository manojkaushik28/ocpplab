/** One-use retained ticket loader. It creates no peer, actor or wire permission. */
import {Device201Validation} from './profile';
import {freeze,contextCopy} from './types';
import {SourceFault} from './source/types';
import {hash,sealRows,identity,digest} from './source/policy';
import type {DatabaseFactory} from './source/postgres';
import {claimOriginalDeviceExecution} from './authority/bootstrap';
import {PgAuthorityRepository,type CurrentEpochGuard} from './authority/postgres';
import {captureExecutionBudget,assertExecutionBudget,type ExecutionBudget} from './authority/session_source';
import {compiledCatalog} from './authority/authority';
import {requireCompiledWrite} from './authority/capture';
import type {Ticket,CatalogPort} from './authority/ports';
import type {RuntimeTicket} from './runtime-ports';
import type {Ocpp201Clock} from '../../../packages/contracts/ocpp201_runtime';
/** First execution precedes an actor. Any accidental wire check fails closed. */
const beforeActor:CurrentEpochGuard=Object.freeze({classification:'OwnedRuntime',assertCurrent:async()=>{throw new SourceFault('OWNED_ACTOR_NOT_CREATED');}});
export class RetainedRuntimeClaim {
 private attempted=false;private ticket:Ticket;
 constructor(private database:DatabaseFactory,input:Ticket,private validation:Device201Validation,private clock:Ocpp201Clock,private catalog:CatalogPort=compiledCatalog,private sessionOperation:'deviceRuns201.create'|'deviceTests201.create'='deviceRuns201.create'){
  if(!['deviceRuns201.create','deviceTests201.create'].includes(sessionOperation))throw new SourceFault('ORIGINAL_SESSION_OPERATION_MISMATCH');
  if(typeof database!=='function'||!(validation instanceof Device201Validation)||typeof clock?.wallNowMs!=='function'||typeof clock.monotonicNowMs!=='function'||typeof clock.logicalNowIso!=='function')throw new SourceFault('MANDATORY_RUNTIME_CLAIM_PORT');
  this.ticket=freeze({context:contextCopy(input.context),executionFence:input.executionFence,sourceFingerprint:input.sourceFingerprint});identity(this.ticket.executionFence);if(!digest(this.ticket.sourceFingerprint))throw new SourceFault('EXECUTION_BINDING_INVALID');
 }
 async claimFirstExecution():Promise<RuntimeTicket>{
  if(this.attempted)throw new SourceFault('EXECUTION_ALREADY_SEALED');requireCompiledWrite(this.sessionOperation,this.catalog);this.attempted=true;this.validation.recheck();
  await claimOriginalDeviceExecution(this.database,this.ticket,beforeActor,this.catalog,this.sessionOperation);
  let committedBudget:ExecutionBudget|null=null;
  const result=await new PgAuthorityRepository(this.database,beforeActor,this.catalog).active(this.ticket,'Session',null,'Admit',null,async(_client,source)=>{
   const rows=await source.loadAdmission(),seal=sealRows(rows,this.ticket.context,this.ticket.executionFence),budget=captureExecutionBudget(rows,this.ticket,'Active');
   if(hash(seal)!==this.ticket.sourceFingerprint||rows.runtime?.phase!=='Connecting'||rows.runtime.revision!==1)throw new SourceFault('ORIGINAL_RUNTIME_CLAIM_MISMATCH');
   this.validation.recheck();const actual=this.validation.provenance.original;
   if(actual.buildId!==seal.validator.buildId||actual.manifestSha256!==seal.validator.manifestSha256||hash(seal.validator.schemas)!==hash(this.validation.schemaSources)||seal.sourceFixture.identities.length<1||seal.identityAliases.length<1||hash(seal.sourceFixture.identities.map(x=>x.alias))!==hash(seal.identityAliases)||this.clock.logicalNowIso()!==seal.sourceFixture.logicalEpoch)throw new SourceFault('ORIGINAL_RUNTIME_SOURCE_UNAVAILABLE');
   const wall=Math.max(Date.now(),this.clock.wallNowMs()),monotonic=this.clock.monotonicNowMs();assertExecutionBudget(budget,this.ticket,wall);committedBudget=budget;
   if(!Number.isFinite(monotonic)||monotonic<0)throw new SourceFault('MONOTONIC_UNAVAILABLE');
   return freeze({context:this.ticket.context,executionFence:this.ticket.executionFence,sourceFingerprint:this.ticket.sourceFingerprint,classification:'RetainedPort' as const,runtimeRevision:1,initialWireEpoch:0,initialControlOrdinal:0 as const,source:seal,validator:seal.validator,baseFixture:seal.sourceFixture,logicalEpoch:seal.sourceFixture.logicalEpoch,modelMetadata:seal.chargingStation,identityAliases:seal.identityAliases,runDeadlineMonotonicMs:monotonic+budget.runDeadlineMs-wall});
  });
  this.validation.recheck();if(!committedBudget)throw new SourceFault('ORIGINAL_RUNTIME_SOURCE_UNAVAILABLE');assertExecutionBudget(committedBudget,this.ticket,Math.max(Date.now(),this.clock.wallNowMs()));
  const current=this.clock.monotonicNowMs();if(!Number.isFinite(current)||current<0||current>=result.runDeadlineMonotonicMs||this.clock.logicalNowIso()!==result.logicalEpoch||hash(result.validator.schemas)!==hash(this.validation.schemaSources))throw new SourceFault('ORIGINAL_RUNTIME_SOURCE_UNAVAILABLE');return result;
 }
}
