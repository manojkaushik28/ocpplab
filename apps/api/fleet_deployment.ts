import {createHash, randomUUID} from 'node:crypto';
import type {Client} from 'pg';
import {deploymentItems, deploymentPlan} from '../../packages/contracts/fleet_deployment';
import {ControlError, mayWrite} from '../../packages/contracts/local';
import {checkAuthority} from './auth';
import {audit, idempotent, write} from './run_store';
import {savedModel} from './model_policy';
import {savedTarget} from './targets';
import {verifyScope, withDatabase, type Scope} from './store';

/** The preview is advisory. Admission must recompute it under the workspace lock. */
export async function previewDeployment(client: Client, scope: Scope, input: unknown) {
  const plan = deploymentPlan(input);
  const current = await verifyScope(client, scope.principal, scope.workspaceId, scope.environmentId,
    scope.acr, scope.authority);
  if (!mayWrite(current.role)) throw new ControlError(403, 'ACCESS_DENIED', 'Operator access is required.');
  if (current.authority?.startsWith('credential:')) {
    throw new ControlError(403, 'ACCESS_DENIED', 'Use a human account for fleet deployment.');
  }
  await checkAuthority(current.authority || '', current.principal, current.role === 'Administrator', current);
  return inspectDeployment(client, current, plan);
}

async function inspectDeployment(client: Client, current: Scope, plan: ReturnType<typeof deploymentPlan>) {
  const items = deploymentItems(plan);
  const keys = [current.workspaceId, current.environmentId];
  const model = await savedModel(client, current, plan.modelRevisionId);
  const target = await savedTarget(client, current, plan.targetRevisionId);
  const site = (await client.query(
    'SELECT revision FROM evlab.sites WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND archived_at IS NULL',
    [...keys, plan.siteId]
  )).rows[0];
  if (!site || site.revision !== plan.siteRevision) {
    throw new ControlError(409, 'STATE_CONFLICT', 'Reload the active site and review the deployment again.');
  }
  const identities = items.map(item => item.identity);
  const matches = await client.query(
    `SELECT identity FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND identity=ANY($3::text[])
     UNION SELECT identity FROM evlab.fleet_deployment_items WHERE workspace_id=$1 AND environment_id=$2
       AND identity=ANY($3::text[]) AND state='Queued'`,
    [...keys, identities]
  );
  const existing = new Set(matches.rows.map(row => row.identity));
  const occupied = (await client.query(
    'SELECT count(*)::int AS count FROM evlab.run_reservations WHERE workspace_id=$1 AND online_reserved_at IS NOT NULL AND online_released_at IS NULL',
    [current.workspaceId]
  )).rows[0].count;
  const fingerprint = createHash('sha256').update(JSON.stringify([
    ...keys, current.principal, plan, model.fingerprint, target.fingerprint
  ])).digest('hex');
  return {
    plan, fingerprint,
    items: items.map(item => ({...item, available: !existing.has(item.identity)})),
    ready: existing.size === 0,
    onlineSlotsAvailable: Math.max(0, 10 - occupied),
    createsConnections: false
  };
}

export async function admitDeployment(client: Client, scope: Scope, input: unknown,
  fingerprint: string, key: string, requestId: string) {
  const plan = deploymentPlan(input);
  return write(client, scope, async current => {
    if (current.authority?.startsWith('credential:')) {
      throw new ControlError(403, 'ACCESS_DENIED', 'Use a human account for fleet deployment.');
    }
    await checkAuthority(current.authority || '', current.principal, current.role === 'Administrator', current);
    return idempotent(client, current, 'fleetDeployments.create', key, JSON.stringify({plan, fingerprint}), async () => {
      const preview = await previewDeployment(client, current, plan);
      if (!preview.ready || preview.fingerprint !== fingerprint) {
        throw new ControlError(409, 'STATE_CONFLICT', 'Review current station identities and revisions before submitting.');
      }
      const id = randomUUID();
      const keys = [current.workspaceId, current.environmentId, id];
      await client.query(
        `INSERT INTO evlab.fleet_deployments
         (workspace_id,environment_id,id,created_by,authority,acr,membership_revision,plan,fingerprint,state)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,'Queued')`,
        [...keys, current.principal, current.authority || '', current.acr, current.membershipRevision,
          JSON.stringify(plan), fingerprint]
      );
      for (const item of preview.items) {
        await client.query(
          `INSERT INTO evlab.fleet_deployment_items
           (workspace_id,environment_id,deployment_id,ordinal,identity,state)
           VALUES ($1,$2,$3,$4,$5,'Queued')`,
          [...keys, item.ordinal, item.identity]
        );
      }
      await audit(client, current, 'fleet.deployment.created', id, requestId);
      return {id, state: 'Queued', revision: 1, count: plan.count};
    });
  });
}

