import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type HealthScope = {workspaceId: string; environmentId: string};
export type HealthRead = {selectedScope: HealthScope; observation: JsonRecord; references: {
  protocolRunHref: string | null; protocolFrameHref: string | null;
  stations: {stationId: string; stationHref: string; runHref: string | null}[];
  alerts: {runId: string; runHref: string | null}[];
}};
type ObjectValue = Record<string, unknown>;
const statuses = ['Unknown', 'Healthy', 'Stale', 'Degraded', 'Unavailable', 'Disconnected'];
const connections = ['NeverConnected', 'Connected', 'Connecting', 'BootPending', 'BootRejected', 'Ready', 'Disconnected', 'Unknown'];
const object = (v: unknown): v is ObjectValue => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 4000;
const integer = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 2147483647;
const time = (v: unknown): v is string => typeof v === 'string' && full(v, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
  && Number.isFinite(Date.parse(v)) && new Date(v.slice(0, 19) + 'Z').toISOString().slice(0, 19) === v.slice(0, 19);
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the original source-labelled local health observation and selected scope.');
}
function source(v: unknown): asserts v is JsonRecord {
  requireValue(object(v) && statuses.includes(String(v.status)) && statuses.includes(String(v.observedStatus))
    && (v.observedAt === null || time(v.observedAt)) && text(v.meaning) && (v.status !== 'Healthy' || v.observedAt !== null));
}
function delivery(v: unknown, nextAttempt = false): void {
  requireValue(object(v) && v.state === 'NotConfigured' && v.attempts === 0 && (!nextAttempt || v.nextAttemptAt === null));
}
function observation(value: unknown, scope: HealthScope): JsonRecord {
  const top = ['revision', 'observedAt', 'controlApi', 'database', 'runner', 'protocol', 'stations', 'stationsLimit', 'stationsTruncated', 'capacity', 'workloads', 'alerts', 'alertsLimit', 'alertsTruncated', 'alertDelivery', 'delivery', 'uiStream', 'externalCsms', 'ocpi'];
  requireValue(object(value) && Object.keys(value).sort().join(',') === top.sort().join(',') && value.revision === 'local-health-observation@1' && time(value.observedAt));
  const v: JsonRecord = value;
  for (const k of ['controlApi', 'database', 'runner', 'protocol']) source(v[k]);
  const runner = v.runner, p = v.protocol;
  requireValue(typeof runner.enabled === 'boolean' && runner.staleAfterSeconds === 15);
  requireValue(!runner.enabled ? runner.status === 'Unavailable' && runner.observedStatus === 'Unavailable' : runner.observedAt === null
    ? runner.status === 'Unknown' && runner.observedStatus === 'Unknown' : ['Healthy', 'Stale'].includes(runner.status) && runner.observedStatus === 'Healthy');
  const fields = ['status', 'observedStatus', 'observedAt', 'meaning', 'responseKind', 'schemaValid', 'runId', 'frameSequence', 'epoch', 'evidenceState', 'heartbeatIntervalSeconds', 'runState', 'staleAfterSeconds'];
  requireValue(Object.keys(p).sort().join(',') === fields.sort().join(',') && ['Unknown', 'Healthy', 'Stale', 'Degraded'].includes(p.status)
    && ['Unknown', 'Healthy', 'Degraded'].includes(p.observedStatus) && (p.runId === null || id(p.runId)) && (p.runState === null || text(p.runState)));
  requireValue(p.heartbeatIntervalSeconds === null || integer(p.heartbeatIntervalSeconds) && p.heartbeatIntervalSeconds > 0);
  requireValue(p.staleAfterSeconds === (p.heartbeatIntervalSeconds === null ? 120 : Math.max(60, 2 * p.heartbeatIntervalSeconds + 30)));
  if (p.evidenceState === 'Retained original capture') {
    requireValue(id(p.runId) && typeof p.frameSequence === 'string' && full(p.frameSequence, /^[1-9][0-9]{0,18}$/)
      && BigInt(p.frameSequence) <= 9223372036854775807n && id(p.epoch) && time(p.observedAt)
      && ['CALLRESULT', 'CALLERROR'].includes(p.responseKind) && typeof p.schemaValid === 'boolean');
    requireValue(p.status === 'Stale' || p.status === p.observedStatus);
    requireValue(p.responseKind === 'CALLERROR' || !p.schemaValid ? p.observedStatus === 'Degraded' : true);
  } else requireValue(['No retained observation', 'Unavailable or unverified'].includes(p.evidenceState) && p.status === 'Unknown' && p.observedStatus === 'Unknown'
    && ['responseKind', 'schemaValid', 'frameSequence', 'epoch'].every(k => p[k] === null));
  requireValue(Array.isArray(v.stations) && v.stations.length <= 50 && v.stationsLimit === 50 && typeof v.stationsTruncated === 'boolean' && (!v.stationsTruncated || v.stations.length === 50));
  for (const s of v.stations) {
    requireValue(object(s) && id(s.id) && text(s.identity) && statuses.includes(String(s.status)) && connections.includes(String(s.currentConnectionState))
      && connections.includes(String(s.recordedConnectionState)) && (s.ownerLive === null || typeof s.ownerLive === 'boolean'));
    for (const k of ['runId', 'epoch']) requireValue(s[k] === null || id(s[k]));
    for (const k of ['observedAt', 'lastBootAt', 'lastHeartbeatAt', 'freshUntil']) requireValue(s[k] === null || time(s[k]));
    requireValue((s.registrationStatus === null || text(s.registrationStatus)) && text(s.meaning));
    for (const k of ['heartbeatIntervalSeconds', 'staleAfterSeconds']) requireValue(s[k] === null || integer(s[k]));
    if (s.status === 'Healthy' || s.currentConnectionState === 'Ready') requireValue(s.status === 'Healthy' && s.currentConnectionState === 'Ready' && s.ownerLive === true
      && s.registrationStatus === 'Accepted' && id(s.epoch) && id(s.runId) && time(s.observedAt) && time(s.freshUntil));
  }
  requireValue(new Set(v.stations.map((s: JsonRecord) => s.id)).size === v.stations.length);
  requireValue(object(v.workloads) && ['queued', 'running', 'recovering'].every(k => integer(v.workloads[k])) && text(v.workloads.meaning));
  requireValue(Array.isArray(v.alerts) && v.alerts.length <= 20 && v.alertsLimit === 20 && typeof v.alertsTruncated === 'boolean' && (!v.alertsTruncated || v.alerts.length === 20));
  for (const a of v.alerts) {
    requireValue(object(a) && id(a.runId) && a.id === a.runId && a.dedupKey === scope.workspaceId + '/' + scope.environmentId + '/' + a.runId + '/run-problem'
      && text(a.state) && text(a.code) && (a.observedAt === null || time(a.observedAt)));
    delivery(a.delivery, true);
  }
  requireValue(new Set(v.alerts.map((a: JsonRecord) => a.dedupKey)).size === v.alerts.length);
  delivery(v.delivery);
  requireValue(v.alertDelivery === 'Not configured' && v.uiStream === 'Manual refresh' && object(v.externalCsms) && v.externalCsms.status === 'Not enabled' && object(v.ocpi) && v.ocpi.status === 'Not enabled');
  const c = v.capacity;
  requireValue(object(c) && object(c.limits) && c.limits.executing === 2 && c.limits.online === 10 && text(c.meaning));
  for (const [k, names] of [['workspaceReservations', ['queued', 'executing', 'online', 'quarantined']], ['workspacePeaks', ['executing', 'online']]] as const)
    requireValue(object(c[k]) && names.every(name => integer((c[k] as ObjectValue)[name])));
  const u = c.environmentUsage;
  requireValue(object(u) && integer(u.uncertainRecords) && ['executingSeconds', 'onlineReservedSeconds'].every(k => typeof u[k] === 'number' && Number.isFinite(u[k]) && (u[k] as number) >= 0));
  return v;
}
export async function readHealth(lab: Client, scope: HealthScope, signal?: AbortSignal): Promise<HealthRead> {
  requireValue(object(scope) && Object.keys(scope).sort().join(',') === 'environmentId,workspaceId'
    && Object.values(scope).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  const selected = {...scope}; // Client context, never a server scope echo/permission.
  const v = observation(await lab.call('health.get', {signal}), selected);
  const base = '/w/' + encodeURIComponent(selected.workspaceId) + '/e/' + encodeURIComponent(selected.environmentId);
  const runHref = (id: string | null) => id === null ? null : base + '/runs/' + encodeURIComponent(id) + '?health=1';
  return {selectedScope: selected, observation: v, references: {
    protocolRunHref: runHref(v.protocol.runId), protocolFrameHref: v.protocol.frameSequence === null ? null : runHref(v.protocol.runId) + '#frame-' + v.protocol.frameSequence,
    stations: v.stations.map((s: JsonRecord) => ({stationId: s.id, stationHref: base + '/stations/' + encodeURIComponent(s.id), runHref: runHref(s.runId)})),
    alerts: v.alerts.map((a: JsonRecord) => ({runId: a.runId, runHref: runHref(a.runId)}))
  }}; // Generates local references only; no follow-up probes or notifications.
}
