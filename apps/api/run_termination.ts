import {ControlError} from '../../packages/contracts/local';
import {withDatabase} from './store';
import {fencedTransaction} from './run_fence';

export const TERMINATION_POLICY='local-run-termination@1';
export async function beginCleanup(args:string[],outcome:string,reason:string|null):Promise<{deadline:number;state:string|null;reason:string|null}>{
 return withDatabase(client=>fencedTransaction(client,args,async()=>{
  const row=(await client.query(`UPDATE evlab.runs SET execution_phase='Cleanup',
   termination_state=coalesce(termination_state,CASE WHEN cancel_requested THEN 'Cancelled' WHEN $5<>'Passed' THEN $5 END),
   termination_reason=coalesce(termination_reason,CASE WHEN cancel_requested THEN 'RUN_CANCELLED' WHEN $5<>'Passed' THEN coalesce($6,'ASSERTION_MISMATCH') END),
   termination_recorded_at=coalesce(termination_recorded_at,CASE WHEN cancel_requested OR $5<>'Passed' THEN clock_timestamp() END),
   cleanup_started_at=coalesce(cleanup_started_at,statement_timestamp()),
   cleanup_deadline=coalesce(cleanup_deadline,coalesce(cleanup_started_at,statement_timestamp())+INTERVAL '30 seconds')
   WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4
   RETURNING floor(extract(epoch FROM cleanup_deadline)*1000)::double precision AS deadline,termination_state AS state,termination_reason AS reason`,[...args,outcome,reason])).rows[0];
  if(!row)throw new ControlError(403,'LEASE_LOST','Cleanup ownership is unavailable.');
  return {deadline:Number(row.deadline),state:row.state,reason:row.reason};
 },true));
}
