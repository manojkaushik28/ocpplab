/** Pure closed drain frontier validation. Supplied originals still require retained/owned adapters. */
import {freeze,contextCopy,sameContext,type Context,type SourceRef} from '../types';
import {canonical,closed,digest,epoch,hash,identity,iso,requireSourceRef,actions} from '../source/policy';
import {SourceFault} from '../source/types';
import {parseOcpp201Frame} from '../../ocpp201_transport';
import type {Ocpp201WireObservation} from '../../../../packages/contracts/ocpp201_runtime';
import {drainMember,frontierDigest,type DrainWire} from './drain-members';
export {drainMember,frontierDigest,type DrainWire} from './drain-members';
type Resource=Readonly<{id:string;fingerprint:string}>;
type Origin=Readonly<{kind:'Terminal';cleanupStartedAt:string}|{kind:'Reboot';effect:Resource;controlId:string;originEpoch:number}|{kind:'Disconnect';step:Resource}>;
export type DrainSeal=Readonly<{format:'local-device201-drain@2';context:Context;executionFence:string;sourceFingerprint:string;wireEpoch:number;runtimeRevision:number;startedAt:string;createdAt:string;deadline:string;origin:Origin;onlineReservation:SourceRef;frontier:number;frontierFingerprint:string;wireCount:number}>;
function fail(code:string):never{throw new SourceFault(code);}
function resource(value:unknown):Resource{closed(value,['id','fingerprint']);identity(value.id);if(!digest(value.fingerprint))fail('DRAIN_RESOURCE_INVALID');return freeze(value) as Resource;}
export function drainSeal(value:unknown):DrainSeal{
 const p=JSON.parse(canonical(value));closed(p,['format','context','executionFence','sourceFingerprint','wireEpoch','runtimeRevision','startedAt','createdAt','deadline','origin','onlineReservation','frontier','frontierFingerprint','wireCount']);contextCopy(p.context);identity(p.executionFence);epoch(p.wireEpoch);
 if(p.format!=='local-device201-drain@2'||!digest(p.sourceFingerprint)||!Number.isSafeInteger(p.runtimeRevision)||p.runtimeRevision<1||p.runtimeRevision>2147483646||![p.startedAt,p.createdAt,p.deadline].every(iso)||!Number.isSafeInteger(p.frontier)||p.frontier<0||p.frontier>4096||!digest(p.frontierFingerprint)||!Number.isSafeInteger(p.wireCount)||p.wireCount<0||p.wireCount>p.frontier)fail('DRAIN_SEAL_INVALID');
 if(Date.parse(p.createdAt)<Date.parse(p.startedAt)||Date.parse(p.createdAt)>=Date.parse(p.deadline))fail('DRAIN_DEADLINE_INVALID');requireSourceRef(p.onlineReservation,'RetainedPort');if(p.onlineReservation.kind!=='OnlineReservation')fail('DRAIN_RESERVATION_INVALID');
 if(p.origin?.kind==='Terminal'){closed(p.origin,['kind','cleanupStartedAt']);if(!iso(p.origin.cleanupStartedAt)||Date.parse(p.origin.cleanupStartedAt)<Date.parse(p.startedAt)||Date.parse(p.origin.cleanupStartedAt)>Date.parse(p.createdAt)||Date.parse(p.deadline)-Date.parse(p.origin.cleanupStartedAt)!==30000)fail('DRAIN_COMMON_CLEANUP_REQUIRED');}
 else if(p.origin?.kind==='Reboot'){closed(p.origin,['kind','effect','controlId','originEpoch']);resource(p.origin.effect);epoch(p.origin.originEpoch);if(!/^control-([1-9]|[12][0-9]|3[0-2])$/.test(p.origin.controlId)||p.origin.originEpoch>p.wireEpoch)fail('DRAIN_ORIGINAL_RESET_INVALID');}
 else if(p.origin?.kind==='Disconnect'){closed(p.origin,['kind','step']);resource(p.origin.step);}
 else fail('DRAIN_ORIGIN_INVALID');
 if(p.origin.kind!=='Terminal'&&Date.parse(p.deadline)!==Math.min(Date.parse(p.startedAt)+300000,Date.parse(p.createdAt)+30000))fail('DRAIN_ORIGINAL_BOUNDED_DEADLINE_REQUIRED');
 return freeze(p) as DrainSeal;
}
/** Only known preallocated original traffic. This grants no allocation/effect/replay right. */
export function drainWire(value:DrainSeal,observation:Ocpp201WireObservation,nowIso:string,members:readonly DrainWire[]):DrainWire{
 const seal=drainSeal(value);if(!iso(nowIso)||Date.parse(nowIso)<Date.parse(seal.createdAt)||Date.parse(nowIso)>=Date.parse(seal.deadline))fail('DRAIN_EXPIRED');
 if(observation.format!=='local-ocpp201-wire-observation@1'||!sameContext(observation.context,seal.context)||observation.epoch!==seal.wireEpoch||!['Station','CSMS'].includes(observation.role)||!['Outbound','Inbound'].includes(observation.direction)||!['Written','Received'].includes(observation.stage)||observation.stage!==(observation.direction==='Outbound'?'Written':'Received')||!observation.frame||typeof observation.messageId!=='string'||!iso(observation.wallTimestamp)||!iso(observation.logicalTimestamp)||!Number.isFinite(observation.monotonicMs)||observation.monotonicMs<0)fail('DRAIN_OBSERVATION_INVALID');
 const frame=parseOcpp201Frame(canonical(observation.frame));if(!frame||frame[1]!==observation.messageId)fail('DRAIN_FRAME_INVALID');
 if(!Array.isArray(members)||members.length!==seal.wireCount||frontierDigest(members,seal.wireEpoch)!==seal.frontierFingerprint||members.some(w=>Number(w.rpcAlias.slice(4))>seal.frontier))fail('DRAIN_FRONTIER_FINGERPRINT_MISMATCH');
 const wire=members.find(w=>w.wireHash===hash(frame[1]));if(!wire||wire.action!==observation.action||frame[0]===2&&frame[2]!==wire.action)fail('DRAIN_UNALLOCATED_TRAFFIC');
 const other=(role:string)=>role==='Station'?'CSMS':'Station',sender=frame[0]===2?wire.sender:other(wire.sender),observedSender=observation.direction==='Outbound'?observation.role:other(observation.role);
 if(sender!==observedSender)fail('DRAIN_TRAFFIC_ROLE_INVALID');return wire;
}

/** Reuse the exact original cap. UNIQUE epoch is never a way to mint a new budget. */
export function reuseDrain(original:DrainSeal,requested:DrainSeal):DrainSeal{const first=drainSeal(original),candidate=drainSeal(requested);if(hash(first)!==hash(candidate))fail('DRAIN_ORIGINAL_CAP_REQUIRED');return first;}
