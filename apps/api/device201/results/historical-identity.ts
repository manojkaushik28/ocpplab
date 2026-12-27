import type {HistoricalTicket as RuntimeTicket} from './historical-ports';
/** Original private availability only; no allocator, bind, actor or wire permission. */
import type {HistoricalReadScope} from './historical-ports';

import type {SourceRef} from '../types';
import {admissionSealRows,hash,seedFingerprint,source,canonical} from '../source/policy';
import {SourceFault} from '../source/types';
export class HistoricalIdentityOriginals{
 readonly classification='RetainedPort' as const;
 constructor(private check:()=>void){}
 async requireOriginal(scope:HistoricalReadScope,ticket:RuntimeTicket,ref:SourceRef){if(scope.source.authority.kind!=='PostgreSQL'||scope.source.authority.client!==scope.client)throw new SourceFault('SAME_RESULT_IDENTITY_TRANSACTION_REQUIRED');const rows=await scope.source.loadAdmission();this.check();const seal=admissionSealRows(rows,ticket.context);if(hash(seal)!==ticket.sourceFingerprint||typeof rows.identitySeed!=='string'||!/^[a-f0-9]{64}$/.test(rows.identitySeed)||seedFingerprint(rows.identitySeed)!==seal.identitySeedFingerprint||hash(seal.identityAliases)!==hash(ticket.identityAliases)||rows.execution?.fence!==ticket.executionFence)throw new SourceFault('ORIGINAL_RESULT_IDENTITY_UNAVAILABLE');const body={format:'local-device201-private-identity-binding@1',context:ticket.context,executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint,identitySeedFingerprint:seal.identitySeedFingerprint,aliasesFingerprint:hash(seal.identityAliases)},row=await scope.source.get('PrivateIdentityBinding','identity');this.check();if(!row||canonical(source(row,'RetainedPort'))!==canonical(ref)||row.epoch!==null||row.semantics!=='PrivateBinding'||canonical(row.payload)!==canonical(body)||ref.fingerprint!==hash(body))throw new SourceFault('ORIGINAL_RESULT_IDENTITY_UNAVAILABLE');}
}
