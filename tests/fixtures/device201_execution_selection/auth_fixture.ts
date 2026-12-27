/** TEST ONLY controlled registry/policy/credential doubles, no real identity proof. */
import {AuthorityFault,referenceFingerprint} from '../../../apps/api/device201/authority/authority';
import type {AuthoritySnapshot,LiveAuthorityPort,LiveScope,CredentialLease} from '../../../apps/api/device201/authority/ports';
type Human={alive:boolean;expiresAt:number;securityRevision:number;acr:string};
export const policy={scopes:new Map<string,LiveScope>(),humans:new Map<string,Human>(),grants:new Map<string,CredentialLease>(),owners:new Set<string>(),checks:[] as string[],afterAwait:null as null|((s:AuthoritySnapshot)=>void),reset(){this.scopes.clear();this.humans.clear();this.grants.clear();this.owners.clear();this.checks.length=0;this.afterAwait=null;}};
export class EstablishedAuthority implements LiveAuthorityPort{
 readonly classification='ControlledFixture' as const;constructor(_client:unknown){}
 async scope(s:AuthoritySnapshot){policy.afterAwait?.(s);const row=policy.scopes.get(s.authorityRef);if(!row)throw new AuthorityFault('ORIGINAL_MEMBERSHIP_REVOKED');return {...row};}
 async checkHuman(s:AuthoritySnapshot,_admin:boolean){policy.checks.push(s.authorityRef);policy.afterAwait?.(s);if(!policy.humans.get(s.authorityRef)?.alive)throw new AuthorityFault('ORIGINAL_HUMAN_AUTHORITY_REVOKED');}
 humanProof(s:AuthoritySnapshot){const row=policy.humans.get(s.authorityRef);return row?.alive?{kind:'HumanSession' as const,principal:s.principal,referenceFingerprint:referenceFingerprint(s.authorityRef),acr:row.acr,securityRevision:row.securityRevision,expiresAt:row.expiresAt}:null;}
 async credential(s:AuthoritySnapshot){policy.afterAwait?.(s);const row=policy.grants.get(s.authorityRef);if(!row)throw new AuthorityFault('ORIGINAL_CREDENTIAL_REVOKED');return {...row,scopes:[...row.scopes],operations:[...row.operations]};}
 async serviceOwner(principal:string){if(!policy.owners.has(principal))throw new AuthorityFault('ORIGINAL_OWNER_REVOKED');}
 nowMs(){return Date.now();}
}
