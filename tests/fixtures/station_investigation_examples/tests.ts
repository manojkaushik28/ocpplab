import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Validator, type Schema} from 'jsonschema';
import {Client} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {inspectStation} from '../../../packages/clients/examples/station_investigation';
import {ORIGINAL_MODEL_TEMPLATES} from '../../../packages/contracts/model_catalog';
import {FLEET_CONNECTIONS} from '../../../packages/contracts/fleet_inventory';
const scope = {workspaceId: 'owned', environmentId: 'local'};
const stationId = 'original-station';
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
const base = '/w/owned/e/local';
const now = '2026-12-28T00:01:00.000Z';
function view(count = 1): any {
  const model = ORIGINAL_MODEL_TEMPLATES[0].definition;
  const items = Array.from({length: Math.min(10, count)}, (_, i) => {
    const id = 'original-run-' + (count - i), createdAt = '2026-12-28T00:00:00.' + String(count - i).padStart(6, '0') + '+00:00';
    return {id, state: 'Passed', cleanup: 'Complete', gate: 'Passed', recordedGate: 'Passed', captureIntegrity: 'Complete', evidenceState: 'Available', createdAt, finishedAt: now, runHref: base + '/runs/' + id, logsHref: base + '/traces?runId=' + id + '&stationId=' + stationId};
  });
  return {revision: 'local-station-investigation@1', scope: {...scope}, evaluatedAt: now, source: 'Simulated', station: {id: stationId, identity: 'INV-original', archivedAt: null},
    configuration: {state: 'Available', modelRevisionId: 'original-model@1', normalization: 'Stored', protocol: 'OCPP 1.6J', kind: model.kind, name: model.name, firmwareVersion: model.firmwareVersion, evses: structuredClone(model.evses), meaning: 'Declared immutable virtual configuration, not measured power'},
    network: {state: 'Disconnected', recordedState: 'Ready', registrationStatus: 'Accepted', epoch: 'original-epoch', runId: 'original-run-1', lastBootAt: '2026-12-27T00:00:00.000Z', lastHeartbeatAt: '2026-12-27T00:00:10.000Z', freshUntil: '2026-12-27T00:00:20.000Z', heartbeatIntervalSeconds: 10, observedAt: '2026-12-27T00:00:11.000Z', uptimeSeconds: null, meaning: 'Current readiness and historical captures are separate; no physical uptime'},
    history: {matchedCount: count, returnedCount: items.length, limit: 10, truncated: count > items.length, items, meaning: 'Newest ten OCPP 1.6J metadata records, including expired evidence'},
    sessions: {href: base + '/sessions?stationId=' + stationId, meaning: 'Scoped retained original attempts, not an export grant'},
    unavailable: ['connector-observation', 'diagnostics', 'firmware-certificates', 'configuration-properties', 'energy-flow'].map(id => ({id, title: id, meaning: 'No actual device observation captured'})),
    commands: {state: 'NotImplemented', actionIds: [], runAdmissionHref: null, meaning: 'No selected device commands; separate authorized internal-run workflow'}};
}
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const op = OPERATIONS.find(op => op.id === 'stationinvestigation.get')!;
const schema = op.response as unknown as Schema;
function contract(value: unknown) {const result = new Validator().validate(value, schema); assert.equal(result.valid, true, 'ACTUAL_RELEASED_INVESTIGATION_RESPONSE_SCHEMA_REQUIRED');}
const vectors = process.env.EVLAB_INVESTIGATION_VECTORS_OUT;
assert(vectors?.startsWith(process.cwd() + '/.local/qualification/'));
const originals = [view(), view(0), view(12)]; originals.forEach(contract);
fs.writeFileSync(vectors!, JSON.stringify({scope, stationId, base, normal: originals[0], empty: originals[1], bounded: originals[2]}) + '\n');

