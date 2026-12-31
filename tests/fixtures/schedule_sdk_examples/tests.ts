import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Validator, type Schema} from 'jsonschema';
import {Client, LabError} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {readSchedules} from '../../../packages/clients/examples/schedules';
const scope = {workspaceId: 'owned', environmentId: 'local'};
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
function item(id = 'original-schedule'): any {
  return {id, name: 'Original local schedule', stationId: 'original-station', suiteRevisionId: 'original-suite@1', credentialId: 'credential-metadata-only', intervalSeconds: 60, enabled: true, revision: 1, nextAt: '2026-12-28T03:00:00.000Z', lastState: null, lastReason: null};
}
function tick(scheduleId: string, tickAt: string, state = 'Pending', runId: string | null = null, reason: string | null = null): any {return {scheduleId, tickAt, state, runId, reason};}
function observation(items: any[] = [item()], ticks: any[] = []): any {return {items, ticks, misfirePolicy: 'Skip missed intervals; never catch up in a burst.', overlapPolicy: 'Skip while an earlier run of this schedule is queued or running.'};}
const scheduled = {...item(), lastState: 'Skipped', lastReason: 'SCHEDULE_OVERLAP'};
const disabled = {...item('disabled-schedule'), enabled: false, revision: 4, lastState: 'Admitted', lastReason: 'DISPATCH_REVOKED'};
const normal = observation([scheduled, disabled, item('not-yet-observed')], [tick(scheduled.id, '2026-12-28T02:00:00.000Z'), tick(scheduled.id, '2026-12-28T01:59:00.000Z', 'Skipped', null, 'SCHEDULE_OVERLAP'), tick(scheduled.id, '2026-12-28T01:58:00.000Z', 'Admitted', 'original-run'), tick(disabled.id, '2026-12-28T01:57:00.000Z', 'Admitted', 'recovered-run', 'DISPATCH_REVOKED')]);
const failed = observation([{...item(), enabled: false, lastState: 'Failed', lastReason: 'ACCESS_DENIED'}], [tick('original-schedule', '2026-12-28T01:00:00.000Z', 'Failed', null, 'ACCESS_DENIED')]);
const empty = observation([], []);
const bound = observation(Array.from({length: 100}, (_, i) => item('schedule-' + i)), Array.from({length: 100}, (_, i) => tick('schedule-' + i, '2026-12-28T01:00:00.000Z', 'Skipped', null, 'SCHEDULE_OVERLAP')));
const outside = structuredClone(bound); outside.ticks = [tick('not-in-returned-items', '2026-12-28T01:00:00.000Z', 'Admitted', 'outside-parent-run'), tick('not-in-returned-items', '2026-12-28T01:00:00.000Z', 'Admitted', 'outside-parent-run')];
const vectors = {scope, normal, failed, empty, bound, outside};
const op = OPERATIONS.find(x => x.id === 'schedules.list')!;
function contract(value: unknown) {assert.equal(new Validator().validate(value, op.response as unknown as Schema).valid, true, 'RELEASED_SCHEDULE_ITEM_SCHEMA_REQUIRED');}
for (const v of [normal, failed, empty, bound, outside]) contract(v);
// The released schema has only the items requirement. Source-shaped guards below
// deliberately cover ticks/policies too; do not claim the schema already does.
contract({items: []}); assert.deepEqual(op.response.required, ['items']);
const out = process.env.EVLAB_SCHEDULE_VECTORS_OUT; assert(out?.startsWith(process.cwd() + '/.local/qualification/')); fs.writeFileSync(out!, JSON.stringify(vectors) + '\n');
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const read = (lab: Client) => readSchedules(lab, scope);
async function invalid(value: unknown) {await transport(async () => json(value), async () => {await assert.rejects(read(new Client(config)), {code: 'INVALID_RESPONSE'});});}

