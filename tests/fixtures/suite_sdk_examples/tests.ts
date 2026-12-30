import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Validator, type Schema} from 'jsonschema';
import {Client, LabError} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {suiteInput} from '../../../packages/contracts/runs';
import {workflowTemplate, workflowNodeType} from '../../../packages/contracts/workflow';
import {readSuitePage, nextSuitePage, inspectSuiteRevision, type SuiteRead} from '../../../packages/clients/examples/suites';
const scope = {workspaceId: 'owned', environmentId: 'local'}, token = '11111111-1111-1111-1111-111111111111';
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
function item(revisionId: string, createdAt = '2026-12-28T00:00:00.000Z', definition: any = suiteInput({name: 'Original local suite', steps: [{kind: 'connect'}, {kind: 'heartbeat'}]})): any {return {revisionId, name: definition.name, definition, createdAt};}
const normal = {items: [item('original-suite@1'), item('second-suite@1', '2026-12-28T00:00:01.000Z')], nextCursor: token};
const last = {items: [item('original-suite@2', '2026-12-28T00:00:02.000Z')], nextCursor: null};
const detail = {...structuredClone(normal.items[0]), seriesId: 'original-suite', revision: 1, parentRevisionId: null};
const typed = suiteInput({name: 'Original typed suite', formatRevision: 'local-suite@2', steps: [{kind: 'connect'}, {kind: 'wait', value: {parameter: 'pause'}}, {kind: 'assert', assertion: {type: 'schema', step: 1, equals: true}}], parameters: {pause: {unit: 'ms', minimum: 0, maximum: 200, default: 10}}, cases: [{id: 'short', inputs: {pause: 0}}, {id: 'long', inputs: {pause: 200}}]});
const visual = suiteInput(workflowTemplate('registration@1'));
const steps = [{kind: 'connect'}, {kind: 'test-cache-reset'}];
const nodes = [{id: 'start', type: 'start'}, ...steps.map((s, i) => ({id: 's' + (i + 1), type: workflowNodeType(s), step: i + 1})), {id: 'end', type: 'end'}];
const v4 = suiteInput({name: 'Original local cache fixture', formatRevision: 'local-suite@4', steps, workflow: {revision: 'local-workflow@1', nodes, edges: nodes.slice(1).map((n, i) => ({from: nodes[i].id, to: n.id}))}, tags: ['local']});
const bound = {items: Array.from({length: 200}, (_, i) => item('bounded-' + i + '@1')), nextCursor: null};
const vectors = {scope, token, normal, last, detail, typed: {items: [item('typed-suite@1', undefined, typed)], nextCursor: null}, visual: {items: [item('visual-suite@1', undefined, visual), item('cache-suite@1', undefined, v4)], nextCursor: null}, bound};
const listOp = OPERATIONS.find(v => v.id === 'suites.list')!, getOp = OPERATIONS.find(v => v.id === 'suites.get')!;
function contract(value: unknown, op: {response: unknown} = listOp) {assert.equal(new Validator().validate(value, op.response as unknown as Schema).valid, true, 'RELEASED_SUITE_RESPONSE_SCHEMA_REQUIRED');}
for (const p of [normal, last, vectors.typed, vectors.visual, bound]) {contract(p); for (const row of p.items) suiteInput(row.definition);}
contract(detail, getOp);
const out = process.env.EVLAB_SUITE_VECTORS_OUT; assert(out?.startsWith(process.cwd() + '/.local/qualification/')); fs.writeFileSync(out!, JSON.stringify(vectors) + '\n');
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const read = (lab: Client, limit = 2) => readSuitePage(lab, scope, {limit});
const captured = (page: any = normal): SuiteRead => ({selectedScope: {...scope}, limit: 2, page: structuredClone(page)});
async function invalid(value: unknown) {await transport(async () => json(value), async () => {await assert.rejects(read(new Client(config)), {code: 'INVALID_RESPONSE'});});}

