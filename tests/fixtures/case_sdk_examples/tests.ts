import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Validator, type Schema} from 'jsonschema';
import {Client, LabError} from '../../../packages/clients/typescript/src/index';
import {OPERATIONS} from '../../../packages/clients/typescript/src/operations';
import {CASE_CATALOG_REVISION, CASE_SOURCE, ORIGINAL_CASES} from '../../../packages/contracts/case_catalog';
import {suiteInput} from '../../../packages/contracts/runs';
import {referenceInput} from '../../../packages/contracts/reference';
import originals from '../../../packages/clients/examples/case_originals.json';
import {readCaseCatalog, readCaseResults, type CaseCatalogRead} from '../../../packages/clients/examples/cases';
const scope = {workspaceId: 'owned', environmentId: 'local'}, caseId = 'registration-heartbeat';
const config = {baseUrl: 'http://127.0.0.1:1', ...scope, token: 'controlled-not-account-authority'};
const canonical = (v: any): string => JSON.stringify(v === null || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(x => JSON.parse(canonical(x))) : Object.fromEntries(Object.keys(v).sort().map(k => [k, JSON.parse(canonical(v[k]))])));
const expectedCatalog = {revision: CASE_CATALOG_REVISION, source: CASE_SOURCE, modules: [...new Set(ORIGINAL_CASES.map(x => x.moduleId))], items: ORIGINAL_CASES};
assert.deepEqual(originals.catalog, expectedCatalog, 'PUBLIC_EXAMPLE_DATA_MUST_MATCH_ACTUAL_ORIGINAL_CONTRACT');
for (const item of ORIGINAL_CASES) {
  const normalized = suiteInput(item.definition), definition = {...normalized, reference: referenceInput(normalized.reference)};
  const selection = {policyRevision: 'local-catalog-evidence@1', catalogRevision: CASE_CATALOG_REVISION, caseId: item.id, caseRevision: item.revision, moduleId: item.moduleId, title: item.title, protocol: item.protocol, role: item.role, kind: item.kind, required: item.required, source: item.source, definitionSha256: createHash('sha256').update(canonical(definition)).digest('hex'), manualChecks: item.manualChecks};
  assert.deepEqual(originals.selections.find(x => x.caseId === item.id), selection, 'ORIGINAL_NORMALIZED_SELECTION_HASH_REQUIRED');
}
const catalog = {...structuredClone(originals.catalog), selectionMeaning: 'Explicit original catalog selection, not current execution or certification.'};
const captured = (): CaseCatalogRead => ({selectedScope: {...scope}, catalog: structuredClone(catalog)});
function row(id: string, createdAt: string, state = 'Passed', selected = caseId): any {
  return {id, stationId: 'original-station', suiteRevisionId: 'original-suite@1', createdBy: 'controlled', trigger: null,
    state, cleanup: state === 'Running' ? 'Pending' : 'Complete', recordedGate: state === 'Running' ? 'Pending' : state === 'Passed' ? 'Passed' : 'Blocked', gate: state === 'Running' ? 'Pending' : state === 'Passed' ? 'Passed' : 'Blocked',
    captureIntegrity: state === 'Running' ? 'Pending' : 'Complete', expectedFrameCount: null, expectedCheckCount: null, evidenceState: state === 'Running' ? 'Pending' : 'Available', cancelRequested: false,
    createdAt, startedAt: null, finishedAt: state === 'Running' ? null : createdAt, reason: null, executionPhase: state === 'Running' ? 'Executing' : 'Finished', terminationState: null, terminationReason: null, terminationRecordedAt: null, cleanupStartedAt: null, cleanupDeadline: null, cleanupFinishedAt: null, cleanupReason: null, recoveryReason: null,
    catalogSelection: structuredClone(originals.selections.find(x => x.caseId === selected))};
}
function result(latestRun: any = row('latest-run', '2026-12-28T01:00:00.000Z', 'Skipped'), historicalRuns: any[] = [row('old-pass', '2026-12-28T00:00:00.000Z')], selected = caseId): any {
  return {catalogRevision: CASE_CATALOG_REVISION, caseId: selected, latestRun, historicalRuns, truncated: false, historyLimit: 20, meaning: 'Latest is separate; historical pass never qualifies another execution.'};
}
const pending = result(row('pending-run', '2026-12-28T01:00:00.000Z', 'Running'));
const expired = result(row('expired-run', '2026-12-28T01:00:00.000Z')); Object.assign(expired.latestRun, {evidenceState: 'Expired', gate: 'Blocked'});
const inconsistent = result(); inconsistent.latestRun.catalogSelection.title = 'Changed retained selection metadata';
const charge = result(row('charge-run', '2026-12-28T01:00:00.000Z', 'Passed', 'internal-charge'), [], 'internal-charge'); charge.latestRun.gate = 'Blocked';
const firstCause = result(); Object.assign(firstCause.latestRun, {state: 'Failed', cleanup: 'Uncertain', terminationState: 'Failed', terminationReason: 'ORIGINAL_FAILURE', cleanupReason: 'OWNED_CLOSE_UNCONFIRMED', cancelRequested: true});
const bound = result(row('newest', '2026-12-28T01:00:00.000Z'), Array.from({length: 19}, (_, i) => row('history-' + i, '2026-12-27T00:00:00.000Z'))); bound.truncated = true;
const vectors = {scope, caseId, catalog, normal: result(), pending, expired, inconsistent, charge, firstCause, bound, empty: result(null, [])};
const listOp = OPERATIONS.find(x => x.id === 'cases.list')!, resultsOp = OPERATIONS.find(x => x.id === 'cases.results')!;
function contract(value: unknown, op: {response: unknown} = resultsOp) {assert.equal(new Validator().validate(value, op.response as unknown as Schema).valid, true, 'RELEASED_CASE_SCHEMA_REQUIRED');}
contract(catalog, listOp); for (const value of [vectors.normal, pending, expired, inconsistent, charge, firstCause, bound, vectors.empty]) contract(value);
const out = process.env.EVLAB_CASE_VECTORS_OUT; assert(out?.startsWith(process.cwd() + '/.local/qualification/')); fs.writeFileSync(out!, JSON.stringify(vectors) + '\n');
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const read = (lab: Client) => readCaseResults(lab, captured(), caseId);
async function invalid(value: unknown) {await transport(async () => json(value), async () => {await assert.rejects(read(new Client(config)), {code: 'INVALID_RESPONSE'});});}