export async function deploymentDetail(client: Client, scope: Scope, id: string) {
  const current = await verifyScope(client, scope.principal, scope.workspaceId, scope.environmentId,
    scope.acr, scope.authority);
  if (current.authority?.startsWith('credential:')) {
    throw new ControlError(403, 'ACCESS_DENIED', 'Use a human account for fleet deployment.');
  }
  await checkAuthority(current.authority || '', current.principal, current.role === 'Administrator', current);
  const result = await client.query(
    `SELECT d.id, d.state, d.revision, d.plan, d.created_at AS "createdAt",
            d.updated_at AS "updatedAt", i.ordinal, i.identity, i.state AS "itemState",
            i.station_id AS "stationId", i.error_code AS "errorCode"
       FROM evlab.fleet_deployments d JOIN evlab.fleet_deployment_items i
         ON (i.workspace_id,i.environment_id,i.deployment_id)=(d.workspace_id,d.environment_id,d.id)
      WHERE d.workspace_id=$1 AND d.environment_id=$2 AND d.id=$3
      ORDER BY i.ordinal`, [current.workspaceId, current.environmentId, id]);
  const first = result.rows[0];
  if (!first) throw new ControlError(404, 'NOT_FOUND', 'Deployment not found.');
  const {state, revision, plan, createdAt, updatedAt} = first;
  return {id, state, revision, plan, createdAt, updatedAt, items: result.rows.map(row => ({
    ordinal: row.ordinal, identity: row.identity, state: row.itemState,
    stationId: row.stationId, errorCode: row.errorCode
  }))};
}

export async function changeDeployment(client: Client, scope: Scope, id: string, revision: number,
  action: 'pause' | 'resume' | 'stop' | 'retry', requestId: string) {
  return write(client, scope, async current => {
    if (current.authority?.startsWith('credential:')) {
      throw new ControlError(403, 'ACCESS_DENIED', 'Use a human account for fleet deployment.');
    }
    await checkAuthority(current.authority || '', current.principal, current.role === 'Administrator', current);
    const keys = [current.workspaceId, current.environmentId, id];
    const job = (await client.query(
      `SELECT state, revision, created_by, membership_revision, authority, plan, fingerprint
       FROM evlab.fleet_deployments WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR UPDATE`, keys
    )).rows[0];
    const canStop = action === 'stop' && current.role === 'Administrator';
    if (!job || (!canStop && job.created_by !== current.principal)) {
      throw new ControlError(404, 'NOT_FOUND', 'Deployment not found.');
    }
    if (job.revision !== revision || (action !== 'stop' && job.membership_revision !== current.membershipRevision)) {
      throw new ControlError(409, 'STATE_CONFLICT', 'Reload the deployment before changing it.');
    }
    const pending = ['Queued', 'Running'].includes(job.state);
    const valid = action === 'pause' ? pending : action === 'resume' ? job.state === 'Paused'
      : action === 'stop' ? pending || job.state === 'Paused' : action === 'retry' && job.state === 'Partial';
    if (!valid) throw new ControlError(409, 'STATE_CONFLICT', 'This action is unavailable for the current job.');
    if (action === 'stop') {
      await client.query(
        `UPDATE evlab.fleet_deployment_items SET state='Stopped'
         WHERE workspace_id=$1 AND environment_id=$2 AND deployment_id=$3 AND state='Queued'`, keys);
    }
    if (action === 'resume' || action === 'retry') {
      if (job.authority !== current.authority && job.authority) {
        throw new ControlError(409, 'STATE_CONFLICT', 'The original session has changed. Stop this job and review the remaining stations.');
      }
    }
    if (action === 'retry') {
      const preview = await previewDeployment(client, current, job.plan);
      if (preview.fingerprint !== job.fingerprint) {
        throw new ControlError(409, 'STATE_CONFLICT', 'The original deployment revisions have changed.');
      }
      const failed = (await client.query(
        `SELECT identity FROM evlab.fleet_deployment_items
         WHERE workspace_id=$1 AND environment_id=$2 AND deployment_id=$3 AND state='Failed'`, keys)).rows;
      const available = new Set(preview.items.filter(item => item.available).map(item => item.identity));
      if (!failed.length || failed.some(item => !available.has(item.identity))) {
        throw new ControlError(409, 'STATE_CONFLICT', 'A failed station identity is no longer available.');
      }
      await client.query(
        `UPDATE evlab.fleet_deployment_items SET state='Queued', error_code=NULL
         WHERE workspace_id=$1 AND environment_id=$2 AND deployment_id=$3 AND state='Failed'`, keys);
    }
    const state = action === 'pause' ? 'Paused' : action === 'stop' ? 'Stopped' : 'Queued';
    await client.query(
      `UPDATE evlab.fleet_deployments SET state=$4, revision=revision+1, updated_at=clock_timestamp()
       WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`, [...keys, state]);
    await audit(client, current, 'fleet.deployment.' + action, id, requestId);
    return {id, state, revision: revision + 1};
  });
}

