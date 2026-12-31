import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Client} from '../../../packages/clients/typescript/src/index';
import {readSitePage, nextSitePage, inspectSite, type SitePage, type SiteFilters} from '../../../packages/clients/examples/sites';
import {SITE_POLICY, siteChanges} from '../../../packages/contracts/sites';
const scope = {workspaceId: 'owned', environmentId: 'local'};
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
const now = '2026-12-28T00:00:00.000Z';
const defaults = {source: 'Simulated', sort: 'created-asc', connection: '', limit: 200, q: '', countryCode: '', operatorLabel: '', hasCoordinates: null, favoritesOnly: false, includeArchived: false};
const query = {...defaults, source: 'All', sort: 'name-asc', limit: 1, q: 'North', countryCode: 'IN'};
const supplied = siteChanges({name: 'North a', latitude: 0, longitude: 0, countryCode: 'in', operatorLabel: 'Supplied operator'}, true);
const row = (id = 'site-a', coordinates = true) => ({...supplied, id, name: id === 'site-a' ? 'North a' : 'North b', latitude: coordinates ? 0 : null, longitude: coordinates ? 0 : null, revision: 3, countryCode: 'IN', archivedAt: null, createdAt: now, source: 'Simulated', favorite: null, favoriteRevision: null, stationCount: 1, archivedStationCount: 2, connectionCounts: {Disconnected: 1}});
function page(q = query, second = false): any {
  const names = q.source === 'All' ? ['Simulated', 'Managed'] : [q.source];
  const items = q.source === 'Managed' ? [] : [row(second ? 'site-b' : 'site-a', !second)];
  return {revision: SITE_POLICY, scope: {...scope}, evaluatedAt: second ? '2026-12-28T00:01:00.000Z' : now, query: {...q}, personalPreferences: 'UnavailableForMachine', sources: names.map(source => ({source, status: source === 'Simulated' ? 'Available' : 'NotImplemented', matchedCount: source === 'Simulated' ? 2 : null, meaning: source === 'Simulated' ? 'Current virtual OCPP 1.6J bindings' : 'Managed physical inventory unknown'})), completeness: q.source === 'Simulated' ? 'Complete' : 'Partial', matchedCount: q.source === 'Simulated' ? 2 : null, items, nextCursor: q.source === 'Managed' || second ? null : 'opaque-first', pagingMeaning: 'Current page of supplied private metadata; later pages are fresh observations, not geocoded.'};
}
const detail = (revision = 3) => ({...row(), revision, scope, evaluatedAt: now, personalPreferences: 'UnavailableForMachine'});
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const vectors = process.env.EVLAB_SITE_VECTORS_OUT;
assert(vectors?.startsWith(process.cwd() + '/.local/qualification/'));
fs.writeFileSync(vectors!, JSON.stringify({scope, now, defaults, query, first: page(), second: page(query, true), managed: page({...query, source: 'Managed'}), detail: detail()}) + '\n');

