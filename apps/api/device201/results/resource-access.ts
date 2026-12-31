/** Shared exact current authority for immutable plans and retained result reads/exports. */
import type {Client} from 'pg';
import {OPERATIONS} from '../../../../packages/contracts/catalog';
import {ControlError,mayWrite} from '../../../../packages/contracts/local';
import {verifyScope,type Scope} from '../../store';
import {checkAuthority,currentHumanAuthorityProof,assertServiceOwner} from '../../auth';
import {credentialReference,referenceFingerprint} from '../authority/authority';
export const DEVICE_WRITE_RESOURCE_OPERATIONS=['devicePlans201.create','deviceProfile201.initialize','deviceTests201.create','deviceRuns201.finish','deviceRuns201.cancel','deviceControls201.reset','deviceControls201.availability','deviceControls201.getVariables','deviceControls201.setVariables'] as const;
const isDeviceWrite=(operation:string)=>(DEVICE_WRITE_RESOURCE_OPERATIONS as readonly string[]).includes(operation);
export type DeviceResourceOperation='devicePlans201.create'|'devicePlans201.list'|'devicePlans201.get'|'deviceResults201.get'|'deviceResults201.report'|'deviceResults201.journal'|'deviceProfile201.initialize'|'deviceTests201.create'|'deviceRuns201.get'|'deviceRuns201.finish'|'deviceRuns201.cancel'|'deviceControls201.reset'|'deviceControls201.availability'|'deviceControls201.getVariables'|'deviceControls201.setVariables';
export type DeviceResourceCatalog<T extends DeviceResourceOperation=DeviceResourceOperation>=Readonly<{classification:'CompiledCatalog'|'ControlledFixture';find:(operation:T)=>Readonly<{id:string;method:string;path:string;capability:string}>|null}>;
export const compiledDeviceResourceCatalog:DeviceResourceCatalog=Object.freeze({classification:'CompiledCatalog',find:(operation:DeviceResourceOperation)=>OPERATIONS.find(op=>op.id===operation)??null});
function fail(operation:DeviceResourceOperation,code:string):never{const actual=operation.startsWith('deviceResults201.')?code.replace(/^PLAN_/,'DEVICE_RESULT_'):code;throw new ControlError(403,actual,'Current resource access is unavailable.');}
export function requireDeviceResourceOperation<T extends DeviceResourceOperation>(operation:T,catalog:DeviceResourceCatalog<T>=compiledDeviceResourceCatalog):void{
 if(catalog.classification==='CompiledCatalog'&&catalog!==compiledDeviceResourceCatalog)fail(operation,'PLAN_CATALOG_AUTHORITY_INVALID');
 if(!['devicePlans201.list','devicePlans201.get','deviceResults201.get','deviceResults201.report','deviceResults201.journal','deviceRuns201.get',...DEVICE_WRITE_RESOURCE_OPERATIONS].includes(operation))throw new ControlError(403,'DEVICE_OPERATION_NOT_RELEASED','Operation unavailable.');
 const op=catalog.find(operation),write=isDeviceWrite(operation);if(!op||op.id!==operation||op.method!==(write?'POST':'GET')||op.capability!==(operation==='deviceResults201.report'?'export':write?'write':'read')||!op.path.startsWith('ocpp201-device/')||operation==='deviceResults201.journal'&&op.path!=='ocpp201-device/runs/{id}/journal')fail(operation,'PLAN_OPERATION_NOT_RELEASED');
}
export type DeviceResourceAccess=Readonly<{scope:Scope;checkFresh:()=>void}>;
export async function requireCurrentDeviceResourceAccess<T extends DeviceResourceOperation>(client:Client,server:Scope,operation:T,catalog:DeviceResourceCatalog<T>=compiledDeviceResourceCatalog):Promise<DeviceResourceAccess>{
 requireDeviceResourceOperation(operation,catalog);const current=await verifyScope(client,server.principal,server.workspaceId,server.environmentId,server.acr,server.authority),write=isDeviceWrite(operation);
 if(write&&!mayWrite(current.role))fail(operation,'ACCESS_DENIED');if(!current.authority)fail(operation,'PLAN_AUTHORITY_REQUIRED');const authority=current.authority,principal=current.principal;
 let fresh:()=>void;
 if(authority.startsWith('credential:')){
  const reference=credentialReference(authority),rows=(await client.query(`SELECT id,generation,owner_id,role_ceiling,scopes,allowed_operations,expires_at FROM evlab.developer_credentials
   WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5
   AND revoked_at IS NULL AND expires_at>clock_timestamp() AND scopes ? $6 AND allowed_operations ? $7 FOR SHARE`,[reference.id,reference.generation,principal,current.workspaceId,current.environmentId,operation==='deviceResults201.report'?'export':write?'write':'read',operation])).rows;
  if(rows.length!==1)fail(operation,'PLAN_CREDENTIAL_REVOKED');const row=rows[0],expires=row.expires_at instanceof Date?row.expires_at.getTime():Date.parse(row.expires_at);
  fresh=()=>{if(row.id!==reference.id||row.generation!==reference.generation||row.owner_id!==principal||!['Viewer','Operator'].includes(row.role_ceiling)||write&&row.role_ceiling!=='Operator'||!Array.isArray(row.scopes)||!row.scopes.includes(operation==='deviceResults201.report'?'export':write?'write':'read')||!Array.isArray(row.allowed_operations)||!row.allowed_operations.includes(operation)||!Number.isFinite(expires)||Date.now()>=expires)fail(operation,'PLAN_CREDENTIAL_REVOKED');};fresh();await assertServiceOwner(principal);fresh();
 }else{
  const admin=current.role==='Administrator';await checkAuthority(authority,principal,admin,current);const proof=currentHumanAuthorityProof(authority,principal);
  if(!proof||proof.principal!==principal||proof.acr!==(current.acr??'')||proof.referenceFingerprint!==referenceFingerprint(authority)||!Number.isSafeInteger(proof.securityRevision))fail(operation,'PLAN_HUMAN_AUTHORITY_REVOKED');
  const rows=(await client.query('SELECT security_revision,mfa_required FROM evlab.users WHERE id=$1 FOR SHARE',[principal])).rows,policy=rows[0];
  if(rows.length!==1||!policy||policy.security_revision!==proof.securityRevision||!Number.isSafeInteger(policy.security_revision)||policy.security_revision<1||typeof policy.mfa_required!=='boolean')fail(operation,'PLAN_ACCOUNT_POLICY_REVOKED');
  if((admin||policy.mfa_required)&&current.acr!=='2')fail(operation,'MFA_REQUIRED');
  fresh=()=>{const now=currentHumanAuthorityProof(authority,principal);if(!now||now.principal!==principal||now.acr!==proof.acr||now.referenceFingerprint!==proof.referenceFingerprint||now.securityRevision!==policy.security_revision||!Number.isFinite(now.expiresAt)||Date.now()>=now.expiresAt)fail(operation,'PLAN_HUMAN_AUTHORITY_REVOKED');};fresh();
 }
 // A fresh membership read after account/owner waits keeps the effective role and revision original to this transaction.
 const again=await verifyScope(client,principal,current.workspaceId,current.environmentId,current.acr,authority);if(again.membershipRevision!==current.membershipRevision||again.role!==current.role||again.authority!==authority||again.principal!==principal)fail(operation,'PLAN_MEMBERSHIP_CHANGED');fresh();
 if(operation==='deviceResults201.report'){
  const grants=(await client.query('SELECT 1 FROM evlab.export_grants WHERE workspace_id=$1 AND environment_id=$2 AND identity=$3 AND active=true FOR SHARE',[again.workspaceId,again.environmentId,principal])).rows;
  if(grants.length!==1)fail(operation,'ACCESS_DENIED');fresh();
 }
 return {scope:again,checkFresh:fresh};
}
