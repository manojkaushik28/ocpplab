import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type SiteScope = {workspaceId: string; environmentId: string};
export type SiteFilters = {source?: 'Simulated' | 'Managed' | 'All'; sort?: 'created-asc' | 'created-desc' | 'name-asc' | 'name-desc'; connection?: string; limit?: number; q?: string; countryCode?: string; operatorLabel?: string; hasCoordinates?: boolean | null; favoritesOnly?: boolean; includeArchived?: boolean};
export type SiteQuery = Required<SiteFilters>;
export type SitePage = JsonRecord & {scope: SiteScope; query: SiteQuery; items: JsonRecord[]; nextCursor: string | null};
const connections = ['NeverConnected', 'Connected', 'Connecting', 'BootPending', 'BootRejected', 'Ready', 'Disconnected', 'Unknown'];
const defaults: SiteQuery = {source: 'Simulated', sort: 'created-asc', connection: '', limit: 200, q: '', countryCode: '', operatorLabel: '', hasCoordinates: null, favoritesOnly: false, includeArchived: false};
type ObjectValue = Record<string, unknown>;
const object = (v: unknown): v is ObjectValue => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the original scoped virtual-site query and supplied observation.');
}
function selectedScope(v: unknown): SiteScope {
  requireValue(object(v) && Object.keys(v).sort().join(',') === 'environmentId,workspaceId'
    && Object.values(v).every(id => typeof id === 'string' && full(id, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...v} as SiteScope;
}
const sameScope = (v: unknown, scope: SiteScope) => object(v) && Object.keys(v).length === 2 && v.workspaceId === scope.workspaceId && v.environmentId === scope.environmentId;
const utc = (v: unknown): v is string => typeof v === 'string' && full(v, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|\+00:00)$/)
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 19) === v.slice(0, 19);
function normalizedQuery(filters: unknown): SiteQuery {
  requireValue(object(filters) && Object.keys(filters).every(k => Object.hasOwn(defaults, k)), 'VALIDATION_FAILED');
  const q: JsonRecord = {...defaults, ...filters};
  for (const [key, max] of [['source', 16], ['sort', 20], ['connection', 24], ['q', 120], ['countryCode', 12], ['operatorLabel', 120]] as const) {
    requireValue(text(q[key], max), 'VALIDATION_FAILED'); q[key] = q[key].trim();
  }
  requireValue(['Simulated', 'Managed', 'All'].includes(q.source) && ['created-asc', 'created-desc', 'name-asc', 'name-desc'].includes(q.sort)
    && ['', ...connections].includes(q.connection) && Number.isInteger(q.limit) && q.limit >= 1 && q.limit <= 200
    && (q.hasCoordinates === null || typeof q.hasCoordinates === 'boolean') && typeof q.favoritesOnly === 'boolean' && typeof q.includeArchived === 'boolean', 'VALIDATION_FAILED');
  requireValue(q.countryCode === '' || q.countryCode.toLowerCase() === 'unknown' || full(q.countryCode, /^[A-Za-z]{2}$/), 'VALIDATION_FAILED');
  q.countryCode = q.countryCode.toLowerCase() === 'unknown' ? 'unknown' : q.countryCode.toUpperCase();
  return q as SiteQuery;
}
function site(value: unknown, preferences: unknown): JsonRecord {
  requireValue(object(value) && typeof value.id === 'string' && full(value.id, /^[A-Za-z0-9-]{1,64}$/)
    && text(value.name, 120) && !!value.name.trim() && value.source === 'Simulated'
    && typeof value.revision === 'number' && Number.isInteger(value.revision) && value.revision >= 1 && value.revision <= 2147483647);
  const lat = value.latitude, lon = value.longitude;
  requireValue(lat === null && lon === null || typeof lat === 'number' && typeof lon === 'number'
    && Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180);
  requireValue(utc(value.createdAt) && (value.archivedAt === null || utc(value.archivedAt))
    && (value.countryCode === null || typeof value.countryCode === 'string' && full(value.countryCode, /^[A-Z]{2}$/))
    && (value.operatorLabel === null || text(value.operatorLabel, 120)));
  requireValue(['Available', 'UnavailableForMachine'].includes(String(preferences)));
  requireValue(preferences === 'UnavailableForMachine' ? value.favorite === null && value.favoriteRevision === null :
    typeof value.favorite === 'boolean' && typeof value.favoriteRevision === 'number' && Number.isInteger(value.favoriteRevision) && value.favoriteRevision >= 0 && value.favoriteRevision <= 2147483647);
  const counts = value.connectionCounts;
  requireValue(object(counts) && Object.keys(counts).every(k => connections.includes(k))
    && Object.values(counts).every(n => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 2147483647));
  const total = Object.values(counts).reduce<number>((sum, n) => sum + (n as number), 0);
  requireValue(value.stationCount === total && typeof value.archivedStationCount === 'number' && Number.isInteger(value.archivedStationCount) && value.archivedStationCount >= 0 && value.archivedStationCount <= 2147483647);
  return value;
}
function checkedPage(value: unknown, scope: SiteScope, query: SiteQuery): SitePage {
  requireValue(object(value) && Object.keys(value).sort().join(',') === ['revision', 'scope', 'evaluatedAt', 'query', 'personalPreferences', 'sources', 'completeness', 'matchedCount', 'items', 'nextCursor', 'pagingMeaning'].sort().join(',')
    && value.revision === 'local-virtual-sites@1' && sameScope(value.scope, scope) && object(value.query)
    && Object.keys(value.query).length === Object.keys(query).length && Object.entries(query).every(([key, v]) => (value.query as ObjectValue)[key] === v) && utc(value.evaluatedAt) && text(value.pagingMeaning, 1000));
  const items = value.items, sources = value.sources, names = query.source === 'All' ? ['Simulated', 'Managed'] : [query.source];
  requireValue(Array.isArray(items) && items.length <= query.limit && Array.isArray(sources) && sources.length === names.length);
  for (const [i, name] of names.entries()) {
    const row = sources[i]; requireValue(object(row) && row.source === name && text(row.meaning, 1000) && row.status === (name === 'Simulated' ? 'Available' : 'NotImplemented'));
    requireValue(name === 'Simulated' ? typeof row.matchedCount === 'number' && Number.isInteger(row.matchedCount) && row.matchedCount >= items.length : row.matchedCount === null);
  }
  const complete = query.source === 'Simulated';
  requireValue(value.completeness === (complete ? 'Complete' : 'Partial') && (complete ? value.matchedCount === sources[0].matchedCount : value.matchedCount === null)
    && ['Available', 'UnavailableForMachine'].includes(String(value.personalPreferences))
    && (!query.favoritesOnly || value.personalPreferences === 'Available'));
  for (const item of items) {
    const s = site(item, value.personalPreferences);
    requireValue((!query.q || s.name.toLowerCase().includes(query.q.toLowerCase())) && (!query.countryCode || (query.countryCode === 'unknown' ? s.countryCode === null : s.countryCode === query.countryCode))
      && (!query.operatorLabel || (s.operatorLabel || '').toLowerCase().includes(query.operatorLabel.toLowerCase())) && (query.hasCoordinates === null || (s.latitude !== null) === query.hasCoordinates)
      && (!query.favoritesOnly || s.favorite === true) && (!query.connection || Object.hasOwn(s.connectionCounts, query.connection)) && (query.includeArchived || s.archivedAt === null));
  }
  requireValue(new Set(items.map(item => (item as JsonRecord).id)).size === items.length && (query.source !== 'Managed' || items.length === 0));
  requireValue(value.nextCursor === null || text(value.nextCursor, 64) && !!value.nextCursor && value.nextCursor === value.nextCursor.trim() && items.length === query.limit);
  return value as SitePage;
}
export async function readSitePage(lab: Client, scope: SiteScope, filters: SiteFilters = {}, cursor: string | null = null, signal?: AbortSignal): Promise<SitePage> {
  const selected = selectedScope(scope), query = normalizedQuery(filters);
  requireValue(cursor === null || text(cursor, 64) && !!cursor && cursor === cursor.trim(), 'VALIDATION_FAILED');
  const wire = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== null)) as Record<string, string | number | boolean>;
  if (cursor !== null) wire.cursor = cursor;
  const page = checkedPage(await lab.call('sites.list', {query: wire, signal}), selected, query);
  requireValue(cursor === null || page.nextCursor !== cursor);
  return page;
}
export async function nextSitePage(lab: Client, previous: SitePage, signal?: AbortSignal): Promise<SitePage | null> {
  requireValue(object(previous));
  const original = JSON.parse(JSON.stringify(previous));
  const scope = selectedScope(original.scope), query = normalizedQuery(original.query);
  checkedPage(original, scope, query);
  if (original.nextCursor === null) return null;
  return readSitePage(lab, scope, query, original.nextCursor, signal); // One explicit continuation, never auto-restart.
}
export async function inspectSite(lab: Client, scope: SiteScope, originalId: string, expectedRevision: number | null = null, signal?: AbortSignal): Promise<JsonRecord> {
  const selected = selectedScope(scope);
  requireValue(typeof originalId === 'string' && full(originalId, /^[A-Za-z0-9-]{1,64}$/)
    && (expectedRevision === null || Number.isInteger(expectedRevision) && expectedRevision >= 1 && expectedRevision <= 2147483647), 'VALIDATION_FAILED');
  const value = await lab.call('sites.get', {id: originalId, signal});
  requireValue(object(value) && sameScope(value.scope, selected) && value.id === originalId && utc(value.evaluatedAt));
  site(value, value.personalPreferences);
  if (expectedRevision !== null && value.revision !== expectedRevision) throw new LabError('SITE_REVISION_CHANGED', 'Review an explicit current read; historical revision lookup is not supported.');
  return value;
}
