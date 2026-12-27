/** Current account policy, independent from a cached/session registry proof. */
import type {Client} from 'pg';
import {AuthorityFault} from './authority';
import type {AuthoritySnapshot} from './ports';
import {preparedCurrentAccount} from '../prepared_select';
export type HumanPolicy=Readonly<{securityRevision:number;mfaRequired:boolean}>;
export function requireOriginalHumanPolicy(row:HumanPolicy|null,original:AuthoritySnapshot,admin:boolean):void{
 if(!row||original.authorityKind!=='HumanSession'||!Number.isSafeInteger(row.securityRevision)||row.securityRevision<1||typeof row.mfaRequired!=='boolean'||row.securityRevision!==original.accountSecurityRevision)throw new AuthorityFault('ORIGINAL_ACCOUNT_POLICY_REVOKED');
 if((admin||row.mfaRequired)&&original.acr!=='2')throw new AuthorityFault('MFA_REQUIRED');
}
/** SAME transaction as the protected source/resource/effect, never withDatabase. */
export async function lockOriginalHumanPolicy(client:Client,original:AuthoritySnapshot,admin:boolean):Promise<void>{
 const rows=(await client.query(preparedCurrentAccount([original.principal]))).rows;
 requireOriginalHumanPolicy(rows.length===1?{securityRevision:rows[0].security_revision,mfaRequired:rows[0].mfa_required}:null,original,admin);
}
