/** Candidate private factory policy, not a DTO-based authority grant. Caller must supply actual bound actor reader. */
import type {OwnedRuntimeBinding} from '../../../apps/api/device201/owned-runtime';
import type {RuntimeTicket} from '../../../apps/api/device201/runtime-ports';
import type {BeginDrain} from '../../../apps/api/device201/effects/cleanup-ports';
import {DeviceFault,sameContext} from '../../../apps/api/device201/types';
import {hash} from '../../../apps/api/device201/source/policy';
export function requireNewOwnedDisposal(owned:Pick<OwnedRuntimeBinding,'assertOriginal'|'snapshot'>,ticket:RuntimeTicket,request:BeginDrain){
 const checked:unknown=owned.assertOriginal(ticket);if(checked!==undefined)throw new DeviceFault('OWNED_DISPOSAL_GUARD_INVALID');
 const s=owned.snapshot(ticket),d=s.disposal;
 if(!d||!s.transport||!sameContext(s.context,ticket.context)||s.executionFence!==ticket.executionFence||s.sourceFingerprint!==ticket.sourceFingerprint||d.wireEpoch!==s.transport.wireEpoch||d.wireEpoch!==request.wireEpoch||d.runtimeRevision!==request.expectedRuntimeRevision||d.reason!==request.reason)throw new DeviceFault('OWNED_DISPOSAL_UNAVAILABLE');
 if(d.closeStarted)throw new DeviceFault('OWNED_DISPOSAL_ALREADY_STARTED');
 if(hash(d.effect)!==hash(request.effect)||hash(d.originalStep)!==hash(request.originalStep??null))throw new DeviceFault('OWNED_DISPOSAL_ORIGIN_MISMATCH');
 return d;
}
