import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Validator, type Schema} from 'jsonschema';
import {Client, LabError} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {readRunEvents, resumeRunEvents} from '../../../packages/clients/examples/run_events';
const scope = {workspaceId: 'owned', environmentId: 'local'}, runId = 'original-run';
const tokens = ['11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333'];
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
const stamp = '2026-12-28T00:00:00.000001+00:00';
function row(n: number, type = 'run.changed', payload: any = {}): any {
  const eventId = String(9007199254740993n + BigInt(n) * 7n), data = {runId, state: 'Running', ...payload};
  return {eventId, sequence: eventId, runSequence: String(n), type, version: 1, ...scope, runId, capturedAt: stamp, payload: data,
    kind: type === 'run.queued' ? 'run.created' : type.startsWith('run.') ? 'run.changed' : type, resourceId: runId, data: structuredClone(data)};
}
function page(items: any[] = [row(1, 'run.queued'), row(2, 'run.started')], token = tokens[0], gap = false, bootstrap = false): any {
  return {items, nextCursor: token, nextAfter: token, retentionDays: 7, delivery: 'poll or bounded SSE batch', ordering: 'Per-run sequence; no cross-run commit order promised', gap, snapshotRequired: gap || bootstrap,
    snapshotUrl: '/v1/workspaces/owned/environments/local/runs/original-run', historical: true, notice: 'Events describe recorded transitions. Read the current run to obtain its current evidence gate.'};
}
const termination = {state: 'Failed', cleanup: 'Uncertain', gate: 'Blocked', terminationState: 'Failed', terminationReason: 'ORIGINAL_FAILURE', terminationRecordedAt: stamp, executionPhase: 'Finished', cleanupStartedAt: stamp, cleanupDeadline: stamp, cleanupFinishedAt: stamp, cleanupReason: 'OWNED_CLOSE_UNCONFIRMED', recoveryReason: null, cancelRequested: true, evidenceExpired: false};
const vectors = {scope, runId, tokens, normal: page(), terminal: page([row(3, 'run.finished', termination), row(4, 'cleanup.finished', termination)], tokens[1]), gap: page([row(7, 'evidence.gap', {state: 'Passed', gate: 'Blocked', evidenceExpired: true})], tokens[1], true), empty: page([], tokens[1]), bootstrap: page([], tokens[0], false, true), metadata: page([row(1, 'frame.captured', {frameSequence: '9007199254741001', epoch: 'safe-epoch', action: 'Heartbeat', direction: 'in', schemaValid: false}), row(2, 'case.finished', {ordinal: 1, passed: false, frameSequence: null})]), bound: page(Array.from({length: 200}, (_, i) => row(i + 1)), tokens[0])};
const op = OPERATIONS.find(value => value.id === 'runs.events')!;
function contract(value: unknown) {assert.equal(new Validator().validate(value, op.response as unknown as Schema).valid, true, 'RELEASED_RUN_EVENTS_SCHEMA_REQUIRED');}
Object.values(vectors).filter(v => typeof v === 'object' && v && 'items' in v).forEach(contract);
const out = process.env.EVLAB_EVENT_VECTORS_OUT;
assert(out?.startsWith(process.cwd() + '/.local/qualification/')); fs.writeFileSync(out!, JSON.stringify(vectors) + '\n');
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const read = (lab: Client, options = {}) => readRunEvents(lab, scope, runId, options);
async function invalid(value: unknown) {await transport(async () => json(value), async () => {await assert.rejects(read(new Client(config)), {code: 'INVALID_RESPONSE'});});}

