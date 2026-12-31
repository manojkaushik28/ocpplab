import type {PgRuntimeExecution} from './runtime-execution';
import type {PgOwnedDeviceIdentityLoader} from './identity-owned';
/** Inactive original-resource bridges. No retained step outcome implementation. */
import type {DatabaseFactory} from './source/postgres';
import {SourceFault} from './source/types';
import {hash,closed,digest,identity,canonical} from './source/policy';
import {freeze,sameContext,epoch,commandAuthorityBinding} from './types';
import type {CommandAuthorityBinding} from './types';
import type {OwnedRuntimeBinding} from './owned-runtime';
import type {RuntimeTicket,CommandAdmissionPort,CommandResourceRef,AdmittedCommand,StepAdmissionPort,OriginalStepRef,AdmittedStep,StepAuthorityPort,PrivateIdentityBinding} from './runtime-ports';
import {DeviceAuthorityResources} from './authority/resources';
import {PgAuthorityRepository,type CurrentEpochGuard} from './authority/postgres';
import {compiledCatalog,compiledSessionOperation} from './authority/authority';
import {requireCompiledWrite} from './authority/capture';
import type {CatalogPort,Ticket,Stage} from './authority/ports';
import {device201CommandInput,device201StepInput} from '../../../packages/contracts/ocpp201_device';
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
function ref(value:CommandResourceRef):CommandResourceRef{closed(value,['id','fingerprint']);identity(value.id);if(!digest(value.fingerprint))fail('ORIGINAL_RESOURCE_REFERENCE_INVALID');return freeze({...value});}
const op={Reset:'deviceControls201.reset',Availability:'deviceControls201.availability',ReadSettings:'deviceControls201.getVariables',WriteSettings:'deviceControls201.setVariables'} as const;
const authorityTicket=(t:RuntimeTicket):Ticket=>({context:t.context,executionFence:t.executionFence,sourceFingerprint:t.sourceFingerprint});
function commandCopy(input:AdmittedCommand):AdmittedCommand{
 const v=JSON.parse(canonical(input));closed(v,['resourceRef','resourceId','command','alias','originEpoch','commandFingerprint','source']);ref(v.resourceRef);identity(v.resourceId);commandAuthorityBinding({coreId:v.alias,epoch:v.originEpoch});
 const command=device201CommandInput({title:'Original command',description:'Stored original command projection',command:v.command}).command;
 if(v.resourceId!==v.resourceRef.id||hash(command)!==v.commandFingerprint)fail('ORIGINAL_COMMAND_PROJECTION_MISMATCH');closed(v.source,['kind','id','fingerprint','classification']);
 if(v.source.kind!=='CommandResource'||v.source.id!==v.resourceId||v.source.fingerprint!==v.resourceRef.fingerprint||v.source.classification!=='RetainedPort')fail('ORIGINAL_COMMAND_PROJECTION_MISMATCH');return freeze(v) as AdmittedCommand;
}
function stepCopy(input:AdmittedStep):AdmittedStep{
 const v=JSON.parse(canonical(input));closed(v,['original','step','source']);ref(v.original);device201StepInput({title:'Original step',description:'Stored original step projection',step:v.step});closed(v.source,['kind','id','fingerprint','classification']);
 if(v.source.kind!=='ManualStepResource'||v.source.id!==v.original.id||v.source.fingerprint!==v.original.fingerprint||v.source.classification!=='RetainedPort')fail('ORIGINAL_STEP_PROJECTION_MISMATCH');return freeze(v) as AdmittedStep;
}
/** Owned binding is provided by the actual private actor factory, never request input. */
export class OwnedResourceScope{
 constructor(private database:DatabaseFactory,private owned:OwnedRuntimeBinding,private catalog:CatalogPort){if(typeof database!=='function'||owned?.classification!=='OwnedRuntime'||typeof owned.assertOriginal!=='function'||typeof owned.snapshot!=='function'||typeof owned.connection!=='function')fail('MANDATORY_OWNED_RESOURCE_PORT');}
 scope(t:RuntimeTicket,expectedEpoch?:number,allowDisconnected=false){
  if(t.classification!=='RetainedPort'||!Object.isFrozen(t))fail('ORIGINAL_RETAINED_RUNTIME_REQUIRED');noReturn(this.owned.assertOriginal(t));const original=this.owned.connection(t),s=this.owned.snapshot(t),wireEpoch=s.status.wireEpoch;epoch(wireEpoch);if(!Number.isSafeInteger(original.runtimeRevision)||original.runtimeRevision<1||s.runtimeRevision!==original.runtimeRevision)fail('ORIGINAL_RESOURCE_RUNTIME_CURSOR_MISMATCH');
  if(expectedEpoch!==undefined&&wireEpoch!==expectedEpoch)fail('OWNED_WIRE_EPOCH_MISMATCH');
  const check=()=>{noReturn(this.owned.assertOriginal(t));noReturn(original.assertLive());const fresh=this.owned.snapshot(t);
   if(!sameContext(original.context,t.context)||!sameContext(fresh.context,t.context)||original.executionFence!==t.executionFence||fresh.executionFence!==t.executionFence||original.sourceFingerprint!==t.sourceFingerprint||fresh.sourceFingerprint!==t.sourceFingerprint||original.status.wireEpoch!==wireEpoch||fresh.status.wireEpoch!==wireEpoch||fresh.runtimeRevision!==original.runtimeRevision||['NotStarted','Closing','Closed','Blocked'].includes(fresh.status.state))fail('CURRENT_OWNED_EPOCH_UNAVAILABLE');
   const pair=original.pair;if(pair){if(pair.wireEpoch!==wireEpoch||pair.station.role!=='Station'||pair.csms.role!=='CSMS'||[pair.station,pair.csms].some(p=>!p.isOpen||p.epoch!==wireEpoch||p.protocol!=='ocpp2.0.1'||!sameContext(p.context,t.context)))fail('CURRENT_OWNED_PAIR_UNAVAILABLE');}
   else {const d=original.disposal;if(!allowDisconnected||fresh.status.state!=='Disconnected'||!d||d.witness.reason!=='Disconnect'||d.witness.wireEpoch!==wireEpoch||!d.closeSettled||d.closeFailed!==false||!d.capturesDrained||d.stationOpen||d.csmsOpen)fail('CURRENT_OWNED_PAIR_UNAVAILABLE');}
  };check();
  const epochs:CurrentEpochGuard={classification:'OwnedRuntime',assertCurrent:async(client,ticket,wire)=>{if(hash(ticket)!==hash(authorityTicket(t))||wire!==wireEpoch)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');check();const rows=(await client.query('SELECT execution_fence,phase,revision FROM evlab.device201_runtime_state WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) FOR SHARE',[t.context.workspaceId,t.context.environmentId,t.context.runId])).rows;check();const phase=original.status.state==='Ready'||original.status.state==='Resetting'?'Ready':'Connecting';if(rows.length!==1||rows[0].execution_fence!==t.executionFence||rows[0].phase!==phase||rows[0].revision!==original.runtimeRevision)fail('ORIGINAL_RESOURCE_RUNTIME_CURSOR_MISMATCH');},checkFresh:(ticket,wire)=>{if(hash(ticket)!==hash(authorityTicket(t))||wire!==wireEpoch)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');check();}};
  return {wireEpoch,epochs,repository:new PgAuthorityRepository(this.database,epochs,this.catalog)};
 }
}
export class RetainedCommandAdmission implements CommandAdmissionPort{
 private owned:OwnedResourceScope;
 constructor(database:DatabaseFactory,owned:OwnedRuntimeBinding,private catalog:CatalogPort=compiledCatalog){this.owned=new OwnedResourceScope(database,owned,catalog);}
 async reserve(ticket:RuntimeTicket,original:CommandResourceRef,expectedAlias:string,wireEpoch:number):Promise<AdmittedCommand>{
  // The exact action is resolved from original storage below; the Session/default guard remains first.
  requireCompiledWrite(compiledSessionOperation(this.catalog),this.catalog);const reference=ref(original);commandAuthorityBinding({coreId:expectedAlias,epoch:wireEpoch});const scope=this.owned.scope(ticket,wireEpoch);
  const value=await new DeviceAuthorityResources(scope.repository,this.catalog).reserveCommand(authorityTicket(ticket),reference,expectedAlias,scope.wireEpoch);return commandCopy(value);
 }
 async assertOriginal(ticket:RuntimeTicket,input:AdmittedCommand,binding:CommandAuthorityBinding):Promise<void>{
  const admitted=commandCopy(input),origin=commandAuthorityBinding(binding);requireCompiledWrite(op[admitted.command.kind],this.catalog);
  if(origin.coreId!==admitted.alias||origin.epoch!==admitted.originEpoch)fail('ORIGINAL_COMMAND_PROJECTION_MISMATCH');const scope=this.owned.scope(ticket);
  await scope.repository.active(authorityTicket(ticket),'Command',origin,'AfterAwait',scope.wireEpoch,async(_client,_source,tx)=>{
   const claim=await tx.commandOrigin(authorityTicket(ticket),origin),stored=await tx.resource(ticket.context,'Command',admitted.resourceRef);
   if(!claim||!stored||claim.resourceId!==admitted.resourceId||claim.resourceFingerprint!==admitted.resourceRef.fingerprint||claim.originEpoch!==origin.epoch||claim.alias!==origin.coreId||stored.reference.fingerprint!==admitted.resourceRef.fingerprint||hash((stored.request as any).command)!==admitted.commandFingerprint||hash((stored.request as any).command)!==hash(admitted.command))fail('ORIGINAL_COMMAND_PROJECTION_MISMATCH');
  });
 }
}
const stages={Admit:'Admit',BeforeAllocation:'Prewrite',BeforeCall:'Prewrite',AfterAwait:'AfterAwait',Effect:'Effect'} as const;
export type StepRequestComposition=Readonly<{execution:Pick<PgRuntimeExecution,'withCurrentScope'>;identity:Pick<PgOwnedDeviceIdentityLoader,'requireBound'>}>;
export class RetainedStepAuthority implements StepAuthorityPort{
 private owned:OwnedResourceScope;private actor:OwnedRuntimeBinding;
 constructor(database:DatabaseFactory,owned:OwnedRuntimeBinding,private catalog:CatalogPort=compiledCatalog,private current:StepRequestComposition){this.actor=owned;this.owned=new OwnedResourceScope(database,owned,catalog);if(typeof current?.execution?.withCurrentScope!=='function'||typeof current.identity?.requireBound!=='function')fail('MANDATORY_STEP_REQUEST_COMPOSITION');}
 async assertRequests(ticket:RuntimeTicket,binding:PrivateIdentityBinding,inputs:readonly AdmittedStep[],stage:'BeforeAllocation'|'BeforeCall'|'AfterAwait',wireEpoch:number,origin:CommandAuthorityBinding|null):Promise<void>{
  requireCompiledWrite('deviceRuns201.step',this.catalog);if(!['BeforeAllocation','BeforeCall','AfterAwait'].includes(stage)||!Array.isArray(inputs)||inputs.length<1||inputs.length>2)fail('STEP_REQUEST_GROUP_INVALID');
  const originals=[...inputs],steps=inputs.map(stepCopy),ids=new Set(steps.map(s=>s.original.id));if(ids.size!==steps.length)fail('STEP_REQUEST_GROUP_INVALID');if(origin!==null)commandAuthorityBinding(origin);
  const owned=this.owned.scope(ticket,wireEpoch,false),same=()=>{const actual=this.actor.snapshot(ticket).activeEffect,expected=actual?commandAuthorityBinding({coreId:actual.origin.controlId,epoch:actual.origin.originEpoch}):null;if(canonical(expected)!==canonical(origin))fail('ORIGINAL_STEP_REQUEST_EFFECT_CHANGED');if(inputs.length!==originals.length||inputs.some((x,i)=>x!==originals[i]))fail('ORIGINAL_STEP_REQUEST_LIST_CHANGED');noReturn(owned.epochs.checkFresh!(authorityTicket(ticket),wireEpoch,stages[stage]));};same();
  let entered=0,finished=false,finalChecked=false,finalTailRan=false;const result=await this.current!.execution.withCurrentScope(ticket,{stage:'AfterAwait',wireEpoch,origin},async scope=>{
   if(++entered!==1||scope.source.authority.kind!=='PostgreSQL'||scope.source.authority.client!==scope.client)fail('SAME_STEP_REQUEST_TRANSACTION_REQUIRED');
   const tails:(()=>void)[]=[],fresh=()=>{same();for(const tail of tails)noReturn(tail());};
   noReturn(await owned.epochs.assertCurrent(scope.client,authorityTicket(ticket),wireEpoch,stages[stage]));fresh();noReturn(await this.current!.identity.requireBound(scope,ticket,binding));fresh();
   const projection=async()=>{for(const admitted of steps){const stored=await scope.authority.resource(ticket.context,'ManualStep',admitted.original);fresh();if(!stored||stored.reference.fingerprint!==admitted.original.fingerprint||hash((stored.request as any).step)!==hash(admitted.step))fail('ORIGINAL_STEP_PROJECTION_MISMATCH');}};
   for(const admitted of steps){tails.push(await scope.require({kind:'ManualStep',reference:admitted.original,wireEpoch},stages[stage]));fresh();}await projection();fresh();
   noReturn(scope.beforeCommit({afterFenceWait:async()=>{noReturn(await owned.epochs.assertCurrent(scope.client,authorityTicket(ticket),wireEpoch,'BeforeCommit'));fresh();noReturn(await this.current!.identity.requireBound(scope,ticket,binding));fresh();await projection();fresh();finalChecked=true;},checkFresh:()=>{if(!finalChecked)fail('STEP_REQUEST_FINAL_CHECK_REQUIRED');fresh();finalTailRan=true;}}));finished=true;
  });if(result!==undefined||entered!==1||!finished||!finalChecked||!finalTailRan)fail('STEP_REQUEST_SCOPE_INCOMPLETE');same();
 }
 async assert(ticket:RuntimeTicket,input:AdmittedStep,stage:keyof typeof stages,wireEpoch:number):Promise<void>{
  requireCompiledWrite('deviceRuns201.step',this.catalog);if(!Object.hasOwn(stages,stage))fail('STEP_AUTHORITY_STAGE_INVALID');const admitted=stepCopy(input),scope=this.owned.scope(ticket,wireEpoch,true);
  await scope.repository.active(authorityTicket(ticket),'ManualStep',admitted.original,stages[stage] as Stage,scope.wireEpoch,async(_client,_source,tx)=>{
   const stored=await tx.resource(ticket.context,'ManualStep',admitted.original);if(!stored||stored.reference.fingerprint!==admitted.original.fingerprint||hash((stored.request as any).step)!==hash(admitted.step))fail('ORIGINAL_STEP_PROJECTION_MISMATCH');
  });
 }
}
export class RetainedStepAdmission implements StepAdmissionPort{
 async enter(_ticket:RuntimeTicket,_step:AdmittedStep):Promise<never>{return fail('STEP_CHECKPOINT_STORE_UNAVAILABLE');}
 private owned:OwnedResourceScope;private claims=new WeakMap<RuntimeTicket,Map<string,AdmittedStep>>();
 constructor(database:DatabaseFactory,private actor:OwnedRuntimeBinding,private catalog:CatalogPort=compiledCatalog){this.owned=new OwnedResourceScope(database,actor,catalog);}
 async claim(ticket:RuntimeTicket,original:OriginalStepRef,wireEpoch:number):Promise<AdmittedStep>{requireCompiledWrite('deviceRuns201.step',this.catalog);const scope=this.owned.scope(ticket,wireEpoch,true),admitted=stepCopy(await new DeviceAuthorityResources(scope.repository,this.catalog).claimStep(authorityTicket(ticket),ref(original),scope.wireEpoch));let claims=this.claims.get(ticket);if(!claims){claims=new Map;this.claims.set(ticket,claims);}if(claims.has(admitted.original.id))fail('ORIGINAL_STEP_ALREADY_CACHED');claims.set(admitted.original.id,admitted);return admitted;}
 /** Trusted factory lookup of the exact server-returned object. This cache grants no execution right. */
 original(ticket:RuntimeTicket,reference:OriginalStepRef):AdmittedStep{noReturn(this.actor.assertOriginal(ticket));const r=ref(reference),admitted=this.claims.get(ticket)?.get(r.id);if(!admitted||admitted.original.fingerprint!==r.fingerprint)fail('ORIGINAL_CLAIMED_STEP_UNAVAILABLE');return admitted;}
 async finish(_ticket:RuntimeTicket,_step:AdmittedStep,_outcome:Parameters<StepAdmissionPort['finish']>[2]):Promise<never>{return fail('STEP_OUTCOME_STORE_UNAVAILABLE');}
}
