/** TEST ONLY deny-only auth dependency; no config, credentials or permission success. */
import {AuthorityFault} from '../../../apps/api/device201/authority/authority';
export async function checkAuthority(..._args:unknown[]):Promise<never>{throw new AuthorityFault('UNQUALIFIED_AUTH_FIXTURE');}
export function currentHumanAuthorityProof(..._args:unknown[]):null{return null;}
export async function assertServiceOwner(..._args:unknown[]):Promise<never>{throw new AuthorityFault('UNQUALIFIED_AUTH_FIXTURE');}
