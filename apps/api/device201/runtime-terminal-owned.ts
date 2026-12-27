/** Private actual close/frontier observation. No wire permission, public DTO or retained proof. */
import type {Context} from './types';
import type {OwnedConnectionFacts} from './runtime-connection-owned';
export type OwnedTerminalObservation=Readonly<{
 classification:'OwnedTerminalObservation';context:Context;executionFence:string;sourceFingerprint:string;
 scopeIdentity:object;runtimeRevision:number;wireEpoch:number;startedMonotonicMs:number;emergencyDeadlineMonotonicMs:number;
 settled:boolean;failed:boolean|null;failureCode:string|null;
 pendingAtStart:number;pendingVersionAtStart:number;pendingRemaining:number;pendingVersion:number;pendingRejected:number;
 workAtStart:readonly Readonly<{id:number;kind:string;startedMonotonicMs:number}>[];workVersionAtStart:number;workRemaining:readonly Readonly<{id:number;kind:string;startedMonotonicMs:number}>[];workVersion:number;workRejected:number;lateWork:number;
 heartbeatInFlight:boolean;connection:OwnedConnectionFacts;assertLive:()=>void;
}>;
