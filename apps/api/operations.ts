import {purgeConversationHistory} from './assistant_history/retention';
import {purgeExpiredTraceImports} from './offline_trace/service';
import {purgeDevicePrivate} from './device201/retention';
import { capacitySnapshot } from './capacity';
import {OCPP201_PRIVATE_RETENTION_SQL,purgePrivate201} from './ocpp201_retention';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { ControlError } from '../../packages/contracts/local';
import { withDatabase, verifyScope, type Scope } from './store';

export const LOCAL_POLICY = { revision: 'local-r0@1', onlineStations: 10, concurrentRuns: 2,
  runSeconds: 300, stepSeconds: 30, queueSeconds: 120, cleanupSeconds: 30,
  evidenceDays: 7, auditDays: 90, frameBytes: 65536, outstandingRequests: 8 };

export async function retentionStatus(client: Client, scope: Scope, enabled: boolean): Promise<any> {
  const args = [scope.workspaceId, scope.environmentId];
  const counts = (await client.query(`SELECT
    (SELECT count(*) FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2
      AND state NOT IN ('Queued','Running') AND (finished_at<=now()-INTERVAL '7 days' OR evidence_expired_at IS NOT NULL)
      AND (evidence_expired_at IS NULL OR reference_state IS NOT NULL OR EXISTS(SELECT 1 FROM evlab.frames f WHERE (f.workspace_id,f.environment_id,f.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
       OR EXISTS(SELECT 1 FROM evlab.run_checks c WHERE (c.workspace_id,c.environment_id,c.run_id)=(runs.workspace_id,runs.environment_id,runs.id) AND (c.expected<>'null'::jsonb OR c.actual<>'null'::jsonb OR c.frame_sequence IS NOT NULL))
       OR EXISTS(SELECT 1 FROM evlab.authorization_fixture_operations o WHERE(o.workspace_id,o.environment_id,o.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
       OR EXISTS(SELECT 1 FROM evlab.capture_diagnostics d WHERE (d.workspace_id,d.environment_id,d.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
       OR EXISTS(SELECT 1 FROM evlab.protocol_observations o WHERE (o.workspace_id,o.environment_id,o.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
       ${OCPP201_PRIVATE_RETENTION_SQL}
       OR NOT EXISTS(SELECT 1 FROM evlab.retention_tombstones t WHERE (t.workspace_id,t.environment_id,t.run_id)=(runs.workspace_id,runs.environment_id,runs.id))))::integer AS "eligibleRuns",
    (SELECT count(*) FROM evlab.assistant_jobs WHERE workspace_id=$1 AND environment_id=$2 AND evidence_purged_at IS NULL
      AND NOT evlab.assistant_evidence_live(workspace_id,environment_id,id))::integer AS "eligibleDerived",
    (SELECT count(*) FROM evlab.audit WHERE workspace_id=$1 AND environment_id=$2
      AND captured_at<=now()-INTERVAL '90 days')::integer AS "eligibleAudit"`, args)).rows[0];
  const previous = (await client.query(`SELECT completed_at AS "completedAt",runs_expired AS "runsExpired",
    frames_removed AS "framesRemoved",audit_removed AS "auditRemoved" FROM evlab.retention_observations
    WHERE workspace_id=$1 AND environment_id=$2`, args)).rows[0] || null;
  return { policy: LOCAL_POLICY, automaticSweepEnabled: enabled, sweepIntervalSeconds: 60,
    batchRuns: 100, batchAudit: 5000, batchDerived:100,batchEvents:5000,eligible: counts, lastSweep: previous,
    retainedSummary: 'Run configuration, outcome and check titles/verdicts remain. Seven-day payloads, check values, capture diagnostics, protocol links and derived AI copies are purged in bounded atomic batches. Metadata tombstones prevent silent recovery of expired evidence.' };
}

