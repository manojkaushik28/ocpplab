/** Private intent of an actual open() branch; facts only, never a socket permission. */
import type {Context} from './types';
import type {AdmittedStep,EffectReservation} from './runtime-ports';
import type {OwnedConnectionObservation} from './runtime-connection-owned';
export type RuntimeOpeningIntent=Readonly<{kind:'Initial'}|{kind:'Reset';effect:EffectReservation}|{kind:'Reconnect';step:AdmittedStep}>;
export type OwnedOpeningIntent=Readonly<{
 classification:'OwnedOpeningScope';context:Context;executionFence:string;sourceFingerprint:string;
 purpose:RuntimeOpeningIntent;previousWireEpoch:number;nextWireEpoch:number;runtimeRevision:number;
 scopeIdentity:object;connection:OwnedConnectionObservation;assertLive:()=>void;
}>;