/** One lock-protected item per transaction. There are no external effects to replay. */
export async function advanceDeployment(client: Client, workspaceId: string, environmentId: string, id: string) {
  const keys = [workspaceId, environmentId, id];
  await client.query('BEGIN');
  try {
    await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE', [workspaceId]);
    const job = (await client.query(
      `SELECT * FROM evlab.fleet_deployments
       WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND state IN ('Queued','Running')
       FOR UPDATE`, keys)).rows[0];
    if (!job) {
      await client.query('COMMIT');
      return false;
    }
    const item = (await client.query(
      `SELECT ordinal, identity FROM evlab.fleet_deployment_items
       WHERE workspace_id=$1 AND environment_id=$2 AND deployment_id=$3 AND state='Queued'
       ORDER BY ordinal LIMIT 1 FOR UPDATE`, keys)).rows[0];
    if (!item) throw new Error('Deployment has no queued item.');
    const plan = deploymentPlan(job.plan);
    const expected = deploymentItems(plan)[item.ordinal - 1];
    if (!expected || expected.identity !== item.identity) throw new Error('Deployment identity mismatch.');
    let current: Scope;
    try {
      current = await verifyScope(client, job.created_by, workspaceId, environmentId, job.acr, job.authority);
      if (!mayWrite(current.role) || current.membershipRevision !== job.membership_revision ||
          current.authority?.startsWith('credential:')) {
        throw new ControlError(403, 'ACCESS_DENIED', 'Original deployment access changed.');
      }
      await checkAuthority(job.authority, job.created_by, current.role === 'Administrator', current);
      const preview = await inspectDeployment(client, current, plan);
      if (preview.fingerprint !== job.fingerprint) {
        throw new ControlError(409, 'STATE_CONFLICT', 'The original deployment revisions changed.');
      }
    } catch (error) {
      if (!(error instanceof ControlError) || ![403, 404, 409].includes(error.status)) throw error;
      await client.query(
        `UPDATE evlab.fleet_deployment_items SET state='Failed',error_code=$4
         WHERE workspace_id=$1 AND environment_id=$2 AND deployment_id=$3 AND state='Queued'`,
        [...keys, error.code]);
      await client.query(
        `UPDATE evlab.fleet_deployments SET state='Partial', revision=revision+1, updated_at=clock_timestamp()
         WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`, keys);
      await client.query('COMMIT');
      return true;
    }
    const stationId = randomUUID();
    // The station foreign key is deferred. A failure rolls back both the receipt
    // and the identity reservation, leaving the same item ready for recovery.
    await client.query(
      `UPDATE evlab.fleet_deployment_items SET state='Created', station_id=$5
       WHERE workspace_id=$1 AND environment_id=$2 AND deployment_id=$3 AND ordinal=$4`,
      [...keys, item.ordinal, stationId]);
    await client.query(
      `INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id,site_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [workspaceId, environmentId, stationId, expected.identity, plan.modelRevisionId, plan.targetRevisionId, plan.siteId]);
    await audit(client, current, 'station.created', stationId, randomUUID());
    const remaining = (await client.query(
      `SELECT count(*)::int AS count FROM evlab.fleet_deployment_items
       WHERE workspace_id=$1 AND environment_id=$2 AND deployment_id=$3 AND state='Queued'`, keys)).rows[0].count;
    await client.query(
      `UPDATE evlab.fleet_deployments SET state=$4, revision=revision+1, updated_at=clock_timestamp()
       WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,
      [...keys, remaining ? 'Running' : 'Complete']);
    await checkAuthority(job.authority, job.created_by, current.role === 'Administrator', current);
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}


/** A crash before commit leaves the queued item available to the next worker. */
export function startDeploymentWorker() {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await withDatabase(async client => {
        const next = (await client.query(
          `SELECT workspace_id, environment_id, id FROM evlab.fleet_deployments
           WHERE state IN ('Queued','Running') ORDER BY updated_at,id LIMIT 1`)).rows[0];
        if (next) await advanceDeployment(client, next.workspace_id, next.environment_id, next.id);
      });
    } catch {
      console.error('Fleet deployment paused for this worker cycle. Check database availability.');
    } finally {
      running = false;
    }
  };
  setInterval(() => { void tick(); }, 1000);
}
