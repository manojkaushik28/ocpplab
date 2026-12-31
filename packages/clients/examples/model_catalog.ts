import {LabError, type Client} from '@ev-lab/client';

export type ModelFilters = {q?: string; kind?: '' | 'AC' | 'DC' | 'Custom'; connectorType?: '' | 'Type2' | 'CCS2' | 'CHAdeMO' | 'Custom'; publisher?: string; protocol?: '' | 'OCPP 1.6J'};
export type OriginalSource = {kind: 'project-original'; publisher: 'EV Lab'; attribution: string; media: {kind: 'project-diagram'; revision: 'virtual-single-connector@1'; attribution: string}};
export type OriginalModel = {
  id: 'original-ac-74' | 'original-dc-50' | 'original-custom-1'; revision: 1; title: string; description: string;
  catalogRevision: 'evlab-original-models@1'; protocol: 'OCPP 1.6J'; source: OriginalSource; definitionSha256: string;
  definition: {name: string; kind: 'AC' | 'DC' | 'Custom'; maxPowerKw: number; connectorType: 'Type2' | 'CCS2' | 'Custom';
    vendor: 'EV Lab'; wireModel: string; firmwareVersion: 'catalog-1';
    evses: {evseId: 1; connectors: {connectorId: 1; ocpp16ConnectorId: 1; connectorType: string; maxPowerKw: number; powerUnit: 'kW'}[]}[]};
  claims: {topology: 'Declared single virtual EVSE/connector'; runtime: 'Selected local OCPP 1.6J station/internal-reference subset'; physicalCapability: 'Unverified'; vendorEndorsement: 'Not claimed'};
};
export type OriginalModelWindow = {revision: 'evlab-original-models@1'; source: OriginalSource; query: Required<ModelFilters>; items: OriginalModel[]; total: number; inventoryMeaning: string};
type ObjectValue = Record<string, unknown>;
const fields = ['q', 'kind', 'connectorType', 'publisher', 'protocol'];
const object = (v: unknown): v is ObjectValue => !!v && typeof v === 'object' && !Array.isArray(v);
const keys = (v: ObjectValue, names: string[]) => Object.keys(v).sort().join(',') === [...names].sort().join(',');
const text = (v: unknown, max = 500, required = true): v is string => typeof v === 'string' && (!required || !!v.trim()) && v.length <= max && !/[\u0000-\u001f\u007f]/.test(v);
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the exact selected original virtual template and supported local filters.');
}
function canonical(v: unknown): string {
  return v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v)
    ? '[' + v.map(canonical).join(',') + ']' : '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical((v as ObjectValue)[k])).join(',') + '}';
}
function source(value: unknown): asserts value is OriginalSource {
  requireValue(object(value) && keys(value, ['kind', 'publisher', 'attribution', 'media']) && value.kind === 'project-original'
    && value.publisher === 'EV Lab' && text(value.attribution) && object(value.media)
    && keys(value.media, ['kind', 'revision', 'attribution']) && value.media.kind === 'project-diagram'
    && value.media.revision === 'virtual-single-connector@1' && text(value.media.attribution));
}
async function template(value: unknown): Promise<OriginalModel> {
  requireValue(object(value) && keys(value, ['id', 'revision', 'title', 'description', 'definition', 'catalogRevision', 'protocol', 'source', 'definitionSha256', 'claims'])
    && ['original-ac-74', 'original-dc-50', 'original-custom-1'].includes(String(value.id)) && value.revision === 1
    && value.catalogRevision === 'evlab-original-models@1' && value.protocol === 'OCPP 1.6J' && text(value.title) && text(value.description));
  source(value.source);
  const claims = value.claims;
  requireValue(object(claims) && keys(claims, ['topology', 'runtime', 'physicalCapability', 'vendorEndorsement'])
    && claims.topology === 'Declared single virtual EVSE/connector' && claims.runtime === 'Selected local OCPP 1.6J station/internal-reference subset'
    && claims.physicalCapability === 'Unverified' && claims.vendorEndorsement === 'Not claimed');
  const d = value.definition;
  requireValue(object(d) && keys(d, ['name', 'kind', 'maxPowerKw', 'connectorType', 'vendor', 'wireModel', 'firmwareVersion', 'evses'])
    && ['AC', 'DC', 'Custom'].includes(String(d.kind)) && ['Type2', 'CCS2', 'Custom'].includes(String(d.connectorType))
    && typeof d.maxPowerKw === 'number' && [1, 7.4, 50].includes(d.maxPowerKw) && text(d.name, 100) && text(d.wireModel, 100)
    && d.vendor === 'EV Lab' && d.firmwareVersion === 'catalog-1');
  requireValue(Array.isArray(d.evses) && d.evses.length === 1 && object(d.evses[0])
    && keys(d.evses[0], ['evseId', 'connectors']) && d.evses[0].evseId === 1);
  const connectors = d.evses[0].connectors;
  requireValue(Array.isArray(connectors) && connectors.length === 1 && object(connectors[0]));
  const c = connectors[0];
  requireValue(keys(c, ['connectorId', 'ocpp16ConnectorId', 'connectorType', 'maxPowerKw', 'powerUnit'])
    && c.connectorId === 1 && c.ocpp16ConnectorId === 1 && c.connectorType === d.connectorType
    && c.maxPowerKw === d.maxPowerKw && c.powerUnit === 'kW');
  requireValue(typeof value.definitionSha256 === 'string' && /^[a-f0-9]{64}$/.exec(value.definitionSha256)?.[0] === value.definitionSha256);
  if (!globalThis.crypto?.subtle) throw new LabError('CLIENT_CONFIG', 'A runtime with Web Crypto SHA-256 is required for this example.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(d)));
  requireValue(Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') === value.definitionSha256);
  return value as OriginalModel; // Consistency, not independent publisher trust or authority.
}
function filters(value: ModelFilters): Required<ModelFilters> {
  requireValue(object(value) && Object.keys(value).every(k => fields.includes(k)), 'VALIDATION_FAILED');
  const result: Record<string, string> = {};
  for (const key of fields) {const v = Object.hasOwn(value, key) ? value[key as keyof ModelFilters] : ''; requireValue(text(v, 120, false), 'VALIDATION_FAILED'); result[key] = v.trim();}
  requireValue(['', 'AC', 'DC', 'Custom'].includes(result.kind) && ['', 'Type2', 'CCS2', 'CHAdeMO', 'Custom'].includes(result.connectorType)
    && ['', 'OCPP 1.6J'].includes(result.protocol), 'VALIDATION_FAILED');
  return result as Required<ModelFilters>;
}
function matches(item: OriginalModel, q: Required<ModelFilters>): boolean {
  return (!q.q || (item.title + ' ' + item.description + ' ' + item.definition.name).toLowerCase().includes(q.q.toLowerCase()))
    && (!q.kind || item.definition.kind === q.kind) && (!q.connectorType || item.definition.connectorType === q.connectorType)
    && (!q.publisher || item.source.publisher.toLowerCase().includes(q.publisher.toLowerCase())) && (!q.protocol || item.protocol === q.protocol);
}
export async function listOriginalModels(lab: Client, selectedFilters: ModelFilters = {}, signal?: AbortSignal): Promise<OriginalModelWindow> {
  const selected = filters(selectedFilters);
  const value = await lab.call('modelcatalog.list', {query: selected, signal});
  requireValue(object(value) && keys(value, ['revision', 'source', 'query', 'items', 'total', 'inventoryMeaning'])
    && value.revision === 'evlab-original-models@1' && canonical(value.query) === canonical(selected) && text(value.inventoryMeaning));
  source(value.source);
  requireValue(Array.isArray(value.items) && value.items.length <= 3 && value.total === value.items.length);
  for (const item of value.items) {const current = await template(item); requireValue(canonical(current.source) === canonical(value.source) && matches(current, selected));}
  requireValue(new Set(value.items.map(item => (item as OriginalModel).id)).size === value.items.length);
  return value as OriginalModelWindow; // Complete finite filtered revision, not cursor paging.
}
export async function inspectOriginalModel(lab: Client, selected: OriginalModel, signal?: AbortSignal): Promise<OriginalModel> {
  requireValue(object(selected));
  const original = await template(JSON.parse(JSON.stringify(selected))); // Capture before async credential lookup.
  const current = await template(await lab.call('modelcatalog.get', {id: original.id, signal}));
  requireValue(canonical(current) === canonical(original));
  return current; // No latest revision fallback, materialization, save or activation.
}
