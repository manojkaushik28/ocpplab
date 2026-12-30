import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
import originals from './case_originals.json';
export type CaseScope = {workspaceId: string; environmentId: string};
export type CaseCatalogRead = {selectedScope: CaseScope; catalog: JsonRecord};
export type CaseReference = {runId: string; runHref: string; selectionConsistency: 'MatchesOriginalSelectionMetadata' | 'UnavailableOrInconsistent'};
export type CaseResultRead = {selectedScope: CaseScope; results: JsonRecord; references: {latest: CaseReference | null; history: CaseReference[]}};
const states = ['Queued', 'Running', 'Passed', 'Failed', 'TimedOut', 'Cancelled', 'InfrastructureError', 'Skipped'];
const object = (v: unknown): v is JsonRecord => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 2000;
const keys = (v: JsonRecord, expected: string[]) => Object.keys(v).sort().join(',') === [...expected].sort().join(',');
function requireValue(value: unknown, code = 'INVALID_RESPONSE'): asserts value {
  if (!value) throw new LabError(code, 'Use the exact original project catalog, scoped case and separate latest/history observations.');
}
const canonical = (v: any): string => JSON.stringify(v === null || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(x => JSON.parse(canonical(x))) : Object.fromEntries(Object.keys(v).sort().map(k => [k, JSON.parse(canonical(v[k]))])));
function scope(value: unknown): CaseScope {
  requireValue(object(value) && keys(value, ['workspaceId', 'environmentId']) && Object.values(value).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...value} as CaseScope;
}
function instant(value: unknown): bigint | null {
  if (typeof value !== 'string' || !full(value, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
    || !Number.isFinite(Date.parse(value)) || new Date(value.slice(0, 19) + 'Z').toISOString().slice(0, 19) !== value.slice(0, 19)) return null;
  return BigInt(Date.parse(value)) * 1000n + BigInt((/^\.([0-9]{1,6})/.exec(value.slice(19))?.[1] || '').padEnd(6, '0').slice(3));
}
function catalog(value: unknown): JsonRecord {
  requireValue(object(value) && keys(value, ['revision', 'source', 'modules', 'items', 'selectionMeaning']) && text(value.selectionMeaning)
    && canonical(Object.fromEntries(Object.keys(originals.catalog).map(k => [k, value[k]]))) === canonical(originals.catalog));
  return value;
}
export async function readCaseCatalog(lab: Client, selectedScope: CaseScope, signal?: AbortSignal): Promise<CaseCatalogRead> {
  const selected = scope(selectedScope);
  return {selectedScope: selected, catalog: catalog(await lab.call('cases.list', {signal}))};
}
function summary(row: unknown, caseId: string, expected: JsonRecord, selected: CaseScope): CaseReference {
  requireValue(object(row) && id(row.id) && id(row.stationId) && id(row.suiteRevisionId) && text(row.createdBy)
    && states.includes(row.state) && ['Pending', 'Complete', 'Uncertain'].includes(row.cleanup) && ['Pending', 'Passed', 'Blocked'].includes(row.gate)
    && ['Pending', 'Passed', 'Blocked'].includes(row.recordedGate) && text(row.captureIntegrity) && ['Pending', 'Available', 'Expired'].includes(row.evidenceState)
    && typeof row.cancelRequested === 'boolean' && instant(row.createdAt) !== null);
  for (const key of ['startedAt', 'finishedAt']) requireValue(Object.hasOwn(row, key) && (row[key] === null || instant(row[key]) !== null));
  requireValue(Object.hasOwn(row, 'reason') && (row.reason === null || text(row.reason)));
  for (const key of ['expectedFrameCount', 'expectedCheckCount']) requireValue(Object.hasOwn(row, key) && (row[key] === null || Number.isInteger(row[key]) && row[key] >= 0 && row[key] <= 2147483647));
  const selection = row.catalogSelection;
  requireValue(object(selection) && selection.catalogRevision === originals.catalog.revision && selection.caseId === caseId && (row.evidenceState !== 'Expired' || row.gate === 'Blocked'));
  const matches = canonical(selection) === canonical(expected);
  return {runId: row.id, runHref: `/w/${encodeURIComponent(selected.workspaceId)}/e/${encodeURIComponent(selected.environmentId)}/runs/${encodeURIComponent(row.id)}`,
    selectionConsistency: matches ? 'MatchesOriginalSelectionMetadata' : 'UnavailableOrInconsistent'};
}
export async function readCaseResults(lab: Client, catalogRead: CaseCatalogRead, originalCaseId: string, signal?: AbortSignal): Promise<CaseResultRead> {
  requireValue(object(catalogRead) && keys(catalogRead, ['selectedScope', 'catalog']), 'VALIDATION_FAILED');
  const captured = structuredClone(catalogRead), selected = scope(captured.selectedScope); catalog(captured.catalog);
  const expected = originals.selections.find(item => item.caseId === originalCaseId);
  requireValue(expected, 'VALIDATION_FAILED');
  const value = await lab.call<JsonRecord>('cases.results', {id: originalCaseId, signal});
  requireValue(object(value) && keys(value, ['catalogRevision', 'caseId', 'latestRun', 'historicalRuns', 'truncated', 'historyLimit', 'meaning'])
    && value.catalogRevision === captured.catalog.revision && value.caseId === originalCaseId && Array.isArray(value.historicalRuns) && value.historicalRuns.length <= 19
    && typeof value.truncated === 'boolean' && value.historyLimit === 20 && text(value.meaning));
  const latest = value.latestRun, history = value.historicalRuns;
  requireValue((latest !== null || history.length === 0 && !value.truncated) && (!value.truncated || latest !== null && history.length === 19));
  const refs: CaseReference[] = [], seen = new Set<string>(); let prior: bigint | null = null;
  for (const row of [...(latest === null ? [] : [latest]), ...history]) {
    refs.push(summary(row, originalCaseId, expected, selected));
    const time = instant(row.createdAt)!;
    requireValue(!seen.has(row.id) && (prior === null || time <= prior)); seen.add(row.id); prior = time;
  }
  return {selectedScope: selected, results: value, references: {latest: refs[0] || null, history: refs.slice(1)}};
}
