/** Deny-only unused module boundary; no substitute authority grant. */
export const developmentAuth=false;
export async function assertServiceOwner(..._args:unknown[]):Promise<void>{throw Error('NATIVE_LEAF_AUTHORITY_UNAVAILABLE');}
export async function checkAuthority(..._args:unknown[]):Promise<void>{throw Error('NATIVE_LEAF_AUTHORITY_UNAVAILABLE');}
export function currentHumanAuthorityProof(..._args:unknown[]):boolean{return false;}
