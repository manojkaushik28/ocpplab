import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Client} from '../../../packages/clients/typescript/src/index';
import {listLocalTariffs, inspectTariff, previewAuthoredTariff, previewSessionCost, definitiveTotal, type TariffDefinition} from '../../../packages/clients/examples/test_tariffs';
import {authoredCostPreview} from '../../../packages/contracts/test_tariffs';

const scope = {workspaceId: 'owned', environmentId: 'local'};
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-authority'};
const id = '00000000-0000-4000-8000-000000000001@1';
const session = '00000000-0000-4000-8000-000000000002.3';
const definition: TariffDefinition = {format: 'local-test-tariff@1', name: 'Explicit local example', description: '', store: 'StationTest', protocol: 'OCPP 1.6J', currency: 'INR', validFrom: '2026-12-28T00:00:00Z', validUntil: null, components: [{kind: 'Energy', rate: '8.500000'}, {kind: 'ElapsedTime', rate: '60'}, {kind: 'Flat', rate: '1'}], tax: {mode: 'Exclusive', basisPoints: 1800}, calculationRevision: 'local-test-cost@1'};
const quantities = {energyWh: '1500', elapsedMs: '90000'};
const known = authoredCostPreview({definition, quantities});
const zero = authoredCostPreview({definition, quantities: {energyWh: '0', elapsedMs: '0'}}); // Flat remains explicit.
const tieDefinition = {...definition, components: [{kind: 'Energy', rate: '0.05'}, {kind: 'Flat', rate: '0.005'}], tax: {mode: 'Exclusive', basisPoints: 0}};
const tie = authoredCostPreview({definition: tieDefinition, quantities: {energyWh: '100'}});
const largeDefinition = {...definition, components: [{kind: 'Energy', rate: '999999'}], tax: {mode: 'Exclusive', basisPoints: 0}};
const large = authoredCostPreview({definition: largeDefinition, quantities: {energyWh: '9007199254740991'}});
const actualZeroDefinition = {...definition, components: [{kind: 'Energy', rate: '8.5'}], tax: {mode: 'Exclusive', basisPoints: 0}};
const actualZero = authoredCostPreview({definition: actualZeroDefinition, quantities: {energyWh: '0'}});
const resource = () => ({revisionId: id, familyId: id.split('@')[0], revision: 1, parentRevisionId: null, definition: known.definition, partyContext: {kind: 'WorkspaceTest', ...scope}, createdBy: 'controlled', createdAt: '2026-12-28T00:00:00Z', fingerprint: 'a'.repeat(64), availability: {revision: 1, state: 'Retired', retiredAt: '2026-12-29T00:00:00Z'}, currentHead: false});
const association = () => ({...resource(), definition: {format: 'local-test-tariff-association@1', name: 'Explicit association', description: '', store: 'StationTest', protocol: 'OCPP 1.6J', stationId: 'station-one', expectedStationRevision: 1, evseId: 1, connectorId: 1, tariffRevisionId: id, validFrom: definition.validFrom, validUntil: null}});
const window = () => ({revision: 'local-test-price-catalog@1', query: {store: 'StationTest', q: ''}, source: {store: 'StationTest', status: 'Available', meaning: 'Local fixture'}, items: Array.from({length: 200}, (_, index) => ({...resource(), revisionId: index === 0 ? id : '00000000-0000-4000-8000-' + String(index + 1).padStart(12, '0') + '@1', familyId: index === 0 ? id.split('@')[0] : '00000000-0000-4000-8000-' + String(index + 1).padStart(12, '0')})), matchedCount: 201, returnedCount: 200, limit: 200, truncated: true});
const unknown = () => ({revision: 'local-session-cost-preview@1', source: 'Simulated', calculationKind: 'RetrospectiveTest', sessionId: session, state: 'Unknown', reasonCodes: ['NO_ASSOCIATION'], association: null, tariff: null, basis: {scope: {...scope}, sessionId: session}, components: ['Energy', 'ElapsedTime', 'Flat'].map(kind => ({kind, state: 'NotConfigured', rate: null, amount: null, amountMinor: null, reasonCodes: [], line: null})), breakdown: null, evidenceFingerprint: 'b'.repeat(64), meaning: 'Not a bill'});
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const vectors = process.env.EVLAB_TARIFF_VECTORS_OUT;
assert(vectors?.startsWith(process.cwd() + '/.local/qualification/'));
fs.writeFileSync(vectors!, JSON.stringify({scope, id, session, definition, quantities, known, zero, tieDefinition, tie, largeDefinition, large, actualZeroDefinition, actualZero, resource: resource(), association: association(), window: window(), unknown: unknown()}) + '\n');

