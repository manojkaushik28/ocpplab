import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';

export async function lockRunFence(client:Client,args:string[],allowCancel=false):Promise<void>{
 const row=(await client.query('SELECT evlab.active_run_fence($1,$2,$3,$4,$5) AS active',[...args,allowCancel])).rows[0];
 if(row?.active!==true){
  // The SQL guard already holds this run row. Cancellation denies ordinary
  // writes without pretending the still-live owner lost its cleanup lease.
  if(!allowCancel && (await client.query(`SELECT 1 FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3
   AND fence=$4 AND state='Running' AND lease_until>clock_timestamp() AND cancel_requested`,args)).rows.length)
   throw new ControlError(409,'RUN_CANCELLED','Run cancellation requested.');
  throw new ControlError(403,'LEASE_LOST','Run ownership or lease is no longer valid.');
 }
}
export async function fencedTransaction<T>(client:Client,args:string[],action:()=>Promise<T>,allowCancel=false):Promise<T>{
 await client.query('BEGIN');
 try{await lockRunFence(client,args,allowCancel);const result=await action();await lockRunFence(client,args,allowCancel);await client.query('COMMIT');return result;}
 catch(error){await client.query('ROLLBACK');throw error;}
}
