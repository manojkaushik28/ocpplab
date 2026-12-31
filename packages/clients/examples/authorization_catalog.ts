import {LabError, type Client} from '@ev-lab/client';

export type SyntheticEntry = {alias: string; status: 'Accepted' | 'Blocked' | 'Invalid'; concurrency: 'single-active'; expiresAt?: string};
export type StationCatalog = {
  revisionId: string; familyId: string; revision: number; parentRevisionId: string | null;
  definition: {revision: 'local-authorization-catalog@1'; name: string; description: string;
    store: 'StationTest'; protocol: 'OCPP 1.6J'; cacheEnabled: boolean; entries: SyntheticEntry[]};
  createdBy: string; createdAt: string; fingerprint: string;
};
export type StationCatalogWindow = {
  revision: 'local-authorization-catalog@1'; query: {store: 'StationTest'; q: string};
  source: {store: 'StationTest'; status: 'Available'; meaning: string}; items: StationCatalog[];
  matchedCount: number; returnedCount: number; limit: 200; truncated: boolean;
};
type ObjectValue = Record<string, unknown>;
const object = (value: unknown): value is ObjectValue => !!value && typeof value === 'object' && !Array.isArray(value);
const full = (value: string, pattern: RegExp) => pattern.exec(value)?.[0] === value;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the original bounded synthetic StationTest catalog observation.');
}
const keys = (value: ObjectValue, names: string[]) => Object.keys(value).sort().join(',') === [...names].sort().join(',');
const text = (value: unknown, max: number, required = false): value is string => typeof value === 'string'
  && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value) && (!required || !!value.trim());
const utc = (value: unknown): value is string => typeof value === 'string'
  && full(value, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const expiry = (value: unknown): value is string => typeof value === 'string' && value.startsWith('20') && utc(value);
function catalog(value: unknown, originalRevisionId?: string): StationCatalog {
  requireValue(object(value) && keys(value, ['revisionId', 'familyId', 'revision', 'parentRevisionId', 'definition', 'createdBy', 'createdAt', 'fingerprint']));
  requireValue(typeof value.familyId === 'string' && full(value.familyId, uuid)
    && typeof value.revision === 'number' && Number.isInteger(value.revision) && value.revision >= 1 && value.revision <= 10000);
  requireValue(value.revisionId === value.familyId + '@' + value.revision
    && value.parentRevisionId === (value.revision === 1 ? null : value.familyId + '@' + (value.revision - 1))
    && (originalRevisionId === undefined || value.revisionId === originalRevisionId));
  requireValue(typeof value.fingerprint === 'string' && full(value.fingerprint, /^[a-f0-9]{64}$/)
    && typeof value.createdBy === 'string' && !!value.createdBy && utc(value.createdAt));
  const d = value.definition;
  requireValue(object(d) && keys(d, ['revision', 'name', 'description', 'store', 'protocol', 'cacheEnabled', 'entries'])
    && d.revision === 'local-authorization-catalog@1' && d.store === 'StationTest' && d.protocol === 'OCPP 1.6J'
    && typeof d.cacheEnabled === 'boolean' && text(d.name, 100, true) && text(d.description, 500)
    && Array.isArray(d.entries) && d.entries.length >= 1 && d.entries.length <= 64);
  let previous = '';
  for (const entry of d.entries) {
    requireValue(object(entry) && ['alias', 'status', 'concurrency'].every(k => Object.hasOwn(entry, k))
      && Object.keys(entry).every(k => ['alias', 'status', 'concurrency', 'expiresAt'].includes(k)));
    requireValue(typeof entry.alias === 'string' && full(entry.alias, /^LAB_[A-Z0-9_]{1,16}$/) && entry.alias > previous
      && ['Accepted', 'Blocked', 'Invalid'].includes(String(entry.status)) && entry.concurrency === 'single-active');
    if (Object.hasOwn(entry, 'expiresAt')) requireValue(entry.status === 'Accepted' && expiry(entry.expiresAt));
    previous = entry.alias;
  }
  return value as StationCatalog; // Definitions, never runtime acceptance/cache authority.
}
export async function listStationCatalogs(lab: Client, query = '', signal?: AbortSignal): Promise<StationCatalogWindow> {
  requireValue(text(query, 100), 'VALIDATION_FAILED');
  query = query.trim();
  const value = await lab.call('authorizationcatalog.list', {query: {store: 'StationTest', q: query}, signal});
  requireValue(object(value) && keys(value, ['revision', 'query', 'source', 'items', 'matchedCount', 'returnedCount', 'limit', 'truncated'])
    && value.revision === 'local-authorization-catalog@1' && object(value.query)
    && keys(value.query, ['store', 'q']) && value.query.store === 'StationTest' && value.query.q === query && object(value.source)
    && keys(value.source, ['store', 'status', 'meaning']) && value.source.store === 'StationTest' && value.source.status === 'Available');
  requireValue(Array.isArray(value.items) && value.limit === 200 && typeof value.matchedCount === 'number'
    && Number.isInteger(value.matchedCount) && value.matchedCount >= 0 && value.items.length === Math.min(200, value.matchedCount)
    && value.returnedCount === value.items.length && typeof value.truncated === 'boolean'
    && value.truncated === (value.matchedCount > value.items.length));
  const ids = value.items.map(item => catalog(item).revisionId);
  requireValue(new Set(ids).size === ids.length);
  requireValue(typeof value.source.meaning === 'string');
  return value as StationCatalogWindow; // No cursor continuation to invent.
}
export async function inspectStationCatalog(lab: Client, originalRevisionId: string, signal?: AbortSignal): Promise<StationCatalog> {
  const split = typeof originalRevisionId === 'string' ? originalRevisionId.split('@') : [];
  requireValue(split.length === 2 && full(split[0], uuid) && full(split[1], /^[1-9][0-9]{0,4}$/) && Number(split[1]) <= 10000, 'VALIDATION_FAILED');
  return catalog(await lab.call('authorizationcatalog.get', {id: originalRevisionId, signal}), originalRevisionId);
}
