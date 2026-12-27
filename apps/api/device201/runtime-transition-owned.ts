/** Actual private phase-transition intent; old actor revision remains live until persistence returns. */
import type {Context} from './types';
import type {AdmittedStep,EffectReservation} from './runtime-ports';
import type {OwnedConnectionObservation} from './runtime-connection-owned';
import type {AttachedProof,DetachedProof} from './connection-types';
export type RuntimeTransitionCause=Readonly<{kind:'Initial'}|{kind:'Reset';effect:EffectReservation}|{kind:'Reconnect';step:AdmittedStep;attached:AttachedProof|null}|{kind:'Disconnect';step:AdmittedStep;detached:DetachedProof}>;
export type OwnedRuntimeTransition=Readonly<{
 classification:'OwnedRuntimeTransitionScope';context:Context;executionFence:string;sourceFingerprint:string;
 expectedRevision:number;target:'Connecting'|'Ready'|'Disconnected';wireEpoch:number;
 cause:RuntimeTransitionCause;connection:OwnedConnectionObservation;scopeIdentity:object;assertLive:()=>void;
}>;
