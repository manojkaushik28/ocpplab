import {randomUUID} from 'node:crypto';
import {ControlError} from '../../../../packages/contracts/local';
import {DEVICE_CONTROL_OPERATIONS,type DeviceControlOperation,type DeviceCommandIntent} from '../../../../packages/contracts/ocpp201_device_command_http';
import {OwnedResourceScope} from '../runtime-authority';
import {captureIdentityTail,assertCapturedCurrent} from '../authority/capture';
import {readOriginalPlanDefinition} from './plan-reader';
import {hash,canonical} from '../source/policy';
import {freeze} from '../types';
import type {ResourceRef} from '../authority/ports';
import {RetainedRuntimeBoundCurrent} from '../runtime-bound-current';
/** Review-only actual retained assessed composition. No catalog or API activation. */
/** Private, inactive composition. The compiled catalog still gates every new operation.
 * Construction does not claim a run, acquire an online slot, open a peer or activate routes.
 * Public activation and complete result evaluation remain separate gates.
 */
import {AsyncDeviceRuntime} from '../runtime';
import {Device201Validation} from '../profile';
import {LiveClock} from '../runtime-primitives';
import {DeviceFault} from '../types';
import {createOwnedRuntimeBinding} from '../owned-runtime';
import {PgRuntimeExecution} from '../runtime-execution';
import {PgRuntimeExecutionEvidence} from '../runtime-evidence';
import {PgOwnedDeviceIdentityLoader} from '../identity-owned';
import {RetainedCommandAdmission,RetainedStepAuthority} from '../runtime-authority';
import {RetainedRuntimeAuthority} from '../runtime-authority-port';
import {RetainedDeviceDiagnostics} from '../diagnostics';
import {OriginalDeviceIdentityPort} from '../private_identity';
import {OwnedSourceExecutionBinding} from '../source/owned';
import {PgSourceExecutionRepository} from '../source/execution';
import {PgProducerBindings} from '../source/producer';
import {SelectedDeviceSourceValidator} from '../source/validator';
import {DeviceSourceStore} from '../source/store';
import {PgExecutionTransactions} from '../authority/execution';
import {compiledCatalog} from '../authority/authority';
import type {Ticket,CatalogPort} from '../authority/ports';
import type {DatabaseFactory} from '../source/postgres';
import {PgRuntimeConnection} from '../connection/postgres';
import {ownedConnectionEpochs} from '../connection/owned';
import {SqlEffectPort} from '../effects/postgres';
import {PgEffectTransactions} from '../effects/transactions';
import {ownedEffectProducer} from '../effects/owned';
import {SqlCleanupPort} from '../effects/cleanup';
import {PgCleanupTransactions} from '../effects/cleanup-transactions';
import {PgRuntimeTerminal,type CommonCleanupBegin,type TerminalRequest} from '../runtime-terminal';
import {PgStepOutcomes} from '../steps/postgres';
import type {StepAdmissionPort} from '../runtime-ports';

export type AssessedRetainedDeviceRuntimeOptions=Readonly<{
 database:DatabaseFactory;input:Ticket;validation:Device201Validation;clock:LiveClock;catalog?:CatalogPort;
}>;

/** One actor, one original claim and one shared private identity/source/authority graph.
 * No serialized actor recovery, injectable permission booleans or VolatileFixture adapters.
 */
