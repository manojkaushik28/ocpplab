import type {RuntimeConnectionPort} from './runtime-connection-types';
/** Proposed private composition ports; no production defaults or selected SQL shape. */
import type {AuthorityPort,Command,CommandAuthorityBinding,Context,SourceRef} from './types';
import type {Ocpp201Clock,Ocpp201Fixture,Ocpp201IdentityPort,Ocpp201WireObservation} from '../../../packages/contracts/ocpp201_runtime';
import type {VariableModel} from './model';
import type {Device201StepInput} from '../../../packages/contracts/ocpp201_device';
import type {DeviceSourceStore} from './source/store';
import type {CaptureProof,BindingRef,ValidatorSeal} from './source/types';
export type AsyncDeviceSourcePort=Pick<DeviceSourceStore,'append'|'requireEntry'|'registerAllocatedWire'|'observe'|'requireFrame'|'bindAllocatedControl'|'requireReceivedControl'|'recordReplyPlan'|'requireWrittenControl'|'recordReplyWritten'|'requireReceivedResponse'>;
/** Loader/claim returns original sealed facts. This is never a public request DTO. */
export type RuntimeTicket=Readonly<{context:Context;executionFence:string;sourceFingerprint:string;classification:'VolatileFixture'|'RetainedPort';runtimeRevision:number;initialWireEpoch:number;initialControlOrdinal:0;source:unknown;validator:ValidatorSeal;baseFixture:Ocpp201Fixture;logicalEpoch:string;modelMetadata:Readonly<{model:string;vendorName:string;firmwareVersion?:string}>;identityAliases:readonly string[];runDeadlineMonotonicMs:number}>;
export type RuntimeSubject=Readonly<{stage:'BeforeConnect'|'BeforeAllocation'|'BeforeCall'|'BeforeEffect'|'BeforeOfflineEffect'|'AfterAwait'|'BeforeReboot'|'BeforeNextEpoch';wireEpoch:number;origin:CommandAuthorityBinding|null}>;
export interface ExecutionPort{
 claimFirstExecution():Promise<RuntimeTicket>;
 assertCurrent(ticket:RuntimeTicket,subject:RuntimeSubject):Promise<void>;
 transition(ticket:RuntimeTicket,expectedRevision:number,change:Readonly<{phase:string;wireEpoch:number;reason:string}>):Promise<Readonly<{revision:number;source:SourceRef}>>;
 markBlocked(ticket:RuntimeTicket,code:string):Promise<void>;
}
export type PrivateIdentityBinding=Readonly<{identities:Ocpp201IdentityPort;source:SourceRef}>;
export interface PrivateIdentityLoader{
 /** Reads exact separate device201_run_secrets source; no oldfive fallback/default. */
 bind(ticket:RuntimeTicket):Promise<PrivateIdentityBinding>;
 assertBound(ticket:RuntimeTicket,binding:PrivateIdentityBinding):Promise<void>;
}
/** Same original execution/identity scope; never a cached permission or public DTO. */
export interface RuntimeBoundCurrentPort{
 assertCurrent(ticket:RuntimeTicket,binding:PrivateIdentityBinding,subject:RuntimeSubject):Promise<void>;
}
/** Server-resolved immutable resource identities, never caller authority/body assertions. */
export type CommandResourceRef=Readonly<{id:string;fingerprint:string}>;
export type AdmittedCommand=Readonly<{resourceRef:CommandResourceRef;command:Command;resourceId:string;alias:string;originEpoch:number;commandFingerprint:string;source:SourceRef}>;
export interface CommandAdmissionPort{
 reserve(ticket:RuntimeTicket,original:CommandResourceRef,expectedAlias:string,wireEpoch:number):Promise<AdmittedCommand>;
 assertOriginal(ticket:RuntimeTicket,reservation:AdmittedCommand,binding:CommandAuthorityBinding):Promise<void>;
}
export type OriginalStepRef=Readonly<{id:string;fingerprint:string}>;
export type ManualStep=Readonly<Device201StepInput['step']>;
export type AdmittedStep=Readonly<{original:OriginalStepRef;step:ManualStep;source:SourceRef}>;
export interface StepAdmissionPort{
 enter(ticket:RuntimeTicket,step:AdmittedStep):Promise<import('./steps/types').StepCheckpointReceipt>;
 /** Atomically claim exact original queued step once under current execution fence. */
 claim(ticket:RuntimeTicket,original:OriginalStepRef,wireEpoch:number):Promise<AdmittedStep>;
 finish(ticket:RuntimeTicket,step:AdmittedStep,outcome:Readonly<{state:'Applied'|'Rejected'|'Unconfirmed';sources:readonly SourceRef[]}>):Promise<SourceRef>;
}
export interface StepAuthorityPort{
 /** Original protocol-bound Step list; same-client retained composition, never a cached grant. */
 assertRequests(ticket:RuntimeTicket,binding:PrivateIdentityBinding,steps:readonly AdmittedStep[],stage:'BeforeAllocation'|'BeforeCall'|'AfterAwait',wireEpoch:number,origin:CommandAuthorityBinding|null):Promise<void>;
 /** Re-resolve immutable original principal/operation; check before+after waits inside this port. */
 assert(ticket:RuntimeTicket,step:AdmittedStep,stage:'Admit'|'BeforeAllocation'|'BeforeCall'|'AfterAwait'|'Effect',wireEpoch:number):Promise<void>;
}
export type EffectOrigin=Readonly<{controlId:string;originEpoch:number}>;
export type EffectReservation=Readonly<{id:string;fingerprint:string;origin:EffectOrigin;kind:'Reset'|'Availability'|'Settings'}>;
export type ModelObservedState=ReturnType<VariableModel['snapshot']>;
export type AvailabilityObservedState=Readonly<{Station:'Operative'|'Inoperative';Evse:'Operative'|'Inoperative';Connector:'Operative'|'Inoperative'}>;
export type RebootObservedState=Readonly<{wireEpoch:number;registration:'Accepted'|'Pending'|'Rejected';status:'Available'|'Occupied'|'Unavailable'}>;
export type LocalStateObservation=Readonly<{kind:'Model';actualState:ModelObservedState;actualStateFingerprint:string;sources:readonly SourceRef[]}|{kind:'Availability';actualState:AvailabilityObservedState;actualStateFingerprint:string;sources:readonly SourceRef[]}>;
export type AppliedObservation=Readonly<({kind:'ModelApplied'|'RuntimeApplied';actualState:ModelObservedState}|{kind:'AvailabilityApplied';actualState:AvailabilityObservedState}|{kind:'RebootObserved';actualState:RebootObservedState})&{intent:SourceRef;actualStateFingerprint:string;sources:readonly SourceRef[];wireEpoch:number}>;
export type EffectDispositionProof=Readonly<{before:SourceRef;after:SourceRef;response:SourceRef}>;
export interface EffectPort{
 reserve(ticket:RuntimeTicket,origin:CommandAuthorityBinding,kind:EffectReservation['kind'],proof:Readonly<{received:SourceRef;replyWritten:SourceRef|null}>):Promise<EffectReservation>;
 assertCurrent(ticket:RuntimeTicket,effect:EffectReservation,stage:'BeforeApplication'|'BeforeResetEnded'|'BeforeClose'|'BeforeOpen'|'BeforeReplay'|'BeforeStatus',wireEpoch:number):Promise<void>;
 resolveOriginal(ticket:RuntimeTicket,controlId:string):Promise<EffectReservation>;
 /** Typed actual original local virtual state; adapter recomputes hash and retains bounded payload. */
 observeState(ticket:RuntimeTicket,effect:EffectReservation,observation:LocalStateObservation):Promise<SourceRef>;
 finish(ticket:RuntimeTicket,effect:EffectReservation,outcome:'Applied'|'Scheduled'|'Rejected'|'Unchanged'|'Unconfirmed',proof?:EffectDispositionProof):Promise<SourceRef>;
 observeApplied(ticket:RuntimeTicket,effect:EffectReservation,observation:AppliedObservation):Promise<SourceRef>;
}
/** Opaque persisted row, not an allowCancel assertion. Deadline/frontier set by owner. */
export type DrainRef=Readonly<{id:string;fingerprint:string}>;
export interface CleanupPort{
 begin(ticket:RuntimeTicket,request:Readonly<{reason:'Terminal'|'Reboot'|'Disconnect';wireEpoch:number;expectedRuntimeRevision:number;effect:EffectReservation|null;originalStep?:OriginalStepRef|null}>):Promise<DrainRef>;
 observe(ticket:RuntimeTicket,drain:DrainRef,original:Ocpp201WireObservation):Promise<{frameSequence:string;source:SourceRef}>;
 finish(ticket:RuntimeTicket,drain:DrainRef,outcome:Readonly<{socketClosed:boolean;capturesDrained:boolean;reason:string|null}>):Promise<SourceRef>;
}
export interface DiagnosticPort{
 record(ticket:RuntimeTicket,value:Readonly<{code:string;severity:'Info'|'Blocking';wireEpoch:number;action:string|null;captureStage:'Rejected'|'Ignored'|'Closed'|'Uncertain'}>):Promise<SourceRef>;
}
export interface RuntimeCompositionPorts{
 boundCurrent:RuntimeBoundCurrentPort;
 connection:RuntimeConnectionPort;execution:ExecutionPort;identity:PrivateIdentityLoader;commands:CommandAdmissionPort;steps:StepAdmissionPort;stepAuthority:StepAuthorityPort;effects:EffectPort;cleanup:CleanupPort;diagnostics:DiagnosticPort;
 source:AsyncDeviceSourcePort;authority:AuthorityPort;clock:Ocpp201Clock&{start():void};
}
export type RuntimeCompositionStatus=Readonly<{state:'NotStarted'|'Connecting'|'Ready'|'Resetting'|'Disconnecting'|'Disconnected'|'Closing'|'Blocked'|'Closed';wireEpoch:number;sourceClass:'VolatileFixture'|'RetainedPort'|null;blockedReason:string|null;registration:'Unknown'|'Accepted'|'Pending'|'Rejected';heartbeatInFlight:boolean}>;

/** Private live same-call producer observations; never public authority DTOs. */
export type {RuntimeBirthQuery,RuntimeOwnedBirth,RuntimeBirthCause} from './runtime-birth';
