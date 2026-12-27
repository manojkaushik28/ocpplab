/** Explicit controlled registry: no OIDC or production account claims. */
import {referenceFingerprint} from '../../../apps/api/device201/authority/authority';
export const state={alive:true,expiresAt:Date.now()+300000,securityRevision:1,acr:'1',owner:true,onCheck:null as null|(()=>void)};
export function reset(){Object.assign(state,{alive:true,expiresAt:Date.now()+300000,securityRevision:1,acr:'1',owner:true,onCheck:null});}
export async function checkAuthority(){state.onCheck?.();if(!state.alive)throw Object.assign(Error('Denied'),{code:'CONTROLLED_HUMAN_REVOKED'});}
export function currentHumanAuthorityProof(reference:string,principal:string){return state.alive&&state.expiresAt>Date.now()?{kind:'HumanSession' as const,principal,referenceFingerprint:referenceFingerprint(reference),acr:state.acr,securityRevision:state.securityRevision,expiresAt:state.expiresAt}:null;}
export async function assertServiceOwner(){if(!state.owner)throw Object.assign(Error('Denied'),{code:'CONTROLLED_OWNER_REVOKED'});}