function composeAssessedRetainedDeviceRuntime(options:AssessedRetainedDeviceRuntimeOptions){
 if(typeof options?.database!=='function'||!(options.validation instanceof Device201Validation)||!(options.clock instanceof LiveClock))throw new DeviceFault('MANDATORY_RETAINED_RUNTIME_COMPOSITION');
 const {database,input,validation,clock}=options,catalog=options.catalog??compiledCatalog,owned=createOwnedRuntimeBinding();
 const identity=new PgOwnedDeviceIdentityLoader(database,owned,clock,catalog);
 const privateIdentities=new OriginalDeviceIdentityPort(input.context),validator=new SelectedDeviceSourceValidator(validation);
 const repository=new PgSourceExecutionRepository(database,new OwnedSourceExecutionBinding(owned),catalog);
 const births=new PgProducerBindings(repository,owned),commands=new RetainedCommandAdmission(database,owned,catalog),steps=new AssessedStepPort(database,owned,identity,catalog);
 // Keep the exact admitted object: the original claim cache proves its source,
 // while the outcome store binds the actor's active branch in the same graph.

 const connection=new PgRuntimeConnection({execution:new PgExecutionTransactions(database,catalog),epochs:(ticket,operation)=>ownedConnectionEpochs(owned,ticket,operation),owned,steps:{original:(ticket,reference)=>steps.original(ticket,reference).original},sourceContext:repository,identity});
 const evidence=new PgRuntimeExecutionEvidence({owned,identity,pairs:connection,clock});
 const executionOptions={database,input,validation,clock,owned,evidence,catalog,sessionOperation:'deviceTests201.create' as const};
 const execution=new PgRuntimeExecution(executionOptions);
 const source=new DeviceSourceStore(input.context,input.executionFence,repository,repository.guard,validator,privateIdentities,(transaction,seal,core,beforeEpoch)=>connection.resetWireProof(transaction,seal,core,beforeEpoch),births);
 const effects=new SqlEffectPort(new PgEffectTransactions(database,owned,catalog),ownedEffectProducer(owned));
 const cleanup=new SqlCleanupPort({transactions:new PgCleanupTransactions(database,owned,catalog),producer:owned,validator,identities:privateIdentities});
 const commandCaseBoundary=new CommandCaseBoundaryWriter(database,owned,catalog);
 const actor=new AsyncDeviceRuntime({execution,identity,boundCurrent:new RetainedRuntimeBoundCurrent(execution,identity),commands,steps,commandCaseBoundary,stepAuthority:new RetainedStepAuthority(database,owned,catalog,{execution,identity}),connection,source,effects,cleanup,authority:new RetainedRuntimeAuthority(database,owned,catalog),diagnostics:new RetainedDeviceDiagnostics(database,owned,catalog),clock},validation);
 execution.bindRuntime(actor);
 return {actor,owned};
}

import {AssessedStepPort} from './assessed-step-port';
import {AssessedCaseAdmission,OriginalCaseBirth} from './case-admission';
import {PgHistoricalSource} from './historical-source';
import {PgHistoricalAuthority} from './historical-authority';
import {requireCurrentDeviceResourceAccess} from './resource-access';
import {admissionSealRows} from '../source/policy';
import {record} from '../authority/authority';
import {SourceFault} from '../source/types';
import {checkBoundary} from './checkpoint';
import {CommandCaseBoundaryWriter} from './command-case-writer';
import {DeviceResultWriter,actualResultCatalog} from './writer';
import {PgResultSourceLoader} from './postgres-result-source';
import {PgResultAuthority} from './postgres-result-authority';
import type {Scope} from '../../store';
import type {Plan} from './types';
/** The plan and selector are loaded by this private harness from exact immutable rows;
 * the current dispatching account is independently captured for every resource. */
