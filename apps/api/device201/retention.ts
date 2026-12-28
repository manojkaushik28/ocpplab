/** Device-only private retention leaf. The scoped caller owns locks/transaction. */
import type{Client}from'pg';
export class DeviceRetentionFault extends Error{constructor(public readonly code:string){super(code);this.name='DeviceRetentionFault';}}
/** Closed source identifiers only; not caller-selected tables. */
export const DEVICE201_PRIVATE_TABLES=Object.freeze([
 'device201_comparison_payloads','device201_result_payloads','device201_case_checkpoint_payloads',
 'device201_step_outcome_payloads','device201_step_checkpoint_payloads','device201_connection_payloads',
 'device201_handshake_payloads','device201_effect_payloads','device201_drain_payloads','device201_entry_payloads',
 'device201_wire_private','device201_command_payloads','device201_resource_request_payloads',
 'device201_authority_payloads','device201_run_payloads','device201_run_secrets'
]as const);
const eligible=`r.execution_phase='Finished'
 AND r.state IN('Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped')
 AND r.finished_at IS NOT NULL AND isfinite(r.finished_at)
 AND r.finished_at<=clock_timestamp()-INTERVAL '7 days'
 AND r.snapshot->>'protocol'='OCPP 2.0.1'
 AND r.snapshot->>'profile'='local-ocpp201-device-controls@1'
 AND r.snapshot->>'baseline'='ocpp201-ed4-errata-2026-11-app15'
 AND r.snapshot#>>'{device,receiptSha256}'='f5741287efb9a833710740b9c6f28fea863b4599c964d97d6137f7605d78a978'
 AND m.receipt_sha256='f5741287efb9a833710740b9c6f28fea863b4599c964d97d6137f7605d78a978'`;
const lockedEligible=`SELECT r.id FROM evlab.runs r
 JOIN evlab.device201_run_metadata m ON(m.workspace_id,m.environment_id,m.run_id)=(r.workspace_id,r.environment_id,r.id)
 WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND ${eligible}
 FOR UPDATE OF r`;
const deletes=Object.freeze(DEVICE201_PRIVATE_TABLES.map(table=>`DELETE FROM evlab.${table} p
 WHERE p.workspace_id=$1 AND p.environment_id=$2 AND p.run_id=$3
 AND EXISTS(SELECT 1 FROM evlab.runs r
 JOIN evlab.device201_run_metadata m ON(m.workspace_id,m.environment_id,m.run_id)=(r.workspace_id,r.environment_id,r.id)
 WHERE(r.workspace_id,r.environment_id,r.id)=(p.workspace_id,p.environment_id,p.run_id) AND ${eligible})`));
function validScope(args:readonly[string,string,string]):readonly[string,string,string]{
 if(!Array.isArray(args)||args.length!==3)throw new DeviceRetentionFault('DEVICE_RETENTION_SCOPE_INVALID');
 const snapshot=[args[0],args[1],args[2]]as const;
 if(snapshot.some(v=>typeof v!=='string'||/^[A-Za-z0-9_.-]{1,128}$/.exec(v)?.[0]!==v))throw new DeviceRetentionFault('DEVICE_RETENTION_SCOPE_INVALID');
 return Object.freeze(snapshot);
}
/** Caller owns actual same-client outer transaction, lock ordering, rollback and
 * COMMIT/uncertainty. Every DELETE remains terminal/expiry guarded standalone.
 * Never selects raw bodies/RPC/authority/seed and never creates/reconstructs rows. */
export async function purgeDevicePrivate(client:Client,args:readonly[string,string,string]):Promise<number>{
 const scope=validScope(args);if(!client||typeof client.query!=='function')throw new DeviceRetentionFault('DEVICE_RETENTION_CLIENT_REQUIRED');
 const first=await client.query(lockedEligible,scope.slice());
 if(!Array.isArray(first.rows)||first.rows.length>1||(first.rows.length===1&&(!first.rows[0]||typeof first.rows[0]!=='object'||Array.isArray(first.rows[0])||Object.keys(first.rows[0]).join(',')!=='id'||first.rows[0].id!==scope[2])))throw new DeviceRetentionFault('DEVICE_RETENTION_ELIGIBILITY_UNAVAILABLE');
 if(first.rows.length===0)return 0;
 let removed=0;
 for(const statement of deletes){const result=await client.query(statement,scope.slice()),count=result.rowCount;
  if(typeof count!=='number'||!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(removed+count))throw new DeviceRetentionFault('DEVICE_RETENTION_COUNT_UNAVAILABLE');removed+=count;
 }
 const last=await client.query(lockedEligible,scope.slice());
 if(!Array.isArray(last.rows)||last.rows.length!==1||!last.rows[0]||typeof last.rows[0]!=='object'||Array.isArray(last.rows[0])||Object.keys(last.rows[0]).join(',')!=='id'||last.rows[0].id!==scope[2])throw new DeviceRetentionFault('DEVICE_RETENTION_ELIGIBILITY_CHANGED');
 return removed;
}
