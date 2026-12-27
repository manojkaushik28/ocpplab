import {legacyModelSql,legacyStationSql} from './protocol_scope';
import { savedTarget } from './targets';
import {savedModel} from './model_policy';
import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { ControlError, mayWrite, stationCanonicalBody, type Identity, type Role,
         type StationInput } from '../../packages/contracts/local';

export type Scope = { workspaceId: string; environmentId: string; principal: Identity; role: Role; acr?: string; authority?: string; membershipRevision?: number };

export function database(): Client {
  const client = new Client({ host: '127.0.0.1', port: Number(process.env.LAB_DB_PORT || '55439'),
    user: process.env.LAB_DB_USER || 'lab', database: process.env.LAB_DB_NAME || 'ev_charging_lab',
    application_name: 'evlab-native-api', connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  // pg marks a lost client unqueryable and rejects its active/next query. Idle
  // connection errors also need a listener so one failed connection cannot
  // terminate the native process. Request owners expose only sanitized errors.
  client.on('error', () => {});
  return client;
}

export async function withDatabase<T>(action: (client: Client) => Promise<T>): Promise<T> {
  const client = database();
  try { await client.connect(); return await action(client); }
  finally { await client.end(); }
}

export async function verifyScope(client: Client, principal: Identity, workspaceId: string,
                                  environmentId: string, acr?: string, authority?: string): Promise<Scope> {
  const result = await client.query(
    `SELECT m.role,m.revision FROM evlab.environments e JOIN evlab.members m ON m.workspace_id=e.workspace_id
     JOIN evlab.projects p ON p.workspace_id=e.workspace_id AND p.id=e.project_id
     WHERE e.workspace_id=$1 AND e.id=$2 AND m.identity=$3 AND m.active=true
     AND e.archived_at IS NULL AND p.archived_at IS NULL FOR SHARE OF m,e,p`,
    [workspaceId, environmentId, principal]);
  if (!result.rows.length) throw new ControlError(404, 'NOT_FOUND', 'Resource not found.');
  let role=result.rows[0].role as Role;
  if (authority?.startsWith('credential:')) {
    const parts=authority.split(':');
    const grant=(await client.query(`SELECT role_ceiling FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5 AND revoked_at IS NULL AND expires_at>now()`,[parts[1],Number(parts[2]),principal,workspaceId,environmentId])).rows[0];
    if (!grant) throw new ControlError(403,'ACCESS_DENIED','Developer grant is unavailable.');
    role=role==='Viewer' || grant.role_ceiling==='Viewer'?'Viewer':'Operator';
  }
  if (role === 'Administrator' && process.env.LAB_AUTH_MODE !== 'development' && acr !== '2') {
    throw new ControlError(403, 'MFA_REQUIRED', 'Administrator access requires two-factor authentication.');
  }
  return { workspaceId, environmentId, principal, role, acr, authority, membershipRevision: result.rows[0].revision };
}

export const STATION_FIELDS = `id, identity, site_id AS "siteId",tags,archived_at AS "archivedAt",revision, model_revision_id AS "modelRevisionId",
 target_revision_id AS "targetRevisionId", source, evlab.station_current_connection(stations) AS "connectionState",connection_state AS "recordedConnectionState",
 connection_run_id AS "connectionRunId",connection_epoch AS "connectionEpoch",registration_status AS "registrationStatus",last_boot_at AS "lastBootAt",last_heartbeat_at AS "lastHeartbeatAt",heartbeat_interval_seconds AS "heartbeatIntervalSeconds",connection_fresh_until AS "connectionFreshUntil",
 observed_at AS "observedAt",
 to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;

export async function listStations(client: Client, scope: Scope, limit: number,
                                   afterCreatedAt: string | null, afterId: string,
                                   identity: string): Promise<Record<string, string>[]> {
  return (await client.query(`SELECT ${STATION_FIELDS},created_at::text AS "_cursorTime" FROM evlab.stations
    WHERE workspace_id=$1 AND environment_id=$2 AND archived_at IS NULL AND ${legacyStationSql('stations')}
      AND ($3::timestamptz IS NULL OR (created_at,id)>($3::timestamptz,$4::text))
      AND ($5::text='' OR identity=$5)
    ORDER BY created_at,id LIMIT $6`,
    [scope.workspaceId, scope.environmentId, afterCreatedAt, afterId, identity, limit + 1])).rows;
}

export async function getStation(client: Client, scope: Scope, id: string): Promise<unknown> {
  const result = await client.query(`SELECT ${STATION_FIELDS} FROM evlab.stations
    WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${legacyStationSql('stations')}`,
    [scope.workspaceId, scope.environmentId, id]);
  if (!result.rows.length) throw new ControlError(404, 'NOT_FOUND', 'Resource not found.');
  return result.rows[0];
}

export async function createStation(client: Client, scope: Scope, input: StationInput,
                                     key: string, requestId: string): Promise<unknown> {
  if (!mayWrite(scope.role)) throw new ControlError(403, 'ACCESS_DENIED', 'Operator access is required.');
  await client.query('BEGIN');
  try {
    // Recheck membership in this transaction; role removal cannot be bypassed by a cached UI role.
    const current = await verifyScope(client, scope.principal, scope.workspaceId, scope.environmentId, scope.acr, scope.authority);
    if (!mayWrite(current.role)) throw new ControlError(403, 'ACCESS_DENIED', 'Operator access is required.');
    // Only namespace is checked before replay; an archived or superseded
    // original legacy source must not turn a committed receipt into a new write.
    const namespace=(await client.query(`SELECT 1 FROM evlab.models m JOIN evlab.targets t ON(t.workspace_id,t.environment_id)=(m.workspace_id,m.environment_id) WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.revision_id=$3 AND t.revision_id=$4 AND ${legacyModelSql('m')} AND coalesce(t.definition->>'protocol','ocpp1.6')='ocpp1.6'`,[scope.workspaceId,scope.environmentId,input.modelRevisionId,input.targetRevisionId])).rows.length;
    if(!namespace)throw new ControlError(404,'NOT_FOUND','Model or target revision not found.');
    const args = [scope.workspaceId, scope.environmentId, scope.principal, 'stations.create', key];
    const body = stationCanonicalBody(input);
    await client.query(`INSERT INTO evlab.idempotency
      (workspace_id,environment_id,principal,operation,key,body) VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT DO NOTHING`, [...args, body]);
    const previous = (await client.query(`SELECT body,result,created_at < now()-INTERVAL '24 hours' AS expired FROM evlab.idempotency
      WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 AND operation=$4 AND key=$5
      FOR UPDATE`, args)).rows[0];
    if (previous.expired) throw new ControlError(409, 'STATE_CONFLICT', 'This key expired. Review the existing resource before choosing a new key.');
    if (previous.body !== body) throw new ControlError(409, 'IDEMPOTENCY_CONFLICT', 'Key already used with different input.');
    if (previous.result) { await client.query('COMMIT'); return previous.result; }
    let model=false;
    try{await savedModel(client,current,input.modelRevisionId);model=true;}catch(error){if(!(error instanceof ControlError) || ![403,404].includes(error.status))throw error;}
    let target=false;
    try{await savedTarget(client,current,input.targetRevisionId);target=true;}catch(error){if(!(error instanceof ControlError) || ![403,404].includes(error.status))throw error;}
    if (!model || !target) {
      throw new ControlError(400, 'VALIDATION_FAILED', 'Select an available internal target and model revision.');
    }
    const id = randomUUID();
    const resource = (await client.query(`INSERT INTO evlab.stations
      (workspace_id,environment_id,id,identity,model_revision_id,target_revision_id)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${STATION_FIELDS}`,
      [scope.workspaceId, scope.environmentId, id, input.identity, input.modelRevisionId, input.targetRevisionId])).rows[0];
    await client.query(`UPDATE evlab.idempotency SET result=$6::jsonb WHERE
      workspace_id=$1 AND environment_id=$2 AND principal=$3 AND operation=$4 AND key=$5`,
      [...args, JSON.stringify(resource)]);
    await client.query(`INSERT INTO evlab.audit
      (workspace_id,environment_id,principal,action,resource_id,request_id) VALUES ($1,$2,$3,$4,$5,$6)`,
      [scope.workspaceId, scope.environmentId, scope.principal, 'station.created', id, requestId]);
    await client.query('COMMIT');
    return resource;
  } catch (error) {
    await client.query('ROLLBACK');
    if ((error as { code?: string }).code === '23505') {
      throw new ControlError(409, 'STATE_CONFLICT', 'A station with this identity already exists.');
    }
    throw error;
  }
}
