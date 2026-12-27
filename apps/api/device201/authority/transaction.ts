/** Dedicated queued device admission transaction with a synchronous final tail. */
import type {Client} from 'pg';
import {ControlError,mayWrite} from '../../../../packages/contracts/local';
import {verifyScope,type Scope} from '../../store';
import {AuthorityFault} from './authority';
import type {AdmissionTail} from './capture';
export async function writeWithAuthorityTail<T>(client:Client,scope:Scope,action:(current:Scope)=>Promise<T>,tail:()=>AdmissionTail|null):Promise<T>{
 if(!mayWrite(scope.role))throw new ControlError(403,'ACCESS_DENIED','Operator access is required.');
 await client.query('BEGIN');let committing=false;
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[scope.workspaceId]);
  const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  if(!mayWrite(current.role))throw new ControlError(403,'ACCESS_DENIED','Operator access is required.');
  const result=await action(current),proof=tail();if(!proof)throw new AuthorityFault('AUTHORITY_TAIL_UNAVAILABLE');
  const checked:unknown=proof.checkFresh();if(checked!==undefined)throw new AuthorityFault('AUTHORITY_TAIL_NOT_SYNCHRONOUS');committing=true;await client.query('COMMIT');return result;
 }catch(error){if(!committing){try{await client.query('ROLLBACK');}catch{}}else throw new AuthorityFault('AUTHORITY_COMMIT_UNCONFIRMED');if((error as any)?.code==='23505')throw new ControlError(409,'STATE_CONFLICT','This station already has an admitted run.');throw error;}
}