export function createAssessedRetainedDeviceSession(options:AssessedRetainedDeviceRuntimeOptions&Readonly<{beginCommonCleanup:CommonCleanupBegin}>){
 const {actor,owned}=composeAssessedRetainedDeviceRuntime(options),catalog=options.catalog??compiledCatalog,
 terminal=new PgRuntimeTerminal({database:options.database,owned,clock:options.clock,beginCommonCleanup:options.beginCommonCleanup}),
 admissions=new AssessedCaseAdmission(options.database,owned,catalog),resourceOwner=new OwnedResourceScope(options.database,owned,catalog),writer=new DeviceResultWriter(options.database,new PgResultSourceLoader(options.validation,Date.now),new PgResultAuthority(Date.now,catalog),catalog===compiledCatalog?actualResultCatalog:catalog);
 return Object.freeze({runtime:actor,sealNewWork:()=>actor.sealNewWork(),
  async assertCommandCaller(scope:Scope,operation:DeviceControlOperation){return options.database(async client=>{let committing=false,acknowledged=false;await client.query('BEGIN');try{const access=await requireCurrentDeviceResourceAccess(client,scope,operation);access.checkFresh();committing=true;await client.query('COMMIT');acknowledged=true;access.checkFresh();}catch(error){if(!committing&&!acknowledged)await client.query('ROLLBACK').catch(()=>{});if(committing&&!acknowledged)throw new SourceFault('COMMAND_ACCESS_COMMIT_UNCONFIRMED',true);throw error;}});},
  sealIdleForFinish:()=>actor.sealIdleForFactoryFinish(),
  async assertFinishCaller(scope:Scope){return options.database(async client=>{let committing=false,acknowledged=false;await client.query('BEGIN');try{
   const first=await requireCurrentDeviceResourceAccess(client,scope,'deviceRuns201.finish'),check=()=>first.checkFresh(),ticket=options.input,args=[ticket.context.workspaceId,ticket.context.environmentId,ticket.context.runId];
   const headers=(await client.query('SELECT created_by,fence,evidence_expired_at FROM evlab.runs WHERE(workspace_id,environment_id,id)=($1,$2,$3) FOR SHARE',args)).rows;check();
   if(headers.length!==1||headers[0].fence!==ticket.executionFence||headers[0].evidence_expired_at!==null)throw new SourceFault('ORIGINAL_FINISH_SOURCE_UNAVAILABLE');
   if(first.scope.principal!==headers[0].created_by&&first.scope.role!=='Administrator')throw new ControlError(403,'ACCESS_DENIED','Only the original owner or an administrator may finish this local session.');
   const source=new PgHistoricalSource(client,ticket.context,check),original=await source.loadAdmission();check();
   if(hash(admissionSealRows(original,ticket.context))!==ticket.sourceFingerprint||original.sourceExpiredAt!==null||original.sourceFaultCode!==null||!await new PgHistoricalAuthority(client,ticket,source,check).session(ticket.context))throw new SourceFault('ORIGINAL_FINISH_SOURCE_UNAVAILABLE');check();
   const last=await requireCurrentDeviceResourceAccess(client,scope,'deviceRuns201.finish');first.checkFresh();last.checkFresh();committing=true;await client.query('COMMIT');acknowledged=true;first.checkFresh();last.checkFresh();return ()=>{first.checkFresh();last.checkFresh();};
  }catch(error){if(!committing&&!acknowledged)await client.query('ROLLBACK').catch(()=>{});if(committing&&!acknowledged)throw new SourceFault('FINISH_ACCESS_COMMIT_UNCONFIRMED',true);throw error;}});},
  /** Server-resolve the immutable case before the existing independently current
   * original-resource birth. No supplied plan/fingerprint/ticket is accepted. */
  async admitSelectedCommand(scope:Scope,operation:DeviceControlOperation,intent:DeviceCommandIntent,key:string,requestId:string){
   actor.assertNewWorkForFactory();const t=owned.original(),current=resourceOwner.scope(t),ticket=freeze({context:t.context,executionFence:t.executionFence,sourceFingerprint:t.sourceFingerprint});
   const chosen=await current.repository.active(ticket,'Session',null,'Admit',current.wireEpoch,async(client)=>{
    const caller=await captureIdentityTail(client,scope,{kind:'Command',context:t.context,resourceId:randomUUID(),operation,sourceFingerprint:t.sourceFingerprint,requestFingerprint:hash(intent)},catalog);
    const check=()=>{actor.assertNewWorkForFactory();caller.checkFresh();if(typeof current.epochs.checkFresh!=='function')throw new DeviceFault('MANDATORY_OWNED_RESOURCE_TAIL');current.epochs.checkFresh(ticket,current.wireEpoch,'Admit');};check();
    const rows=(await client.query("SELECT b.plan_revision_id,b.plan_fingerprint,b.source_fingerprint,r.snapshot->'deviceAssessment' AS assessment FROM evlab.device201_run_plan_bindings b JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(b.workspace_id,b.environment_id,b.run_id) WHERE(b.workspace_id,b.environment_id,b.run_id)=($1,$2,$3) FOR SHARE OF b,r",[t.context.workspaceId,t.context.environmentId,t.context.runId])).rows;check();
    if(rows.length!==1)throw new DeviceFault('ORIGINAL_ASSESSED_PLAN_BINDING_MISSING');const b=rows[0],a=b.assessment;
    if(b.source_fingerprint!==t.sourceFingerprint||a?.format!=='local-device201-assessment-binding@1'||a.planRevisionId!==b.plan_revision_id||a.planFingerprint!==b.plan_fingerprint)throw new DeviceFault('ORIGINAL_ASSESSED_PLAN_BINDING_CHANGED');
    const plan=await readOriginalPlanDefinition(client,t.context,b.plan_revision_id,check);check();
    const planned=plan.definition.cases.find(c=>c.key===intent.caseKey);
    if(plan.fingerprint!==b.plan_fingerprint||!planned||planned.action.kind!=='Command'||DEVICE_CONTROL_OPERATIONS[planned.action.request.command.kind]!==operation||canonical(planned.action.request)!==canonical(intent.request))throw new ControlError(409,'DEVICE_COMMAND_CASE_MISMATCH','The confirmed command must match its original authored case.');
    await assertCapturedCurrent(client,caller.snapshot,catalog);check();return {selected:{planRevisionId:plan.revisionId,planFingerprint:plan.fingerprint,caseKey:planned.key},planned};
   });
   actor.assertNewWorkForFactory();return admissions.admit(t,scope,chosen.selected,chosen.planned,key,requestId);
  },
  /** Historical receipt verification is independent of the creator's current grant.
   * The current reader needs this exact command operation. This path creates no
   * resource, claim, alias, callback or dispatch, even after the original closes. */
  async replaySelectedCommand(scope:Scope,operation:DeviceControlOperation,intent:DeviceCommandIntent,reference:ResourceRef,completed:boolean){
   const ticket=options.input,args=[ticket.context.workspaceId,ticket.context.environmentId,ticket.context.runId];
   return options.database(async client=>{let committing=false,acknowledged=false;await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');try{
    const first=await requireCurrentDeviceResourceAccess(client,scope,operation),check=()=>first.checkFresh();check();
    const source=new PgHistoricalSource(client,ticket.context,check),authority=new PgHistoricalAuthority(client,ticket,source,check);
    const original=await source.loadAdmission(),seal=admissionSealRows(original,ticket.context);check();
    if(hash(seal)!==ticket.sourceFingerprint||original.fence!==ticket.executionFence||original.sourceExpiredAt!==null||original.sourceFaultCode!==null||original.execution?.fence!==ticket.executionFence||original.execution.sourceFingerprint!==ticket.sourceFingerprint||!await authority.session(ticket.context))throw new SourceFault('ORIGINAL_COMMAND_REPLAY_SOURCE_UNAVAILABLE');check();
    const bindings=(await client.query('SELECT * FROM evlab.device201_run_plan_bindings WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) FOR SHARE',args)).rows;check();
    if(bindings.length!==1||bindings[0].source_fingerprint!==ticket.sourceFingerprint)throw new SourceFault('ORIGINAL_ASSESSED_PLAN_BINDING_MISSING');
    const plan=await readOriginalPlanDefinition(client,ticket.context,bindings[0].plan_revision_id,check),planned=plan.definition.cases.find(c=>c.key===intent.caseKey);
    if(plan.fingerprint!==bindings[0].plan_fingerprint||!planned||planned.action.kind!=='Command'||DEVICE_CONTROL_OPERATIONS[planned.action.request.command.kind]!==operation||canonical(planned.action.request)!==canonical(intent.request))throw new ControlError(409,'DEVICE_COMMAND_CASE_MISMATCH','The command must match its original authored case.');
    const resource=await authority.resource(ticket.context,'Command',reference),a=record(await authority.authority(ticket.context,'Command',reference.id),'Command',ticket,reference.id);check();
    if(!resource||resource.reference.fingerprint!==reference.fingerprint||resource.requestFingerprint!==hash(intent.request)||canonical(resource.request)!==canonical(intent.request)||a.snapshot.operation!==operation)throw new SourceFault('ORIGINAL_REQUEST_PAYLOAD_MISSING');
    const commands=(await client.query('SELECT m.*,p.command,p.authority_reference FROM evlab.device201_command_metadata m JOIN evlab.device201_command_payloads p USING(workspace_id,environment_id,run_id,id) WHERE(m.workspace_id,m.environment_id,m.run_id,m.id)=($1,$2,$3,$4) FOR SHARE OF m,p',[...args,reference.id])).rows;check();
    if(commands.length!==1||commands[0].operation!==operation||commands[0].source_fingerprint!==ticket.sourceFingerprint||commands[0].command_fingerprint!==hash(intent.request.command)||canonical(commands[0].command)!==canonical(intent.request.command)||commands[0].owner_principal!==a.snapshot.principal||commands[0].authority_reference!==a.snapshot.authorityRef)throw new SourceFault('ORIGINAL_COMMAND_PAYLOAD_MISSING');
    const selected={planRevisionId:plan.revisionId,planFingerprint:plan.fingerprint,caseKey:planned.key};
    await new OriginalCaseBirth(ticket,selected,check).requireOriginal(client,ticket,{kind:'Command',reference,authorityFingerprint:a.fingerprint,requestFingerprint:resource.requestFingerprint});check();
    if(completed){
     const rows=(await client.query('SELECT m.*,p.payload FROM evlab.device201_case_checkpoint_metadata m JOIN evlab.device201_case_checkpoint_payloads p USING(workspace_id,environment_id,run_id,case_key) WHERE(m.workspace_id,m.environment_id,m.run_id,m.case_key)=($1,$2,$3,$4) FOR SHARE OF m,p',[...args,intent.caseKey])).rows;check();
     const members=(await client.query('SELECT ordinal,role,source_kind,source_id,fingerprint FROM evlab.device201_case_checkpoint_sources WHERE(workspace_id,environment_id,run_id,case_key)=($1,$2,$3,$4) ORDER BY ordinal FOR SHARE',[...args,intent.caseKey])).rows;check();
     if(rows.length!==1||rows[0].fingerprint!==hash(rows[0].payload)||rows[0].execution_fence!==ticket.executionFence||rows[0].source_fingerprint!==ticket.sourceFingerprint||rows[0].resource_id!==reference.id||rows[0].resource_fingerprint!==reference.fingerprint||members.length>8192||members.some((m,i)=>m.ordinal!==i+1))throw new SourceFault('ORIGINAL_CASE_CHECKPOINT_MISSING');
     checkBoundary(rows[0].payload,members.map(m=>({role:m.role,source:{kind:m.source_kind,id:m.source_id,fingerprint:m.fingerprint,classification:'RetainedPort'}})),{context:ticket.context,sourceFingerprint:ticket.sourceFingerprint,executionFence:ticket.executionFence,planFingerprint:plan.fingerprint,caseKey:intent.caseKey,resource:{kind:'Command',...reference}});
    }
    const lastSource=await source.loadAdmission();check();if(hash(admissionSealRows(lastSource,ticket.context))!==ticket.sourceFingerprint||lastSource.sourceExpiredAt!==null||lastSource.sourceFaultCode!==null)throw new SourceFault('ORIGINAL_COMMAND_REPLAY_SOURCE_UNAVAILABLE');
    const last=await requireCurrentDeviceResourceAccess(client,scope,operation);first.checkFresh();last.checkFresh();committing=true;await client.query('COMMIT');acknowledged=true;first.checkFresh();last.checkFresh();return reference;
   }catch(error){if(!committing&&!acknowledged)await client.query('ROLLBACK').catch(()=>{});if(committing&&!acknowledged)throw new SourceFault('COMMAND_REPLAY_COMMIT_UNCONFIRMED',true);throw error;}});
  },
  dispatchAdmittedCommand(reference:ResourceRef){actor.assertNewWorkForFactory();return actor.executePlannedCommand(reference);},
  async executeCase(scope:Scope,selected:Readonly<{planRevisionId:string;planFingerprint:string;caseKey:string}>,planned:Plan['cases'][number],key:string,requestId:string){
   actor.assertNewWorkForFactory();const ticket=owned.original(),reference=await admissions.admit(ticket,scope,selected,planned,key,requestId);
   actor.assertNewWorkForFactory();return planned.action.kind==='ManualStep'?actor.executeStep(reference):actor.executePlannedCommand(reference);
  },
  terminate:(request:TerminalRequest)=>terminal.close(owned.original(),request),
  sealAndFinish:(requestId:string)=>writer.sealAndFinish(options.input,requestId)
 });
}
