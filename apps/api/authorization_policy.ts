import {createHash} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {authorizationInput,authorizationSelection,type AuthorizationSelection} from '../../packages/contracts/authorization_catalog';
import type {Scope} from './store';
export function authorizationCanonical(v:any,depth=0,budget={nodes:0}):string{
 if(depth>32 || ++budget.nodes>4096)throw new ControlError(403,'AUTHORIZATION_CATALOG_INVALID','Authorization source structure exceeds the safe local bound.');
 return v===null || typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(x=>authorizationCanonical(x,depth+1,budget)).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+authorizationCanonical(v[k],depth+1,budget)).join(',')+'}';
}
const hash=(v:any)=>createHash('sha256').update(authorizationCanonical(v)).digest('hex');
export function authorizationResource(row:any):any{
 const definition=authorizationInput(row.definition);
 if(authorizationCanonical(definition)!==authorizationCanonical(row.definition))throw new ControlError(403,'AUTHORIZATION_CATALOG_INVALID','The saved authorization definition is outside the reviewed local contract.');
 const resource={revisionId:row.revision_id,familyId:row.family_id,revision:row.revision,parentRevisionId:row.parent_revision_id || null,definition,createdBy:row.created_by,createdAt:new Date(row.created_at).toISOString()};
 return {...resource,fingerprint:hash([row.workspace_id,row.environment_id,resource])};
}
export async function savedAuthorization(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,id:string):Promise<any>{
 const row=(await client.query('SELECT * FROM evlab.authorization_catalogs WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[scope.workspaceId,scope.environmentId,id])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Authorization revision not found.');return authorizationResource(row);
}
export function needsAuthorization(definition:any):boolean{return Array.isArray(definition?.steps) && definition.steps.some((s:any)=>s.kind==='test-cache-reset' || s.expect==='Expired' || s.expect==='ConcurrentTx' || s.kind==='local-start' && s.expect!==undefined);}
export function selectionSeal(scope:Pick<Scope,'workspaceId'|'environmentId'>,resource:any,selection:AuthorizationSelection):any{
 const alias=authorizationSelection(selection).alias;if(!resource.definition.entries.some((e:any)=>e.alias===alias))throw new ControlError(400,'VALIDATION_FAILED','Choose an alias in the exact selected catalog revision.');
 return {revision:'local-authorization-selection@1',catalogRevisionId:resource.revisionId,alias,definition:resource.definition,sourceFingerprint:resource.fingerprint,fingerprint:hash([scope.workspaceId,scope.environmentId,resource.fingerprint,alias])};
}
export async function admitAuthorization(client:Client,scope:Scope,selection:AuthorizationSelection,definition:any):Promise<any>{
 const resource=await savedAuthorization(client,scope,selection.catalogRevisionId);
 if(definition.reference.authorizeStatus!=='Accepted' || (definition.reference.rules || []).some((r:any)=>['Authorize','StartTransaction','StopTransaction'].includes(r.action)))throw new ControlError(400,'VALIDATION_FAILED','A selected authorization catalog cannot be combined with a legacy authorization-status/error/delay override.');
 if(definition.steps.some((s:any)=>s.kind==='test-cache-reset') && !resource.definition.cacheEnabled)throw new ControlError(400,'VALIDATION_FAILED','The selected revision does not enable the run-owned test cache.');
 return selectionSeal(scope,resource,selection);
}
export async function checkRunAuthorization(client:Client,w:string,e:string,id:string):Promise<void>{
 const row=(await client.query(`SELECT r.snapshot,b.seal,b.catalog_revision_id FROM evlab.runs r LEFT JOIN evlab.authorization_run_bindings b ON(b.workspace_id,b.environment_id,b.run_id)=(r.workspace_id,r.environment_id,r.id) WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3`,[w,e,id])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Run not found.');
 const admitted=row.snapshot?.testIdentityFixture;
 if(!admitted){if(row?.seal || needsAuthorization(row.snapshot.suiteExecution.definition))throw new ControlError(403,'AUTHORIZATION_SNAPSHOT_MISSING','This run lacks its selected authorization binding.');return;}
 try{
  const expected=selectionSeal({workspaceId:w,environmentId:e},await savedAuthorization(client,{workspaceId:w,environmentId:e},admitted.catalogRevisionId),{catalogRevisionId:admitted.catalogRevisionId,alias:admitted.alias});
  if(authorizationCanonical(expected)!==authorizationCanonical(admitted) || authorizationCanonical(row.seal)!==authorizationCanonical(admitted))throw new Error('Changed authorization binding.');
 }catch{throw new ControlError(403,'AUTHORIZATION_CHANGED','The admitted authorization revision or source binding changed.');}
 const authority=row.snapshot.authority;
 if(typeof authority==='string' && authority.startsWith('credential:')){
  const parts=authority.split(':');
  const valid=(await client.query("SELECT 1 FROM evlab.developer_credentials c JOIN evlab.runs r ON r.created_by=c.owner_id AND r.workspace_id=c.workspace_id AND r.environment_id=c.environment_id WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND c.id=$4 AND c.generation=$5 AND c.revoked_at IS NULL AND c.expires_at>clock_timestamp() AND c.scopes ? 'read' AND c.allowed_operations ? 'authorizationcatalog.get'",[w,e,id,parts[1],Number(parts[2])])).rows.length;
  if(!valid)throw new ControlError(403,'DISPATCH_REVOKED','Current authorization catalog access is unavailable.');
 }
}
