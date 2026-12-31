import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Validator, type Schema} from 'jsonschema';
import {Client} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {readHealth} from '../../../packages/clients/examples/health';
import {FLEET_CONNECTIONS} from '../../../packages/contracts/fleet_inventory';
const scope = {workspaceId: 'owned', environmentId: 'local'}, base = '/w/owned/e/local';
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
const now = '2026-12-28T01:00:00.000Z';
const station = (n = 1): any => ({id: 'station-' + n, identity: 'LAB-STATION-' + n, recordedConnectionState: 'NeverConnected', currentConnectionState: 'NeverConnected', runId: null, epoch: null, registrationStatus: null, lastBootAt: null, lastHeartbeatAt: null, heartbeatIntervalSeconds: null, freshUntil: null, observedAt: null, ownerLive: null, status: 'Unknown', staleAfterSeconds: null, meaning: 'No qualified current readiness'});
const alert = (n = 1): any => ({runId: 'problem-run-' + n, state: 'InfrastructureError', reason: 'ORIGINAL_CAPTURE_UNCONFIRMED', terminationReason: 'ORIGINAL_CAPTURE_UNCONFIRMED', cleanup: 'Uncertain', cleanupReason: 'OWNED_CLOSE_UNCONFIRMED', recoveryReason: null, observedAt: now, id: 'problem-run-' + n, code: 'ORIGINAL_CAPTURE_UNCONFIRMED', dedupKey: 'owned/local/problem-run-' + n + '/run-problem', delivery: {state: 'NotConfigured', attempts: 0, nextAttemptAt: null}, meaning: 'Original problem metadata only; no notification'});
function view(): any {
  const healthy = {status: 'Healthy', observedStatus: 'Healthy', observedAt: now, meaning: 'This completed observation only'};
  return {revision: 'local-health-observation@1', observedAt: now, controlApi: {...healthy}, database: {...healthy},
    runner: {status: 'Unknown', observedStatus: 'Unknown', observedAt: null, staleAfterSeconds: 15, enabled: true, meaning: 'No worker observation'},
    protocol: {status: 'Unknown', observedStatus: 'Unknown', responseKind: null, schemaValid: null, observedAt: null, staleAfterSeconds: 120, heartbeatIntervalSeconds: null, runId: null, frameSequence: null, epoch: null, evidenceState: 'No retained observation', runState: null, meaning: 'No retained response; no socket or uptime claim'},
    stations: [station()], stationsLimit: 50, stationsTruncated: false,
    capacity: {limits: {executing: 2, online: 10}, workspaceReservations: {queued: 2, executing: 1, online: 3, quarantined: 1}, workspacePeaks: {executing: 2, online: 3}, environmentUsage: {uncertainRecords: 1, executingSeconds: 5.25, onlineReservedSeconds: 8.75}, meaning: 'Workspace reservations and environment usage; not physical uptime or billing'},
    workloads: {queued: 1, running: 0, recovering: 1, meaning: 'All protocol versions within this environment'}, alerts: [alert()], alertsLimit: 20, alertsTruncated: false,
    alertDelivery: 'Not configured', delivery: {state: 'NotConfigured', attempts: 0, meaning: 'No operational delivery configured'}, uiStream: 'Manual refresh', externalCsms: {status: 'Not enabled'}, ocpi: {status: 'Not enabled'}};
}
function retained(): any {const value = view(); Object.assign(value.protocol, {status: 'Healthy', observedStatus: 'Healthy', responseKind: 'CALLRESULT', schemaValid: true, observedAt: '2026-12-28T00:59:00.000Z', staleAfterSeconds: 150, heartbeatIntervalSeconds: 60, runId: 'original-run', frameSequence: '9007199254740993', epoch: 'original-epoch', evidenceState: 'Retained original capture', runState: 'Passed'}); return value;}
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const op = OPERATIONS.find(op => op.id === 'health.get')!;
function contract(value: unknown) {assert.equal(new Validator().validate(value, op.response as unknown as Schema).valid, true, 'ACTUAL_RELEASED_HEALTH_SCHEMA_REQUIRED');}
[view(), retained()].forEach(contract);
const vectorPath = process.env.EVLAB_HEALTH_VECTORS_OUT;
assert(vectorPath?.startsWith(process.cwd() + '/.local/qualification/'));
fs.writeFileSync(vectorPath!, JSON.stringify({scope, base, normal: view(), retained: retained()}) + '\n');