test('one exact scoped schedules.list GET with no query/body/action or followup', async () => {
  assert.equal(op.method, 'GET'); assert.equal(op.capability, 'read'); let calls = 0;
  await transport(async (url, init) => {calls++; const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/schedules'); assert.equal(u.search, ''); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(normal);}, async () => {const r = await read(new Client(config)); assert.deepEqual(r.observation, normal); assert.deepEqual(r.selectedScope, scope);}); assert.equal(calls, 1);
});
test('successful empty inventory stays empty, unlike an unavailable read', async () => {
  await transport(async () => json(empty), async () => {const r = await read(new Client(config)); assert.deepEqual(r.observation, empty); assert.deepEqual(r.tickReferences, []); assert.equal(r.bounds.scheduleBoundaryReached, false);}); await invalid({items: []}); await invalid(null);
});
test('Pending/Skipped/Failed ticks keep absent run links and reasons without inferred outcome', async () => {
  for (const v of [normal, failed]) await transport(async () => json(v), async () => {const r = await read(new Client(config)); assert.deepEqual(r.observation, v); for (const [i, t] of v.ticks.entries()) if (t.runId === null) {assert.equal(r.tickReferences[i].runHref, null); assert.equal(r.tickReferences[i].runId, null);} assert(!Object.hasOwn(r, 'state')); assert(!Object.hasOwn(r, 'gate'));});
});
test('disabled recovered admission retains original run while denial is not completion/cancellation', async () => {
  await transport(async () => json(normal), async () => {const r = await read(new Client(config)); const t = r.observation.ticks[3]; assert.equal(r.observation.items[1].enabled, false); assert.equal(t.state, 'Admitted'); assert.equal(t.reason, 'DISPATCH_REVOKED'); assert.equal(r.tickReferences[3].runHref, '/w/owned/e/local/runs/recovered-run'); assert(!Object.hasOwn(t, 'runState'));});
});
test('independent exact 100-row bounds are boundary observations, never totals or pagination', async () => {
  await transport(async () => json(bound), async () => {const r = await read(new Client(config)); assert.equal(r.observation.items.length, 100); assert.equal(r.observation.ticks.length, 100); assert.equal(r.bounds.scheduleBoundaryReached, true); assert.equal(r.bounds.tickBoundaryReached, true); assert(!Object.hasOwn(r.observation, 'nextCursor')); assert(!Object.hasOwn(r.observation, 'total')); assert(!Object.hasOwn(r.observation, 'truncated'));});
  await invalid(observation([...bound.items, item('extra')], [])); await invalid(observation([], [...bound.ticks, tick('extra', '2026-12-28T00:00:00Z')]));
});
test('outside-inventory parent and identical rendered tick timestamps remain separate original rows', async () => {
  await transport(async () => json(outside), async () => {const r = await read(new Client(config)); assert.deepEqual(r.observation, outside); assert.equal(r.tickReferences.length, 2); assert.equal(r.tickReferences[0].schedulePresence, 'OutsideReturnedInventory'); assert.equal(r.tickReferences[1].runHref, '/w/owned/e/local/runs/outside-parent-run'); assert.equal(r.observation.items.length, 100);});
});
test('original suite/credential metadata and due timestamp are preserved, no fabricated owner/grant', async () => {
  const v = observation([{...item(), suiteRevisionId: 'saved-suite@7', nextAt: '2026-12-28T04:00:00.000000+01:00', intervalSeconds: 86400}], []);
  await transport(async () => json(v), async () => {const r = await read(new Client(config)); assert.deepEqual(r.observation, v); assert(!Object.hasOwn(r.observation.items[0], 'ownerId')); assert(!Object.hasOwn(r.observation.items[0], 'seed')); assert(!Object.hasOwn(r, 'dispatchAllowed'));});
});
test('duplicate or malformed saved schedule/revision/interval/state metadata rejects', async () => {
  for (const mutate of [(v: any) => v.items[1] = v.items[0], (v: any) => v.items[0] = null, (v: any) => v.items[0].id = '../unsafe', (v: any) => v.items[0].suiteRevisionId = '../newest', (v: any) => v.items[0].intervalSeconds = 59, (v: any) => v.items[0].intervalSeconds = 86401, (v: any) => v.items[0].revision = 0, (v: any) => v.items[0].enabled = 'true', (v: any) => v.items[0].lastState = 'Passed', (v: any) => delete v.items[0].lastReason]) {const v = structuredClone(normal); mutate(v); await invalid(v);}
});
test('null/missing/unsafe/misordered tick facts and treating Passed as admission state reject', async () => {
  for (const mutate of [(v: any) => v.ticks[0] = null, (v: any) => delete v.ticks[0].runId, (v: any) => v.ticks[0].scheduleId = '../unsafe', (v: any) => v.ticks[0].runId = 'https://example.invalid/run', (v: any) => v.ticks.reverse(), (v: any) => v.ticks[0].tickAt = '2026-02-30T00:00:00Z', (v: any) => v.ticks[0].state = 'Passed', (v: any) => v.ticks[0].state = 'Admitted']) {const v = structuredClone(normal); mutate(v); await invalid(v);}
});
test('released item schema does not mask absent ticks or changed source policy literals', async () => {
  for (const mutate of [(v: any) => delete v.ticks, (v: any) => v.ticks = {}, (v: any) => v.misfirePolicy = 'Catch up all missed ticks', (v: any) => v.overlapPolicy = 'Dispatch concurrently']) {const v = structuredClone(normal); mutate(v); await invalid(v);}
});
test('scope captured before token callback, malformed input/preabort stop before token/fetch', async () => {
  const selected = {...scope}; await transport(async () => json(normal), async () => {const r = await readSchedules(new Client({...config, token: () => {selected.workspaceId = 'foreign'; return config.token;}}), selected); assert.deepEqual(r.selectedScope, scope); assert.equal(r.tickReferences[2].runHref, '/w/owned/e/local/runs/original-run');});
  let calls = 0; await transport(async () => {calls++; return json(normal);}, async () => {const lab = new Client({...config, token: () => {calls++; return config.token;}}); await assert.rejects(readSchedules(lab, {workspaceId: '../unsafe', environmentId: 'local'}), {code: 'VALIDATION_FAILED'}); const a = new AbortController(); a.abort(); await assert.rejects(readSchedules(lab, scope, a.signal));}); assert.equal(calls, 0);
});
test('current denial/missing scope/storage/transport errors preserve semantics and never become empty', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'FORBIDDEN'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, message: 'Controlled denial', fieldErrors: {}, retryable: false, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(read(new Client(config)), (e: unknown) => e instanceof LabError && e.code === code && e.status === status);}); assert.equal(calls, 1);}
  let calls = 0; await transport(async () => {calls++; throw TypeError('controlled unavailable transport');}, async () => {await assert.rejects(read(new Client(config)));}); assert.equal(calls, 1);
});
