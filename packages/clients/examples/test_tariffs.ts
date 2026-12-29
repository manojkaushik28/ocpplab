import {LabError, type Client, type JsonRecord} from '@ev-lab/client';

export type PriceScope = {workspaceId: string; environmentId: string};
export type TariffDefinition = {
  format: 'local-test-tariff@1'; name: string; description: string;
  store: 'StationTest'; protocol: 'OCPP 1.6J'; currency: 'INR' | 'USD' | 'EUR';
  validFrom: string; validUntil: string | null;
  components: {kind: 'Energy' | 'ElapsedTime' | 'Flat'; rate: string}[];
  tax: {mode: 'Exclusive'; basisPoints: number}; calculationRevision: 'local-test-cost@1';
};
type ObjectValue = Record<string, unknown>;
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the original scoped local test-price observation and decimal strings.');
}
const object = (value: unknown): value is ObjectValue => !!value && typeof value === 'object' && !Array.isArray(value);
const full = (value: string, expression: RegExp) => expression.exec(value)?.[0] === value;
const identity = (value: unknown): value is string => typeof value === 'string' && full(value, /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
function scope(value: PriceScope): PriceScope {
  requireValue(object(value) && Object.keys(value).sort().join(',') === 'environmentId,workspaceId'
    && Object.values(value).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...value}; // Expected response binding, never a permission receipt.
}
function scopeMatches(value: unknown, selected: PriceScope, party = false): boolean {
  return object(value) && value.workspaceId === selected.workspaceId && value.environmentId === selected.environmentId
    && (!party || value.kind === 'WorkspaceTest');
}
function resource(value: unknown, selected: PriceScope, revisionId?: string): JsonRecord {
  requireValue(object(value) && identity(value.revisionId) && (revisionId === undefined || value.revisionId === revisionId)
    && scopeMatches(value.partyContext, selected, true));
  requireValue(object(value.definition) && value.definition.format === 'local-test-tariff@1'
    && value.definition.store === 'StationTest' && value.definition.protocol === 'OCPP 1.6J');
  return value; // Retired/historical revisions are observations, not eligibility.
}
export async function listLocalTariffs(lab: Client, expectedScope: PriceScope, query = '', signal?: AbortSignal): Promise<JsonRecord> {
  const selected = scope(expectedScope);
  requireValue(typeof query === 'string' && query.trim().length <= 100 && !/[\u0000-\u001f\u007f]/.test(query), 'VALIDATION_FAILED');
  query = query.trim();
  const value = await lab.call('testtariffs.list', {query: {store: 'StationTest', q: query}, signal});
  requireValue(object(value) && value.revision === 'local-test-price-catalog@1' && object(value.query)
    && value.query.store === 'StationTest' && value.query.q === query);
  requireValue(object(value.source) && value.source.store === 'StationTest' && value.source.status === 'Available');
  requireValue(Array.isArray(value.items) && value.items.length <= 200 && value.limit === 200
    && Number.isInteger(value.returnedCount) && value.returnedCount === value.items.length
    && typeof value.matchedCount === 'number' && Number.isInteger(value.matchedCount) && value.matchedCount >= value.items.length
    && value.items.length === Math.min(200, value.matchedCount)
    && typeof value.truncated === 'boolean' && value.truncated === (value.matchedCount > value.items.length));
  const ids = value.items.map((item: unknown) => resource(item, selected).revisionId);
  requireValue(new Set(ids).size === ids.length);
  return value; // One bounded window; no cursor or automatic continuation.
}
export async function inspectTariff(lab: Client, expectedScope: PriceScope, originalRevisionId: string, signal?: AbortSignal): Promise<JsonRecord> {
  const selected = scope(expectedScope);
  requireValue(identity(originalRevisionId), 'VALIDATION_FAILED');
  return resource(await lab.call('testtariffs.get', {id: originalRevisionId, signal}), selected, originalRevisionId);
}
export function definitiveTotal(preview: unknown): string | null {
  requireValue(object(preview));
  if (preview.state === 'Unknown') {requireValue(preview.breakdown === null); return null;}
  requireValue(preview.state === 'Known' && object(preview.breakdown));
  const breakdown = preview.breakdown;
  requireValue(breakdown.revision === 'local-test-cost@1' && ['INR', 'USD', 'EUR'].includes(String(breakdown.currency)) && breakdown.precision === 2);
  // Representation check only, not a duplicate calculation or eligibility engine.
  for (const [amount, minor] of [['subtotal', 'subtotalMinor'], ['tax', 'taxMinor'], ['total', 'totalMinor']]) {
    const digits = breakdown[minor];
    requireValue(typeof digits === 'string' && full(digits, /^(0|[1-9][0-9]{0,63})$/));
    const padded = digits.padStart(3, '0');
    const rendered = amount === 'tax' && object(breakdown.tax) ? breakdown.tax.amount : breakdown[amount];
    requireValue(rendered === padded.slice(0, -2) + '.' + padded.slice(-2));
    if (amount === 'tax') requireValue(object(breakdown.tax) && breakdown.tax.amountMinor === digits);
  }
  return breakdown.total as string; // Never Number/parseFloat or a partial-line sum.
}
export async function previewAuthoredTariff(
  lab: Client, definition: TariffDefinition, quantities: {energyWh?: string; elapsedMs?: string}, signal?: AbortSignal
): Promise<JsonRecord> {
  requireValue(object(definition) && Array.isArray(definition.components) && definition.components.length >= 1 && definition.components.length <= 3, 'VALIDATION_FAILED');
  for (const component of definition.components) requireValue(object(component) && typeof component.rate === 'string'
    && full(component.rate, /^(0|[1-9][0-9]{0,5})(\.[0-9]{1,6})?$/), 'VALIDATION_FAILED');
  requireValue(object(quantities) && Object.keys(quantities).every(key => ['energyWh', 'elapsedMs'].includes(key)), 'VALIDATION_FAILED');
  for (const [key, value] of Object.entries(quantities)) requireValue(typeof value === 'string'
    && value.length <= (key === 'energyWh' ? 128 : 64)
    && full(value, key === 'energyWh' ? /^(0|[1-9][0-9]*)(\.[0-9]+)?$/ : /^(0|[1-9][0-9]*)$/), 'VALIDATION_FAILED');
  // Capture the exact authored body before any asynchronous credential callback.
  const body = JSON.parse(JSON.stringify({definition, quantities}));
  const value = await lab.call('testtariffs.preview', {body, signal});
  requireValue(object(value) && value.revision === 'local-authored-cost-preview@1' && value.source === 'AuthoredPreview'
    && value.state === 'Known' && value.persisted === false && value.dispatched === false
    && object(value.definition) && value.definition.currency === body.definition.currency
    && object(value.breakdown) && value.breakdown.currency === body.definition.currency);
  definitiveTotal(value);
  return value;
}
export async function previewSessionCost(
  lab: Client, expectedScope: PriceScope, originalSessionId: string, associationRevisionId: string | null = null, signal?: AbortSignal
): Promise<JsonRecord> {
  const selected = scope(expectedScope);
  requireValue(typeof originalSessionId === 'string' && full(originalSessionId,
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[1-9][0-9]{0,18}$/), 'VALIDATION_FAILED');
  requireValue(associationRevisionId === null || identity(associationRevisionId), 'VALIDATION_FAILED');
  const value = await lab.call('sessioncost.preview', {id: originalSessionId, body: {associationRevisionId}, signal});
  requireValue(object(value) && value.revision === 'local-session-cost-preview@1' && value.source === 'Simulated'
    && value.calculationKind === 'RetrospectiveTest' && value.sessionId === originalSessionId
    && object(value.basis) && scopeMatches(value.basis.scope, selected) && value.basis.sessionId === originalSessionId
    && Array.isArray(value.reasonCodes) && value.reasonCodes.every((reason: unknown) => typeof reason === 'string'));
  requireValue(value.state === 'Known' ? value.reasonCodes.length === 0 : value.reasonCodes.length > 0);
  if (associationRevisionId === null) requireValue(value.state === 'Unknown' && value.reasonCodes.includes('NO_ASSOCIATION')
    && value.association === null && value.tariff === null);
  else requireValue(object(value.association) && value.association.revisionId === associationRevisionId
    && scopeMatches(value.association.partyContext, selected, true));
  definitiveTotal(value);
  return value; // Partial components and Unknown remain intact; never a free-session claim.
}
