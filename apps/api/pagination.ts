import {legacyRunSql,legacySuiteSql} from './protocol_scope';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { ControlError } from '../../packages/contracts/local';
import type { Scope } from './store';
import { RUN_FIELDS } from './run_store';

type Cursor = { scope: string; kind: string; time: string; id: string; expiresAt: number };
const cursors = new Map<string, Cursor>();

export async function collectionPage(client: Client, scope: Scope, url: URL, kind: 'runs' | 'suites'): Promise<any> {
  for (const key of url.searchParams.keys()) if (!['limit', 'cursor'].includes(key)) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'Unsupported collection filter.');
  }
  const text = url.searchParams.get('limit') || '50';
  const limit = Number(text);
  if (!/^\d{1,3}$/.test(text) || limit < 1 || limit > 200) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'Limit must be between 1 and 200.');
  }
  const scopeKey = JSON.stringify([scope.principal, scope.workspaceId, scope.environmentId]);
  const token = url.searchParams.get('cursor');
  const cursor = token ? cursors.get(token) : undefined;
  if (token && (!cursor || cursor.scope !== scopeKey || cursor.kind !== kind || cursor.expiresAt < Date.now())) {
    throw new ControlError(400, 'VALIDATION_FAILED', 'Cursor expired or belongs to a different query.');
  }
  // Identifiers and comparison direction are selected only from these source constants.
  const fields = kind === 'runs' ? RUN_FIELDS : 'revision_id AS "revisionId",name,definition,created_at AS "createdAt"';
  const id = kind === 'runs' ? 'id' : 'revision_id';
  const direction = kind === 'runs' ? 'DESC' : 'ASC';
  const operator = kind === 'runs' ? '<' : '>';
  const rows = (await client.query(`SELECT ${fields},created_at::text AS "_cursorTime" FROM evlab.${kind}
    WHERE workspace_id=$1 AND environment_id=$2 AND ${kind==='runs'?legacyRunSql('runs'):legacySuiteSql('suites')}
      AND ($3::timestamptz IS NULL OR (created_at,${id})${operator}($3::timestamptz,$4::text))
    ORDER BY created_at ${direction},${id} ${direction} LIMIT $5`,
    [scope.workspaceId, scope.environmentId, cursor?.time || null, cursor?.id || '', limit + 1])).rows;
  const items = rows.slice(0, limit);
  let nextCursor: string | null = null;
  if (rows.length > limit) {
    const last = items[items.length - 1];
    if (cursors.size >= 1000) for (const old of cursors.keys()) { cursors.delete(old); break; }
    nextCursor = randomUUID();
    cursors.set(nextCursor, { scope: scopeKey, kind, time: last._cursorTime,
      id: kind === 'runs' ? last.id : last.revisionId, expiresAt: Date.now() + 3600000 });
  }
  for (const item of items) delete item._cursorTime;
  return { items, nextCursor };
}