test('original station/scope read uses one actual SDK GET with source contract metadata intact', async () => {
  assert.equal(op.method, 'GET'); assert.equal(op.capability, 'read'); assert.equal(op.path, 'stations/{id}/investigation');
  let calls = 0; await transport(async (url, init) => {calls++; const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/stations/' + stationId + '/investigation'); assert.equal(u.search, ''); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); assert.equal((init!.headers as Record<string, string>)['Idempotency-Key'], undefined); return json(view());}, async () => {const value = await inspectStation(new Client(config), scope, stationId); assert.deepEqual(value, view()); assert.deepEqual(value.configuration.evses, ORIGINAL_MODEL_TEMPLATES[0].definition.evses);}); assert.equal(calls, 1);
});
test('historical Ready/Accepted boot does not replace current Disconnected or fabricate uptime', async () => {
  await transport(async () => json(view()), async () => {const value = await inspectStation(new Client(config), scope, stationId); assert.equal(value.network.state, 'Disconnected'); assert.equal(value.network.recordedState, 'Ready'); assert.equal(value.network.registrationStatus, 'Accepted'); assert.equal(value.network.uptimeSeconds, null);});
  const ready = view(); ready.network.state = 'Ready'; ready.network.freshUntil = '2026-12-28T00:02:00.000Z'; contract(ready);
  await transport(async () => json(ready), async () => {assert.equal((await inspectStation(new Client(config), scope, stationId)).network.state, 'Ready');}); assert(FLEET_CONNECTIONS.includes('Ready'));
});
test('missing telemetry, model firmware and no-run history stay null or empty rather than defaults', async () => {
  const missing = view(0); missing.configuration.firmwareVersion = null; missing.network.state = 'NeverConnected'; missing.network.recordedState = 'NeverConnected';
  for (const k of ['registrationStatus', 'epoch', 'runId', 'lastBootAt', 'lastHeartbeatAt', 'freshUntil', 'heartbeatIntervalSeconds', 'observedAt']) missing.network[k] = null;
  contract(missing);
  await transport(async () => json(missing), async () => {const value = await inspectStation(new Client(config), scope, stationId); assert.equal(value.network.lastBootAt, null); assert.equal(value.network.heartbeatIntervalSeconds, null); assert.equal(value.configuration.firmwareVersion, null); assert.deepEqual(value.history.items, []); assert.equal(value.history.matchedCount, 0);});
});
test('unavailable saved model never becomes a generic definition or another protocol', async () => {
  const missing = view(); missing.configuration.state = 'Unavailable'; missing.configuration.modelRevisionId = 'unavailable-original@1';
  for (const k of ['normalization', 'protocol', 'kind', 'name', 'firmwareVersion', 'evses']) missing.configuration[k] = null;
  contract(missing);
  await transport(async () => json(missing), async () => {const result = await inspectStation(new Client(config), scope, stationId); assert.equal(result.configuration.protocol, null); assert.equal(result.configuration.evses, null);});
  const invented = structuredClone(missing); invented.configuration.protocol = 'OCPP 1.6J';
  await transport(async () => json(invented), async () => {await assert.rejects(inspectStation(new Client(config), scope, stationId), {code: 'INVALID_RESPONSE'});});
});
test('newest-ten preserves exact retained metadata count and sub-millisecond ordering without paging', async () => {
  let calls = 0; await transport(async () => {calls++; return json(view(12));}, async () => {const result = await inspectStation(new Client(config), scope, stationId); assert.equal(result.history.matchedCount, 12); assert.equal(result.history.returnedCount, 10); assert.equal(result.history.truncated, true); assert.equal(result.history.items[0].id, 'original-run-12'); assert.equal(result.history.items[9].id, 'original-run-3');}); assert.equal(calls, 1);
  const offset = view(2); offset.history.items[0].createdAt = '2026-12-28T00:00:00.000002Z'; offset.history.items[1].createdAt = '2026-12-28T05:30:00.000001+05:30'; contract(offset);
  await transport(async () => json(offset), async () => {assert.deepEqual((await inspectStation(new Client(config), scope, stationId)).history.items, offset.history.items);});
});
test('expired evidence retains Passed execution and original Passed gate while current gate is Blocked and logs absent', async () => {
  const expired = view(); Object.assign(expired.history.items[0], {evidenceState: 'Expired', gate: 'Blocked', logsHref: null}); contract(expired);
  await transport(async () => json(expired), async () => {const r = (await inspectStation(new Client(config), scope, stationId)).history.items[0]; assert.equal(r.state, 'Passed'); assert.equal(r.recordedGate, 'Passed'); assert.equal(r.gate, 'Blocked'); assert.equal(r.logsHref, null); assert.equal(r.runHref, base + '/runs/original-run-1');});
  for (const changes of [{gate: 'Passed'}, {logsHref: view().history.items[0].logsHref}]) await transport(async () => json({...expired, history: {...expired.history, items: [{...expired.history.items[0], ...changes}]}}), async () => {await assert.rejects(inspectStation(new Client(config), scope, stationId), {code: 'INVALID_RESPONSE'});});
});
test('same-scope relative links are data only and cannot trigger read or admission follow-ups', async () => {
  const value = view(); value.commands.runAdmissionHref = base + '/runs?station=' + stationId; contract(value); let calls = 0;
  await transport(async () => {calls++; return json(value);}, async () => {const result = await inspectStation(new Client(config), scope, stationId); assert.equal(result.commands.state, 'NotImplemented'); assert.deepEqual(result.commands.actionIds, []); assert.equal(result.sessions.href, base + '/sessions?stationId=' + stationId);}); assert.equal(calls, 1);
});
test('foreign scope/station, origin redirects, mismatched run IDs and cross-station queries reject', async () => {
  const cases: any[] = [{...view(), scope: {...scope, workspaceId: 'foreign'}}, {...view(), station: {...view().station, id: 'other'}}];
  for (const mutate of [(v: any) => {v.sessions.href = 'https://external.invalid/sessions';}, (v: any) => {v.history.items[0].runHref = '/w/foreign/e/local/runs/original-run-1';}, (v: any) => {v.history.items[0].logsHref = base + '/traces?runId=other&stationId=' + stationId;}, (v: any) => {v.history.items[0].logsHref = base + '/traces?runId=original-run-1&stationId=other';}, (v: any) => {v.commands.runAdmissionHref = base + '/runs?station=other';}]) {const v = view(); mutate(v); cases.push(v);}
  for (const value of cases) await transport(async () => json(value), async () => {await assert.rejects(inspectStation(new Client(config), scope, stationId), {code: 'INVALID_RESPONSE'});});
});
test('inconsistent totals, duplicate/unsorted/extra history and unavailable telemetry inventing success reject', async () => {
  const cases: any[] = [{...view(12), history: {...view(12).history, returnedCount: 9}}, {...view(12), history: {...view(12).history, truncated: false}}, {...view(), network: {...view().network, uptimeSeconds: 10}}, {...view(), targetConfiguration: {url: 'must-not-return'}}];
  const duplicate = view(2); duplicate.history.items[1] = duplicate.history.items[0]; cases.push(duplicate);
  const unsorted = view(2); unsorted.history.items.reverse(); cases.push(unsorted);
  const extra = view(12); extra.history.items.push(extra.history.items[0]); extra.history.returnedCount = 11; cases.push(extra);
  for (const value of cases) await transport(async () => json(value), async () => {await assert.rejects(inspectStation(new Client(config), scope, stationId), {code: 'INVALID_RESPONSE'});});
});
test('archived station remains readable with missing commands and no eligible admission link', async () => {
  const archived = view(); archived.station.archivedAt = '2026-12-28T00:00:00.123456+00:00'; contract(archived);
  await transport(async () => json(archived), async () => {assert.equal((await inspectStation(new Client(config), scope, stationId)).station.archivedAt, archived.station.archivedAt);});
  archived.commands.runAdmissionHref = base + '/runs?station=' + stationId;
  await transport(async () => json(archived), async () => {await assert.rejects(inspectStation(new Client(config), scope, stationId), {code: 'INVALID_RESPONSE'});});
});
test('input validation and pre-aborted reads perform no token lookup or fetch', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}}), abort = new AbortController(); abort.abort();
  await transport(async () => {calls++; return json({});}, async () => {for (const id of ['', stationId + '\n', '../other']) await assert.rejects(inspectStation(lab, scope, id), {code: 'VALIDATION_FAILED'}); await assert.rejects(inspectStation(lab, scope, stationId, abort.signal), {code: 'ABORTED'});}); assert.equal(calls, 0);
});
test('access/source expiry/storage errors and read uncertainty never fall back to historical success', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(inspectStation(new Client(config), scope, stationId), {code, status, requestId: 'controlled'});}); assert.equal(calls, 1);}
  const failure = Error('Controlled read loss'); let calls = 0;
  await transport(async () => {calls++; if (calls === 1) return json(view()); throw failure;}, async () => {const lab = new Client(config), original = await inspectStation(lab, scope, stationId); await assert.rejects(inspectStation(lab, scope, stationId), error => error === failure); assert.equal(original.station.id, stationId);}); assert.equal(calls, 2);
});
test('scope snapshot survives a delayed credential callback without inventing authority', async () => {
  const selected = {...scope}; const lab = new Client({...config, token: async () => {selected.workspaceId = 'other'; return config.token;}});
  await transport(async () => json(view()), async () => {assert.deepEqual((await inspectStation(lab, selected, stationId)).scope, scope);}); assert.equal(selected.workspaceId, 'other');
});
