/** Private registry metadata only. Not a standalone authorization decision. */
import {createHash} from 'node:crypto';
export type HumanAuthorityEntry={principal:string;expires:number;securityRevision:number;binding:string;acr:string};
export type HumanAuthorityProof=Readonly<{kind:'HumanSession';principal:string;referenceFingerprint:string;acr:string;expiresAt:number;securityRevision:number}>;
export function selectHumanAuthorityProof(reference:string,principal:string,now:number,entry:HumanAuthorityEntry|undefined,currentContextReference:string|undefined):HumanAuthorityProof|null{
 if(typeof reference!=='string'||!/^[a-f0-9]{64}$/.test(reference)||typeof principal!=='string'||principal.length<1||principal.length>128||!Number.isFinite(now)||!entry||entry.principal!==principal||currentContextReference!==reference||!Number.isFinite(entry.expires)||entry.expires<=now||!Number.isSafeInteger(entry.securityRevision)||entry.securityRevision<1||typeof entry.binding!=='string'||!entry.binding.length||typeof entry.acr!=='string'||!['','0','1','2'].includes(entry.acr))return null;
 return Object.freeze({kind:'HumanSession',principal,referenceFingerprint:createHash('sha256').update(reference).digest('hex'),acr:entry.acr,expiresAt:entry.expires,securityRevision:entry.securityRevision});
}
