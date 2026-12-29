import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Client} from '../../../packages/clients/typescript/src/index';
import {listStationCatalogs, inspectStationCatalog} from '../../../packages/clients/examples/authorization_catalog';
import {authorizationInput} from '../../../packages/contracts/authorization_catalog';
const family = '00000000-0000-4000-8000-000000000001';
const id = family + '@2';
const config = {baseUrl: 'http://127.0.0.1:1', workspaceId: 'owned', environmentId: 'local', token: 'controlled-not-account-authority'};
const definition = authorizationInput({revision: 'local-authorization-catalog@1', name: 'Original synthetic fixture', description: 'No physical identifiers', store: 'StationTest', protocol: 'OCPP 1.6J', cacheEnabled: false, entries: [{alias: 'lab_invalid', status: 'Invalid', concurrency: 'single-active'}, {alias: 'lab_accepted', status: 'Accepted', concurrency: 'single-active', expiresAt: '2020-01-01T00:00:00.000Z'}, {alias: 'lab_blocked', status: 'Blocked', concurrency: 'single-active'}]});
const resource = (revision = 2) => ({revisionId: family + '@' + revision, familyId: family, revision, parentRevisionId: revision === 1 ? null : family + '@' + (revision - 1), definition: structuredClone(definition), createdBy: 'controlled', createdAt: '2026-12-28T00:00:00.000Z', fingerprint: 'a'.repeat(64)});
const window = (q = '', count = 2) => ({revision: 'local-authorization-catalog@1', query: {store: 'StationTest', q}, source: {store: 'StationTest', status: 'Available', meaning: 'Synthetic fixture definitions only'}, items: Array.from({length: Math.min(200, count)}, (_, n) => resource(n + 1)), matchedCount: count, returnedCount: Math.min(200, count), limit: 200, truncated: count > 200});
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const vectors = process.env.EVLAB_AUTH_CATALOG_VECTORS_OUT;
assert(vectors?.startsWith(process.cwd() + '/.local/qualification/'));
fs.writeFileSync(vectors!, JSON.stringify({id, family, definition, resource: resource(), first: resource(1), window: window(), truncated: window('', 201), empty: window('', 0)}) + '\n');

