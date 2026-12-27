/** Proposed real established-auth adapter. Not wired or executed by fixtures. */
import type {Client} from 'pg';
import {verifyScope} from '../../store';
import {MEMBERSHIP_SCOPE_NAME,MEMBERSHIP_SCOPE_SQL,copyFixedPreparedSelect} from '../prepared_select';
import {checkAuthority,assertServiceOwner,currentHumanAuthorityProof} from '../../auth';
import {AuthorityFault,credentialReference} from './authority';
import {lockOriginalHumanPolicy} from './policy';
import type {AuthoritySnapshot,LiveAuthorityPort,LiveScope,CredentialLease} from './ports';
/** Caller must supply the current explicit transaction's client; no default DB. */
export class EstablishedAuthority implements LiveAuthorityPort{
 readonly classification='EstablishedAuth' as const;
 constructor(private client:Client){}
 async scope(original:AuthoritySnapshot):Promise<LiveScope>{
  // Only this invocation's exact shared membership SELECT is planned. The
  // original verifyScope retains all role/MFA/credential semantics and queries.
  let matched=0;const query=this.client.query.bind(this.client);
  const scopedClient={query:(...args:unknown[])=>{
   if(args[0]!==MEMBERSHIP_SCOPE_SQL)return (query as any)(...args);
   if(args.length!==2||!Array.isArray(args[1]))throw new AuthorityFault('MEMBERSHIP_SQL_CONTRACT_CHANGED');
   const config=copyFixedPreparedSelect({name:MEMBERSHIP_SCOPE_NAME,text:MEMBERSHIP_SCOPE_SQL,values:args[1]});
   if(!config||++matched!==1)throw new AuthorityFault('MEMBERSHIP_SQL_CONTRACT_CHANGED');
   return query(config);
  }} as Client;
  const value=await verifyScope(scopedClient,original.principal,original.context.workspaceId,original.context.environmentId,original.acr,original.authorityRef);
  if(matched!==1)throw new AuthorityFault('MEMBERSHIP_SQL_CONTRACT_CHANGED');
  return {principal:value.principal,workspaceId:value.workspaceId,environmentId:value.environmentId,role:value.role,membershipRevision:value.membershipRevision??0,acr:value.acr??'',authorityRef:value.authority??''};
 }
 async checkHuman(original:AuthoritySnapshot,admin:boolean){
  if(original.authorityKind!=='HumanSession')throw new AuthorityFault('AUTHORITY_KIND_INVALID');
  await checkAuthority(original.authorityRef,original.principal,admin,original.context);
  // checkAuthority reads policy through its own connection. Hold this row on
  // the caller's transaction so normal policy updates cannot pass a later wait.
  await lockOriginalHumanPolicy(this.client,original,admin);
 }
 humanProof(original:AuthoritySnapshot){return original.authorityKind==='HumanSession'?currentHumanAuthorityProof(original.authorityRef,original.principal):null;}
 async credential(original:AuthoritySnapshot):Promise<CredentialLease>{
  if(original.authorityKind!=='DeveloperCredential')throw new AuthorityFault('AUTHORITY_KIND_INVALID');const ref=credentialReference(original.authorityRef);
  const row=(await this.client.query(`SELECT id,generation,owner_id,role_ceiling,scopes,allowed_operations,expires_at
   FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5
   AND revoked_at IS NULL AND expires_at>clock_timestamp() AND role_ceiling='Operator'
   AND scopes ? 'write' AND allowed_operations ? $6 FOR SHARE`,[ref.id,ref.generation,original.principal,original.context.workspaceId,original.context.environmentId,original.operation])).rows[0];
  if(!row)throw new AuthorityFault('ORIGINAL_CREDENTIAL_REVOKED');
  return {principal:row.owner_id,authorityRef:original.authorityRef,id:row.id,generation:row.generation,expiresAtMs:row.expires_at instanceof Date?row.expires_at.getTime():Date.parse(row.expires_at),roleCeiling:row.role_ceiling,scopes:row.scopes,operations:row.allowed_operations};
 }
 async serviceOwner(principal:string){await assertServiceOwner(principal);}
 nowMs(){return Date.now();}
}
