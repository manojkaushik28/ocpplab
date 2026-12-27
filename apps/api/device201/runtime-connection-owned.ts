/** Private live actor observations only. No authority, durable proof, raw identity or public DTO. */
import type {Context,SourceRef} from './types';
import type {AdmittedStep,RuntimeCompositionStatus} from './runtime-ports';
import type {OwnedDisposalWitness} from './runtime';
export type OwnedPeerConnection=Readonly<{role:'Station'|'CSMS';epoch:number;context:Context;protocol:string;isOpen:boolean}>;
export type OwnedConnectionFacts=Readonly<{
 classification:'OwnedConnectionObservation';context:Context;executionFence:string;sourceFingerprint:string;runtimeRevision:number;
 status:Readonly<{state:RuntimeCompositionStatus['state'];wireEpoch:number;coreEpoch:number|null;registration:RuntimeCompositionStatus['registration'];statusEpoch:number;interval:number}>;
 pair:null|Readonly<{pairIdentity:object;wireEpoch:number;station:OwnedPeerConnection;csms:OwnedPeerConnection}>;
 disposal:null|Readonly<{pairIdentity:object;witness:OwnedDisposalWitness;stationOpen:boolean;csmsOpen:boolean;closeSettled:boolean;closeFailed:boolean|null;capturesDrained:boolean}>;
 acceptedBootSource:SourceRef|null;statusResponseSource:SourceRef|null;identityBindingSource:SourceRef|null;activeIdentityAlias:string|null;transactionActive:boolean;
}>;
export type OwnedConnectionObservation=OwnedConnectionFacts&Readonly<{assertLive:()=>void}>;
export type OwnedConnectionStep=Readonly<{classification:'OwnedConnectionStepScope';kind:'Disconnect'|'Reconnect'|'Unplug';step:AdmittedStep;initialWireEpoch:number;scopeIdentity:object;connection:OwnedConnectionObservation;assertLive:()=>void}>;