test('local bounded list and historical exact revision read never select a newer price or write', async () => {
  const calls: string[] = [];
  await transport(async (url, init) => {const u = new URL(String(url)); calls.push(init!.method!); if (u.pathname.endsWith('/test-tariffs')) {assert.equal(u.searchParams.get('store'), 'StationTest'); assert.equal(u.searchParams.get('q'), ''); return json(window());} assert(u.pathname.endsWith('/' + id)); return json(resource());}, async () => {
    const lab = new Client(config); const rows = await listLocalTariffs(lab, scope);
    assert.equal(rows.truncated, true); assert.equal(rows.matchedCount, 201);
    const selected = await inspectTariff(lab, scope, rows.items[0].revisionId);
    assert.equal(selected.availability.state, 'Retired'); assert.equal(selected.currentHead, false);
  }); assert.deepEqual(calls, ['GET', 'GET']);
});
test('actual authored contract result keeps decimal text, normalization and known 18.00 total', async () => {
  let calls = 0;
  await transport(async (url, init) => {calls++; assert(new URL(String(url)).pathname.endsWith('/test-tariffs/preview')); assert.equal(init!.method, 'POST'); assert.deepEqual(JSON.parse(String(init!.body)), {definition, quantities}); assert.equal((init!.headers as Record<string, string>)['Idempotency-Key'], undefined); return json(known);}, async () => {
    const value = await previewAuthoredTariff(new Client(config), definition, quantities);
    assert.equal(value.definition.components[0].rate, '8.5'); assert.equal(definitiveTotal(value), '18.00'); assert.equal(value.persisted, false); assert.equal(value.dispatched, false);
  }); assert.equal(calls, 1);
});
test('source arithmetic preserves per-line half-up ties, actual zero and large exact strings', async () => {
  for (const [d, q, value, expected] of [[tieDefinition, {energyWh: '100'}, tie, '0.02'], [actualZeroDefinition, {energyWh: '0'}, actualZero, '0.00'], [largeDefinition, {energyWh: '9007199254740991'}, large, large.breakdown.total]] as const) {
    let calls = 0; await transport(async () => {calls++; return json(value);}, async () => {assert.equal(definitiveTotal(await previewAuthoredTariff(new Client(config), d as TariffDefinition, q)), expected);}); assert.equal(calls, 1);
  }
  assert(large.breakdown.totalMinor.length > 16); assert.equal(tie.breakdown.components[0].tie, true); assert.equal(tie.breakdown.components[1].tie, true);
});
test('missing association sends explicit null and retains Unknown rather than a zero price', async () => {
  let calls = 0; await transport(async (url, init) => {calls++; assert(new URL(String(url)).pathname.endsWith('/' + session + '/cost-preview')); assert.deepEqual(JSON.parse(String(init!.body)), {associationRevisionId: null}); return json(unknown());}, async () => {const value = await previewSessionCost(new Client(config), scope, session); assert.equal(definitiveTotal(value), null); assert.deepEqual(value.reasonCodes, ['NO_ASSOCIATION']); assert.equal(value.components[0].state, 'NotConfigured');}); assert.equal(calls, 1);
});
test('partial Known component does not become a definitive total or hide Unknown reasons', async () => {
  const value = {...unknown(), reasonCodes: ['ENERGY_UNAVAILABLE'], association: association(), tariff: resource(), components: [{kind: 'Energy', state: 'Unknown', rate: '8.5', amount: null, amountMinor: null, reasonCodes: ['ENERGY_UNAVAILABLE'], line: null}, {kind: 'ElapsedTime', state: 'NotConfigured', rate: null, amount: null, amountMinor: null, reasonCodes: [], line: null}, {kind: 'Flat', state: 'Known', rate: '1', amount: '1.00', amountMinor: '100', reasonCodes: [], line: known.breakdown.components[2]}]};
  await transport(async (_url, init) => {assert.deepEqual(JSON.parse(String(init!.body)), {associationRevisionId: id}); return json(value);}, async () => {const observed = await previewSessionCost(new Client(config), scope, session, id); assert.equal(observed.components[2].amount, '1.00'); assert.equal(definitiveTotal(observed), null); assert.deepEqual(observed.reasonCodes, ['ENERGY_UNAVAILABLE']);});
});
test('scope, revision, original session and count mismatches reject after one read', async () => {
  const badResource = {...resource(), revisionId: id.replace('@1', '@2')};
  const badScope = {...resource(), partyContext: {kind: 'WorkspaceTest', ...scope, workspaceId: 'foreign'}};
  const badSession = {...unknown(), basis: {scope, sessionId: session.replace('.3', '.4')}};
  for (const [value, action] of [[badResource, (lab: Client) => inspectTariff(lab, scope, id)], [badScope, (lab: Client) => inspectTariff(lab, scope, id)], [{...window(), returnedCount: 2}, (lab: Client) => listLocalTariffs(lab, scope)], [badSession, (lab: Client) => previewSessionCost(lab, scope, session)]] as const) {
    let calls = 0; await transport(async () => {calls++; return json(value);}, async () => {await assert.rejects(action(new Client(config)), {code: 'INVALID_RESPONSE'});}); assert.equal(calls, 1);
  }
});
test('invalid numeric/exponent/terminal-newline inputs fail before token and fetch', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}});
  await transport(async () => {calls++; return json({});}, async () => {
    for (const rate of [8.5, '1e2', '1.0\n']) await assert.rejects(previewAuthoredTariff(lab, {...definition, components: [{kind: 'Flat', rate}]} as TariffDefinition, {}), {code: 'VALIDATION_FAILED'});
    for (const energyWh of [0, '1e2', '01', '1\n']) await assert.rejects(previewAuthoredTariff(lab, definition, {energyWh} as {energyWh: string}), {code: 'VALIDATION_FAILED'});
  }); assert.equal(calls, 0);
});
test('missing quantity remains an API validation error, never inserted as zero', async () => {
  let calls = 0; await transport(async (_url, init) => {calls++; assert.deepEqual(JSON.parse(String(init!.body)).quantities, {}); assert.throws(() => authoredCostPreview(JSON.parse(String(init!.body))), {code: 'VALIDATION_FAILED'}); return json({error: {code: 'VALIDATION_FAILED'}}, 400);}, async () => {await assert.rejects(previewAuthoredTariff(new Client(config), definition, {}), {code: 'VALIDATION_FAILED', status: 400});}); assert.equal(calls, 1);
});
test('access, expiry, missing source and transport uncertainty propagate without fallback', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [410, 'EVIDENCE_EXPIRED'], [503, 'STORAGE_UNAVAILABLE']] as const) {
    let calls = 0; await transport(async () => {calls++; return json({error: {code, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(previewSessionCost(new Client(config), scope, session), {code, status, requestId: 'controlled'});}); assert.equal(calls, 1);
  }
  const failure = Error('Controlled transport loss'); let calls = 0; await transport(async () => {calls++; throw failure;}, async () => {await assert.rejects(previewAuthoredTariff(new Client(config), definition, quantities), error => error === failure);}); assert.equal(calls, 1);
});
test('unknown totals, malformed minor strings and false no-write witnesses reject', async () => {
  for (const value of [{...known, persisted: true}, {...known, dispatched: true}, {...known, breakdown: {...known.breakdown, currency: 'USD'}}, {...known, breakdown: {...known.breakdown, totalMinor: 1800}}, {...known, breakdown: {...known.breakdown, total: '18.01'}}, {...known, breakdown: {...known.breakdown, tax: '2.75'}}]) {
    await transport(async () => json(value), async () => {await assert.rejects(previewAuthoredTariff(new Client(config), definition, quantities), {code: 'INVALID_RESPONSE'});});
  }
  assert.throws(() => definitiveTotal({...unknown(), breakdown: known.breakdown}), {code: 'INVALID_RESPONSE'});
  assert.throws(() => definitiveTotal({state: 'Unknown'}), {code: 'INVALID_RESPONSE'});
});
test('pre-aborted calls and credential mutation cannot replace selected scope/body', async () => {
  const abort = new AbortController(); abort.abort(); let calls = 0;
  await transport(async () => {calls++; return json({});}, async () => {await assert.rejects(previewAuthoredTariff(new Client({...config, token: () => {calls++; return config.token;}}), definition, quantities, abort.signal), {code: 'ABORTED'});}); assert.equal(calls, 0);
  const d = structuredClone(definition), q = {...quantities}, expected = {...scope};
  const lab = new Client({...config, token: async () => {d.components[0].rate = '999'; q.energyWh = '0'; expected.workspaceId = 'foreign'; return config.token;}});
  await transport(async (_url, init) => {assert.equal(JSON.parse(String(init!.body)).definition.components[0].rate, '8.500000'); assert.equal(JSON.parse(String(init!.body)).quantities.energyWh, '1500'); return json(known);}, async () => {await previewAuthoredTariff(lab, d, q);});
  expected.workspaceId = 'owned';
  await transport(async () => json(unknown()), async () => {const value = await previewSessionCost(lab, expected, session); assert.equal(value.basis.scope.workspaceId, 'owned');});
  assert.equal(expected.workspaceId, 'foreign');
});
