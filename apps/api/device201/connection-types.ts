/** Private prototype producer proof. No caller-provided Ready/authorization booleans. */
import type {Context,SourceRef} from './types';
import type {OriginalStepRef} from './runtime-ports';
type Base=Readonly<{format:'local-device201-connection-proof@1';context:Context;executionFence:string;sourceFingerprint:string;onlineReservation:SourceRef;originalStep:OriginalStepRef;binding:SourceRef}>;
export type DetachedProof=Base&Readonly<{kind:'Detached';wireEpoch:number;closed:SourceRef}>;
export type AttachedProof=Base&Readonly<{kind:'Attached';previousEpoch:number;wireEpoch:number;closed:SourceRef;handshake:SourceRef;acceptedBoot:SourceRef;statusRequest:SourceRef;statusResponse:SourceRef}>;
export type UnplugProof=Base&Readonly<{kind:'Unplug';wireEpoch:number}>;
export type ConnectionProof=DetachedProof|AttachedProof;
export interface ConnectionProofPort{
 /** Authoritative source loader verifies every original reference, exact current actor and same reserved slot. */
 assert(proof:ConnectionProof):Promise<void>;
 assertDetachIntent(context:Context,wireEpoch:number,originalStep:OriginalStepRef):Promise<void>;
 /** Recheck actual current owned base/source after all authority waits. Does not derive permission from wire epoch. */
 assertCurrent(context:Context,wireEpoch:number):Promise<void>;
 assertUnplug(proof:UnplugProof):Promise<void>;
}
