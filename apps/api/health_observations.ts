import {legacyRunSql,legacyStationSql} from './protocol_scope';
import type {Client} from 'pg';
import {verifyScope,type Scope} from './store';
import {capacitySnapshot} from './capacity';
export const HEALTH_REVISION='local-health-observation@1';
export async function observedHealth(client:Client,scope:Scope,workerId:string,runnerEnabled:boolean):Promise<any>{
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  scope=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const at=(await client.query('SELECT clock_timestamp() AS now')).rows[0].now,args=[scope.workspaceId,scope.environmentId,at];
  const worker=(await client.query(`SELECT observed_at AS "observedAt",observed_at<$2::timestamptz-INTERVAL '15 seconds' AS stale FROM evlab.worker_observations WHERE id=$1`,[workerId,at])).rows[0];
  const workloads=(await client.query(`SELECT count(*) FILTER(WHERE state='Queued')::integer AS queued,
   count(*) FILTER(WHERE state='Running' AND lease_until>$3::timestamptz)::integer AS running,
   count(*) FILTER(WHERE state='Running' AND (lease_until<=$3::timestamptz OR lease_until IS NULL))::integer AS recovering
   FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2`,args)).rows[0];
  const response=(await client.query(`SELECT o.run_id AS "runId",o.sequence::text AS "frameSequence",o.captured_at AS "observedAt",o.schema_valid AS "schemaValid",o.kind,
   f.action,f.epoch,f.capture_ordinal::text AS ordinal,f.validation_reference AS provenance,f.wire,
   f.schema_valid=o.schema_valid AND f.wire->>0=o.kind AND f.captured_at=o.captured_at AND pair.matches=1 AND pair.original AND f.capture_ordinal>pair.ordinal AS "correlated",
   r.state AS "runState",r.cleanup,r.evidence_expired_at IS NULL AND(r.finished_at IS NULL OR r.finished_at>$3::timestamptz-INTERVAL '7 days') AS retained,
   boot.wire->2->>'interval' AS "heartbeatIntervalSeconds"
   FROM evlab.protocol_observations o JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(o.workspace_id,o.environment_id,o.run_id)
   LEFT JOIN evlab.frames f ON(f.workspace_id,f.environment_id,f.run_id,f.sequence)=(o.workspace_id,o.environment_id,o.run_id,o.sequence)
   LEFT JOIN LATERAL(SELECT count(*)::integer AS matches,bool_and(q.capture_ordinal IS NOT NULL AND q.validation_reference IS NOT NULL) AS original,min(q.capture_ordinal) AS ordinal
    FROM evlab.frames q WHERE(q.workspace_id,q.environment_id,q.run_id,q.epoch)=(f.workspace_id,f.environment_id,f.run_id,f.epoch)
     AND q.direction<>f.direction AND q.action=f.action AND q.wire->>1=f.wire->>1 AND q.wire->>0='2' AND q.sequence<f.sequence)pair ON true
   LEFT JOIN LATERAL(SELECT b.wire FROM evlab.frames b WHERE(b.workspace_id,b.environment_id,b.run_id,b.epoch)=(f.workspace_id,f.environment_id,f.run_id,f.epoch)
    AND b.action='BootNotification' AND b.direction='in' AND b.wire->>0='3' AND b.wire->2->>'status'='Accepted'
    AND b.capture_ordinal<=f.capture_ordinal AND b.schema_valid AND b.validation_reference IS NOT NULL AND b.capture_ordinal IS NOT NULL ORDER BY b.capture_ordinal DESC LIMIT 1)boot ON true
   WHERE o.workspace_id=$1 AND o.environment_id=$2 AND ${legacyRunSql('r')}`,args)).rows[0];
  const stationRows=(await client.query(`SELECT s.id,s.identity,s.connection_state AS "recordedConnectionState",evlab.station_current_connection(s) AS "currentConnectionState",
   s.connection_run_id AS "runId",s.connection_epoch AS epoch,s.registration_status AS "registrationStatus",s.last_boot_at AS "lastBootAt",s.last_heartbeat_at AS "lastHeartbeatAt",
   s.heartbeat_interval_seconds AS "heartbeatIntervalSeconds",s.connection_fresh_until AS "freshUntil",s.observed_at AS "observedAt",
   r.state='Running' AND r.lease_until>$3::timestamptz AS "ownerLive"
   FROM evlab.stations s LEFT JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(s.workspace_id,s.environment_id,s.connection_run_id)
   WHERE s.workspace_id=$1 AND s.environment_id=$2 AND ${legacyStationSql('s')} AND s.archived_at IS NULL ORDER BY s.identity,s.id LIMIT 51`,args)).rows;
  const alertRows=(await client.query(`SELECT id AS "runId",state,reason,termination_reason AS "terminationReason",cleanup,cleanup_reason AS "cleanupReason",recovery_reason AS "recoveryReason",finished_at AS "observedAt"
   FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND ${legacyRunSql('runs')} AND(state IN('InfrastructureError','TimedOut') OR cleanup='Uncertain')
   ORDER BY finished_at DESC NULLS LAST,id LIMIT 21`,args.slice(0,2))).rows;
  const now=new Date(at).getTime(),age=(date:any)=>date?Math.max(0,(now-new Date(date).getTime())/1000):null;
  const interval=Number(response?.heartbeatIntervalSeconds),freshness=Number.isSafeInteger(interval) && interval>0?Math.max(60,interval*2+30):120;
  const proof=!!response?.retained && !!response.ordinal && !!response.provenance && response.correlated===true;
  const registration=response?.action==='BootNotification' && response.kind==='3'?response.wire?.[2]?.status:null;
  const degraded=response && (!response.schemaValid || response.kind==='4' || registration==='Rejected');
  const observedStatus=!proof?'Unknown':degraded?'Degraded':registration==='Pending'?'Unknown':'Healthy';
  const protocol={status:proof && age(response.observedAt)!>freshness?'Stale':observedStatus,observedStatus,responseKind:proof?(response.kind==='4'?'CALLERROR':'CALLRESULT'):null,schemaValid:proof?response.schemaValid:null,observedAt:response?.observedAt || null,
   staleAfterSeconds:freshness,heartbeatIntervalSeconds:Number.isSafeInteger(interval) && interval>0?interval:null,
   runId:response?.runId || null,frameSequence:proof?response.frameSequence:null,epoch:proof?response.epoch:null,
   evidenceState:!response?'No retained observation':proof?'Retained original capture':'Unavailable or unverified',runState:response?.runState || null,
   meaning:(registration==='Pending'?'Registration is pending. ':'')+'Most recent retained original OCPP 1.6J response. A valid reply is an observed exchange, not proof of current registration, a live socket or continuous charger uptime.'};
  const stations=stationRows.slice(0,50).map((s:any)=>{
   const stale=s.recordedConnectionState==='Ready' && s.ownerLive && s.freshUntil && new Date(s.freshUntil).getTime()<=now;
   const status=s.currentConnectionState==='Ready'?'Healthy':stale?'Stale':s.recordedConnectionState==='Disconnected'?'Disconnected':s.currentConnectionState==='BootRejected'?'Degraded':'Unknown';
   return {...s,status,staleAfterSeconds:s.heartbeatIntervalSeconds?2*s.heartbeatIntervalSeconds+30:null,
    meaning:status==='Disconnected'?'The run-owned connection was explicitly closed.':status==='Stale'?'The original heartbeat freshness expired.':status==='Healthy'?'Accepted boot, current owner/epoch, live lease and fresh original observation.':'No current qualified readiness; inspect recorded registration and owner evidence.'};
  });
  const alerts=alertRows.slice(0,20).map((r:any)=>({...r,id:r.runId,code:r.terminationReason || r.reason || r.cleanupReason || 'CLEANUP_UNCERTAIN',
   dedupKey:scope.workspaceId+'/'+scope.environmentId+'/'+r.runId+'/run-problem',delivery:{state:'NotConfigured',attempts:0,nextAttemptAt:null},
   meaning:'One scoped original run problem; repeated health reads do not send or duplicate a notification.'}));
  const capacity=await capacitySnapshot(client,scope);
  await client.query('COMMIT');
  return {revision:HEALTH_REVISION,observedAt:at,controlApi:{status:'Healthy',observedStatus:'Healthy',observedAt:at,meaning:'This authorized request completed; point-in-time observation only.'},
   database:{status:'Healthy',observedStatus:'Healthy',observedAt:at,meaning:'This database snapshot completed; point-in-time observation only.'},
   runner:{status:!runnerEnabled?'Unavailable':!worker?'Unknown':worker.stale?'Stale':'Healthy',observedStatus:!runnerEnabled?'Unavailable':worker?'Healthy':'Unknown',observedAt:worker?.observedAt || null,staleAfterSeconds:15,enabled:runnerEnabled,
    meaning:!runnerEnabled?'Execution is deliberately disabled.':'Actual local worker observation across protocol versions, independent of OCPP 1.6J protocol health.'},
   protocol,stations,stationsLimit:50,stationsTruncated:stationRows.length>50,capacity,workloads:{...workloads,meaning:'Queued, running and recovering workload counts include every protocol version in this workspace/environment.'},alerts,alertsLimit:20,alertsTruncated:alertRows.length>20,
   alertDelivery:'Not configured',delivery:{state:'NotConfigured',attempts:0,meaning:'Operational notifications are not configured; no external delivery is attempted.'},
   uiStream:'Manual refresh',externalCsms:{status:'Not enabled'},ocpi:{status:'Not enabled'}};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
