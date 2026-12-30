import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type SuiteScope = {workspaceId: string; environmentId: string};
export type SuiteRead = {selectedScope: SuiteScope; limit: number; page: {items: JsonRecord[]; nextCursor: string | null}};
const kinds = ['connect', 'reconnect', 'plug', 'unplug', 'heartbeat', 'authorize', 'local-start', 'meter', 'local-stop', 'assert-energy', 'wait', 'assert', 'test-cache-reset'];
const object = (v: unknown): v is JsonRecord => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
const cursor = (v: unknown): v is string => typeof v === 'string' && full(v, /^[a-f0-9-]{36}$/);
function requireValue(value: unknown, code = 'INVALID_RESPONSE'): asserts value {
  if (!value) throw new LabError(code, 'Use the original scoped suite page and exact immutable revision; explicitly restart after a rejected cursor.');
}
function scope(value: unknown): SuiteScope {
  requireValue(object(value) && Object.keys(value).sort().join(',') === 'environmentId,workspaceId'
    && Object.values(value).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...value} as SuiteScope;
}
function instant(value: unknown): bigint | null {
  if (typeof value !== 'string' || !full(value, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
    || !Number.isFinite(Date.parse(value)) || new Date(value.slice(0, 19) + 'Z').toISOString().slice(0, 19) !== value.slice(0, 19)) return null;
  return BigInt(Date.parse(value)) * 1000n + BigInt((/^\.([0-9]{1,6})/.exec(value.slice(19))?.[1] || '').padEnd(6, '0').slice(3));
}
function suite(value: unknown): JsonRecord {
  requireValue(object(value) && id(value.revisionId) && typeof value.name === 'string' && value.name.length >= 1 && value.name.length <= 100
    && !!value.name.trim() && instant(value.createdAt) !== null);
  const d = value.definition;
  requireValue(object(d) && d.name === value.name && Array.isArray(d.steps) && d.steps.length >= 1 && d.steps.length <= 32
    && d.steps.every((step: unknown) => object(step) && kinds.includes(step.kind))
    && (!Object.hasOwn(d, 'formatRevision') || ['local-suite@2', 'local-suite@3', 'local-suite@4'].includes(d.formatRevision)));
  // Only bounded envelope guards; preserve the original unresolved authored body.
  requireValue((!Object.hasOwn(d, 'parameters') || object(d.parameters) && Object.keys(d.parameters).length <= 8)
    && (!Object.hasOwn(d, 'cases') || Array.isArray(d.cases) && d.cases.length <= 16)
    && (!Object.hasOwn(d, 'tags') || Array.isArray(d.tags) && d.tags.length <= 8));
  return value;
}
function checked(value: unknown, selected: SuiteScope, limit: number, requested: string | null = null, previous?: SuiteRead): SuiteRead {
  requireValue(object(value) && Object.keys(value).sort().join(',') === 'items,nextCursor' && Array.isArray(value.items) && value.items.length <= limit
    && (value.nextCursor === null || cursor(value.nextCursor) && value.items.length === limit && value.nextCursor !== requested));
  let prior: JsonRecord | undefined = previous?.page.items.at(-1);
  const seen = new Set<string>(), previousIds = new Set(previous?.page.items.map(row => row.revisionId) || []);
  for (const row of value.items) {
    suite(row);
    requireValue(!seen.has(row.revisionId) && !previousIds.has(row.revisionId)
      && (!prior || instant(row.createdAt)! >= instant(prior.createdAt)!));
    seen.add(row.revisionId); prior = row;
  }
  return {selectedScope: selected, limit, page: value as SuiteRead['page']};
}
function capturedRead(value: SuiteRead): SuiteRead {
  // The SDK's page data is JSON; copying it prevents a token callback changing the selected body/key.
  requireValue(object(value) && Object.keys(value).sort().join(',') === 'limit,page,selectedScope', 'VALIDATION_FAILED');
  const captured = structuredClone(value), selected = scope(captured.selectedScope), limit = captured.limit;
  requireValue(Number.isInteger(limit) && limit >= 1 && limit <= 200, 'VALIDATION_FAILED');
  return checked(captured.page, selected, limit);
}
export async function readSuitePage(lab: Client, selectedScope: SuiteScope, options: {limit?: number; signal?: AbortSignal} = {}): Promise<SuiteRead> {
  const selected = scope(selectedScope), limit = options.limit ?? 50;
  requireValue(Number.isInteger(limit) && limit >= 1 && limit <= 200, 'VALIDATION_FAILED');
  return checked(await lab.call('suites.list', {query: {limit}, signal: options.signal}), selected, limit);
}
export async function nextSuitePage(lab: Client, previous: SuiteRead, signal?: AbortSignal): Promise<SuiteRead | null> {
  const captured = capturedRead(previous), token = captured.page.nextCursor;
  if (token === null) return null;
  return checked(await lab.call('suites.list', {query: {limit: captured.limit, cursor: token}, signal}), captured.selectedScope, captured.limit, token, captured);
}
const canonical = (v: any): string => JSON.stringify(v === null || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(x => JSON.parse(canonical(x))) : Object.fromEntries(Object.keys(v).sort().map(k => [k, JSON.parse(canonical(v[k]))])));
export async function inspectSuiteRevision(lab: Client, page: SuiteRead, originalRevisionId: string, signal?: AbortSignal): Promise<{selectedScope: SuiteScope; suite: JsonRecord}> {
  const captured = capturedRead(page);
  requireValue(id(originalRevisionId), 'VALIDATION_FAILED');
  const original = captured.page.items.find(row => row.revisionId === originalRevisionId);
  requireValue(original, 'VALIDATION_FAILED');
  const value = suite(await lab.call('suites.get', {id: originalRevisionId, signal}));
  requireValue(value.revisionId === originalRevisionId && value.name === original.name && canonical(value.definition) === canonical(original.definition)
    && instant(value.createdAt) === instant(original.createdAt) && typeof value.seriesId === 'string' && (value.seriesId === '' || id(value.seriesId))
    && Number.isInteger(value.revision) && value.revision >= 1 && value.revision <= 2147483647 && Object.hasOwn(value, 'parentRevisionId')
    && (value.parentRevisionId === null || id(value.parentRevisionId) && value.parentRevisionId !== originalRevisionId));
  return {selectedScope: captured.selectedScope, suite: value};
}
