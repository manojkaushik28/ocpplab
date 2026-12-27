/** Private201 retention only. Caller owns the surrounding locked transaction. */
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';

/** Append inside the existing eligible-run parentheses; `runs` is the outer alias.
 * These predicates intentionally detect leftovers even after a tombstone exists.
 * Do not include immutable metadata or source-reference rows here.
 */
export const OCPP201_PRIVATE_RETENTION_SQL=`
 OR EXISTS(SELECT 1 FROM evlab.ocpp201_event_payloads p
  WHERE(p.workspace_id,p.environment_id,p.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
 OR EXISTS(SELECT 1 FROM evlab.ocpp201_attempt_payloads p
  WHERE(p.workspace_id,p.environment_id,p.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
 OR EXISTS(SELECT 1 FROM evlab.ocpp201_step_payloads p
  WHERE(p.workspace_id,p.environment_id,p.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
 OR EXISTS(SELECT 1 FROM evlab.ocpp201_check_payloads p
  WHERE(p.workspace_id,p.environment_id,p.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
 OR EXISTS(SELECT 1 FROM evlab.ocpp201_run_secrets p
  WHERE(p.workspace_id,p.environment_id,p.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
 OR EXISTS(SELECT 1 FROM evlab.ocpp201_terminal_payloads p
  WHERE(p.workspace_id,p.environment_id,p.run_id)=(runs.workspace_id,runs.environment_id,runs.id))`;

// Every statement repeats scope plus terminal/expiry checks. Even accidental
// standalone use cannot delete payloads of a running, queued or unexpired run.
// No seed value is selected, returned, reconstructed or logged.
const terminalExpired=`EXISTS(SELECT 1 FROM evlab.runs r
 WHERE(r.workspace_id,r.environment_id,r.id)=(p.workspace_id,p.environment_id,p.run_id)
  AND r.state NOT IN ('Queued','Running')
  AND(r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days'))`;
const deletes=[
 `DELETE FROM evlab.ocpp201_attempt_payloads p WHERE p.workspace_id=$1 AND p.environment_id=$2 AND p.run_id=$3 AND ${terminalExpired}`,
 `DELETE FROM evlab.ocpp201_event_payloads p WHERE p.workspace_id=$1 AND p.environment_id=$2 AND p.run_id=$3 AND ${terminalExpired}`,
 `DELETE FROM evlab.ocpp201_step_payloads p WHERE p.workspace_id=$1 AND p.environment_id=$2 AND p.run_id=$3 AND ${terminalExpired}`,
 `DELETE FROM evlab.ocpp201_check_payloads p WHERE p.workspace_id=$1 AND p.environment_id=$2 AND p.run_id=$3 AND ${terminalExpired}`,
 `DELETE FROM evlab.ocpp201_run_secrets p WHERE p.workspace_id=$1 AND p.environment_id=$2 AND p.run_id=$3 AND ${terminalExpired}`,
 `DELETE FROM evlab.ocpp201_terminal_payloads p WHERE p.workspace_id=$1 AND p.environment_id=$2 AND p.run_id=$3 AND ${terminalExpired}`
] as const;

/** No BEGIN/COMMIT: use only within the caller-owned retention transaction.
 * Return a private bookkeeping count, not a product DTO or evidence payload.
 */
export async function purgePrivate201(client:Client,args:readonly [string,string,string]):Promise<number>{
 if(!Array.isArray(args)||args.length!==3||args.some(value=>typeof value!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(value)))throw new ControlError(400,'RETENTION_SCOPE_INVALID','An exact owned retention scope is required.');
 let removed=0;
 for(const statement of deletes){
  const result=await client.query(statement,args.slice());
  const count=result.rowCount;
  if(typeof count!=='number'||!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(removed+count))throw new ControlError(503,'RETENTION_COUNT_UNAVAILABLE','Private retention bookkeeping is unavailable; roll back the retention transaction.');
  removed+=count;
 }
 return removed;
}