test('actual scoped catalog/results GETs use exact grants/IDs and never submit or review', async () => {
  assert.equal(listOp.method, 'GET'); assert.equal(listOp.capability, 'read'); assert.equal(resultsOp.method, 'GET'); assert.equal(resultsOp.capability, 'read'); let calls = 0;
  await transport(async (url, init) => {const u = new URL(String(url)); assert.equal(u.pathname, '/v1/workspaces/owned/environments/local/' + (++calls === 1 ? 'cases' : 'cases/registration-heartbeat/results')); assert.equal(u.search, ''); assert.equal(init?.method, 'GET'); assert.equal(init?.body, undefined); return json(calls === 1 ? catalog : vectors.normal);}, async () => {const c = await readCaseCatalog(new Client(config), scope); const r = await readCaseResults(new Client(config), c, caseId); assert.deepEqual(c.catalog, catalog); assert.deepEqual(r.results, vectors.normal); assert.equal(r.references.latest?.runHref, '/w/owned/e/local/runs/latest-run');}); assert.equal(calls, 2);
});
test('exact original catalog provenance/definition/manual requirement are not external certification', async () => {
  await transport(async () => json(catalog), async () => {const c = await readCaseCatalog(new Client(config), scope); assert.equal(c.catalog.items.length, 3); const charge = c.catalog.items.find((x: any) => x.id === 'internal-charge'); assert.equal(charge.manualChecks[0].independent, true); assert.equal(charge.source.kind, 'project-original'); assert.equal(charge.definition.templateId, 'charging@1'); assert.deepEqual(c.catalog.items, ORIGINAL_CASES);});
});
test('latest Skipped/Running is never rescued by historical Passed or inferred for empty case', async () => {
  for (const value of [vectors.normal, pending, vectors.empty]) await transport(async () => json(value), async () => {const r = await read(new Client(config)); assert.deepEqual(r.results, value); assert(!Object.hasOwn(r, 'gate')); assert.equal(r.references.latest === null, value.latestRun === null); assert.equal(r.references.history.length, value.historicalRuns.length);});
});
test('expired evidence and original Failed/Uncertain cause remain retained metadata', async () => {
  for (const value of [expired, firstCause]) await transport(async () => json(value), async () => {const r = await read(new Client(config)); assert.deepEqual(r.results, value); assert.equal(r.references.latest?.runId, value.latestRun.id);}); assert.equal(expired.latestRun.recordedGate, 'Passed'); assert.equal(firstCause.latestRun.cancelRequested, true); assert.equal(firstCause.latestRun.terminationState, 'Failed');
});
test('selection inconsistency is labelled separately while original blocked run remains visible', async () => {
  for (const field of ['title', 'definitionSha256']) {const v = structuredClone(vectors.inconsistent); if (field === 'definitionSha256') {v.latestRun.catalogSelection = structuredClone(originals.selections[0]); v.latestRun.catalogSelection.definitionSha256 = 'f'.repeat(64);} await transport(async () => json(v), async () => {const r = await read(new Client(config)); assert.deepEqual(r.results, v); assert.equal(r.references.latest?.selectionConsistency, 'UnavailableOrInconsistent'); assert.equal(r.references.history[0].selectionConsistency, 'MatchesOriginalSelectionMetadata');});}
});
test('charge manual requirement and automated Passed/current Blocked stay independent', async () => {
  await transport(async () => json(charge), async () => {const r = await readCaseResults(new Client(config), captured(), 'internal-charge'); assert.equal(r.results.latestRun.state, 'Passed'); assert.equal(r.results.latestRun.recordedGate, 'Passed'); assert.equal(r.results.latestRun.gate, 'Blocked'); assert.equal(r.results.latestRun.catalogSelection.manualChecks.length, 1); assert.equal(r.references.latest?.selectionConsistency, 'MatchesOriginalSelectionMetadata');});
});
test('20 retained rows/truncation, timestamp ties and zero-history positive never invent a cursor/total', async () => {
  for (const v of [bound, {...bound, truncated: false}, result(row('a-newest', '2026-12-28T00:00:00Z'), [row('z-historical', '2026-12-28T00:00:00Z')]), result(row('only-run', '2026-12-28T00:00:00Z'), [])]) await transport(async () => json(v), async () => {const r = await read(new Client(config)); assert.deepEqual(r.results, v); assert(!Object.hasOwn(r.results, 'nextCursor'));});
});
test('changed catalog/source/revision/definition/manual requirements refuse before result request', async () => {
  for (const mutate of [(c: any) => c.revision = 'foreign@1', (c: any) => c.source.kind = 'third-party', (c: any) => c.items[0].definition.steps.push({kind: 'heartbeat'}), (c: any) => c.items[1].manualChecks = [], (c: any) => c.items.push(c.items[0]), (c: any) => c.items[0].revision = true]) {const c = structuredClone(catalog); mutate(c); await transport(async () => json(c), async () => {await assert.rejects(readCaseCatalog(new Client(config), scope), {code: 'INVALID_RESPONSE'});}); let calls = 0; await transport(async () => {calls++; return json(vectors.normal);}, async () => {await assert.rejects(readCaseResults(new Client(config), {selectedScope: scope, catalog: c}, caseId), {code: 'INVALID_RESPONSE'});}); assert.equal(calls, 0);}
});
test('foreign result/case/selection, duplicate run/null history/backward ordering reject', async () => {
  for (const mutate of [(v: any) => v.caseId = 'internal-charge', (v: any) => v.catalogRevision = 'foreign@1', (v: any) => v.latestRun.catalogSelection.caseId = 'internal-charge', (v: any) => v.latestRun.catalogSelection.catalogRevision = 'foreign@1', (v: any) => v.historicalRuns[0] = v.latestRun, (v: any) => v.historicalRuns[0] = null, (v: any) => v.historicalRuns[0].createdAt = '2026-12-29T00:00:00Z', (v: any) => v.latestRun.id = '../unsafe', (v: any) => {v.latestRun.evidenceState = 'Expired'; v.latestRun.gate = 'Passed';}]) {const v = result(); mutate(v); await invalid(v);}
});
test('missing fields/overbound history and impossible truncated/empty shape reject', async () => {
  for (const mutate of [(v: any) => delete v.latestRun, (v: any) => v.historicalRuns = Array.from({length: 20}, () => row('old', '2026-12-27T00:00:00Z')), (v: any) => v.truncated = true, (v: any) => v.latestRun = null, (v: any) => delete v.latestRun.expectedFrameCount, (v: any) => v.latestRun.createdAt = '2026-02-30T00:00:00Z', (v: any) => v.historyLimit = 21]) {const v = result(); mutate(v); await invalid(v);}
});
test('selection/scope captured before token callback, unsupported ID/preabort make no request', async () => {
  const c = captured(); await transport(async () => json(vectors.normal), async () => {const lab = new Client({...config, token: () => {c.catalog.items[0].title = 'changed'; c.selectedScope.workspaceId = 'foreign'; return config.token;}}); assert.deepEqual((await readCaseResults(lab, c, caseId)).selectedScope, scope);});
  let calls = 0; await transport(async () => {calls++; return json(catalog);}, async () => {const lab = new Client({...config, token: () => {calls++; return config.token;}}); await assert.rejects(readCaseResults(lab, captured(), 'unknown-case'), {code: 'VALIDATION_FAILED'}); const a = new AbortController(); a.abort(); await assert.rejects(readCaseCatalog(lab, scope, a.signal)); await assert.rejects(readCaseResults(lab, captured(), caseId, a.signal));}); assert.equal(calls, 0);
});
test('current denial/missing case/storage/transport errors propagate once without fallback', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'FORBIDDEN'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {let calls = 0; await transport(async () => {calls++; return json({error: {code, message: 'Controlled denial', fieldErrors: {}, retryable: false, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(read(new Client(config)), (e: unknown) => e instanceof LabError && e.code === code && e.status === status);}); assert.equal(calls, 1);}
  let calls = 0; await transport(async () => {calls++; throw TypeError('controlled unavailable transport');}, async () => {await assert.rejects(read(new Client(config)));}); assert.equal(calls, 1);
});
