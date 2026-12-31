import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Validator, type Schema} from 'jsonschema';
import {Client} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {searchTraces, navigateTraces, type TraceFilters, type TraceRead} from '../../../packages/clients/examples/traces';
const scope = {workspaceId: 'owned', environmentId: 'local'}, base = '/w/owned/e/local';
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
const filters: TraceFilters = {runId: 'original-run', stationId: 'original-station', limit: 2, from: '2026-12-28T00:00:00Z', to: '2026-12-28T00:00:01.000Z'};
const query = {runId: 'original-run', stationId: 'original-station', action: '', direction: '', messageId: '', epoch: '', from: filters.from!, to: filters.to!, schemaValid: '', limit: 2};
const cursors = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003'];
const reference = {revision: 'controlled-original-validation@1', baseline: 'Controlled fixture metadata, not a protocol qualification', kind: 'payload-schema', schemaId: 'controlled', schemaPath: 'controlled', schemaSha256: 'a'.repeat(64)};
const sequences = ['9007199254740999', '9007199254740998', '9007199254740997', '9007199254740996', '9007199254740995'];
const rows = sequences.map((sequence, i) => ({sequence, runId: 'original-run', stationId: 'original-station', epoch: 'original-epoch', direction: i % 2 ? 'out' : 'in', action: i === 4 ? 'Unsupported' : 'Heartbeat', wire: i === 2 ? [4, 'safe-alias-b', 'InternalError', '[REDACTED ERROR DESCRIPTION]', {redacted: true}] : i % 2 ? [2, i === 1 ? 'safe-alias-a' : 'safe-alias-b', 'Heartbeat', {}] : [3, i === 0 ? 'safe-alias-a' : 'safe-alias-c', {}], schemaValid: i !== 4, redactionRevision: 'original-test-redaction@1', displayRedactionRevision: 'original-test-redaction@1', authoredStep: null, captureOrdinal: i === 4 ? null : String(20 - i), validationReference: i === 4 ? null : reference, schemaFaultCode: i === 4 ? 'OriginalPayloadInvalid' : null, capturedAt: '2026-12-28T00:00:00.' + String(3000 - i * 500).padStart(6, '0') + 'Z', messageId: i < 2 ? 'safe-alias-a' : i < 4 ? 'safe-alias-b' : 'safe-alias-c', sourceTimestamp: i === 0 ? '2026-12-27T23:59:59Z' : i === 4 ? 'unverified source text' : null, requestSequence: i === 0 || i === 2 ? sequences[i + 1] : null, latencyMs: i === 0 ? '0.500000' : i === 2 ? 0.5 : null, correlationState: i % 2 ? 'Request' : i === 4 ? 'Unverified correlation' : 'Unique original request', provenanceState: i === 4 ? 'LegacyUnavailable' : 'Observed', schemaVerdictSource: 'original-wire'}));
function page(offset = 0): any {return {items: structuredClone(rows.slice(offset, offset + 2)), pageCursor: cursors[offset / 2], firstCursor: cursors[0], previousCursor: offset > 0 ? cursors[Math.max(0, offset - 2) / 2] : null, nextCursor: offset + 2 < rows.length ? cursors[(offset + 2) / 2] : null, redacted: true, order: 'Newest original capture identity first within a committed search snapshot', querySnapshot: {revision: 'local-trace-query@1', createdAt: '2026-12-28T00:01:00.000Z', expiresAt: '2026-12-28T01:01:00.000Z', selectedCount: 5, truncated: false, pageOffset: offset, missingOnPage: 0, gap: false}, retentionNote: 'Current retention applies to every page; later commits require a new search.'};}
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const op = OPERATIONS.find(op => op.id === 'traces.list')!;
const contract = (v: unknown) => assert.equal(new Validator().validate(v, op.response as unknown as Schema).valid, true, 'ACTUAL_RELEASED_TRACE_SCHEMA_REQUIRED');
[page(), page(2), page(4)].forEach(contract);
const vectorPath = process.env.EVLAB_TRACE_VECTORS_OUT;
assert(vectorPath?.startsWith(process.cwd() + '/.local/qualification/'));
fs.writeFileSync(vectorPath!, JSON.stringify({scope, base, filters, query, cursors, first: page(), second: page(2), last: page(4)}) + '\n');
const initial = async (lab: Client): Promise<TraceRead> => searchTraces(lab, scope, filters);