test('actual SDK GET list binds scope/limit and released local schema without writes', async () => {
  assert.equal(listOp.method, 'GET'); assert.equal(listOp.capability, 'read'); assert.deepEqual(listOp.query, ['limit', 'cursor']); assert.equal(getOp.method, 'GET'); assert.equal(getOp.capability, 'read'); let calls = 0;
  await transport(async (url, init) => {calls++; const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/suites'); assert.deepEqual([...u.searchParams], [['limit', '2']]); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(normal);}, async () => {const r = await read(new Client(config)); assert.deepEqual(r.page, normal); assert.deepEqual(r.selectedScope, scope);}); assert.equal(calls, 1);
});
test('one explicit next page keeps original scope/limit and stops without GET at null end', async () => {
  let calls = 0; await transport(async url => {calls++; const u = new URL(String(url)); if (calls === 2) assert.deepEqual([...u.searchParams], [['limit', '2'], ['cursor', token]]); return json(calls === 1 ? normal : last);}, async () => {const first = await read(new Client(config)), next = await nextSuitePage(new Client(config), first); assert(next); assert.deepEqual(next.page, last); assert.equal(await nextSuitePage(new Client(config), next), null); assert.deepEqual(first.page, normal);}); assert.equal(calls, 2);
});
test('exact selected revision read compares original body and timestamp, preserving lineage', async () => {
  let calls = 0; const reply = {...structuredClone(detail), createdAt: '2026-12-28T01:00:00.000000+01:00'};
  await transport(async (url, init) => {calls++; assert.equal(new URL(String(url)).pathname, '/v1/workspaces/owned/environments/local/suites/original-suite@1'); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(reply);}, async () => {const r = await inspectSuiteRevision(new Client(config), captured(), 'original-suite@1'); assert.deepEqual(r.suite, reply); assert.equal(r.suite.parentRevisionId, null);}); assert.equal(calls, 1);
});
test('typed refs/cases/assertions and finite visual/cache definitions remain unresolved and unexecuted', async () => {
  for (const p of [vectors.typed, vectors.visual]) await transport(async () => json(p), async () => {assert.deepEqual((await read(new Client(config))).page, p);});
  assert.deepEqual(vectors.typed.items[0].definition.steps[1].value, {parameter: 'pause'}); assert.equal(vectors.typed.items[0].definition.cases.length, 2); assert.equal(vectors.visual.items[1].definition.steps[1].kind, 'test-cache-reset');
});
test('200 item cap, empty inventory and rendered timestamp ties are not false totals/order proofs', async () => {
  await transport(async () => json(bound), async () => {assert.equal((await read(new Client(config), 200)).page.items.length, 200); await assert.rejects(read(new Client(config), 199), {code: 'INVALID_RESPONSE'});});
  const tied = {items: [item('z-suite@1'), item('a-suite@1')], nextCursor: null}; await transport(async () => json(tied), async () => {assert.deepEqual((await read(new Client(config))).page, tied);});
  await transport(async () => json({items: [], nextCursor: null}), async () => {const p = await read(new Client(config)); assert.equal(await nextSuitePage(new Client(config), p), null);});
});
test('duplicates, reversed visible times, malformed items/body and overbound steps reject', async () => {
  for (const mutate of [(p: any) => p.items[1] = p.items[0], (p: any) => p.items.reverse(), (p: any) => p.items[0] = null, (p: any) => p.items[0].definition.name = 'different', (p: any) => p.items[0].definition.steps = [], (p: any) => p.items[0].definition.steps = Array.from({length: 33}, () => ({kind: 'heartbeat'})), (p: any) => p.items[0].definition.steps[0].kind = 'outside-subset', (p: any) => p.items[0].createdAt = '2026-02-30T00:00:00Z']) {const p = structuredClone(normal); mutate(p); await invalid(p);}
});
test('continuation rejects repeated original row, backward time, reused token and malformed cursor metadata', async () => {
  for (const p of [normal, {items: [normal.items[1]], nextCursor: null}, {items: [item('older@1', '2026-12-27T00:00:00Z')], nextCursor: null}]) await transport(async () => json(p), async () => {await assert.rejects(nextSuitePage(new Client(config), captured()), {code: 'INVALID_RESPONSE'});});
  for (const p of [{items: [], nextCursor: token}, {items: normal.items, nextCursor: '17'}, {items: normal.items}, {items: normal.items, nextCursor: null, total: 2}]) await invalid(p);
});
test('detail never adopts latest revision, changed definition/name/time or malformed lineage', async () => {
  for (const mutate of [(d: any) => d.revisionId = 'original-suite@2', (d: any) => d.definition.steps.push({kind: 'heartbeat'}), (d: any) => {d.name = 'different'; d.definition.name = d.name;}, (d: any) => d.createdAt = '2026-12-29T00:00:00Z', (d: any) => delete d.parentRevisionId, (d: any) => d.parentRevisionId = d.revisionId, (d: any) => d.revision = 0]) {const d = structuredClone(detail); mutate(d); await transport(async () => json(d), async () => {await assert.rejects(inspectSuiteRevision(new Client(config), captured(), 'original-suite@1'), {code: 'INVALID_RESPONSE'});});}
});
test('selected page captured before token callback; original parameter body cannot be swapped midawait', async () => {
  const p = captured(); const lab = new Client({...config, token: () => {p.page.items[0].definition.steps.push({kind: 'heartbeat'}); return config.token;}});
  await transport(async () => json(detail), async () => {assert.deepEqual((await inspectSuiteRevision(lab, p, 'original-suite@1')).suite, detail);});
  const selected = {...scope}; await transport(async () => json(normal), async () => {const r = await readSuitePage(new Client({...config, token: () => {selected.workspaceId = 'foreign'; return config.token;}}), selected, {limit: 2}); assert.deepEqual(r.selectedScope, scope);});
});
test('bad selection/limit and preabort stop before token/fetch', async () => {
  let calls = 0; await transport(async () => {calls++; return json(normal);}, async () => {const lab = new Client({...config, token: () => {calls++; return config.token;}}); for (const limit of [0, 201, 1.5]) await assert.rejects(read(lab, limit), {code: 'VALIDATION_FAILED'}); await assert.rejects(inspectSuiteRevision(lab, captured(), 'not-on-page@1'), {code: 'VALIDATION_FAILED'}); await assert.rejects(inspectSuiteRevision(lab, captured(), '../bad'), {code: 'VALIDATION_FAILED'}); const c = new AbortController(); c.abort(); await assert.rejects(readSuitePage(lab, scope, {signal: c.signal})); await assert.rejects(nextSuitePage(lab, captured(), c.signal));}); assert.equal(calls, 0);
});
test('expired/wrong-scope cursor and current revocation errors propagate with no restart', async () => {
  for (const [status, code] of [[400, 'VALIDATION_FAILED'], [401, 'UNAUTHENTICATED'], [403, 'FORBIDDEN'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, message: 'Controlled denial', fieldErrors: {}, retryable: false, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(nextSuitePage(new Client(config), captured()), (e: unknown) => e instanceof LabError && e.code === code && e.status === status);}); assert.equal(calls, 1);}
});
test('exact detail denial and unknown transport failure never fall back to list or submit', async () => {
  let calls = 0; await transport(async () => {calls++; return json({error: {code: 'NOT_FOUND', message: 'Controlled absence', fieldErrors: {}, retryable: false, requestId: 'controlled'}}, 404);}, async () => {await assert.rejects(inspectSuiteRevision(new Client(config), captured(), 'original-suite@1'), {code: 'NOT_FOUND', status: 404});}); assert.equal(calls, 1);
  calls = 0; await transport(async () => {calls++; throw TypeError('controlled transport unavailable');}, async () => {await assert.rejects(read(new Client(config)));}); assert.equal(calls, 1);
});
