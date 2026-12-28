import type {Client} from 'pg';
import {performance} from 'node:perf_hooks';
import {ControlError,mayWrite} from '../../../packages/contracts/local';
import type {TraceImportOperation} from '../../../packages/contracts/trace_import_records';
import {verifyScope,type Scope} from '../store';
import {assertServiceOwner,checkAuthority,currentHumanAuthorityProof,developmentAuth} from '../auth';
const capabilities:Record<TraceImportOperation,'read'|'write'|'export'>={
 'traceImports.create':'write','traceImports.list':'read','traceImports.get':'read',
 'traceImports.review':'write','traceImports.delete':'write','traceImports.export':'export'
};
export type TracePayloadAuthorityOperation='traceImports.validateCreate'|'traceImports.projection'|'traceImports.reviewProjection'|'traceImports.exportProjection';
const payloadCapabilities:Record<TracePayloadAuthorityOperation,'read'|'write'|'export'>={
 'traceImports.validateCreate':'write','traceImports.projection':'read',
 'traceImports.reviewProjection':'write','traceImports.exportProjection':'export'
};
type CredentialExpiry={wall:number;mono:number;remaining:number;lastWall:number;lastMono:number;failed:boolean};
function credentialDenied():never{throw new ControlError(403,'ACCESS_DENIED','Current operation authority is unavailable.');}
/** A DB-clock duration anchored before its query includes row-wait/return and
 * later COMMIT latency. This receipt grants no access and is never refreshed. */
function credentialExpiry(wall:number,mono:number,raw:unknown):CredentialExpiry{
 const remaining=typeof raw==='number'?raw:typeof raw==='string'&&/^[1-9][0-9]*$/.exec(raw)?.[0]===raw?Number(raw):NaN;
 if(!Number.isFinite(wall)||wall<0||!Number.isFinite(mono)||mono<0||!Number.isSafeInteger(remaining)||remaining<=0)credentialDenied();
 return{wall,mono,remaining,lastWall:wall,lastMono:mono,failed:false};
}
function checkCredentialExpiry(receipt:CredentialExpiry,wall:number,mono:number):void{
 if(receipt.failed)credentialDenied();
 const wallElapsed=wall-receipt.wall,monoElapsed=mono-receipt.mono;
 if(!Number.isFinite(wall)||!Number.isFinite(mono)||!Number.isFinite(wallElapsed)||!Number.isFinite(monoElapsed)||wall<receipt.lastWall||mono<receipt.lastMono||wallElapsed<0||monoElapsed<0||Math.max(wallElapsed,monoElapsed)>=receipt.remaining){receipt.failed=true;credentialDenied();}
 receipt.lastWall=wall;receipt.lastMono=mono;
}
/** Actual current scoped authority. A decoder brand or supplied role is no grant. */
export async function traceAuthority(client:Client,scope:Scope,operation:TraceImportOperation):Promise<{scope:Scope;checkFresh:()=>void}>{
 if(!Object.keys(capabilities).includes(operation))throw new ControlError(403,'ACCESS_DENIED','Trace import operation unavailable.');const capability=capabilities[operation];
 return authorize(client,scope,operation,capability);
}
/** Separate exact operations: an existing envelope credential cannot inherit
 * projected content or transient raw processing authority. Not a route grant. */
export async function tracePayloadAuthority(client:Client,scope:Scope,operation:TracePayloadAuthorityOperation):Promise<{scope:Scope;checkFresh:()=>void}>{
 if(!Object.keys(payloadCapabilities).includes(operation))throw new ControlError(403,'ACCESS_DENIED','Trace payload operation unavailable.');
 return authorize(client,scope,operation,payloadCapabilities[operation]);
}
async function authorize(client:Client,scope:Scope,operation:string,capability:'read'|'write'|'export'):Promise<{scope:Scope;checkFresh:()=>void}>{
 const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
 if(capability==='write'&&!mayWrite(current.role))throw new ControlError(403,'ACCESS_DENIED','Operator access is required.');
 let checkFresh=()=>{};
 try{
  if(current.authority?.startsWith('credential:')){
   const p=current.authority.split(':');if(p.length!==3||!p[1]||/^[1-9][0-9]{0,9}$/.exec(p[2])?.[0]!==p[2])throw new ControlError(403,'ACCESS_DENIED','Current operation authority is unavailable.');
   const grant=async()=>{const wall=Date.now(),mono=performance.now();const row=(await client.query(`SELECT floor(extract(epoch FROM(expires_at-clock_timestamp()))*1000)::bigint AS remaining FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5 AND revoked_at IS NULL AND expires_at>clock_timestamp() AND scopes ? $6 AND allowed_operations ? $7 FOR SHARE`,[p[1],Number(p[2]),current.principal,current.workspaceId,current.environmentId,capability,operation])).rows[0];if(!row)credentialDenied();const receipt=credentialExpiry(wall,mono,row.remaining),prior=checkFresh;checkFresh=()=>{prior();checkCredentialExpiry(receipt,Date.now(),performance.now());};checkFresh();};
   await client.query('SELECT id FROM evlab.users WHERE id=$1 FOR SHARE',[current.principal]);await grant();await assertServiceOwner(current.principal);await grant();
  }else{
   if(!developmentAuth)await client.query('SELECT id FROM evlab.users WHERE id=$1 FOR SHARE',[current.principal]);
   await checkAuthority(current.authority||'',current.principal,current.role==='Administrator',current);
   if(!developmentAuth){checkFresh=()=>{if(!currentHumanAuthorityProof(current.authority||'',current.principal))throw new ControlError(403,'ACCESS_DENIED','Current account session is unavailable.');};checkFresh();}
  }
 }catch(error){if(error instanceof ControlError&&error.code==='DISPATCH_REVOKED')throw new ControlError(403,'ACCESS_DENIED','Current account access is unavailable.');throw error;}
 if(capability==='export'&&!(await client.query('SELECT 1 FROM evlab.export_grants WHERE workspace_id=$1 AND environment_id=$2 AND identity=$3 AND active=true FOR SHARE',[current.workspaceId,current.environmentId,current.principal])).rows.length)throw new ControlError(403,'ACCESS_DENIED','An explicit evidence export entitlement is required.');
 checkFresh();return{scope:current,checkFresh};
}
