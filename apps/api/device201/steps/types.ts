/** Private original Step proof contract; no public DTO or permission assertion. */
import type {Context,SourceRef,TxCore,TxAttempt,CommandAuthorityBinding} from '../types';
import type {RuntimeTicket,AdmittedStep,ManualStep,OriginalStepRef} from '../runtime-ports';
export type Ref=Readonly<SourceRef>;
export type State=Readonly<{
 wireEpoch:number;cable:boolean;authorizedAlias:string|null;transactionAlias:string|null;transactionIdentityAlias:string|null;
 transaction:null|Readonly<{lastCore:Ref;seqNo:number;energyWh:number;active:boolean;queuedCoreRefs:readonly Ref[]}>;
 connection:'Ready'|'Disconnected'|'Connecting'|'Resetting'|'Disconnecting'|'Uncertain';acceptedBoot:Ref;identity:Ref;status:Ref|null;
 pendingEffect:Readonly<{kind:'Reset'|'Availability';origin:CommandAuthorityBinding}>|null;
}>;
export type Checkpoint=Readonly<{format:'local-device201-step-checkpoint@1';context:Context;executionFence:string;sourceFingerprint:string;original:OriginalStepRef;stepKind:ManualStep['kind'];claim:Ref;reservation:Ref;before:State}>;
export type BranchObservation=Readonly<{classification:'OwnedStepBranch';phase:'Entering'|'Executing';deadlineMonotonicMs:number;context:Context;executionFence:string;sourceFingerprint:string;original:AdmittedStep;before:State;after:State;scopeIdentity:object;protocol:readonly Ref[];events:readonly Ref[];attempts:readonly Ref[];connection:Ref|null;effects:readonly Ref[];failure:null|string;assertLive:()=>void}>;
export interface StepBranchPort{
 readonly classification:'OwnedRuntime';
 /** Must resolve exact actual actor, ticket and original server AdmittedStep object. */
 observe(ticket:RuntimeTicket,step:AdmittedStep):BranchObservation;
}
export type EventRecord=Readonly<{source:Ref;core:TxCore;producer:OriginalStepRef;producerKind:'ManualStep'|'Command';coordinator:OriginalStepRef|null;attempts:readonly Readonly<{source:Ref;attempt:TxAttempt;coordinator?:Readonly<{kind:'ManualStep'|'Command';reference:OriginalStepRef}>|null}>[]}>;
export type FrameRecord=Readonly<{source:Ref;action:'Authorize'|'StatusNotification'|'BootNotification';direction:'Request'|'Response';wireEpoch:number;request:Ref;producer:OriginalStepRef|null;selectedAlias:string|null;decision:string|null}>;
export type ConnectionRecord=Readonly<{source:Ref;kind:'Unplug'|'Detached'|'Attached';original:OriginalStepRef;beforeEpoch:number;wireEpoch:number;close:'Complete'|null;acceptedBoot:Ref;identity:Ref;reservation:Ref;freshStatus:Ref|null;replay:readonly EventRecord[]}>;
/** Trusted same-execution loader, not a public input. Implementations independently
 * verify metadata/payload fingerprints, original producer/claim and schema capture.
 * No default RetainedPort implementation exists in this initial policy stage. */
export interface EvidencePort{
 readonly classification:'RetainedPort'|'ControlledFixture';
 frame(ticket:RuntimeTicket,reference:Ref):Promise<FrameRecord>;
 event(ticket:RuntimeTicket,reference:Ref):Promise<EventRecord>;
 connection(ticket:RuntimeTicket,reference:Ref):Promise<ConnectionRecord>;
 effect(ticket:RuntimeTicket,reference:Ref,origin:CommandAuthorityBinding):Promise<'Applied'|'Unchanged'|'Rejected'|'Unconfirmed'>;
}
export type Outcome=Readonly<{format:'local-device201-step-outcome@1';context:Context;executionFence:string;sourceFingerprint:string;original:OriginalStepRef;checkpointFingerprint:string;stepKind:ManualStep['kind'];local:'Applied'|'Unchanged'|'Rejected'|'Unconfirmed';delivery:'NotApplicable'|'Acknowledged'|'Pending';effect:'NotApplicable'|'Applied'|'Unchanged'|'Rejected'|'Unconfirmed';completion:'Completed'|'Unconfirmed';reason:string|null;after:State;inventory:Readonly<{count:number;fingerprint:string}>}>;

/** Private enter receipt; factory returns only after original row/body readback. */
export type StepCheckpointReceipt=Readonly<{source:Ref;beforeFingerprint:string;original:OriginalStepRef;scopeIdentity:object}>;