test('scoped list and exact immutable revision issue only two GETs with no write key', async () => {
  const calls: {url: URL; method: string}[] = [];
  await transport(async (url, init) => {const u = new URL(String(url)); calls.push({url: u, method: init!.method!}); assert.equal(init?.body, undefined); assert.equal((init!.headers as Record<string, string>)['Idempotency-Key'], undefined); return json(u.pathname.endsWith('/' + id) ? resource() : window('Original'));}, async () => {
    const lab = new Client(config); const listed = await listStationCatalogs(lab, ' Original ');
    assert.equal(listed.items.length, 2); assert.equal((await inspectStationCatalog(lab, id)).revisionId, id);
  }); assert.deepEqual(calls.map(c => c.method), ['GET', 'GET']);
  for (const {url} of calls) assert(url.pathname.startsWith('/v1/workspaces/owned/environments/local/authorization-catalogs'));
  assert.equal(calls[0].url.searchParams.get('store'), 'StationTest'); assert.equal(calls[0].url.searchParams.get('q'), 'Original'); assert.equal(calls[1].url.search, '');
});
test('canonical synthetic aliases and past expiry remain definitions, not derived live statuses', async () => {
  await transport(async () => json(resource()), async () => {
    const observed = await inspectStationCatalog(new Client(config), id);
    assert.deepEqual(observed.definition.entries, definition.entries);
    assert.deepEqual(observed.definition.entries.map(e => e.alias), ['LAB_ACCEPTED', 'LAB_BLOCKED', 'LAB_INVALID']);
    assert.equal(observed.definition.entries[0].status, 'Accepted'); assert.equal(observed.definition.entries[0].expiresAt, '2020-01-01T00:00:00.000Z'); assert.equal(observed.definition.cacheEnabled, false);
    assert.equal('scope' in observed, false); assert.equal('wireIdentifier' in observed, false);
  });
});
test('empty Available store and newest-200 truncation retain different exact denominators', async () => {
  for (const count of [0, 201]) {let calls = 0;
    await transport(async () => {calls++; return json(window('', count));}, async () => {const observed = await listStationCatalogs(new Client(config)); assert.equal(observed.matchedCount, count); assert.equal(observed.items.length, Math.min(200, count)); assert.equal(observed.truncated, count > 200);}); assert.equal(calls, 1);
  }
});
test('original first revision never follows a newer revision, family or malformed parent', async () => {
  await transport(async () => json(resource(1)), async () => {const old = await inspectStationCatalog(new Client(config), family + '@1'); assert.equal(old.parentRevisionId, null);});
  for (const value of [resource(3), {...resource(), familyId: family.replace(/1$/, '2')}, {...resource(), parentRevisionId: family + '@9'}, null]) {
    let calls = 0; await transport(async () => {calls++; return json(value);}, async () => {await assert.rejects(inspectStationCatalog(new Client(config), id), {code: 'INVALID_RESPONSE'});}); assert.equal(calls, 1);
  }
});
test('unavailable store, changed search, inconsistent counts and invented cursor reject', async () => {
  for (const value of [{...window(), source: {...window().source, status: 'NotImplemented'}, matchedCount: null}, {...window(), query: {store: 'ProxyTest', q: ''}}, {...window(), query: {store: 'StationTest', q: 'foreign'}}, {...window(), returnedCount: 1}, {...window(), truncated: true}, {...window(), items: [resource(), resource()]}, {...window(), nextCursor: 'invented'}]) {
    let calls = 0; await transport(async () => {calls++; return json(value);}, async () => {await assert.rejects(listStationCatalogs(new Client(config)), {code: 'INVALID_RESPONSE'});}); assert.equal(calls, 1);
  }
});
test('non-synthetic aliases, duplicates, derived statuses and raw fields cannot become a checked definition', async () => {
  const bad = [
    {...definition, entries: [{alias: 'REAL_CARD', status: 'Accepted', concurrency: 'single-active'}]},
    {...definition, entries: [definition.entries[0], definition.entries[0]]},
    {...definition, entries: [{...definition.entries[0], alias: 'lab_accepted'}]},
    {...definition, entries: [{...definition.entries[0], status: 'Expired'}]},
    {...definition, entries: [{...definition.entries[0], status: 'Blocked'}]},
    {...definition, entries: [{...definition.entries[0], expiresAt: '2026-02-30T00:00:00.000Z'}]},
    {...definition, entries: [{...definition.entries[0], alias: 'LAB_ACCEPTED\n'}]},
    {...definition, entries: [{...definition.entries[0], wireIdentifier: 'must-not-return'}]},
    {...definition, entries: Array.from({length: 65}, (_, n) => ({alias: 'LAB_' + String(n).padStart(3, '0'), status: 'Accepted', concurrency: 'single-active'}))},
    {...definition, entries: []},
    {...definition, realCredential: 'must-not-return'},
  ];
  for (const d of bad) await transport(async () => json({...resource(), definition: d}), async () => {await assert.rejects(inspectStationCatalog(new Client(config), id), {code: 'INVALID_RESPONSE'});});
});
test('64 canonical aliases and explicitly enabled cache remain bounded metadata only', async () => {
  const d = authorizationInput({...definition, cacheEnabled: true, entries: Array.from({length: 64}, (_, n) => ({alias: 'LAB_' + String(n).padStart(3, '0'), status: 'Accepted', concurrency: 'single-active'}))});
  let calls = 0; await transport(async () => {calls++; return json({...resource(), definition: d});}, async () => {const value = await inspectStationCatalog(new Client(config), id); assert.equal(value.definition.entries.length, 64); assert.equal(value.definition.cacheEnabled, true);}); assert.equal(calls, 1);
});
test('invalid query and exact revision input reject before token or transport', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}});
  await transport(async () => {calls++; return json({});}, async () => {
    for (const query of ['x'.repeat(101), 'x\n', '😀'.repeat(51)]) await assert.rejects(listStationCatalogs(lab, query), {code: 'VALIDATION_FAILED'});
    for (const selected of ['latest', family + '@0', family + '@10001', id + '\n']) await assert.rejects(inspectStationCatalog(lab, selected), {code: 'VALIDATION_FAILED'});
  }); assert.equal(calls, 0);
});
test('revoked authority, missing resource and storage failure preserve original error without fallback', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {
    for (const read of [(lab: Client) => listStationCatalogs(lab), (lab: Client) => inspectStationCatalog(lab, id)]) {
      let calls = 0; await transport(async () => {calls++; return json({error: {code, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(read(new Client(config)), {code, status, requestId: 'controlled'});}); assert.equal(calls, 1);
    }
  }
});
test('read uncertainty propagates original failure and never returns an earlier observation', async () => {
  const failure = Error('Controlled read loss'); let calls = 0;
  await transport(async () => {calls++; if (calls === 1) return json(resource()); throw failure;}, async () => {const lab = new Client(config), selected = await inspectStationCatalog(lab, id); await assert.rejects(inspectStationCatalog(lab, id), error => error === failure); assert.equal(selected.revisionId, id);}); assert.equal(calls, 2);
});
test('pre-aborted reads and stable request selection survive asynchronous token lookup', async () => {
  const abort = new AbortController(); abort.abort(); let calls = 0;
  const lab = new Client({...config, token: () => {calls++; return config.token;}});
  await transport(async () => {calls++; return json({});}, async () => {await assert.rejects(listStationCatalogs(lab, '', abort.signal), {code: 'ABORTED'}); await assert.rejects(inspectStationCatalog(lab, id, abort.signal), {code: 'ABORTED'});}); assert.equal(calls, 0);
  let query = 'Original'; let selected = id;
  const delayed = new Client({...config, token: async () => {query = 'changed'; selected = family + '@3'; return config.token;}});
  await transport(async url => {const u = new URL(String(url)); if (u.search) {assert.equal(u.searchParams.get('q'), 'Original'); return json(window('Original'));} assert(u.pathname.endsWith('/' + id)); return json(resource());}, async () => {await listStationCatalogs(delayed, query); selected = id; await inspectStationCatalog(delayed, selected);});
});
