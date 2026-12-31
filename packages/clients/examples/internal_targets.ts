import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type TargetScope = {workspaceId: string; environmentId: string};
export type InternalTargetRead = {selectedScope: TargetScope; protocol: 'OCPP 1.6J'; observation: JsonRecord};
export type InternalTarget201Read = {selectedScope: TargetScope; protocol: 'OCPP 2.0.1'; observation: JsonRecord};
const definition16 = {runtime: 'owned-loopback', protocol: 'ocpp1.6', implementation: 'local-reference@1', policy: 'internal-r0@1'};
const context201 = {protocol: 'OCPP 2.0.1', baselineId: 'ocpp201-ed4-errata-2026-11-app15', profile: 'local-ocpp201-internal@1'};
const definition201 = {runtime: 'owned-loopback', protocol: 'ocpp2.0.1', implementation: 'local-reference201@1', policy: 'internal-201@1', baselineId: context201.baselineId, profile: context201.profile};
const object = (v: unknown): v is JsonRecord => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown, version201 = false): v is string => typeof v === 'string' && full(v, version201 ? /^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/ : /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
const keys = (v: JsonRecord, expected: string[]) => Object.keys(v).sort().join(',') === [...expected].sort().join(',');
const text = (v: unknown, maximum: number, clean = false): v is string => typeof v === 'string' && v.length > 0 && v.length <= maximum
  && !/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/u.test(v) && (!clean || !!v.trim() && !/[\u0000-\u001f\u007f]/.test(v));
function requireValue(value: unknown, code = 'INVALID_RESPONSE'): asserts value {
  if (!value) throw new LabError(code, 'Use the exact scoped internal target revision and its independent protocol policy.');
}
function scope(value: unknown): TargetScope {
  requireValue(object(value) && keys(value, ['workspaceId', 'environmentId']) && Object.values(value).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...value} as TargetScope;
}
async function target(value: unknown, selected: TargetScope, version201 = false): Promise<JsonRecord> {
  requireValue(object(value) && keys(value, ['revisionId', 'name', 'kind', 'definition', 'fingerprint', ...(version201 ? ['format', ...Object.keys(context201)] : [])])
    && id(value.revisionId, version201) && text(value.name, version201 ? 100 : 254, version201) && value.kind === 'internal' && object(value.definition)
    && typeof value.fingerprint === 'string' && full(value.fingerprint, /^[a-f0-9]{64}$/));
  const definition = version201 ? definition201 : definition16;
  requireValue(keys(value.definition, Object.keys(definition)) && Object.entries(definition).every(([key, expected]) => value.definition[key] === expected));
  if (version201) requireValue(value.format === 'local-ocpp201-target-resource@1' && Object.entries(context201).every(([key, expected]) => value[key] === expected));
  const prefix = [selected.workspaceId, selected.environmentId, value.revisionId, value.name, 'internal'];
  const original = version201 ? [...prefix, Object.fromEntries(Object.keys(value.definition).sort().map(key => [key, value.definition[key]]))]
    : [...prefix, ...['runtime', 'protocol', 'implementation', 'policy'].map(key => value.definition[key])];
  if (!globalThis.crypto?.subtle) throw new LabError('CLIENT_CONFIG', 'A runtime with Web Crypto SHA-256 is required for this example.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(original)));
  requireValue([...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, '0')).join('') === value.fingerprint);
  return value;
}
async function list(value: unknown, selected: TargetScope, version201 = false): Promise<JsonRecord> {
  requireValue(object(value) && Array.isArray(value.items));
  if (version201) {
    requireValue(keys(value, ['format', ...Object.keys(context201), 'items', 'matchedCount', 'returnedCount', 'truncated']) && value.format === 'local-ocpp201-target-list@1'
      && Object.entries(context201).every(([key, expected]) => value[key] === expected) && value.items.length <= 200
      && value.returnedCount === value.items.length && Number.isSafeInteger(value.matchedCount) && value.matchedCount >= value.items.length
      && typeof value.truncated === 'boolean' && value.truncated === (value.returnedCount < value.matchedCount));
  } else requireValue(keys(value, ['items', 'nextCursor']) && value.nextCursor === null);
  const seen = new Set<string>();
  for (const row of value.items) {await target(row, selected, version201); requireValue(!seen.has(row.revisionId)); seen.add(row.revisionId);}
  return value;
}
export async function readInternalTargets(lab: Client, selectedScope: TargetScope, signal?: AbortSignal): Promise<InternalTargetRead> {
  const selected = scope(selectedScope);
  return {selectedScope: selected, protocol: 'OCPP 1.6J', observation: await list(await lab.call('targets.list', {signal}), selected)};
}
export async function inspectInternalTarget(lab: Client, read: InternalTargetRead, originalRevisionId: string, signal?: AbortSignal): Promise<{selectedScope: TargetScope; protocol: 'OCPP 1.6J'; target: JsonRecord}> {
  requireValue(object(read) && keys(read, ['selectedScope', 'protocol', 'observation']) && read.protocol === 'OCPP 1.6J' && id(originalRevisionId), 'VALIDATION_FAILED');
  const captured = structuredClone(read), selected = scope(captured.selectedScope); await list(captured.observation, selected);
  const original = captured.observation.items.find((item: JsonRecord) => item.revisionId === originalRevisionId); requireValue(original, 'VALIDATION_FAILED');
  const current = await target(await lab.call('targets.get', {id: originalRevisionId, signal}), selected);
  // Both definitions already match the same exact closed policy above.
  requireValue(['revisionId', 'name', 'kind', 'fingerprint'].every(key => current[key] === original[key]));
  return {selectedScope: selected, protocol: 'OCPP 1.6J', target: current};
}
export async function readInternalTargets201(lab: Client, selectedScope: TargetScope, signal?: AbortSignal): Promise<InternalTarget201Read> {
  const selected = scope(selectedScope);
  return {selectedScope: selected, protocol: 'OCPP 2.0.1', observation: await list(await lab.call('targets201.list', {signal}), selected, true)};
}
export async function selectInternalTarget201(read: InternalTarget201Read, originalRevisionId: string): Promise<{selectedScope: TargetScope; protocol: 'OCPP 2.0.1'; target: JsonRecord}> {
  requireValue(object(read) && keys(read, ['selectedScope', 'protocol', 'observation']) && read.protocol === 'OCPP 2.0.1' && id(originalRevisionId, true), 'VALIDATION_FAILED');
  const captured = structuredClone(read), selected = scope(captured.selectedScope); await list(captured.observation, selected, true);
  const original = captured.observation.items.find((item: JsonRecord) => item.revisionId === originalRevisionId); requireValue(original, 'VALIDATION_FAILED');
  return {selectedScope: selected, protocol: 'OCPP 2.0.1', target: original};
}
