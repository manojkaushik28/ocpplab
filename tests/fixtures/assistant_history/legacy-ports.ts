/** Controlled identity/evidence/availability unit boundary; never a provider grant. */
export async function verifyScope(_c:unknown,principal:string,workspaceId:string,environmentId:string,acr?:string,authority?:string){return{principal,workspaceId,environmentId,acr,authority,role:'Operator',membershipRevision:1};}
export async function withDatabase():Promise<never>{throw Error('NORMAL_DATABASE_REFUSED');}
export async function checkAuthority():Promise<never>{throw Error('LIVE_AUTHORITY_REFUSED');}
export async function audit(){/* Controlled metadata sink; no service side effect. */}
export async function selectAssistantEvidence(){return{evidence:[],presentation:{}};}
import {EvidenceRedactor} from '../../../apps/api/evidence';
export const redactQuestion=(text:string)=>new EvidenceRedactor('assistant-question').text(text);
