import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Validator, type Schema} from 'jsonschema';
import {Client, LabError} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {targetRevision, INTERNAL_TARGET} from '../../../apps/api/targets';
import {TARGET201_DEFINITION} from '../../../packages/contracts/ocpp201_resources';
import {OCPP201_INTERNAL_PROTOCOL, OCPP201_INTERNAL_BASELINE, OCPP201_INTERNAL_PROFILE} from '../../../packages/contracts/ocpp201_runtime';
import {readInternalTargets, inspectInternalTarget, readInternalTargets201, selectInternalTarget201, type InternalTargetRead} from '../../../packages/clients/examples/internal_targets';
const scope = {workspaceId: 'owned', environmentId: 'local'};
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
const context = {protocol: OCPP201_INTERNAL_PROTOCOL, baselineId: OCPP201_INTERNAL_BASELINE, profile: OCPP201_INTERNAL_PROFILE};
const canonical = (v: any): string => JSON.stringify(v === null || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(x => JSON.parse(canonical(x))) : Object.fromEntries(Object.keys(v).sort().map(k => [k, JSON.parse(canonical(v[k]))])));
function legacy(id = 'internal-reference@1', name = 'Intérnal 🔌 reference'): any {return targetRevision({workspace_id: scope.workspaceId, environment_id: scope.environmentId, revision_id: id, name, kind: 'internal', definition: {...INTERNAL_TARGET}});}
function resource201(id = 'ocpp201-internal@1', name = 'Internal 2.0.1 reference'): any {return {format: 'local-ocpp201-target-resource@1', revisionId: id, name, kind: 'internal', ...context, definition: {...TARGET201_DEFINITION}, fingerprint: createHash('sha256').update(canonical([scope.workspaceId, scope.environmentId, id, name, 'internal', TARGET201_DEFINITION])).digest('hex')};}
const normal = {items: [legacy(), legacy('second-internal@1')], nextCursor: null};
function list201(items: any[] = [resource201()], matchedCount = items.length): any {return {format: 'local-ocpp201-target-list@1', ...context, items, matchedCount, returnedCount: items.length, truncated: items.length < matchedCount};}
const approved201 = list201();
const bound201 = list201(Array.from({length: 200}, (_, i) => resource201('selected-' + i + '@1')), 201);
const vectors = {scope, normal, approved201, bound201, empty: {items: [], nextCursor: null}, empty201: list201([]), legacyOver200: {items: Array.from({length: 201}, (_, i) => legacy('copy-' + i + '@1')), nextCursor: null}};
const legacyOp = OPERATIONS.find(x => x.id === 'targets.list')!, detailOp = OPERATIONS.find(x => x.id === 'targets.get')!, op201 = OPERATIONS.find(x => x.id === 'targets201.list')!;
function contract(v: unknown, op: {response: unknown}) {assert.equal(new Validator().validate(v, op.response as unknown as Schema).valid, true, 'RELEASED_TARGET_SCHEMA_REQUIRED');}
for (const p of [normal, vectors.empty, vectors.legacyOver200]) contract(p, legacyOp);
for (const p of [approved201, bound201, vectors.empty201]) contract(p, op201);
contract(normal.items[0], detailOp);
const out = process.env.EVLAB_TARGET_VECTORS_OUT; assert(out?.startsWith(process.cwd() + '/.local/qualification/')); fs.writeFileSync(out!, JSON.stringify(vectors) + '\n');
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const captured = (): InternalTargetRead => ({selectedScope: {...scope}, protocol: 'OCPP 1.6J', observation: structuredClone(normal)});
const read = (lab: Client) => readInternalTargets(lab, scope);
async function invalid(v: unknown, version201 = false) {await transport(async () => json(v), async () => {await assert.rejects(version201 ? readInternalTargets201(new Client(config), scope) : read(new Client(config)), {code: 'INVALID_RESPONSE'});});}