test('exact scoped runs.events GET, released schema and lossless noncontiguous global identities', async () => {
  assert.equal(op.method, 'GET'); assert.equal(op.capability, 'read'); assert.deepEqual(op.query, ['after', 'cursor', 'limit']); let calls = 0;
  await transport(async (url, init) => {calls++; const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/runs/original-run/events'); assert.deepEqual([...u.searchParams], [['after', '0'], ['limit', '2']]); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(vectors.normal);}, async () => {const result = await read(new Client(config), {limit: 2}); assert.deepEqual(result.page, vectors.normal); assert.equal(result.lastEventId, vectors.normal.items[1].eventId);}); assert.equal(calls, 1);
});
test('one explicit continuation uses opaque nextCursor and same original run and limit', async () => {
  let calls = 0; await transport(async (url) => {const u = new URL(String(url)); calls++; if (calls === 2) assert.deepEqual([...u.searchParams], [['cursor', tokens[0]], ['limit', '2']]); return json(calls === 1 ? vectors.normal : vectors.terminal);}, async () => {const first = await read(new Client(config), {limit: 2}); const next = await resumeRunEvents(new Client(config), first); assert.equal(next.lastRunSequence, '4'); assert.deepEqual(first.page, vectors.normal);}); assert.equal(calls, 2);
});
test('original failed first cause survives later cancel and uncertain cleanup without state reduction', async () => {
  await transport(async () => json(vectors.terminal), async () => {const result = await read(new Client(config)); assert.deepEqual(result.page, vectors.terminal); assert.equal(result.page.items[0].payload.terminationState, 'Failed'); assert.equal(result.page.items[1].payload.cleanup, 'Uncertain'); assert.equal(result.page.items[1].payload.cancelRequested, true); assert(!Object.hasOwn(result, 'state'));});
});
test('bounded retention gap keeps exact sequence jump and current snapshot URL; no hidden refresh', async () => {
  let calls = 0; await transport(async () => json(++calls === 1 ? vectors.normal : vectors.gap), async () => {const next = await resumeRunEvents(new Client(config), await read(new Client(config))); assert.equal(next.page.gap, true); assert.equal(next.page.snapshotRequired, true); assert.equal(next.lastRunSequence, '7'); assert.equal(next.page.items[0].payload.state, 'Passed'); assert.equal(next.page.items[0].payload.gate, 'Blocked');}); assert.equal(calls, 2);
});
test('empty continuation preserves last observed sequence, advances token and stops without polling', async () => {
  let calls = 0; await transport(async () => json(++calls === 1 ? vectors.normal : vectors.empty), async () => {const next = await resumeRunEvents(new Client(config), await read(new Client(config))); assert.equal(next.lastRunSequence, '2'); assert.deepEqual(next.page.items, []); assert.equal(next.page.nextCursor, tokens[1]);}); assert.equal(calls, 2);
});
test('explicit now bootstrap is empty and requires a snapshot; it does not claim current state', async () => {
  await transport(async url => {assert.equal(new URL(String(url)).searchParams.get('after'), 'now'); return json(vectors.bootstrap);}, async () => {const result = await read(new Client(config), {start: 'now'}); assert.equal(result.lastRunSequence, null); assert.equal(result.page.snapshotRequired, true);}); const bad = structuredClone(vectors.bootstrap); bad.items = [row(1)]; await transport(async () => json(bad), async () => {await assert.rejects(read(new Client(config), {start: 'now'}), {code: 'INVALID_RESPONSE'});});
});
test('metadata and nullable references remain original; no captured wire or inferred success', async () => {
  await transport(async () => json(vectors.metadata), async () => {const result = await read(new Client(config)); assert.deepEqual(result.page, vectors.metadata); assert.equal(result.page.items[1].payload.frameSequence, null); assert.equal(result.page.items[0].payload.schemaValid, false);});
});
test('foreign scope/run/payload, unsafe snapshot URL, mismatched aliases and null rows reject', async () => {
  for (const mutate of [(p: any) => p.items[0].workspaceId = 'foreign', (p: any) => p.items[0].environmentId = 'foreign', (p: any) => p.items[0].runId = 'foreign', (p: any) => p.items[0].payload.runId = 'foreign', (p: any) => p.snapshotUrl = 'https://example.invalid/run', (p: any) => p.items[0].data = {}, (p: any) => p.items[0] = null, (p: any) => p.items[0].kind = 'run.finished']) {const p = page(); mutate(p); await invalid(p);}
});
test('out of order, duplicate, int64 overflow and unreported per-run gaps reject', async () => {
  for (const mutate of [(p: any) => p.items.reverse(), (p: any) => p.items[1] = p.items[0], (p: any) => p.items[1].runSequence = '4', (p: any) => p.items[0].runSequence = '9223372036854775808', (p: any) => p.items[0].sequence = '1', (p: any) => p.items[0].capturedAt = '2026-02-30T00:00:00Z']) {const p = page(); mutate(p); await invalid(p);}
});
test('exact 200 item bound, requested smaller bound, malformed flags and reused cursor reject', async () => {
  await transport(async () => json(vectors.bound), async () => {assert.equal((await read(new Client(config), {limit: 200})).page.items.length, 200); await assert.rejects(read(new Client(config), {limit: 199}), {code: 'INVALID_RESPONSE'});});
  for (const mutate of [(p: any) => p.nextAfter = tokens[1], (p: any) => p.snapshotRequired = true, (p: any) => p.historical = false, (p: any) => p.retentionDays = 8]) {const p = page(); mutate(p); await invalid(p);}
  await transport(async () => json(vectors.normal), async () => {await assert.rejects(resumeRunEvents(new Client(config), await read(new Client(config))), {code: 'INVALID_RESPONSE'});});
});
test('bad inputs and preabort stop before token/fetch; scope copy survives token callback mutation', async () => {
  let calls = 0; await transport(async () => {calls++; return json(vectors.normal);}, async () => {const lab = new Client({...config, token: () => {calls++; return config.token;}}); for (const options of [{limit: 0}, {limit: 201}, {limit: 1.5}, {start: 'numeric' as any}]) await assert.rejects(read(lab, options), {code: 'VALIDATION_FAILED'}); await assert.rejects(readRunEvents(lab, scope, '../foreign'), {code: 'VALIDATION_FAILED'}); const c = new AbortController(); c.abort(); await assert.rejects(read(lab, {signal: c.signal}));}); assert.equal(calls, 0);
  const selected = {...scope}; await transport(async () => json(vectors.normal), async () => {const result = await readRunEvents(new Client({...config, token: () => {selected.workspaceId = 'foreign'; return config.token;}}), selected, runId); assert.deepEqual(result.selectedScope, scope);});
});
test('cursor expiry/numeric rejection/revocation/storage errors propagate without restart or fallback', async () => {
  for (const [status, code] of [[400, 'INVALID_CURSOR'], [410, 'EVENT_CURSOR_REQUIRED'], [401, 'UNAUTHENTICATED'], [403, 'FORBIDDEN'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, message: 'Controlled denial', fieldErrors: {}, retryable: false, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(read(new Client(config)), (e: unknown) => e instanceof LabError && e.code === code && e.status === status);}); assert.equal(calls, 1);}
  let calls = 0; await transport(async () => {calls++; throw new TypeError('controlled unavailable transport');}, async () => {await assert.rejects(read(new Client(config)));}); assert.equal(calls, 1);
  calls = 0; await transport(async () => ++calls === 1 ? json(vectors.normal) : json({error: {code: 'FORBIDDEN', message: 'Controlled revoke', fieldErrors: {}, retryable: false, requestId: 'controlled'}}, 403), async () => {const first = await read(new Client(config)); await assert.rejects(resumeRunEvents(new Client(config), first), {code: 'FORBIDDEN', status: 403});}); assert.equal(calls, 2);
});
