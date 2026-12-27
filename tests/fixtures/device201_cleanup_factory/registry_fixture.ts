/** Controlled session-registry dependency only. No real OIDC/session/config/provider calls. */
import {authFixture} from '../device201_session_source/auth_fixture';
import {AuthorityFault,referenceFingerprint} from '../../../apps/api/device201/authority/authority';
export async function checkAuthority(_reference:string,principal:string,_admin:boolean,_context:unknown){authFixture.afterAwait?.();if(authFixture.alive.get(principal)!==true)throw new AuthorityFault('ORIGINAL_HUMAN_AUTHORITY_REVOKED');}
export function currentHumanAuthorityProof(reference:string,principal:string){return authFixture.alive.get(principal)===true?{kind:'HumanSession' as const,principal,referenceFingerprint:referenceFingerprint(reference),acr:'1',securityRevision:1,expiresAt:authFixture.expires.get(principal)!}:null;}
export async function assertServiceOwner(_principal:string):Promise<never>{throw new AuthorityFault('UNQUALIFIED_OWNER_FIXTURE');}
