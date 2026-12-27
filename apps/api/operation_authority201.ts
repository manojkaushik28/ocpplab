/** Exact current grants for the separately selected internal 201 API. */
import type {Client} from 'pg';
import {ControlError,mayWrite} from '../../packages/contracts/local';
import {OPERATIONS} from '../../packages/contracts/catalog';
import {verifyScope,type Scope} from './store';
import {checkAuthority,assertServiceOwner} from './auth';
import type {Resource201Gate} from './ocpp201_resources';

export const assertCurrentOperation201:Resource201Gate=async(client:Client,scope:Scope,operation:string):Promise<void>=>{
 const op=OPERATIONS.find(value=>value.id===operation&&value.path.startsWith('ocpp201/'));
 if(!op)throw new ControlError(403,'ACCESS_DENIED','The selected internal operation is unavailable.');
 const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
 if(op.capability==='write'&&!mayWrite(current.role))throw new ControlError(403,'ACCESS_DENIED','Current operational write access is unavailable.');
 try{
  if(current.authority?.startsWith('credential:')){
   const parts=current.authority.split(':');
   if(parts.length!==3||!parts[1]||!/^[1-9][0-9]{0,9}$/.test(parts[2]))throw new ControlError(403,'ACCESS_DENIED','Current operation authority is unavailable.');
   const grant=async()=>{
    const row=(await client.query(`SELECT 1 FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5
     AND revoked_at IS NULL AND expires_at>clock_timestamp() AND scopes ? $6 AND allowed_operations ? $7 FOR SHARE`,
     [parts[1],Number(parts[2]),current.principal,current.workspaceId,current.environmentId,op.capability,operation])).rows[0];
    if(!row)throw new ControlError(403,'ACCESS_DENIED','Current operation authority is unavailable.');
   };
   await grant();await assertServiceOwner(current.principal);await grant();
  }else await checkAuthority(current.authority||'',current.principal,current.role==='Administrator',current);
 }catch(error){
  if(error instanceof ControlError&&error.code==='DISPATCH_REVOKED')throw new ControlError(403,'ACCESS_DENIED','Account access is no longer authorized for this operation.');
  throw error;
 }
};
