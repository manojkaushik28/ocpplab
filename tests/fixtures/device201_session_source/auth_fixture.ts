/** TEST ONLY: explicit controlled auth adapter, never EstablishedAuth/OAuth proof. */
import {referenceFingerprint,AuthorityFault} from '../../../apps/api/device201/authority/authority';
import type {AuthoritySnapshot,LiveAuthorityPort,HumanLease} from '../../../apps/api/device201/authority/ports';
export const authFixture={alive:new Map<string,boolean>(),expires:new Map<string,number>(),checks:0,proofs:0,afterAwait:null as null|(()=>void)};
export class EstablishedAuthority implements LiveAuthorityPort{
 readonly classification='ControlledFixture' as const;
 constructor(_client:unknown){}
 async scope(s:AuthoritySnapshot){authFixture.afterAwait?.();return {principal:s.principal,workspaceId:s.context.workspaceId,environmentId:s.context.environmentId,role:'Operator' as const,membershipRevision:s.membershipRevision,acr:s.acr,authorityRef:s.authorityRef};}
 async checkHuman(s:AuthoritySnapshot,_admin:boolean){authFixture.checks++;authFixture.afterAwait?.();if(authFixture.alive.get(s.principal)!==true)throw new AuthorityFault('ORIGINAL_HUMAN_AUTHORITY_REVOKED');}
 humanProof(s:AuthoritySnapshot):HumanLease|null{authFixture.proofs++;return authFixture.alive.get(s.principal)===true?{kind:'HumanSession',principal:s.principal,referenceFingerprint:referenceFingerprint(s.authorityRef),acr:s.acr,securityRevision:s.accountSecurityRevision!,expiresAt:authFixture.expires.get(s.principal)!}:null;}
 async credential(_s:AuthoritySnapshot):Promise<never>{throw new AuthorityFault('UNQUALIFIED_CREDENTIAL_FIXTURE');}
 async serviceOwner(_principal:string):Promise<never>{throw new AuthorityFault('UNQUALIFIED_OWNER_FIXTURE');}
 nowMs(){return Date.now();}
}
