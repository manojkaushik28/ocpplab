/** Factory-bound actual owned virtual actor state; never a retained source or authorization grant. */
import {DeviceFault,freeze,type Context} from '../types';
import {epoch} from '../source/policy';
import type {RuntimeTicket} from '../runtime-ports';
import type {AsyncDeviceRuntime} from '../runtime';
import type {OwnedRuntimeBinding} from '../owned-runtime';
export type OwnedStateKind='Model'|'Availability'|'Reboot';
export type OwnedEffectState=Readonly<{context:Context;executionFence:string;sourceFingerprint:string;wireEpoch:number;phase:string;kind:OwnedStateKind;actualState:unknown}>;
export interface OwnedEffectProducer{
 readonly classification:'OwnedRuntime';
 current(ticket:RuntimeTicket):number;
 actualState(ticket:RuntimeTicket,kind:OwnedStateKind):OwnedEffectState;
}
function producerFromSnapshot(current:(ticket:RuntimeTicket)=>ReturnType<AsyncDeviceRuntime['ownedSnapshot']>):OwnedEffectProducer{
 return freeze({classification:'OwnedRuntime',current(ticket:RuntimeTicket){const s=current(ticket);epoch(s.status.wireEpoch);return s.status.wireEpoch;},actualState(ticket:RuntimeTicket,kind:OwnedStateKind){
  const s=current(ticket);if(!s.station||!['Model','Availability','Reboot'].includes(kind))throw new DeviceFault('OWNED_ACTOR_STATE_UNAVAILABLE');
  const actualState=kind==='Model'?s.station.model:kind==='Availability'?s.station.availability:{wireEpoch:s.status.wireEpoch,registration:s.status.registration,status:s.station.status};
  return freeze({context:s.context,executionFence:s.executionFence,sourceFingerprint:s.sourceFingerprint,wireEpoch:s.status.wireEpoch,phase:s.status.state,kind,actualState});
 }});
}
/** Share the execution owner's exact binding; no second actor/ticket bind after claim. */
export function ownedEffectProducer(owned:OwnedRuntimeBinding):OwnedEffectProducer{
 if(owned?.classification!=='OwnedRuntime'||typeof owned.assertOriginal!=='function'||typeof owned.original!=='function'||typeof owned.snapshot!=='function')throw new DeviceFault('MANDATORY_OWNED_EFFECT_BINDING');
 return producerFromSnapshot(ticket=>{owned.assertOriginal(ticket);if(owned.original()!==ticket)throw new DeviceFault('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');return owned.snapshot(ticket);});
}
/** Bind once from the server's first-execution factory. Never accepts a public DTO or reloads an actor. */
export function createOwnedEffectProducer():Readonly<{producer:OwnedEffectProducer;bind:(runtime:AsyncDeviceRuntime,ticket:RuntimeTicket)=>void}>{
 let actor:AsyncDeviceRuntime|null=null,original:RuntimeTicket|null=null;
 function current(ticket:RuntimeTicket){if(!actor||!original||ticket!==original)throw new DeviceFault('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');return actor.ownedSnapshot(ticket);}
 const producer=producerFromSnapshot(current);
 return freeze({producer,bind(runtime:AsyncDeviceRuntime,ticket:RuntimeTicket){if(actor||original)throw new DeviceFault('RUNTIME_ALREADY_BOUND');if(!runtime||typeof runtime.ownedSnapshot!=='function'||!ticket)throw new DeviceFault('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');actor=runtime;original=ticket;}});
}
