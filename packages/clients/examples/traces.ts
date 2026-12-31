import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type TraceScope = {workspaceId: string; environmentId: string};
export type TraceFilters = {runId?: string; stationId?: string; action?: string; direction?: '' | 'in' | 'out'; messageId?: string; epoch?: string; from?: string; to?: string; schemaValid?: boolean | '' | 'true' | 'false' | null; limit?: number};
export type TraceQuery = {runId: string; stationId: string; action: string; direction: '' | 'in' | 'out'; messageId: string; epoch: string; from: string; to: string; schemaValid: '' | 'true' | 'false'; limit: number};
export type TraceRead = {selectedScope: TraceScope; query: TraceQuery; page: JsonRecord; returnHref: string; references: {runId: string; sequence: string; frameHref: string; requestHref: string | null}[]};
const fields = ['runId', 'stationId', 'action', 'direction', 'messageId', 'epoch', 'from', 'to', 'schemaValid'];
type ObjectValue = Record<string, unknown>;
const object = (v: unknown): v is ObjectValue => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9-]{1,64}$/);
const cursor = (v: unknown): v is string => typeof v === 'string' && full(v, /^[a-f0-9-]{36}$/);
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
const sequence = (v: unknown): v is string => typeof v === 'string' && full(v, /^[1-9][0-9]{0,18}$/) && BigInt(v) <= 9223372036854775807n;
const time = (v: unknown): v is string => typeof v === 'string' && full(v, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
  && Number.isFinite(Date.parse(v)) && new Date(v.slice(0, 19) + 'Z').toISOString().slice(0, 19) === v.slice(0, 19);
const instant = (v: string): bigint => BigInt(Date.parse(v)) * 1000n + BigInt((/^\.([0-9]{1,6})/.exec(v.slice(19))?.[1] || '').padEnd(6, '0').slice(3));
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the original scoped trace filters and snapshot position.');
}
function scope(v: unknown): TraceScope {
  requireValue(object(v) && Object.keys(v).sort().join(',') === 'environmentId,workspaceId'
    && Object.values(v).every(id => typeof id === 'string' && full(id, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...v} as TraceScope;
}
function query(filters: unknown): TraceQuery {
  requireValue(object(filters) && Object.keys(filters).every(k => [...fields, 'limit'].includes(k)), 'VALIDATION_FAILED');
  const q: JsonRecord = Object.fromEntries(fields.map(k => [k, Object.hasOwn(filters, k) ? filters[k] : '']));
  if (q.schemaValid === null) q.schemaValid = '';
  if (typeof q.schemaValid === 'boolean') q.schemaValid = q.schemaValid ? 'true' : 'false';
  requireValue(Object.values(q).every(v => typeof v === 'string') && ['', 'in', 'out'].includes(q.direction)
    && ['', 'true', 'false'].includes(q.schemaValid) && (!q.runId || id(q.runId)) && (!q.stationId || id(q.stationId))
    && (!q.action || full(q.action, /^[A-Za-z][A-Za-z0-9]{0,63}$/)) && text(q.messageId, 36) && text(q.epoch, 36), 'VALIDATION_FAILED');
  for (const key of ['from', 'to']) requireValue(q[key] === '' || time(q[key]) && full(q[key], /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,3})?Z$/), 'VALIDATION_FAILED');
  requireValue(!q.from || !q.to || instant(q.from) <= instant(q.to), 'VALIDATION_FAILED');
  q.limit = Object.hasOwn(filters, 'limit') ? filters.limit : 50;
  requireValue(Number.isInteger(q.limit) && q.limit >= 1 && q.limit <= 200, 'VALIDATION_FAILED');
  return q as TraceQuery; // Original timestamp/alias spelling is part of the server query binding.
}
function checkedPage(value: unknown, q: Record<string, string | number>): JsonRecord {
  requireValue(object(value) && Object.keys(value).sort().join(',') === ['items', 'pageCursor', 'firstCursor', 'previousCursor', 'nextCursor', 'redacted', 'order', 'querySnapshot', 'retentionNote'].sort().join(',')
    && value.redacted === true && text(value.order, 1024) && text(value.retentionNote, 2000) && cursor(value.pageCursor) && cursor(value.firstCursor) && (value.previousCursor === null || cursor(value.previousCursor)) && (value.nextCursor === null || cursor(value.nextCursor)));
  const p: JsonRecord = value, s = p.querySnapshot, limit = q.limit as number;
  requireValue(object(s) && Object.keys(s).sort().join(',') === ['revision', 'createdAt', 'expiresAt', 'selectedCount', 'truncated', 'pageOffset', 'missingOnPage', 'gap'].sort().join(',')
    && s.revision === 'local-trace-query@1' && time(s.createdAt) && time(s.expiresAt) && instant(s.createdAt) < instant(s.expiresAt)
    && typeof s.selectedCount === 'number' && Number.isInteger(s.selectedCount) && s.selectedCount >= 0 && s.selectedCount <= 4096
    && typeof s.pageOffset === 'number' && Number.isInteger(s.pageOffset) && s.pageOffset >= 0 && s.pageOffset <= s.selectedCount
    && s.pageOffset % limit === 0 && typeof s.truncated === 'boolean' && (!s.truncated || s.selectedCount === 4096));
  const slots = Math.min(limit, s.selectedCount - s.pageOffset);
  requireValue(Array.isArray(p.items) && typeof s.missingOnPage === 'number' && Number.isInteger(s.missingOnPage) && s.missingOnPage >= 0 && s.missingOnPage <= slots
    && p.items.length + s.missingOnPage === slots && typeof s.gap === 'boolean' && s.gap === (s.missingOnPage > 0)
    && (p.previousCursor === null) === (s.pageOffset === 0) && (p.nextCursor === null) === (s.pageOffset + limit >= s.selectedCount)
    && (s.pageOffset !== 0 || p.pageCursor === p.firstCursor));
  let previous: bigint | null = null;
  for (const r of p.items) {
    requireValue(object(r) && sequence(r.sequence) && id(r.runId) && id(r.stationId) && text(r.epoch, 36) && ['in', 'out'].includes(String(r.direction))
      && text(r.action, 64) && Array.isArray(r.wire) && typeof r.schemaValid === 'boolean' && time(r.capturedAt)
      && r.schemaVerdictSource === 'original-wire' && text(r.redactionRevision, 128) && text(r.displayRedactionRevision, 128)
      && (r.messageId === null || text(r.messageId, 128)) && (r.sourceTimestamp === null || typeof r.sourceTimestamp === 'string'));
    requireValue(previous === null || BigInt(r.sequence) < previous); previous = BigInt(r.sequence);
    requireValue(['runId', 'stationId', 'direction', 'epoch'].every(k => !q[k] || r[k] === q[k]) && (!q.action || r.action === q.action || r.action === 'Unsupported')
      && (!q.messageId || r.messageId === q.messageId) && (!q.schemaValid || r.schemaValid === (q.schemaValid === 'true'))
      && (!q.from || instant(r.capturedAt) >= instant(q.from as string)) && (!q.to || instant(r.capturedAt) <= instant(q.to as string)));
    requireValue(['Observed', 'LegacyUnavailable'].includes(String(r.provenanceState)) && Object.hasOwn(r, 'captureOrdinal') && Object.hasOwn(r, 'validationReference'));
    requireValue(r.provenanceState === 'Observed' ? sequence(r.captureOrdinal) && object(r.validationReference) : r.captureOrdinal === null || r.validationReference === null);
    requireValue(['Request', 'Unique original request', 'Ambiguous request', 'Unverified correlation', 'No retained request'].includes(String(r.correlationState)) && Object.hasOwn(r, 'requestSequence') && Object.hasOwn(r, 'latencyMs'));
    if (r.correlationState === 'Unique original request') {
      requireValue(sequence(r.requestSequence) && BigInt(r.requestSequence) < BigInt(r.sequence) && r.provenanceState === 'Observed');
      requireValue(r.latencyMs === null || typeof r.latencyMs === 'number' && Number.isFinite(r.latencyMs) && r.latencyMs >= 0
        || typeof r.latencyMs === 'string' && r.latencyMs.length <= 128 && full(r.latencyMs, /^(0|[1-9][0-9]*)(\.[0-9]+)?$/));
    } else requireValue(r.requestSequence === null && r.latencyMs === null);
  }
  return p;
}
function result(selected: TraceScope, q: TraceQuery, page: JsonRecord): TraceRead {
  const base = '/w/' + encodeURIComponent(selected.workspaceId) + '/e/' + encodeURIComponent(selected.environmentId);
  const back = new URLSearchParams(Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v)])));
  back.set('cursor', page.pageCursor); back.set('mode', 'paused');
  const context = '?' + back.toString();
  return {selectedScope: selected, query: q, page, returnHref: base + '/traces' + context, references: page.items.map((r: JsonRecord) => {
    const prefix = base + '/runs/' + encodeURIComponent(r.runId) + '?trace=' + encodeURIComponent(context) + '#frame-';
    return {runId: r.runId, sequence: r.sequence, frameHref: prefix + r.sequence, requestHref: r.requestSequence === null ? null : prefix + r.requestSequence};
  })};
}
export async function searchTraces(lab: Client, selectedScope: TraceScope, filters: TraceFilters = {}, signal?: AbortSignal): Promise<TraceRead> {
  const selected = scope(selectedScope), q = query(filters);
  const page = checkedPage(await lab.call('traces.list', {query: q, signal}), q);
  requireValue(page.querySnapshot.pageOffset === 0);
  return result(selected, q, page);
}
export async function navigateTraces(lab: Client, search: TraceRead, direction: 'first' | 'previous' | 'next' | 'current', signal?: AbortSignal): Promise<TraceRead | null> {
  requireValue(object(search) && ['first', 'previous', 'next', 'current'].includes(direction), 'VALIDATION_FAILED');
  const original = JSON.parse(JSON.stringify(search)), selected = scope(original.selectedScope), q = query(original.query), prior = checkedPage(original.page, q);
  const cursor = prior[({first: 'firstCursor', previous: 'previousCursor', next: 'nextCursor', current: 'pageCursor'} as const)[direction]];
  if (cursor === null) return null;
  const offset = prior.querySnapshot.pageOffset, limit = q.limit as number;
  const expected = {first: 0, previous: Math.max(0, offset - limit), next: offset + limit, current: offset}[direction];
  const page = checkedPage(await lab.call('traces.list', {query: {...q, cursor}, signal}), q);
  requireValue(page.pageCursor === cursor && page.firstCursor === prior.firstCursor && page.querySnapshot.pageOffset === expected
    && ['createdAt', 'expiresAt', 'selectedCount', 'truncated'].every(k => page.querySnapshot[k] === prior.querySnapshot[k]));
  return result(selected, q, page); // One selected position read, never reset/widen/retry.
}
