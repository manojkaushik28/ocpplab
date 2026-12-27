import {sharedRunnerRunSql} from './run_dispatch';
import {lockRunFence,fencedTransaction} from './run_fence';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import type {Scope} from './store';

export async function reserveOnline(client:Client,workspace:string,environment:string,run:string,fence:string):Promise<void>{
 await client.query('BEGIN');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[workspace]);
  await lockRunFence(client,[workspace,environment,run,fence]);
  const row=(await client.query(`SELECT s.online_reserved_at,s.online_released_at FROM evlab.run_reservations s JOIN evlab.runs r
   ON (r.workspace_id,r.environment_id,r.id)=(s.workspace_id,s.environment_id,s.run_id)
   WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND r.fence=$4 AND s.fence=$4
    AND r.state='Running' AND r.lease_until>now() AND s.state='Executing' FOR UPDATE OF s`,[workspace,environment,run,fence])).rows[0];
  if(!row || row.online_released_at)throw new ControlError(403,'LEASE_LOST','Online reservation owner is unavailable.');
  if(!row.online_reserved_at){
   const occupied=(await client.query(`SELECT count(*)::int AS n FROM evlab.run_reservations WHERE workspace_id=$1 AND online_reserved_at IS NOT NULL AND online_released_at IS NULL`,[workspace])).rows[0].n;
   if(occupied>=10)throw new ControlError(409,'LIMIT_EXCEEDED','This workspace already has ten online reservations. Wait for cleanup or reconciliation.');
   await client.query('UPDATE evlab.run_reservations SET online_reserved_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND fence=$4',[workspace,environment,run,fence]);
   await client.query(`INSERT INTO evlab.capacity_peaks(workspace_id,online) VALUES($1,$2)
    ON CONFLICT(workspace_id) DO UPDATE SET online=greatest(evlab.capacity_peaks.online,EXCLUDED.online)`,[workspace,occupied+1]);
  }
  await lockRunFence(client,[workspace,environment,run,fence]);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}
}
export async function connected(client:Client,args:string[]):Promise<void>{
 await fencedTransaction(client,args,async()=>{
  const result=await client.query(`UPDATE evlab.run_reservations SET online_connected_at=coalesce(online_connected_at,clock_timestamp())
   WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND fence=$4 AND state='Executing'
   AND online_reserved_at IS NOT NULL AND online_released_at IS NULL`,args);
  if(!result.rowCount)throw new ControlError(403,'LEASE_LOST','Online reservation lease is unavailable.');
 });
}
export async function releaseOnline(client:Client,args:string[]):Promise<void>{
 // A stale worker may record closure of its OWN socket/fence, never another job.
 await client.query(`UPDATE evlab.run_reservations SET online_released_at=clock_timestamp(),reconcile_after=NULL
  WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND fence=$4 AND online_reserved_at IS NOT NULL AND online_released_at IS NULL`,args);
}
export async function reconcileCapacity(client:Client):Promise<void>{
 await client.query(`UPDATE evlab.run_reservations q SET online_released_at=clock_timestamp(),quality='Uncertain'
  WHERE q.state='Released' AND q.online_reserved_at IS NOT NULL AND q.online_released_at IS NULL AND q.reconcile_after<=now()
  AND EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(q.workspace_id,q.environment_id,q.run_id) AND ${sharedRunnerRunSql('r')})`);
}
export async function capacitySnapshot(client:Client,scope:Scope):Promise<any>{
 const reserved=(await client.query(`SELECT count(*) FILTER(WHERE state='Queued')::int AS queued,
  count(*) FILTER(WHERE state='Executing')::int AS executing,
  count(*) FILTER(WHERE online_reserved_at IS NOT NULL AND online_released_at IS NULL)::int AS online,
  count(*) FILTER(WHERE state='Released' AND online_reserved_at IS NOT NULL AND online_released_at IS NULL)::int AS quarantined
  FROM evlab.run_reservations WHERE workspace_id=$1`,[scope.workspaceId])).rows[0];
 const usage=(await client.query(`SELECT count(*) FILTER(WHERE quality<>'Observed')::int AS "uncertainRecords",
  coalesce(sum(greatest(0,extract(epoch FROM (coalesce(execution_released_at,clock_timestamp())-execution_started_at)))) FILTER(WHERE execution_started_at IS NOT NULL),0)::float8 AS "executingSeconds",
  coalesce(sum(greatest(0,extract(epoch FROM (coalesce(online_released_at,clock_timestamp())-online_reserved_at)))) FILTER(WHERE online_reserved_at IS NOT NULL),0)::float8 AS "onlineReservedSeconds"
  FROM evlab.run_reservations WHERE workspace_id=$1 AND environment_id=$2`,[scope.workspaceId,scope.environmentId])).rows[0];
 const peak=(await client.query('SELECT executing,online FROM evlab.capacity_peaks WHERE workspace_id=$1',[scope.workspaceId])).rows[0] || {executing:0,online:0};
 return {limits:{executing:2,online:10},workspaceReservations:reserved,workspacePeaks:peak,environmentUsage:usage,
  meaning:'Operational reservation durations, including uncertain ownership; not continuous charger uptime. No commercial billing is enabled.'};
}
