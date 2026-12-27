/** Individually bounded immutable allocation tuples and a streaming canonical-array commitment. */
import {createHash} from 'node:crypto';
import {freeze,type SourceRef} from '../types';
import {canonical,closed,digest,epoch as requireEpoch,hash,requireSourceRef,actions} from '../source/policy';
import {SourceFault} from '../source/types';
export type DrainWire=Readonly<{wireHash:string;rpcAlias:string;action:string;epoch:number;sender:'Station'|'CSMS';requestFingerprint:string;controlAlias:string|null;source:SourceRef}>;
function fail(code:string):never{throw new SourceFault(code);}
export function drainMember(value:unknown,expectedEpoch:number):DrainWire{
 requireEpoch(expectedEpoch);const wire=JSON.parse(canonical(value));closed(wire,['wireHash','rpcAlias','action','epoch','sender','requestFingerprint','controlAlias','source']);requireSourceRef(wire.source,'RetainedPort');
 if(!digest(wire.wireHash)||!digest(wire.requestFingerprint)||!/^rpc-[1-9][0-9]{0,3}$/.test(wire.rpcAlias)||!actions.includes(wire.action)||wire.epoch!==expectedEpoch||!['Station','CSMS'].includes(wire.sender))fail('DRAIN_FRONTIER_INVALID');
 const control=['Reset','ChangeAvailability','GetVariables','SetVariables'].includes(wire.action);if(control?(wire.sender!=='CSMS'||!/^control-([1-9]|[12][0-9]|3[0-2])$/.test(wire.controlAlias)):(wire.sender!=='Station'||wire.controlAlias!==null))fail('DRAIN_FRONTIER_ROLE_INVALID');
 const body={action:wire.action,epoch:wire.epoch,sender:wire.sender,requestFingerprint:wire.requestFingerprint,controlAlias:wire.controlAlias};if(wire.source.kind!=='WireIdentity'||wire.source.id!==wire.rpcAlias||wire.source.fingerprint!==hash(body))fail('DRAIN_ORIGINAL_WIRE_SOURCE_INVALID');return freeze(wire) as DrainWire;
}
/** Same canonical array digest as hash(wires) when that whole array fits64KiB; no raised per-member bound. */
export function frontierDigest(wires:readonly DrainWire[],epoch:number):string{
 requireEpoch(epoch);if(!Array.isArray(wires)||wires.length>4096)fail('DRAIN_FRONTIER_SOURCE_MISMATCH');const h=createHash('sha256');h.update('[');let previous=0;const seen=new Set<string>();
 for(let i=0;i<wires.length;i++){const wire=drainMember(wires[i],epoch),ordinal=Number(wire.rpcAlias.slice(4));if(ordinal<=previous||seen.has(wire.wireHash))fail('DRAIN_FRONTIER_CONFLICT');previous=ordinal;seen.add(wire.wireHash);if(i)h.update(',');h.update(canonical(wire));}
 h.update(']');return h.digest('hex');
}
