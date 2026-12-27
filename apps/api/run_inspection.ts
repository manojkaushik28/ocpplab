import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {verifyScope,type Scope} from './store';
import {getRun} from './run_store';
export async function inspectRun(client:Client,scope:Scope,id:string):Promise<any>{
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  scope=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const run=await getRun(client,scope,id,true);
  const expired=(await client.query(`SELECT evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,[scope.workspaceId,scope.environmentId,id])).rows[0]?.expired;
  if(expired)throw new ControlError(410,'EVIDENCE_EXPIRED','This run evidence has expired. Read the historical run summary without included evidence.');
  await client.query('COMMIT');return run;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