test('filtered page uses scoped GET only, preserving supplied zero coordinates and partial denominator', async () => {
  let calls = 0;
  await transport(async (url, init) => {calls++; const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/sites'); assert.equal(u.searchParams.get('source'), 'All'); assert.equal(u.searchParams.get('countryCode'), 'IN'); assert.equal(u.searchParams.has('hasCoordinates'), false); assert.equal(u.searchParams.has('cursor'), false); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(page());}, async () => {
    const result = await readSitePage(new Client(config), scope, {...query, countryCode: 'in'} as SiteFilters);
    assert.equal(result.matchedCount, null); assert.equal(result.sources[0].matchedCount, 2); assert.equal(result.sources[1].matchedCount, null); assert.equal(result.items[0].latitude, 0); assert.equal(result.items[0].longitude, 0); assert.equal(result.items[0].favorite, null);
  }); assert.equal(calls, 1);
});
test('one explicit continuation retains query and scope while later observation time and missing coordinates stay visible', async () => {
  let calls = 0;
  await transport(async url => {calls++; const u = new URL(String(url)); assert.equal(u.searchParams.get('cursor'), 'opaque-first'); assert.equal(u.searchParams.get('q'), 'North'); assert.equal(u.searchParams.get('sort'), 'name-asc'); assert.equal(u.searchParams.get('limit'), '1'); return json(page(query, true));}, async () => {const second = await nextSitePage(new Client(config), page()); assert(second); assert.deepEqual(second.query, query); assert.equal(second.items[0].latitude, null); assert.equal(second.items[0].longitude, null); assert.notEqual(second.evaluatedAt, page().evaluatedAt); assert.equal(await nextSitePage(new Client(config), second), null);}); assert.equal(calls, 1);
});
test('cursor rejection propagates first, then only an explicit same-query restart omits it', async () => {
  const calls: URL[] = [];
  await transport(async url => {const u = new URL(String(url)); calls.push(u); return calls.length === 1 ? json({error: {code: 'VALIDATION_FAILED', fieldErrors: {cursor: 'Apply first page'}, requestId: 'controlled'}}, 400) : json(page());}, async () => {
    const lab = new Client(config), original = page(); await assert.rejects(nextSitePage(lab, original), {code: 'VALIDATION_FAILED', status: 400}); assert.equal(calls.length, 1); assert.equal(original.nextCursor, 'opaque-first');
    const fresh = await readSitePage(lab, original.scope, original.query); assert.deepEqual(fresh.query, original.query);
  }); assert.equal(calls.length, 2); assert.equal(calls[0].searchParams.get('cursor'), 'opaque-first'); assert.equal(calls[1].searchParams.has('cursor'), false);
});
test('Managed unknown inventory differs from a complete known-empty simulated result', async () => {
  const complete = page({...query, source: 'Simulated'}, true); complete.items = []; complete.matchedCount = 0; complete.sources[0].matchedCount = 0;
  for (const value of [page({...query, source: 'Managed'}), complete]) await transport(async () => json(value), async () => {const result = await readSitePage(new Client(config), scope, value.query); assert.equal(result.items.length, 0); assert.equal(result.matchedCount, value.query.source === 'Managed' ? null : 0);});
});
test('human-only favorite filtering is an actual server boundary, never inherited by a machine', async () => {
  let calls = 0; await transport(async () => {calls++; return json({error: {code: 'HUMAN_PREFERENCE_REQUIRED'}}, 403);}, async () => {await assert.rejects(readSitePage(new Client(config), scope, {favoritesOnly: true}), {code: 'HUMAN_PREFERENCE_REQUIRED', status: 403});}); assert.equal(calls, 1);
  const human = page({...query, favoritesOnly: true}); human.personalPreferences = 'Available'; human.items[0].favorite = true; human.items[0].favoriteRevision = 4;
  await transport(async () => json(human), async () => {assert.equal((await readSitePage(new Client(config), scope, human.query)).items[0].favorite, true);});
});
test('exact site/revision selection guard refuses changed current revision without historical fallback', async () => {
  const methods: string[] = [];
  await transport(async (url, init) => {methods.push(init!.method!); const u = new URL(String(url)); assert(u.pathname.endsWith('/sites/site-a')); assert.equal(u.search, ''); return json(detail(4));}, async () => {
    const lab = new Client(config); await assert.rejects(inspectSite(lab, scope, 'site-a', 3), {code: 'SITE_REVISION_CHANGED', status: 0}); assert.equal(methods.length, 1); assert.equal((await inspectSite(lab, scope, 'site-a')).revision, 4);
  }); assert.deepEqual(methods, ['GET', 'GET']);
  const archived = {...detail(), archivedAt: '2026-12-28T00:00:00.123456+00:00'};
  await transport(async () => json(archived), async () => {assert.equal((await inspectSite(new Client(config), scope, 'site-a', 3)).archivedAt, archived.archivedAt);});
});
test('scope, query, ID, duplicate rows and machine preference leaks reject', async () => {
  const foreign = {...page(), scope: {...scope, workspaceId: 'foreign'}};
  const leaked = page(); leaked.items[0].favorite = false; leaked.items[0].favoriteRevision = 0;
  for (const value of [foreign, {...page(), query: {...query, q: 'different'}}, leaked, {...page({...query, limit: 2}), items: [row(), row()]}]) await transport(async () => json(value), async () => {await assert.rejects(readSitePage(new Client(config), scope, (value.items.length === 2 ? {...query, limit: 2} : query) as SiteFilters), {code: 'INVALID_RESPONSE'});});
  for (const value of [{...detail(), id: 'foreign'}, {...detail(), scope: {...scope, environmentId: 'other'}}]) await transport(async () => json(value), async () => {await assert.rejects(inspectSite(new Client(config), scope, 'site-a'), {code: 'INVALID_RESPONSE'});});
});
test('coordinate absence is paired, zero is valid, and malformed/out-of-range values never become an origin', async () => {
  assert.equal(siteChanges({name: 'Origin', latitude: 0, longitude: 0}, true).latitude, 0); assert.throws(() => siteChanges({name: 'Bad', latitude: 1}, true), {code: 'VALIDATION_FAILED'});
  for (const [lat, lon] of [[null, 0], ['0', 0], [91, 0], [0, -181]]) await transport(async () => json({...detail(), latitude: lat, longitude: lon}), async () => {await assert.rejects(inspectSite(new Client(config), scope, 'site-a'), {code: 'INVALID_RESPONSE'});});
  for (const [lat, lon] of [[null, null], [90, -180], [0, 0]]) await transport(async () => json({...detail(), latitude: lat, longitude: lon}), async () => {const value = await inspectSite(new Client(config), scope, 'site-a'); assert.equal(value.latitude, lat); assert.equal(value.longitude, lon);});
});
test('invalid finite filters, cursor and revision refuse before token or fetch', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}});
  await transport(async () => {calls++; return json({});}, async () => {
    for (const f of [{source: 'Physical'}, {limit: 0}, {limit: 201}, {connection: 'Online'}, {countryCode: 'IND'}, {q: 'x\n'}, {q: '😀'.repeat(61)}, {hasCoordinates: 0}, {cursor: 'wrong-place'}]) await assert.rejects(readSitePage(lab, scope, f as SiteFilters), {code: 'VALIDATION_FAILED'});
    await assert.rejects(readSitePage(lab, scope, {}, 'x\n'), {code: 'VALIDATION_FAILED'}); await assert.rejects(inspectSite(lab, scope, 'site-a', 0), {code: 'VALIDATION_FAILED'});
  }); assert.equal(calls, 0);
});
test('source-count inventions, missing denominators, connection-count mismatch and repeated cursor reject', async () => {
  const noDenominator = page(); delete noDenominator.matchedCount;
  const falseComplete = {...page(), completeness: 'Complete', matchedCount: 2};
  const counts = page(); counts.items[0].connectionCounts = {Ready: 2};
  const badManaged = page(); badManaged.sources[1].matchedCount = 0;
  for (const value of [noDenominator, falseComplete, counts, badManaged, {...page(), nextCursor: '  '}]) await transport(async () => json(value), async () => {await assert.rejects(readSitePage(new Client(config), scope, query as SiteFilters), {code: 'INVALID_RESPONSE'});});
  const falseZero = page({...query, source: 'Simulated'}, true); falseZero.items = []; falseZero.sources[0].matchedCount = 0; falseZero.matchedCount = false;
  await transport(async () => json(falseZero), async () => {await assert.rejects(readSitePage(new Client(config), scope, falseZero.query), {code: 'INVALID_RESPONSE'});});
  await transport(async () => json(page()), async () => {await assert.rejects(nextSitePage(new Client(config), page()), {code: 'INVALID_RESPONSE'});});
});
test('access, storage and transport errors retain identity and never restart or substitute cached success', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {
    let calls = 0; await transport(async () => {calls++; return json({error: {code, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(nextSitePage(new Client(config), page()), {code, status, requestId: 'controlled'});}); assert.equal(calls, 1);
  }
  const failure = Error('Controlled read loss'); let calls = 0; await transport(async () => {calls++; throw failure;}, async () => {await assert.rejects(inspectSite(new Client(config), scope, 'site-a'), error => error === failure);}); assert.equal(calls, 1);
});
test('pre-aborted requests and later caller mutations do not alter captured scope/filter/continuation', async () => {
  const abort = new AbortController(); abort.abort(); let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}});
  await transport(async () => {calls++; return json({});}, async () => {await assert.rejects(readSitePage(lab, scope, {}, null, abort.signal), {code: 'ABORTED'}); await assert.rejects(nextSitePage(lab, page(), abort.signal), {code: 'ABORTED'}); await assert.rejects(inspectSite(lab, scope, 'site-a', null, abort.signal), {code: 'ABORTED'});}); assert.equal(calls, 0);
  const original = page();
  const delayed = new Client({...config, token: async () => {original.query.q = 'Changed'; original.nextCursor = 'changed'; original.scope.workspaceId = 'other'; return config.token;}});
  await transport(async url => {const u = new URL(String(url)); assert.equal(u.searchParams.get('q'), 'North'); assert.equal(u.searchParams.get('cursor'), 'opaque-first'); return json(page(query, true));}, async () => {assert.equal((await nextSitePage(delayed, original))!.scope.workspaceId, 'owned');});
});
