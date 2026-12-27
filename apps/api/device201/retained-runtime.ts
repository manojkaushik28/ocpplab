import {RetainedRuntimeBoundCurrent} from './runtime-bound-current';
/** Private, inactive composition. The compiled catalog still gates every new operation.
 * Construction does not claim a run, acquire an online slot, open a peer or activate routes.
 * Public activation and complete result evaluation remain separate gates.
 */
import {AsyncDeviceRuntime} from './runtime';
import {Device201Validation} from './profile';
import {LiveClock} from './runtime-primitives';
import {DeviceFault} from './types';
import {createOwnedRuntimeBinding} from './owned-runtime';
import {PgRuntimeExecution} from './runtime-execution';
import {PgRuntimeExecutionEvidence} from './runtime-evidence';
import {PgOwnedDeviceIdentityLoader} from './identity-owned';
import {RetainedCommandAdmission,RetainedStepAdmission,RetainedStepAuthority} from './runtime-authority';
import {RetainedRuntimeAuthority} from './runtime-authority-port';
import {RetainedDeviceDiagnostics} from './diagnostics';
import {OriginalDeviceIdentityPort} from './private_identity';
import {OwnedSourceExecutionBinding} from './source/owned';
import {PgSourceExecutionRepository} from './source/execution';
import {PgProducerBindings} from './source/producer';
import {SelectedDeviceSourceValidator} from './source/validator';
import {DeviceSourceStore} from './source/store';
import {PgExecutionTransactions} from './authority/execution';
import {compiledCatalog} from './authority/authority';
import type {Ticket,CatalogPort} from './authority/ports';
import type {DatabaseFactory} from './source/postgres';
import {PgRuntimeConnection} from './connection/postgres';
import {ownedConnectionEpochs} from './connection/owned';
import {SqlEffectPort} from './effects/postgres';
import {PgEffectTransactions} from './effects/transactions';
import {ownedEffectProducer} from './effects/owned';
import {SqlCleanupPort} from './effects/cleanup';
import {PgCleanupTransactions} from './effects/cleanup-transactions';
import {PgRuntimeTerminal,type CommonCleanupBegin,type TerminalRequest} from './runtime-terminal';
import {PgStepOutcomes} from './steps/postgres';
import type {StepAdmissionPort} from './runtime-ports';

export type RetainedDeviceRuntimeOptions=Readonly<{
 database:DatabaseFactory;input:Ticket;validation:Device201Validation;clock:LiveClock;catalog?:CatalogPort;
 sessionOperation?:'deviceRuns201.create'|'deviceTests201.create';
}>;

/** One actor, one original claim and one shared private identity/source/authority graph.
 * No serialized actor recovery, injectable permission booleans or VolatileFixture adapters.
 */
function composeRetainedDeviceRuntime(options:RetainedDeviceRuntimeOptions){
 if(typeof options?.database!=='function'||!(options.validation instanceof Device201Validation)||!(options.clock instanceof LiveClock))throw new DeviceFault('MANDATORY_RETAINED_RUNTIME_COMPOSITION');
 const {database,input,validation,clock}=options,catalog=options.catalog??compiledCatalog,owned=createOwnedRuntimeBinding();
 const identity=new PgOwnedDeviceIdentityLoader(database,owned,clock,catalog);
 const privateIdentities=new OriginalDeviceIdentityPort(input.context),validator=new SelectedDeviceSourceValidator(validation);
 const repository=new PgSourceExecutionRepository(database,new OwnedSourceExecutionBinding(owned),catalog);
 const births=new PgProducerBindings(repository,owned),commands=new RetainedCommandAdmission(database,owned,catalog),admissions=new RetainedStepAdmission(database,owned,catalog),outcomes=new PgStepOutcomes(database,owned,identity,catalog);
 // Keep the exact admitted object: the original claim cache proves its source,
 // while the outcome store binds the actor's active branch in the same graph.
 const steps:StepAdmissionPort={claim:(...args)=>admissions.claim(...args),enter:(...args)=>outcomes.enter(...args),finish:(...args)=>outcomes.finish(...args)};
 const connection=new PgRuntimeConnection({execution:new PgExecutionTransactions(database,catalog),epochs:(ticket,operation)=>ownedConnectionEpochs(owned,ticket,operation),owned,steps:{original:(ticket,reference)=>admissions.original(ticket,reference).original},sourceContext:repository,identity});
 const evidence=new PgRuntimeExecutionEvidence({owned,identity,pairs:connection,clock});
 const execution=new PgRuntimeExecution({database,input,validation,clock,owned,evidence,catalog,sessionOperation:options.sessionOperation});
 const source=new DeviceSourceStore(input.context,input.executionFence,repository,repository.guard,validator,privateIdentities,(transaction,seal,core,beforeEpoch)=>connection.resetWireProof(transaction,seal,core,beforeEpoch),births);
 const effects=new SqlEffectPort(new PgEffectTransactions(database,owned,catalog),ownedEffectProducer(owned));
 const cleanup=new SqlCleanupPort({transactions:new PgCleanupTransactions(database,owned,catalog),producer:owned,validator,identities:privateIdentities});
 const actor=new AsyncDeviceRuntime({execution,identity,boundCurrent:new RetainedRuntimeBoundCurrent(execution,identity),commands,steps,stepAuthority:new RetainedStepAuthority(database,owned,catalog,{execution,identity}),connection,source,effects,cleanup,authority:new RetainedRuntimeAuthority(database,owned,catalog),diagnostics:new RetainedDeviceDiagnostics(database,owned,catalog),clock},validation);
 execution.bindRuntime(actor);
 return {actor,owned};
}
export function createRetainedDeviceRuntime(options:RetainedDeviceRuntimeOptions):AsyncDeviceRuntime{return composeRetainedDeviceRuntime(options).actor;}

/** Private worker handle. The worker supplies its actual common cleanup function
 * for the SAME configured database; it is never a public receipt/authority DTO.
 * Terminal lifecycle does not finalize common run results or infer a Passed gate.
 */
export function createRetainedDeviceSession(options:RetainedDeviceRuntimeOptions&Readonly<{beginCommonCleanup:CommonCleanupBegin}>){
 if(typeof options?.beginCommonCleanup!=='function')throw new DeviceFault('MANDATORY_COMMON_CLEANUP_OWNER');
 const {actor,owned}=composeRetainedDeviceRuntime(options),terminal=new PgRuntimeTerminal({database:options.database,owned,clock:options.clock,beginCommonCleanup:options.beginCommonCleanup});
 return Object.freeze({runtime:actor,terminate:(request:TerminalRequest)=>terminal.close(owned.original(),request)});
}