test('actual legacy target list/get are exact scoped GETs, bound original revision without effects', async () => {
  for (const op of [legacyOp, detailOp, op201]) {assert.equal(op.method, 'GET'); assert.equal(op.capability, 'read');} let calls = 0;
  await transport(async (url, init) => {const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/' + (++calls === 1 ? 'targets' : 'targets/internal-reference@1')); assert.equal(u.search, ''); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(calls === 1 ? normal : normal.items[0]);}, async () => {const r = await read(new Client(config)); const d = await inspectInternalTarget(new Client(config), r, 'internal-reference@1'); assert.deepEqual(d.target, normal.items[0]); assert.deepEqual(d.selectedScope, scope);}); assert.equal(calls, 2);
});
test('separate 201 list keeps approved baseline/profile and exact local selection without a detail call', async () => {
  assert.equal(OPERATIONS.some(x => (x.id as string) === 'targets201.get'), false); let calls = 0;
  await transport(async (url, init) => {calls++; assert.equal(new URL(String(url)).pathname, '/v1/workspaces/owned/environments/local/ocpp201/targets'); assert.equal(init?.method, 'GET'); return json(approved201);}, async () => {const r = await readInternalTargets201(new Client(config), scope); const selected = await selectInternalTarget201(r, 'ocpp201-internal@1'); assert.deepEqual(selected.target, approved201.items[0]); assert.equal(selected.protocol, 'OCPP 2.0.1');}); assert.equal(calls, 1);
});
test('fingerprints bind original scope/identity/name/policy, real UTF8 and definition key order', async () => {
  const shuffled = structuredClone(normal); shuffled.items[0].definition = Object.fromEntries(Object.entries(shuffled.items[0].definition).reverse());
  await transport(async () => json(shuffled), async () => {assert.deepEqual((await read(new Client(config))).observation, shuffled);});
  const v = list201([resource201('unicode201@1', 'Intérnal 201 🔌')]); v.items[0].definition = Object.fromEntries(Object.entries(v.items[0].definition).reverse());
  await transport(async () => json(v), async () => {assert.deepEqual((await readInternalTargets201(new Client(config), scope)).observation, v);});
});
test('empty positive inventories stay separate; no inferred configured/online/passing target', async () => {
  await transport(async () => json(vectors.empty), async () => {assert.deepEqual((await read(new Client(config))).observation, vectors.empty);});
  await transport(async () => json(vectors.empty201), async () => {const r = await readInternalTargets201(new Client(config), scope); assert.deepEqual(r.observation, vectors.empty201); assert(!Object.hasOwn(r, 'ready')); assert(!Object.hasOwn(r, 'gate'));});
});
test('legacy has no invented 200 row cap, while 201 retains exact bounded counts/truncation', async () => {
  await transport(async () => json(vectors.legacyOver200), async () => {assert.equal((await read(new Client(config))).observation.items.length, 201);});
  await transport(async () => json(bound201), async () => {const r = await readInternalTargets201(new Client(config), scope); assert.equal(r.observation.returnedCount, 200); assert.equal(r.observation.matchedCount, 201); assert.equal(r.observation.truncated, true); assert(!Object.hasOwn(r.observation, 'nextCursor')); await assert.rejects(selectInternalTarget201(r, 'outside-returned-window@1'), {code: 'VALIDATION_FAILED'});});
});
test('current legacy detail never adopts a new revision, renamed original or changed fingerprint', async () => {
  for (const replacement of [legacy('internal-reference@2'), legacy('internal-reference@1', 'Different original name'), {...legacy(), fingerprint: 'f'.repeat(64)}]) await transport(async () => json(replacement), async () => {await assert.rejects(inspectInternalTarget(new Client(config), captured(), 'internal-reference@1'), {code: 'INVALID_RESPONSE'});});
});
test('external endpoints, policy/implementation changes, unsafe identity and duplicate revisions reject', async () => {
  for (const mutate of [(p: any) => p.items[0].kind = 'external', (p: any) => p.items[0].definition.endpoint = 'ws://127.0.0.1:1', (p: any) => p.items[0].definition.runtime = 'external', (p: any) => p.items[0].definition.implementation = 'external-reference@1', (p: any) => p.items[0].definition.policy = 'other@1', (p: any) => p.items[0].revisionId = '../unsafe', (p: any) => p.items[1] = p.items[0], (p: any) => p.items[0] = null, (p: any) => p.nextCursor = 'invented']) {const p = structuredClone(normal); mutate(p); await invalid(p);}
});
test('neither protocol is substituted or mixed, even with syntactically similar revision IDs', async () => {
  await invalid({items: [approved201.items[0]], nextCursor: null}); await invalid(list201([normal.items[0]]), true);
  let calls = 0; await transport(async () => {calls++; return json(normal.items[0]);}, async () => {const r: any = {selectedScope: scope, protocol: 'OCPP 2.0.1', observation: approved201}; await assert.rejects(inspectInternalTarget(new Client(config), r, 'ocpp201-internal@1'), {code: 'VALIDATION_FAILED'}); await assert.rejects(selectInternalTarget201(captured() as any, 'internal-reference@1'), {code: 'VALIDATION_FAILED'});}); assert.equal(calls, 0);
});
test('wrong scope digest, 201 context mismatch and count/size contradictions reject', async () => {
  const otherScope = targetRevision({workspace_id: 'foreign', environment_id: 'local', revision_id: 'internal-reference@1', name: normal.items[0].name, kind: 'internal', definition: INTERNAL_TARGET}); await invalid({items: [otherScope], nextCursor: null});
  for (const mutate of [(p: any) => p.baselineId = 'foreign', (p: any) => p.items[0].profile = 'other', (p: any) => p.items[0].definition.policy = 'internal-r0@1', (p: any) => p.returnedCount = 0, (p: any) => p.matchedCount = 0, (p: any) => p.truncated = true, (p: any) => p.items[0].fingerprint = 'f'.repeat(64)]) {const p = structuredClone(approved201); mutate(p); await invalid(p, true);}
  const over = list201(Array.from({length: 201}, (_, i) => resource201('over-' + i + '@1'))); await invalid(over, true);
});
test('captured original and selected scope survive token callback mutation', async () => {
  const r = captured(); await transport(async () => json(normal.items[0]), async () => {const d = await inspectInternalTarget(new Client({...config, token: () => {r.observation.items[0].name = 'changed'; r.selectedScope.workspaceId = 'foreign'; return config.token;}}), r, 'internal-reference@1'); assert.deepEqual(d.target, normal.items[0]); assert.deepEqual(d.selectedScope, scope);});
  const selected = {...scope}; await transport(async () => json(normal), async () => {const r = await readInternalTargets(new Client({...config, token: () => {selected.workspaceId = 'foreign'; return config.token;}}), selected); assert.deepEqual(r.selectedScope, scope);});
});
test('unselected or malformed revision/scope and preabort stop before token/fetch', async () => {
  let calls = 0; await transport(async () => {calls++; return json(normal);}, async () => {const lab = new Client({...config, token: () => {calls++; return config.token;}}); await assert.rejects(inspectInternalTarget(lab, captured(), 'not-selected@1'), {code: 'VALIDATION_FAILED'}); await assert.rejects(inspectInternalTarget(lab, captured(), '../bad'), {code: 'VALIDATION_FAILED'}); await assert.rejects(readInternalTargets(lab, {workspaceId: '../bad', environmentId: 'local'}), {code: 'VALIDATION_FAILED'}); const a = new AbortController(); a.abort(); await assert.rejects(readInternalTargets(lab, scope, a.signal)); await assert.rejects(readInternalTargets201(lab, scope, a.signal)); await assert.rejects(inspectInternalTarget(lab, captured(), 'internal-reference@1', a.signal));}); assert.equal(calls, 0);
});
test('current denial/target-not-approved/missing/storage/transport propagate with no protocol fallback', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'TARGET_NOT_APPROVED'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, message: 'Controlled denial', fieldErrors: {}, retryable: false, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(readInternalTargets201(new Client(config), scope), (e: unknown) => e instanceof LabError && e.code === code && e.status === status);}); assert.equal(calls, 1);}
  for (const [status, code] of [[403, 'TARGET_NOT_APPROVED'], [404, 'NOT_FOUND']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, message: 'Controlled exact revision denial', fieldErrors: {}, retryable: false, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(inspectInternalTarget(new Client(config), captured(), 'internal-reference@1'), (e: unknown) => e instanceof LabError && e.code === code && e.status === status);}); assert.equal(calls, 1);}
  let calls = 0; await transport(async () => {calls++; throw TypeError('controlled unavailable transport');}, async () => {await assert.rejects(read(new Client(config)));}); assert.equal(calls, 1);
});
