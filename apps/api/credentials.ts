import type { IncomingMessage } from 'node:http';
import type { Client } from 'pg';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ControlError, requireObject } from '../../packages/contracts/local';
import { operationFor, OPERATIONS, type Capability } from '../../packages/contracts/catalog';
import { withDatabase, verifyScope, type Scope } from './store';
import { assertServiceOwner,checkAuthority, type Account } from './auth';
import {selectOperations,storedOperations,operationSelectionFeature,issuableScopes} from '../../packages/contracts/operation_selection';
const META = `id,name,token_hint AS "tokenHint",scopes,allowed_operations AS "allowedOperations",role_ceiling AS "roleCeiling",generation,
 expires_at AS "expiresAt",revoked_at AS "revokedAt",last_used_at AS "lastUsedAt",created_at AS "createdAt"`;
export type Grant = { id:string; workspaceId:string; environmentId:string; scopes:Capability[]; roleCeiling:'Viewer'|'Operator'; generation:number;operations:string[] };
export async function credentialAccount(request: IncomingMessage): Promise<Account> {
 const token = String(request.headers.authorization || '').slice(7);
 if (!/^evlab_[0-9a-f]{64}$/.test(token)) throw new ControlError(401,'UNAUTHENTICATED','Invalid developer credential.');
 return withDatabase(async client=> {
  const row = (await client.query(`SELECT c.*,u.email,u.display_name,m.role FROM evlab.developer_credentials c
   JOIN evlab.users u ON u.id=c.owner_id JOIN evlab.members m ON m.identity=c.owner_id AND m.workspace_id=c.workspace_id
   WHERE c.token_hash=$1 AND c.revoked_at IS NULL AND c.expires_at>now() AND m.active=true`,
   [createHash('sha256').update(token).digest('hex')])).rows[0];
  if (!row) throw new ControlError(401,'UNAUTHENTICATED','Developer credential is expired, revoked or unavailable.');
  await assertServiceOwner(row.owner_id);
  await client.query('UPDATE evlab.developer_credentials SET last_used_at=now() WHERE id=$1',[row.id]);
  const grant: Grant = {id:row.id,workspaceId:row.workspace_id,environmentId:row.environment_id,
   scopes:row.scopes,roleCeiling:row.role_ceiling,generation:row.generation,operations:row.allowed_operations};
  return {principal:row.owner_id,name:row.display_name,email:row.email,acr:'machine',mfaPreferred:false,
   authority:`credential:${row.id}:${row.generation}`,credential:grant};
 });
}
export function authorizeCredential(account: Account, method: string, path: string): void {
 const grant=account.credential;
 if (!grant) return;
 if (method==='GET' && ['/v1/workspaces','/v1/catalog','/api/auth/session'].includes(path)) return;
 if (method==='POST' && path==='/api/developer/logout')return;
 if (path==='/mcp') { if (!grant.scopes.includes('read')) throw new ControlError(403,'ACCESS_DENIED','Read capability is required.'); return; }
 const root=`/v1/workspaces/${grant.workspaceId}/environments/${grant.environmentId}`;
 if (path!==root && !path.startsWith(root+'/')) throw new ControlError(404,'NOT_FOUND','Resource not found.');
 const operation=operationFor(method,path.slice(root.length).replace(/^\//,''));
 if (!operation || (!grant.scopes.includes(operation.capability) || !grant.operations.includes(operation.id))) throw new ControlError(403,'ACCESS_DENIED','This operation is outside the credential grant.');
}
export async function credentialList(client: Client, scope: Scope): Promise<unknown> {
 const exportAllowed=(await client.query('SELECT 1 FROM evlab.export_grants WHERE workspace_id=$1 AND environment_id=$2 AND identity=$3 AND active=true FOR SHARE',[scope.workspaceId,scope.environmentId,scope.principal])).rows.length>0;
 return {operationSelection:process.env.LAB_AUTH_MODE==='development'?undefined:{...operationSelectionFeature(),eligibleScopes:issuableScopes(scope.role,exportAllowed),requiresHumanMfa:true},items:(await client.query(`SELECT ${META},(SELECT client_id FROM evlab.developer_connections WHERE credential_id=developer_credentials.id) AS "connectedApp" FROM evlab.developer_credentials WHERE owner_id=$1 AND workspace_id=$2 AND environment_id=$3 ORDER BY created_at DESC LIMIT 100`,[scope.principal,scope.workspaceId,scope.environmentId])).rows};
}
export async function credentialChange(client: Client, scope: Scope, input: unknown, requestId: string, id?: string, revoke=false,options?:{inTransaction:boolean;operationCeiling:string[]}): Promise<unknown> {
 if (scope.acr!=='2' || scope.authority?.startsWith('credential:')) throw new ControlError(403,'MFA_REQUIRED','Use your human account with MFA to manage developer credentials.');
 const form=requireObject(input);
 let expires:string='',name='',scopes:Capability[]=[],selected:string[]=[];
 if (!id) {
  if (Object.keys(form).some(k=>!['name','scopes','expiresAt','operations'].includes(k)) || typeof form.name!=='string' || !form.name.trim() || form.name.length>80 ||
   !Array.isArray(form.scopes) || !form.scopes.length || form.scopes.some(s=>!['read','write','export'].includes(String(s))) || new Set(form.scopes).size!==form.scopes.length ||
   typeof form.expiresAt!=='string' || !Number.isFinite(Date.parse(form.expiresAt)) || Date.parse(form.expiresAt)<=Date.now() || Date.parse(form.expiresAt)>Date.now()+90*86400000) throw new ControlError(400,'VALIDATION_FAILED','Use name, unique read/write/export scopes and an explicit future expiry within 90 days.');
  name=form.name.trim();scopes=form.scopes as Capability[];expires=new Date(form.expiresAt).toISOString();selected=selectOperations(form.operations,scopes);
  if(options&&Object.hasOwn(form,'operations'))throw new ControlError(409,'CONSENT_CHANGED','Requested operations changed. Start a new authorization.');
 } else if (Object.keys(form).length) throw new ControlError(400,'VALIDATION_FAILED','Use an empty object.');
 if(!options?.inTransaction)await client.query('BEGIN');
 try {
  const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  await checkAuthority(current.authority||'',current.principal,current.role==='Administrator',current);
  if (!id && scopes.includes('write') && current.role==='Viewer') throw new ControlError(403,'ACCESS_DENIED','Viewer cannot issue write credentials.');
  if (!id && scopes.includes('export')) {
   const allowed=(await client.query('SELECT 1 FROM evlab.export_grants WHERE workspace_id=$1 AND environment_id=$2 AND identity=$3 AND active=true FOR SHARE',[scope.workspaceId,scope.environmentId,scope.principal])).rows.length;
   if (!allowed) throw new ControlError(403,'ACCESS_DENIED','An evidence export grant is required.');
  }
  if(!id&&Date.parse(expires)<=Date.now())throw new ControlError(400,'VALIDATION_FAILED','Choose an explicit future expiry within 90 days.');
  const token=revoke?'':'evlab_'+randomBytes(32).toString('hex');
  if(options&&id)throw new ControlError(409,'CONSENT_CHANGED','Requested operations changed. Start a new authorization.');
  const ceiling=options?storedOperations(options.operationCeiling,scopes):selected;
  let row:any;
  if (!id) row=(await client.query(`INSERT INTO evlab.developer_credentials(id,workspace_id,environment_id,owner_id,name,token_hash,token_hint,scopes,role_ceiling,expires_at,allowed_operations)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb) RETURNING ${META}`,[randomUUID(),scope.workspaceId,scope.environmentId,scope.principal,name,createHash('sha256').update(token).digest('hex'),token.slice(-6),JSON.stringify(scopes),scopes.includes('write')?'Operator':'Viewer',expires,JSON.stringify(ceiling)])).rows[0];
  else row=(await client.query(revoke?`UPDATE evlab.developer_credentials SET revoked_at=now() WHERE id=$1 AND workspace_id=$2 AND environment_id=$3 AND owner_id=$4 AND revoked_at IS NULL RETURNING ${META}`:
   `UPDATE evlab.developer_credentials SET token_hash=$5,token_hint=$6,generation=generation+1 WHERE id=$1 AND workspace_id=$2 AND environment_id=$3 AND owner_id=$4 AND revoked_at IS NULL AND expires_at>clock_timestamp() RETURNING ${META}`,
   revoke?[id,scope.workspaceId,scope.environmentId,scope.principal]:[id,scope.workspaceId,scope.environmentId,scope.principal,createHash('sha256').update(token).digest('hex'),token.slice(-6)])).rows[0];
  if (!row) throw new ControlError(404,'NOT_FOUND','Credential not found.');
  await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id) VALUES ($1,$2,$3,$4,$5,$6)`,[scope.workspaceId,scope.environmentId,scope.principal,revoke?'credential.revoked':id?'credential.rotated':'credential.created',row.id,requestId]);
  const final=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await checkAuthority(final.authority||'',final.principal,final.role==='Administrator',final);
  if(id&&!revoke){const storedExpiry=row.expiresAt instanceof Date?row.expiresAt.getTime():Date.parse(row.expiresAt);if(!Number.isFinite(storedExpiry)||storedExpiry<=Date.now())throw new ControlError(404,'NOT_FOUND','Credential not found.');}
  if(!id&&Date.parse(expires)<=Date.now())throw new ControlError(400,'VALIDATION_FAILED','Choose an explicit future expiry within 90 days.');
  if(!options?.inTransaction)await client.query('COMMIT'); return revoke?row:{...row,token,showOnce:true};
 }catch(error){if(!options?.inTransaction)await client.query('ROLLBACK');throw error;}
}
