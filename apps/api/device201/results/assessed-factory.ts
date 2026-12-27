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
import {AssessedCaseAdmission} from './case-admission';
import {CommandCaseBoundaryWriter} from './command-case-writer';
import {DeviceResultWriter} from './writer';
import {PgResultSourceLoader} from './postgres-result-source';
import {PgResultAuthority} from './postgres-result-authority';
import type {Scope} from '../../store';
import type {Plan} from './types';
/** The plan and selector are loaded by this private harness from exact immutable rows;
 * the current dispatching account is independently captured for every resource. */
export function createAssessedRetainedDeviceSession(options:AssessedRetainedDeviceRuntimeOptions&Readonly<{beginCommonCleanup:CommonCleanupBegin}>){
 const {actor,owned}=composeAssessedRetainedDeviceRuntime(options),catalog=options.catalog??compiledCatalog,
 terminal=new PgRuntimeTerminal({database:options.database,owned,clock:options.clock,beginCommonCleanup:options.beginCommonCleanup}),
 admissions=new AssessedCaseAdmission(options.database,owned,catalog),writer=new DeviceResultWriter(options.database,new PgResultSourceLoader(options.validation,Date.now),new PgResultAuthority(Date.now,catalog),catalog);
 return Object.freeze({runtime:actor,sealNewWork:()=>actor.sealNewWork(),
  async executeCase(scope:Scope,selected:Readonly<{planRevisionId:string;planFingerprint:string;caseKey:string}>,planned:Plan['cases'][number],key:string,requestId:string){
   actor.assertNewWorkForFactory();const ticket=owned.original(),reference=await admissions.admit(ticket,scope,selected,planned,key,requestId);
   actor.assertNewWorkForFactory();return planned.action.kind==='ManualStep'?actor.executeStep(reference):actor.executePlannedCommand(reference);
  },
  terminate:(request:TerminalRequest)=>terminal.close(owned.original(),request),
  sealAndFinish:(requestId:string)=>writer.sealAndFinish(options.input,requestId)
 });
}
