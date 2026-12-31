import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
import {definitiveTotal} from './test_tariffs';
export type CostScope = {workspaceId: string; environmentId: string};
export type SessionCostRead = {selectedScope: CostScope; sessionId: string; observation: JsonRecord};
const metadataKeys = ['revision', 'id', 'sessionId', 'associationRevisionId', 'evidenceFingerprint', 'createdBy', 'createdAt'];
const kinds = ['Energy', 'ElapsedTime', 'Flat'];
const object = (v: unknown): v is JsonRecord => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
const sha = (v: unknown): v is string => typeof v === 'string' && full(v, /^[a-f0-9]{64}$/);
const digits = (v: unknown): v is string => typeof v === 'string' && full(v, /^(0|[1-9][0-9]{0,63})$/);
const rate = (v: unknown): v is string => typeof v === 'string' && full(v, /^(0|[1-9][0-9]{0,5})(\.[0-9]{1,6})?$/);
const keys = (v: JsonRecord, expected: string[]) => Object.keys(v).sort().join(',') === [...expected].sort().join(',');
function requireValue(value: unknown, code = 'INVALID_RESPONSE'): asserts value {
  if (!value) throw new LabError(code, 'Use the original scoped session and selected sealed estimate; unavailable price is not zero.');
}
function session(value: unknown): [string, string] {
  const m = typeof value === 'string' ? /^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.([1-9][0-9]{0,18})$/.exec(value) : null;
  requireValue(m && m[0] === value && BigInt(m[2]) <= 9223372036854775807n, 'VALIDATION_FAILED'); return [m[1], m[2]];
}
function scope(value: unknown): CostScope {
  requireValue(object(value) && keys(value, ['workspaceId', 'environmentId']) && Object.values(value).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...value} as CostScope;
}
function instant(value: unknown): bigint | null {
  if (typeof value !== 'string' || !full(value, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
    || !Number.isFinite(Date.parse(value)) || new Date(value.slice(0, 19) + 'Z').toISOString().slice(0, 19) !== value.slice(0, 19)) return null;
  return BigInt(Date.parse(value)) * 1000n + BigInt((/^\.([0-9]{1,6})/.exec(value.slice(19))?.[1] || '').padEnd(6, '0').slice(3));
}
function metadata(value: unknown, sessionId: string, listed = false): JsonRecord {
  requireValue(object(value) && keys(value, [...metadataKeys, ...(listed ? ['payloadState'] : [])]) && value.revision === 'local-session-cost-estimate@1'
    && id(value.id) && value.sessionId === sessionId && id(value.associationRevisionId) && sha(value.evidenceFingerprint) && id(value.createdBy)
    && instant(value.createdAt) !== null && (!listed || ['Available', 'Unavailable'].includes(value.payloadState))); return value;
}
function window(value: unknown, sessionId: string): JsonRecord {
  requireValue(object(value) && keys(value, ['revision', 'source', 'sessionId', 'items', 'matchedCount', 'returnedCount', 'limit', 'truncated'])
    && value.revision === 'local-session-cost-list@1' && value.source === 'Simulated' && value.sessionId === sessionId && Array.isArray(value.items)
    && value.items.length <= 200 && value.limit === 200 && Number.isInteger(value.matchedCount) && value.matchedCount >= 0 && value.matchedCount <= 2147483647
    && value.items.length === Math.min(200, value.matchedCount) && value.returnedCount === value.items.length && typeof value.truncated === 'boolean'
    && value.truncated === (value.matchedCount > value.items.length));
  const seen = new Set<string>(); let prior: bigint | null = null;
  for (const row of value.items) {metadata(row, sessionId, true); const stamp = instant(row.createdAt)!; requireValue(!seen.has(row.id) && (prior === null || stamp <= prior)); seen.add(row.id); prior = stamp;}
  return value;
}
function line(value: unknown): asserts value is JsonRecord {
  requireValue(object(value) && kinds.includes(value.kind) && rate(value.rate) && ['rateScaled6', 'numerator', 'denominator', 'quotient', 'remainder', 'amountMinor'].every(k => digits(value[k]))
    && value.denominator !== '0' && typeof value.roundedUp === 'boolean' && typeof value.tie === 'boolean' && value.rounding === 'HalfUp'
    && (value.quantityScaled6 === null || digits(value.quantityScaled6)) && digits(value.quantity));
  const padded = value.amountMinor.padStart(3, '0'); requireValue(value.amount === padded.slice(0, -2) + '.' + padded.slice(-2));
}
function observation(value: unknown, original: JsonRecord, selected: CostScope): string {
  const [runId, sequence] = session(original.sessionId);
  requireValue(object(value) && value.revision === 'local-session-cost-preview@1' && value.source === 'Simulated' && value.calculationKind === 'RetrospectiveTest'
    && value.state === 'Known' && Array.isArray(value.reasonCodes) && value.reasonCodes.length === 0 && value.sessionId === original.sessionId && value.evidenceFingerprint === original.evidenceFingerprint);
  const {basis, association, tariff} = value;
  requireValue(object(basis) && object(basis.scope) && keys(basis.scope, ['workspaceId', 'environmentId']) && basis.scope.workspaceId === selected.workspaceId && basis.scope.environmentId === selected.environmentId
    && basis.sessionId === original.sessionId && basis.runId === runId && basis.startRequestSequence === sequence && id(basis.stationId) && basis.source === 'Simulated'
    && basis.protocol === 'OCPP 1.6J' && basis.clock === 'ElapsedCaptureTime' && basis.wireIntegrity === 'Complete' && sha(basis.inventoryFingerprint)
    && object(basis.originalBinding) && basis.originalBinding.state === 'Known' && object(basis.quantities));
  const party = (p: unknown) => object(p) && keys(p, ['kind', 'workspaceId', 'environmentId']) && p.kind === 'WorkspaceTest' && p.workspaceId === selected.workspaceId && p.environmentId === selected.environmentId;
  requireValue(object(association) && party(association.partyContext) && association.revisionId === original.associationRevisionId && object(tariff) && party(tariff.partyContext) && id(tariff.revisionId)
    && object(association.definition) && association.definition.format === 'local-test-tariff-association@1' && association.definition.store === 'StationTest'
    && association.definition.protocol === 'OCPP 1.6J' && association.definition.tariffRevisionId === tariff.revisionId && association.definition.stationId === basis.stationId);
  const {definition} = tariff, {breakdown} = value;
  requireValue(object(definition) && definition.format === 'local-test-tariff@1' && definition.store === 'StationTest' && definition.protocol === 'OCPP 1.6J'
    && Array.isArray(definition.components) && definition.components.length >= 1 && definition.components.length <= 3 && object(breakdown) && breakdown.currency === definition.currency
    && object(definition.tax) && definition.tax.mode === 'Exclusive' && Number.isInteger(definition.tax.basisPoints) && definition.tax.basisPoints >= 0 && definition.tax.basisPoints <= 10000
    && object(breakdown.tax) && breakdown.tax.mode === 'Exclusive' && breakdown.tax.basisPoints === definition.tax.basisPoints);
  const total = definitiveTotal(value), configured = definition.components;
  const configuredKinds = configured.map((c: unknown) => object(c) ? c.kind : null);
  requireValue(configuredKinds.every((k: unknown) => typeof k === 'string' && kinds.includes(k)) && new Set(configuredKinds).size === configured.length
    && Array.isArray(breakdown.componentOrder) && JSON.stringify(breakdown.componentOrder) === JSON.stringify(configuredKinds)
    && Array.isArray(breakdown.components) && breakdown.components.length === configured.length && Array.isArray(value.components) && value.components.length === 3);
  const lines = new Map<string, JsonRecord>();
  for (const [i, c] of configured.entries()) {
    const l = breakdown.components[i]; line(l); requireValue(l.kind === c.kind && l.rate === c.rate);
    const quantity = c.kind === 'Energy' ? basis.energyWh : c.kind === 'ElapsedTime' ? basis.elapsedMs : '1';
    requireValue(l.quantity === quantity && l.quantityUnit === (c.kind === 'Energy' ? 'Wh' : c.kind === 'ElapsedTime' ? 'ms' : 'session'));
    const q = basis.quantities[c.kind === 'Energy' ? 'energy' : c.kind === 'ElapsedTime' ? 'elapsed' : 'session'];
    requireValue(object(q) && q.state === 'Known' && q.value === quantity && Array.isArray(q.reasonCodes) && q.reasonCodes.length === 0); lines.set(c.kind, l);
  }
  for (const [i, kind] of kinds.entries()) {
    const c = value.components[i], l = lines.get(kind); requireValue(object(c) && c.kind === kind && Array.isArray(c.reasonCodes) && c.reasonCodes.length === 0);
    if (l) requireValue(c.state === 'Known' && c.rate === l.rate && c.amount === l.amount && c.amountMinor === l.amountMinor && object(c.line)
      && keys(c.line, Object.keys(l)) && Object.keys(l).every(k => c.line[k] === l[k]));
    else requireValue(c.state === 'NotConfigured' && ['rate', 'amount', 'amountMinor', 'line'].every(k => Object.hasOwn(c, k) && c[k] === null));
  }
  // Receipt consistency only: never multiply rates or manufacture missing quantities.
  requireValue([...lines.values()].reduce((sum, l) => sum + BigInt(l.amountMinor), 0n) === BigInt(breakdown.subtotalMinor)
    && BigInt(breakdown.subtotalMinor) + BigInt(breakdown.taxMinor) === BigInt(breakdown.totalMinor) && typeof total === 'string');
  return total;
}
export async function readSessionCosts(lab: Client, selectedScope: CostScope, originalSessionId: string, signal?: AbortSignal): Promise<SessionCostRead> {
  const selected = scope(selectedScope); session(originalSessionId);
  return {selectedScope: selected, sessionId: originalSessionId, observation: window(await lab.call('sessioncost.list', {id: originalSessionId, signal}), originalSessionId)};
}
export async function inspectSessionCost(lab: Client, read: SessionCostRead, originalEstimateId: string, signal?: AbortSignal): Promise<{selectedScope: CostScope; estimate: JsonRecord; testTotal: string}> {
  requireValue(object(read) && keys(read, ['selectedScope', 'sessionId', 'observation']) && id(originalEstimateId), 'VALIDATION_FAILED');
  const captured = structuredClone(read), selected = scope(captured.selectedScope); session(captured.sessionId); window(captured.observation, captured.sessionId);
  const original = captured.observation.items.find((row: JsonRecord) => row.id === originalEstimateId); requireValue(original, 'VALIDATION_FAILED');
  const value = await lab.call('sessioncost.get', {id: originalEstimateId, signal}); requireValue(object(value) && keys(value, [...metadataKeys, 'observation']));
  const m = metadata(Object.fromEntries(metadataKeys.map(k => [k, value[k]])), captured.sessionId);
  requireValue(metadataKeys.filter(k => k !== 'createdAt').every(k => m[k] === original[k]) && instant(m.createdAt) === instant(original.createdAt));
  return {selectedScope: selected, estimate: value, testTotal: observation(value.observation, m, selected)};
}
