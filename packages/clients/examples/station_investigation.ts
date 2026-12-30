import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type InvestigationScope = {workspaceId: string; environmentId: string};
export type StationInvestigation = JsonRecord & {scope: InvestigationScope; station: JsonRecord; configuration: JsonRecord; network: JsonRecord; history: JsonRecord; sessions: {href: string; meaning: string}};
type ObjectValue = Record<string, unknown>;
const connections = ['NeverConnected', 'Connected', 'Connecting', 'BootPending', 'BootRejected', 'Ready', 'Disconnected', 'Unknown'];
const object = (v: unknown): v is ObjectValue => !!v && typeof v === 'object' && !Array.isArray(v);
const keys = (v: ObjectValue, names: string[]) => Object.keys(v).sort().join(',') === [...names].sort().join(',');
const full = (v: string, pattern: RegExp) => pattern.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
const text = (v: unknown, max = 2000): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the original station, scope and source-labelled investigation observation.');
}
const utc = (v: unknown): v is string => typeof v === 'string' && full(v, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
  && Number.isFinite(Date.parse(v)) && new Date(v.slice(0, 19) + 'Z').toISOString().slice(0, 19) === v.slice(0, 19);
const timeKey = (v: string): bigint => {
  const fraction = /^\.([0-9]{1,6})/.exec(v.slice(19))?.[1] || '';
  return BigInt(Date.parse(v)) * 1000n + BigInt(fraction.padEnd(6, '0').slice(3));
};
function selectedScope(v: InvestigationScope): InvestigationScope {
  requireValue(object(v) && keys(v, ['workspaceId', 'environmentId']) && Object.values(v).every(item => typeof item === 'string' && full(item, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...v};
}
function configuration(c: unknown): void {
  requireValue(object(c) && keys(c, ['state', 'modelRevisionId', 'normalization', 'protocol', 'kind', 'name', 'firmwareVersion', 'evses', 'meaning']) && text(c.modelRevisionId, 128) && text(c.meaning));
  if (c.state === 'Unavailable') {requireValue(['normalization', 'protocol', 'kind', 'name', 'firmwareVersion', 'evses'].every(k => c[k] === null)); return;}
  requireValue(c.state === 'Available' && text(c.normalization) && c.protocol === 'OCPP 1.6J' && ['AC', 'DC', 'Custom'].includes(String(c.kind))
    && text(c.name, 100) && (c.firmwareVersion === null || text(c.firmwareVersion, 50)));
  requireValue(Array.isArray(c.evses) && c.evses.length === 1 && object(c.evses[0]) && keys(c.evses[0], ['evseId', 'connectors']) && c.evses[0].evseId === 1);
  const connectors = c.evses[0].connectors;
  requireValue(Array.isArray(connectors) && connectors.length === 1 && object(connectors[0]));
  const connector = connectors[0];
  requireValue(keys(connector, ['connectorId', 'ocpp16ConnectorId', 'connectorType', 'maxPowerKw', 'powerUnit']) && connector.connectorId === 1 && connector.ocpp16ConnectorId === 1
    && text(connector.connectorType, 64) && connector.powerUnit === 'kW' && typeof connector.maxPowerKw === 'number' && Number.isFinite(connector.maxPowerKw) && connector.maxPowerKw > 0 && connector.maxPowerKw <= 1000);
}
function observation(value: unknown, scope: InvestigationScope, stationId: string): StationInvestigation {
  requireValue(object(value) && keys(value, ['revision', 'scope', 'evaluatedAt', 'source', 'station', 'configuration', 'network', 'history', 'sessions', 'unavailable', 'commands'])
    && value.revision === 'local-station-investigation@1' && object(value.scope) && keys(value.scope, ['workspaceId', 'environmentId'])
    && value.scope.workspaceId === scope.workspaceId && value.scope.environmentId === scope.environmentId && value.source === 'Simulated' && utc(value.evaluatedAt));
  const station = value.station;
  requireValue(object(station) && keys(station, ['id', 'identity', 'archivedAt']) && station.id === stationId && text(station.identity, 64) && (station.archivedAt === null || utc(station.archivedAt)));
  configuration(value.configuration);
  const network = value.network;
  requireValue(object(network) && keys(network, ['state', 'recordedState', 'registrationStatus', 'epoch', 'runId', 'lastBootAt', 'lastHeartbeatAt', 'freshUntil', 'heartbeatIntervalSeconds', 'observedAt', 'uptimeSeconds', 'meaning'])
    && connections.includes(String(network.state)) && connections.includes(String(network.recordedState)) && network.uptimeSeconds === null && text(network.meaning));
  for (const k of ['lastBootAt', 'lastHeartbeatAt', 'freshUntil', 'observedAt']) requireValue(network[k] === null || utc(network[k]));
  for (const k of ['registrationStatus', 'epoch', 'runId']) requireValue(network[k] === null || text(network[k], 128));
  const interval = network.heartbeatIntervalSeconds;
  requireValue(interval === null || typeof interval === 'number' && Number.isInteger(interval) && interval >= 0 && interval <= 2147483647);
  const base = '/w/' + encodeURIComponent(scope.workspaceId) + '/e/' + encodeURIComponent(scope.environmentId), history = value.history;
  requireValue(object(history) && keys(history, ['matchedCount', 'returnedCount', 'limit', 'truncated', 'items', 'meaning'])
    && typeof history.matchedCount === 'number' && Number.isInteger(history.matchedCount) && history.matchedCount >= 0 && history.matchedCount <= 2147483647
    && history.limit === 10 && Array.isArray(history.items) && history.items.length === Math.min(10, history.matchedCount)
    && history.returnedCount === history.items.length && typeof history.truncated === 'boolean' && history.truncated === (history.matchedCount > history.items.length) && text(history.meaning));
  let previous: [bigint, string] | null = null;
  const seen = new Set<string>();
  for (const r of history.items) {
    requireValue(object(r) && keys(r, ['id', 'state', 'cleanup', 'gate', 'recordedGate', 'captureIntegrity', 'evidenceState', 'createdAt', 'finishedAt', 'runHref', 'logsHref'])
      && id(r.id) && ['Queued', 'Running', 'Passed', 'Failed', 'TimedOut', 'Cancelled', 'InfrastructureError', 'Skipped'].includes(String(r.state))
      && text(r.cleanup, 64) && ['Pending', 'Passed', 'Blocked'].includes(String(r.gate)) && ['Pending', 'Passed', 'Blocked'].includes(String(r.recordedGate))
      && text(r.captureIntegrity, 64) && ['Pending', 'Available', 'Expired'].includes(String(r.evidenceState)) && utc(r.createdAt) && (r.finishedAt === null || utc(r.finishedAt)));
    requireValue(r.runHref === base + '/runs/' + encodeURIComponent(r.id));
    const logs = base + '/traces?runId=' + encodeURIComponent(r.id) + '&stationId=' + encodeURIComponent(stationId);
    requireValue(r.evidenceState === 'Expired' ? r.gate === 'Blocked' && r.logsHref === null : r.logsHref === logs);
    const current: [bigint, string] = [timeKey(r.createdAt), r.id];
    requireValue(!seen.has(r.id) && (!previous || current[0] < previous[0] || current[0] === previous[0] && current[1] < previous[1]));
    seen.add(r.id); previous = current;
  }
  const sessions = value.sessions;
  requireValue(object(sessions) && keys(sessions, ['href', 'meaning']) && sessions.href === base + '/sessions?stationId=' + encodeURIComponent(stationId) && text(sessions.meaning));
  const unavailable = value.unavailable, ids = ['connector-observation', 'diagnostics', 'firmware-certificates', 'configuration-properties', 'energy-flow'];
  requireValue(Array.isArray(unavailable) && unavailable.length === ids.length);
  for (const [i, row] of unavailable.entries()) requireValue(object(row) && keys(row, ['id', 'title', 'meaning']) && row.id === ids[i] && text(row.title, 120) && text(row.meaning));
  const commands = value.commands;
  requireValue(object(commands) && keys(commands, ['state', 'actionIds', 'runAdmissionHref', 'meaning']) && commands.state === 'NotImplemented'
    && Array.isArray(commands.actionIds) && commands.actionIds.length === 0 && text(commands.meaning)
    && (commands.runAdmissionHref === null || commands.runAdmissionHref === base + '/runs?station=' + encodeURIComponent(stationId))
    && (commands.runAdmissionHref === null || station.archivedAt === null && object(value.configuration) && value.configuration.state === 'Available'));
  return value as StationInvestigation;
}
export async function inspectStation(lab: Client, scope: InvestigationScope, originalStationId: string, signal?: AbortSignal): Promise<StationInvestigation> {
  const selected = selectedScope(scope);
  requireValue(id(originalStationId), 'VALIDATION_FAILED');
  // One current read. Links and readiness metadata never authorize an action.
  return observation(await lab.call('stationinvestigation.get', {id: originalStationId, signal}), selected, originalStationId);
}