test('one scoped actual SDK GET returns unchanged health plus separately labelled caller context/references', async () => {
  assert.equal(op.method, 'GET'); assert.equal(op.capability, 'read'); assert.equal(op.path, 'health'); let calls = 0;
  await transport(async (url, init) => {calls++; assert.equal(new URL(String(url)).pathname, '/v1/workspaces/owned/environments/local/health'); assert.equal(new URL(String(url)).search, ''); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(view());}, async () => {
    const result = await readHealth(new Client(config), scope); assert.deepEqual(result.observation, view()); assert.deepEqual(result.selectedScope, scope); assert.equal('scope' in result.observation, false); assert.equal(result.references.protocolFrameHref, null); assert.equal(result.references.stations[0].stationHref, base + '/stations/station-1');
  }); assert.equal(calls, 1);
});
test('missing, stale and deliberately disabled worker observations remain independent from protocol/database', async () => {
  const stale = retained(); Object.assign(stale.runner, {status: 'Stale', observedStatus: 'Healthy', observedAt: '2026-12-28T00:00:00.000Z'});
  const disabled = view(); Object.assign(disabled.runner, {enabled: false, status: 'Unavailable', observedStatus: 'Unavailable'});
  for (const value of [view(), stale, disabled]) {contract(value); await transport(async () => json(value), async () => {const observed = (await readHealth(new Client(config), scope)).observation; assert.deepEqual(observed.runner, value.runner); assert.equal(observed.database.status, 'Healthy'); assert.equal(observed.protocol.status, value.protocol.status);});}
});
test('fresh Degraded and historical Stale/Degraded preserve envelope validity and source times without clock recomputation', async () => {
  const degraded = retained(); Object.assign(degraded.protocol, {status: 'Degraded', observedStatus: 'Degraded', responseKind: 'CALLERROR', schemaValid: true});
  const stale = structuredClone(degraded); stale.protocol.status = 'Stale'; stale.protocol.observedAt = '2026-12-28T00:00:00.000Z';
  for (const value of [degraded, stale]) {contract(value); await transport(async () => json(value), async () => {const read = await readHealth(new Client(config), scope); assert.deepEqual(read.observation.protocol, value.protocol); assert.equal(read.observation.protocol.observedStatus, 'Degraded'); assert.equal(read.observation.protocol.schemaValid, true); assert.equal(read.references.protocolFrameHref, base + '/runs/original-run?health=1#frame-9007199254740993');});}
});
test('pending/unknown qualified response and historical accepted station boot are not current Ready', async () => {
  const value = retained(); Object.assign(value.protocol, {status: 'Unknown', observedStatus: 'Unknown'}); Object.assign(value.stations[0], {recordedConnectionState: 'Ready', currentConnectionState: 'Unknown', registrationStatus: 'Accepted', ownerLive: false, runId: 'original-run', epoch: 'original-epoch', lastBootAt: '2026-12-27T00:00:00Z'}); contract(value);
  await transport(async () => json(value), async () => {const read = await readHealth(new Client(config), scope); assert.equal(read.observation.protocol.status, 'Unknown'); assert.equal(read.observation.stations[0].recordedConnectionState, 'Ready'); assert.equal(read.observation.stations[0].status, 'Unknown'); assert.equal(read.observation.stations[0].ownerLive, false);});
});
test('expired or unverified response keeps metadata but no qualified frame and cannot become green', async () => {
  const unavailable = view(); Object.assign(unavailable.protocol, {evidenceState: 'Unavailable or unverified', runId: 'original-run', runState: 'Passed', observedAt: '2026-12-27T00:00:00Z'}); contract(unavailable);
  await transport(async () => json(unavailable), async () => {const read = await readHealth(new Client(config), scope); assert.equal(read.references.protocolFrameHref, null); assert.equal(read.references.protocolRunHref, base + '/runs/original-run?health=1'); assert.equal(read.observation.protocol.observedAt, unavailable.protocol.observedAt);});
  for (const change of [{status: 'Healthy'}, {frameSequence: '1'}]) await transport(async () => json({...unavailable, protocol: {...unavailable.protocol, ...change}}), async () => {await assert.rejects(readHealth(new Client(config), scope), {code: 'INVALID_RESPONSE'});});
});
test('current healthy station requires original owner/readiness facts but grants no further action', async () => {
  const value = retained(); Object.assign(value.stations[0], {currentConnectionState: 'Ready', recordedConnectionState: 'Ready', status: 'Healthy', ownerLive: true, registrationStatus: 'Accepted', runId: 'original-run', epoch: 'original-epoch', observedAt: value.observedAt, freshUntil: '2026-12-28T01:02:00Z', heartbeatIntervalSeconds: 60, staleAfterSeconds: 150}); contract(value); let calls = 0;
  await transport(async () => {calls++; return json(value);}, async () => {const read = await readHealth(new Client(config), scope); assert.equal(read.references.stations[0].runHref, base + '/runs/original-run?health=1'); assert.equal(read.observation.stations[0].status, 'Healthy');}); assert.equal(calls, 1); assert(FLEET_CONNECTIONS.includes('Ready'));
  for (const ownerLive of [false, null]) await transport(async () => json({...value, stations: [{...value.stations[0], ownerLive}]}), async () => {await assert.rejects(readHealth(new Client(config), scope), {code: 'INVALID_RESPONSE'});});
});
test('fifty stations/twenty alert bounds and dedup metadata preserve zero delivery, not complete totals', async () => {
  const value = view(); value.stations = Array.from({length: 50}, (_, i) => station(i + 1)); value.alerts = Array.from({length: 20}, (_, i) => alert(i + 1)); value.stationsTruncated = value.alertsTruncated = true; contract(value);
  let calls = 0; await transport(async () => {calls++; return json(value);}, async () => {const lab = new Client(config), first = await readHealth(lab, scope), second = await readHealth(lab, scope); assert.deepEqual(first.references, second.references); assert.equal(first.observation.alerts[0].terminationReason, 'ORIGINAL_CAPTURE_UNCONFIRMED'); assert.equal(first.observation.alerts[0].cleanupReason, 'OWNED_CLOSE_UNCONFIRMED'); assert.equal(first.observation.delivery.attempts, 0);}); assert.equal(calls, 2);
  await transport(async () => json({...value, stations: [...value.stations, station(51)]}), async () => {await assert.rejects(readHealth(new Client(config), scope), {code: 'INVALID_RESPONSE'});});
});
test('workspace capacity and environment duration/uncertainty remain original operational metadata, not uptime', async () => {
  await transport(async () => json(view()), async () => {const observed = (await readHealth(new Client(config), scope)).observation; assert.equal(observed.capacity.workspaceReservations.online, 3); assert.equal(observed.workloads.running, 0); assert.equal(observed.capacity.environmentUsage.uncertainRecords, 1); assert.equal(observed.capacity.environmentUsage.executingSeconds, 5.25); assert.deepEqual(observed.capacity.limits, {executing: 2, online: 10});});
});
test('foreign alert dedup scope, unsafe identifiers and inconsistent delivery are refused before references', async () => {
  const cases: any[] = [];
  for (const mutate of [(v: any) => {v.alerts[0].dedupKey = 'foreign/local/problem-run-1/run-problem';}, (v: any) => {v.stations[0].id = '../foreign';}, (v: any) => {v.protocol.runId = 'https://external.invalid/run';}, (v: any) => {v.alerts[0].delivery.attempts = 1;}, (v: any) => {v.delivery.state = 'Delivered';}, (v: any) => {v.alerts.push(v.alerts[0]);}]) {const v = view(); mutate(v); cases.push(v);}
  for (const value of cases) await transport(async () => json(value), async () => {await assert.rejects(readHealth(new Client(config), scope), {code: 'INVALID_RESPONSE'});});
});
test('missing observations, false healthy worker, invalid sequence and unsupported source fields reject', async () => {
  const cases: any[] = [null, {...view(), scope: {workspaceId: 'foreign'}}, {...view(), runner: {...view().runner, status: 'Healthy'}}, {...retained(), protocol: {...retained().protocol, frameSequence: '0'}}, {...retained(), protocol: {...retained().protocol, frameSequence: '9223372036854775808'}}];
  const absent = view(); delete absent.protocol.observedAt; cases.push(absent);
  for (const value of cases) await transport(async () => json(value), async () => {await assert.rejects(readHealth(new Client(config), scope), {code: 'INVALID_RESPONSE'});});
});
test('access and unavailable metrics errors propagate without invented target failure or hidden retry', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(readHealth(new Client(config), scope), {code, status, requestId: 'controlled'});}); assert.equal(calls, 1);}
  const failure = Error('Controlled metrics outage'); let calls = 0;
  await transport(async () => {calls++; if (calls === 1) return json(view()); throw failure;}, async () => {const lab = new Client(config), original = await readHealth(lab, scope); await assert.rejects(readHealth(lab, scope), error => error === failure); assert.equal(original.observation.controlApi.status, 'Healthy');}); assert.equal(calls, 2);
});
test('invalid scope/pre-aborted request makes no token/fetch call; later mutation cannot retarget references', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}}), abort = new AbortController(); abort.abort();
  await transport(async () => {calls++; return json({});}, async () => {await assert.rejects(readHealth(lab, {...scope, workspaceId: '../foreign'}), {code: 'VALIDATION_FAILED'}); await assert.rejects(readHealth(lab, scope, abort.signal), {code: 'ABORTED'});}); assert.equal(calls, 0);
  const selected = {...scope}, delayed = new Client({...config, token: async () => {selected.workspaceId = 'foreign'; return config.token;}});
  await transport(async () => json(view()), async () => {const read = await readHealth(delayed, selected); assert.deepEqual(read.selectedScope, scope); assert.equal(read.references.alerts[0].runHref, base + '/runs/problem-run-1?health=1');});
});