export async function sweepRetention(client: Client, scope: Scope, requestId: string,
                                      automatic = false): Promise<any> {
  await client.query('BEGIN');
  try {
    // Match operational writers: workspace before environment/authority rows.
    // Taking FOR SHARE during reauthorization first would let concurrent
    // sweeps deadlock while both attempt to upgrade the environment lock.
    await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[scope.workspaceId]);
    await client.query('SELECT id FROM evlab.environments WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [scope.workspaceId, scope.environmentId]);
    if (!automatic) {
      const current = await verifyScope(client, scope.principal, scope.workspaceId, scope.environmentId, scope.acr, scope.authority);
      if (current.role !== 'Administrator') throw new ControlError(403, 'ACCESS_DENIED', 'Administrator access is required for a retention sweep.');
    }
    // Delete only this environment's evidence. Running work is never selected.
    const expired = (await client.query(`SELECT id,snapshot->>'profile' AS profile FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2
      AND state NOT IN ('Queued','Running') AND (finished_at<=now()-INTERVAL '7 days' OR evidence_expired_at IS NOT NULL)
      AND (evidence_expired_at IS NULL OR reference_state IS NOT NULL OR EXISTS(SELECT 1 FROM evlab.frames f WHERE (f.workspace_id,f.environment_id,f.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
       OR EXISTS(SELECT 1 FROM evlab.run_checks c WHERE (c.workspace_id,c.environment_id,c.run_id)=(runs.workspace_id,runs.environment_id,runs.id) AND (c.expected<>'null'::jsonb OR c.actual<>'null'::jsonb OR c.frame_sequence IS NOT NULL))
       OR EXISTS(SELECT 1 FROM evlab.authorization_fixture_operations o WHERE(o.workspace_id,o.environment_id,o.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
       OR EXISTS(SELECT 1 FROM evlab.capture_diagnostics d WHERE (d.workspace_id,d.environment_id,d.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
       OR EXISTS(SELECT 1 FROM evlab.protocol_observations o WHERE (o.workspace_id,o.environment_id,o.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
       ${OCPP201_PRIVATE_RETENTION_SQL}
       OR NOT EXISTS(SELECT 1 FROM evlab.retention_tombstones t WHERE (t.workspace_id,t.environment_id,t.run_id)=(runs.workspace_id,runs.environment_id,runs.id)))
      ORDER BY finished_at,id FOR UPDATE SKIP LOCKED LIMIT 100`,
      [scope.workspaceId, scope.environmentId])).rows;
    let framesRemoved = 0;
    for (const run of expired) {
      const args = [scope.workspaceId, scope.environmentId, run.id];
      if(run.profile==='local-ocpp201-device-controls@1'){await purgeDevicePrivate(client,[scope.workspaceId,scope.environmentId,run.id]);}
      else await client.query(`UPDATE evlab.run_checks SET expected='null'::jsonb,actual='null'::jsonb,frame_sequence=NULL
        WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3`, args);
      await client.query('DELETE FROM evlab.authorization_fixture_operations WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args);
      await purgePrivate201(client,[scope.workspaceId,scope.environmentId,run.id]);
      const removed = await client.query(`DELETE FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3`, args);
      framesRemoved += removed.rowCount || 0;
      await client.query('DELETE FROM evlab.capture_diagnostics WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args);
      await client.query('DELETE FROM evlab.protocol_observations WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args);
      await client.query(`UPDATE evlab.runs SET reference_state=NULL,evidence_expired_at=coalesce(evidence_expired_at,finished_at+INTERVAL '7 days')
        WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`, args);
      await client.query(`INSERT INTO evlab.retention_tombstones(workspace_id,environment_id,run_id,expired_at)
       SELECT workspace_id,environment_id,id,evidence_expired_at FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3
       ON CONFLICT(workspace_id,environment_id,run_id) DO NOTHING`,args);
    }
    await purgeConversationHistory(client,scope.workspaceId,scope.environmentId);
    const traceImportsPurged=await purgeExpiredTraceImports(client,{workspaceId:scope.workspaceId,environmentId:scope.environmentId});
    const derived=await client.query(`UPDATE evlab.assistant_jobs SET question='',authority='',answer=NULL,evidence='[]'::jsonb,presentation='{}'::jsonb,
     evidence_purged_at=clock_timestamp(),state=CASE WHEN state IN ('Queued','Running') THEN 'Failed' ELSE state END,
     reason='EVIDENCE_EXPIRED',finished_at=coalesce(finished_at,clock_timestamp()),lease_until=NULL
     WHERE (workspace_id,environment_id,id) IN (SELECT workspace_id,environment_id,id FROM evlab.assistant_jobs
      WHERE workspace_id=$1 AND environment_id=$2 AND evidence_purged_at IS NULL AND NOT evlab.assistant_evidence_live(workspace_id,environment_id,id)
      ORDER BY expires_at,id FOR UPDATE SKIP LOCKED LIMIT 100)`,[scope.workspaceId,scope.environmentId]);
    const reviews=await client.query(`UPDATE evlab.case_review_events SET reason=NULL,evidence_sequences=NULL WHERE id IN(
     SELECT v.id FROM evlab.case_review_events v JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(v.workspace_id,v.environment_id,v.run_id)
     WHERE v.workspace_id=$1 AND v.environment_id=$2 AND(v.reason IS NOT NULL OR v.evidence_sequences IS NOT NULL)
      AND(r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days') ORDER BY v.created_at,v.id LIMIT 5000)`,[scope.workspaceId,scope.environmentId]);
    const testCosts=await client.query(`DELETE FROM evlab.test_session_cost_payloads WHERE(workspace_id,environment_id,id) IN(
     SELECT e.workspace_id,e.environment_id,e.id FROM evlab.test_session_cost_estimates e JOIN evlab.test_session_cost_payloads p USING(workspace_id,environment_id,id)
     JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(e.workspace_id,e.environment_id,e.run_id)
     WHERE e.workspace_id=$1 AND e.environment_id=$2 AND(r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days')
     ORDER BY e.created_at,e.id LIMIT 100)`,[scope.workspaceId,scope.environmentId]);
    const events=await client.query(`DELETE FROM evlab.events WHERE id IN (SELECT id FROM evlab.events WHERE workspace_id=$1 AND environment_id=$2
      AND captured_at<=now()-INTERVAL '7 days' ORDER BY id LIMIT 5000)`,[scope.workspaceId,scope.environmentId]);
    await client.query(`DELETE FROM evlab.event_cursors WHERE id IN (SELECT id FROM evlab.event_cursors WHERE workspace_id=$1 AND environment_id=$2
      AND expires_at<=now() ORDER BY expires_at,id LIMIT 5000)`,[scope.workspaceId,scope.environmentId]);
    await client.query(`DELETE FROM evlab.trace_queries WHERE workspace_id=$1 AND environment_id=$2 AND expires_at<=clock_timestamp()`,[scope.workspaceId,scope.environmentId]);
    await client.query(`UPDATE evlab.webhook_events SET payload=NULL,body=NULL,payload_purged_at=clock_timestamp() WHERE id IN(SELECT id FROM evlab.webhook_events WHERE workspace_id=$1 AND environment_id=$2 AND created_at<=clock_timestamp()-INTERVAL '90 days' AND payload IS NOT NULL AND state NOT IN ('Pending','Sending') ORDER BY created_at,id LIMIT 500)`,[scope.workspaceId,scope.environmentId]);
    await client.query(`DELETE FROM evlab.webhook_attempts WHERE(event_id,ordinal) IN(SELECT a.event_id,a.ordinal FROM evlab.webhook_attempts a JOIN evlab.webhook_events e ON e.id=a.event_id WHERE e.workspace_id=$1 AND e.environment_id=$2 AND a.started_at<=clock_timestamp()-INTERVAL '90 days' ORDER BY a.started_at LIMIT 500)`,[scope.workspaceId,scope.environmentId]);
    const audit = await client.query(`DELETE FROM evlab.audit WHERE id IN
      (SELECT id FROM evlab.audit WHERE workspace_id=$1 AND environment_id=$2
       AND captured_at<=now()-INTERVAL '90 days' ORDER BY captured_at,id LIMIT 5000)`,
      [scope.workspaceId, scope.environmentId]);
    const result = (await client.query(`INSERT INTO evlab.retention_observations
      (workspace_id,environment_id,completed_at,runs_expired,frames_removed,audit_removed)
      VALUES ($1,$2,now(),$3,$4,$5) ON CONFLICT (workspace_id,environment_id) DO UPDATE SET
      completed_at=excluded.completed_at,runs_expired=excluded.runs_expired,
      frames_removed=excluded.frames_removed,audit_removed=excluded.audit_removed
      RETURNING completed_at AS "completedAt",runs_expired AS "runsExpired",
        frames_removed AS "framesRemoved",audit_removed AS "auditRemoved"`,
      [scope.workspaceId, scope.environmentId, expired.length, framesRemoved, audit.rowCount || 0])).rows[0];
    if (!automatic || expired.length || audit.rowCount) await client.query(`INSERT INTO evlab.audit
      (workspace_id,environment_id,principal,action,resource_id,request_id)
      VALUES ($1,$2,$3,'retention.swept',$4,$5)`, [scope.workspaceId, scope.environmentId,
      automatic ? 'local-retention-service' : scope.principal, scope.environmentId, requestId]);
    await client.query('COMMIT'); return {...result,traceImportsPurged,derivedRemoved:derived.rowCount || 0,eventsRemoved:events.rowCount || 0,caseReviewPayloadsPurged:reviews.rowCount || 0,...(testCosts.rowCount?{testCostPayloadsPurged:testCosts.rowCount}:{})};
  } catch (error) { await client.query('ROLLBACK'); throw error; }
}

export function startRetention(): void {
  let busy = false;
  const sweep = async () => {
    if (busy) return;
    busy = true;
    try {
      await withDatabase(client=>client.query('DELETE FROM evlab.developer_authorizations WHERE id IN (SELECT id FROM evlab.developer_authorizations WHERE expires_at<=clock_timestamp() ORDER BY expires_at LIMIT 100)'));
      const environments = await withDatabase(async client => (await client.query(
        'SELECT workspace_id,id FROM evlab.environments ORDER BY workspace_id,id')).rows);
      for (const row of environments) await withDatabase(client => sweepRetention(client,
        { workspaceId: row.workspace_id, environmentId: row.id, principal: 'admin', role: 'Administrator' }, randomUUID(), true));
    } catch { console.error('Local retention sweep unavailable; expiry checks remain enforced on reads.'); }
    finally { busy = false; }
  };
  setTimeout(sweep, 1000);
  setInterval(sweep, 60000);
}

export {observedHealth as healthSnapshot} from './health_observations';