test('first scoped query is one actual SDK GET with exact original timestamp spelling and no other operation', async () => {
  assert.equal(op.method, 'GET'); assert.equal(op.capability, 'read'); assert.equal(op.path, 'traces'); let calls = 0;
  await transport(async (url, init) => {calls++; const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/traces'); assert.equal(u.searchParams.get('from'), filters.from); assert.equal(u.searchParams.get('to'), filters.to); assert.equal(u.searchParams.has('cursor'), false); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(page());}, async () => {const read = await initial(new Client(config)); assert.deepEqual(read.page, page()); assert.deepEqual(read.query, query); assert.deepEqual(read.selectedScope, scope); assert.equal('scope' in read.page, false);}); assert.equal(calls, 1);
  const filtered = page(); filtered.items = filtered.items.slice(0, 1); filtered.nextCursor = null; filtered.querySnapshot.selectedCount = 1; contract(filtered);
  await transport(async url => {const u = new URL(String(url)); assert.equal(u.searchParams.get('schemaValid'), 'true'); assert.equal(u.searchParams.get('messageId'), 'safe-alias-a'); return json(filtered);}, async () => {assert.equal((await searchTraces(new Client(config), scope, {...filters, action: 'Heartbeat', direction: 'in', messageId: 'safe-alias-a', epoch: 'original-epoch', schemaValid: true})).query.schemaValid, 'true');});
});
test('explicit next, previous, first and current keep the same query, inventory and requested page tokens', async () => {
  const calls: string[] = [];
  await transport(async url => {const u = new URL(String(url)), c = u.searchParams.get('cursor'); calls.push(c || 'new'); for (const [k, v] of Object.entries(query)) assert.equal(u.searchParams.get(k), String(v)); return json(page(c === cursors[1] ? 2 : c === cursors[2] ? 4 : 0));}, async () => {
    const lab = new Client(config), first = await initial(lab), second = (await navigateTraces(lab, first, 'next'))!, previous = (await navigateTraces(lab, second, 'previous'))!;
    assert.equal(previous.page.pageCursor, first.page.pageCursor); assert.equal((await navigateTraces(lab, second, 'first'))!.page.querySnapshot.pageOffset, 0); assert.equal((await navigateTraces(lab, second, 'current'))!.page.querySnapshot.pageOffset, 2);
    const last = (await navigateTraces(lab, second, 'next'))!; assert.equal(await navigateTraces(lab, last, 'next'), null); assert.equal(await navigateTraces(lab, first, 'previous'), null);
  }); assert.deepEqual(calls, ['new', cursors[1], cursors[0], cursors[0], cursors[1], cursors[2]]);
});
test('current retention gaps keep selectedCount and positions without reconstructing or replacing frames', async () => {
  const gap = page(); gap.items = []; gap.querySnapshot.missingOnPage = 2; gap.querySnapshot.gap = true; contract(gap); let calls = 0;
  await transport(async () => {calls++; return json(calls === 1 ? page() : gap);}, async () => {const lab = new Client(config), first = await initial(lab), changed = (await navigateTraces(lab, first, 'current'))!; assert.equal(changed.page.querySnapshot.selectedCount, 5); assert.equal(changed.page.querySnapshot.gap, true); assert.deepEqual(changed.page.items, []); assert.equal(changed.references.length, 0); assert.equal(changed.page.nextCursor, cursors[1]);}); assert.equal(calls, 2);
});
test('cursor unavailable and capacity errors propagate; only a separately chosen new search omits the cursor', async () => {
  const calls: (string | null)[] = [];
  await transport(async url => {const c = new URL(String(url)).searchParams.get('cursor'); calls.push(c); return calls.length === 2 ? json({error: {code: 'TRACE_CURSOR_UNAVAILABLE'}}, 400) : json(page());}, async () => {const lab = new Client(config), first = await initial(lab); await assert.rejects(navigateTraces(lab, first, 'next'), {code: 'TRACE_CURSOR_UNAVAILABLE', status: 400}); assert.equal(calls.length, 2); assert.deepEqual((await searchTraces(lab, first.selectedScope, first.query)).query, first.query);}); assert.deepEqual(calls, [null, cursors[1], null]);
  await transport(async () => json({error: {code: 'TRACE_QUERY_CAPACITY', retryable: true}}, 429), async () => {await assert.rejects(initial(new Client(config)), {code: 'TRACE_QUERY_CAPACITY', status: 429, retryable: true});});
});
test('navigation refuses replacement snapshot metadata, unexpected offset or a mismatched cursor after one response', async () => {
  for (const mutate of [(p: any) => {p.firstCursor = cursors[2];}, (p: any) => {p.querySnapshot.createdAt = '2026-12-28T00:02:00Z';}, (p: any) => {p.querySnapshot.selectedCount = 6;}, (p: any) => {p.pageCursor = cursors[2];}]) {
    const bad = page(2); mutate(bad); let calls = 0;
    await transport(async () => {calls++; return json(calls === 1 ? page() : bad);}, async () => {const lab = new Client(config), first = await initial(lab); await assert.rejects(navigateTraces(lab, first, 'next'), {code: 'INVALID_RESPONSE'});}); assert.equal(calls, 2);
  }
});
test('unique original request references stay same-run, preserve capture/source times, decimal latency and paused return query', async () => {
  await transport(async () => json(page()), async () => {const read = await initial(new Client(config)); const link = new URL(read.references[0].frameHref, 'http://owned'); assert.equal(link.pathname, base + '/runs/original-run'); assert.equal(link.hash, '#frame-9007199254740999'); const back = new URLSearchParams(link.searchParams.get('trace')!.slice(1)); assert.equal(back.get('cursor'), cursors[0]); assert.equal(back.get('from'), filters.from); assert.equal(back.get('mode'), 'paused'); assert(read.references[0].requestHref!.endsWith('#frame-9007199254740998')); assert.equal(read.page.items[0].latencyMs, '0.500000'); assert.notEqual(read.page.items[0].capturedAt, read.page.items[0].sourceTimestamp);});
});
test('ambiguous, legacy and absent request correlation withhold request reference and definitive latency', async () => {
  for (const state of ['Ambiguous request', 'Unverified correlation', 'No retained request']) {const p = page(); Object.assign(p.items[0], {requestSequence: null, latencyMs: null, correlationState: state}); if (state === 'Unverified correlation') Object.assign(p.items[0], {captureOrdinal: null, validationReference: null, provenanceState: 'LegacyUnavailable'}); contract(p);
    await transport(async () => json(p), async () => {const read = await initial(new Client(config)); assert.equal(read.references[0].requestHref, null); assert.equal(read.page.items[0].latencyMs, null);});
  }
  const regression = page(); regression.items[0].latencyMs = null; contract(regression);
  await transport(async () => json(regression), async () => {assert.equal((await initial(new Client(config))).page.items[0].latencyMs, null);});
});
test('CALLERROR and invalid original verdict remain negative/unknown evidence, never an inferred effect or parsed source clock', async () => {
  await transport(async url => json(new URL(String(url)).searchParams.get('cursor') === cursors[1] ? page(2) : page()), async () => {const lab = new Client(config), first = await initial(lab), second = (await navigateTraces(lab, first, 'next'))!; assert.equal(second.page.items[0].wire[0], 4); assert.equal(second.page.items[0].schemaValid, true); assert.equal(second.page.items[0].wire[3], '[REDACTED ERROR DESCRIPTION]');});
  await transport(async url => json(new URL(String(url)).searchParams.get('cursor') === cursors[1] ? page(2) : new URL(String(url)).searchParams.get('cursor') === cursors[2] ? page(4) : page()), async () => {const lab = new Client(config), second = (await navigateTraces(lab, await initial(lab), 'next'))!, last = (await navigateTraces(lab, second, 'next'))!; assert.equal(last.page.items[0].schemaValid, false); assert.equal(last.page.items[0].sourceTimestamp, 'unverified source text'); assert.equal(last.references[0].requestHref, null);});
});
test('frozen empty inventory and explicit 4096 truncation preserve meaning without invented pages', async () => {
  const empty = page(); empty.items = []; empty.nextCursor = null; empty.querySnapshot.selectedCount = 0;
  await transport(async () => json(empty), async () => {const read = await initial(new Client(config)); assert.equal(await navigateTraces(new Client(config), read, 'next'), null); assert.equal(read.page.querySnapshot.gap, false);});
  const bound = page(); bound.querySnapshot.selectedCount = 4096; bound.querySnapshot.truncated = true; contract(bound);
  await transport(async () => json(bound), async () => {assert.equal((await initial(new Client(config))).page.querySnapshot.truncated, true);});
});
test('bad scoped rows, gap arithmetic, order and unsupported correlation links reject', async () => {
  for (const mutate of [(p: any) => {p.items[0].stationId = 'foreign';}, (p: any) => {p.items[0].runId = 'foreign';}, (p: any) => {p.items[0].requestSequence = p.items[0].sequence;}, (p: any) => {p.items[0].correlationState = 'Ambiguous request';}, (p: any) => {p.querySnapshot.gap = true;}, (p: any) => {p.items.reverse();}, (p: any) => {p.items[0].schemaVerdictSource = 'redacted-body';}]) {const p = page(); mutate(p); await transport(async () => json(p), async () => {await assert.rejects(initial(new Client(config)), {code: 'INVALID_RESPONSE'});});}
});
test('bad filters/scope and pre-aborted reads do not fetch or look up a token', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}}), abort = new AbortController(); abort.abort();
  await transport(async () => {calls++; return json({});}, async () => {for (const f of [{limit: 201}, {cursor: cursors[0]}, {direction: 'sideways'}, {messageId: 'x\n'}, {from: '2026-02-31T00:00:00Z'}, {from: '2026-12-28T00:00:00+00:00'}, {from: '2026-12-29T00:00:00Z', to: '2026-12-28T00:00:00Z'}]) await assert.rejects(searchTraces(lab, scope, f as TraceFilters), {code: 'VALIDATION_FAILED'}); await assert.rejects(searchTraces(lab, scope, filters, abort.signal), {code: 'ABORTED'});}); assert.equal(calls, 0);
});
test('access/storage/read uncertainty and caller changes never cause auto-retry, query widening or stale success', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(initial(new Client(config)), {code, status, requestId: 'controlled'});}); assert.equal(calls, 1);}
  const failure = Error('Controlled trace read loss'); let calls = 0; await transport(async () => {calls++; if (calls === 1) return json(page()); throw failure;}, async () => {const lab = new Client(config), first = await initial(lab); await assert.rejects(navigateTraces(lab, first, 'next'), error => error === failure);}); assert.equal(calls, 2);
  let saved: TraceRead; await transport(async () => json(page()), async () => {saved = await initial(new Client(config));});
  const delayed = new Client({...config, token: async () => {saved.query.action = 'Changed'; saved.selectedScope.workspaceId = 'foreign'; saved.page.nextCursor = cursors[2]; return config.token;}});
  await transport(async url => {const u = new URL(String(url)); assert.equal(u.searchParams.get('action'), ''); assert.equal(u.searchParams.get('cursor'), cursors[1]); return json(page(2));}, async () => {const read = (await navigateTraces(delayed, saved, 'next'))!; assert.deepEqual(read.selectedScope, scope);});
});
