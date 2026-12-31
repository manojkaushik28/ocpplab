import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Client} from '../../../packages/clients/typescript/src/index';
import {listOriginalModels, inspectOriginalModel, type OriginalModel, type ModelFilters} from '../../../packages/clients/examples/model_catalog';
import {MODEL_CATALOG_REVISION, ORIGINAL_MODEL_TEMPLATES, MODEL_CATALOG_SOURCE} from '../../../packages/contracts/model_catalog';
const config = {baseUrl: 'http://127.0.0.1:1', workspaceId: 'owned', environmentId: 'local', token: 'controlled-not-account-authority'};
const canonical = (v: any): string => v === null || typeof v !== 'object' ? JSON.stringify(v) : Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']' : '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
const digest = (v: unknown) => createHash('sha256').update(canonical(v)).digest('hex');
const items = ORIGINAL_MODEL_TEMPLATES.map(item => ({...structuredClone(item), catalogRevision: MODEL_CATALOG_REVISION, protocol: 'OCPP 1.6J', source: structuredClone(MODEL_CATALOG_SOURCE), definitionSha256: digest(item.definition), claims: {topology: 'Declared single virtual EVSE/connector', runtime: 'Selected local OCPP 1.6J station/internal-reference subset', physicalCapability: 'Unverified', vendorEndorsement: 'Not claimed'}})) as OriginalModel[];
const emptyQuery = {q: '', kind: '', connectorType: '', publisher: '', protocol: ''};
function window(query: Record<string, string> = emptyQuery) {
  const found = items.filter(item => (!query.q || (item.title + ' ' + item.description + ' ' + item.definition.name).toLowerCase().includes(query.q.toLowerCase())) && (!query.kind || item.definition.kind === query.kind) && (!query.connectorType || item.definition.connectorType === query.connectorType) && (!query.publisher || item.source.publisher.toLowerCase().includes(query.publisher.toLowerCase())) && (!query.protocol || item.protocol === query.protocol));
  return {revision: MODEL_CATALOG_REVISION, source: structuredClone(MODEL_CATALOG_SOURCE), query, items: structuredClone(found), total: found.length, inventoryMeaning: 'Complete finite original catalog for this revision, not an OEM hardware inventory. Additional protocol/role qualification remains separate.'};
}
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {status});
async function transport(fn: typeof fetch, action: () => Promise<void>) {const original = globalThis.fetch; globalThis.fetch = fn; try {await action();} finally {globalThis.fetch = original;}}
const vectorPath = process.env.EVLAB_MODEL_CATALOG_VECTORS_OUT;
assert(vectorPath?.startsWith(process.cwd() + '/.local/qualification/'));
fs.writeFileSync(vectorPath!, JSON.stringify({items, window: window(), emptyQuery}) + '\n');

test('actual three-template contract is read through scoped SDK GETs with exact unchanged detail', async () => {
  const calls: {url: URL; method: string}[] = [];
  await transport(async (url, init) => {const u = new URL(String(url)); calls.push({url: u, method: init!.method!}); assert.equal(init?.body, undefined); assert.equal((init!.headers as Record<string, string>)['Idempotency-Key'], undefined); return json(u.pathname.endsWith('/model-catalog') ? window() : items[1]);}, async () => {
    const lab = new Client(config), listed = await listOriginalModels(lab); assert.equal(listed.total, 3);
    assert.deepEqual(listed.items.map(item => item.definition), ORIGINAL_MODEL_TEMPLATES.map(item => item.definition));
    const detail = await inspectOriginalModel(lab, listed.items[1]); assert.deepEqual(detail, items[1]);
    assert.deepEqual(detail.source, MODEL_CATALOG_SOURCE); assert.equal(detail.claims.physicalCapability, 'Unverified');
  }); assert.deepEqual(calls.map(c => c.method), ['GET', 'GET']);
  assert(calls.every(c => c.url.pathname.startsWith('/v1/workspaces/owned/environments/local/model-catalog'))); assert.equal(calls[1].url.search, '');
});
test('all five finite filters retain normalized echo, actual matching templates and an honest empty facet', async () => {
  for (const f of [{q: ' DC '}, {kind: 'AC'}, {connectorType: 'CCS2'}, {publisher: 'ev lab'}, {protocol: 'OCPP 1.6J'}, {connectorType: 'CHAdeMO'}, {q: '  '}] as ModelFilters[]) {
    const expected = {...emptyQuery, ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]))};
    let calls = 0; await transport(async url => {calls++; const u = new URL(String(url)); assert.deepEqual(Object.fromEntries(u.searchParams), expected); return json(window(expected));}, async () => {const result = await listOriginalModels(new Client(config), f); assert.deepEqual(result.query, expected); assert.deepEqual(result.items, window(expected).items); if (f.connectorType === 'CHAdeMO') assert.equal(result.total, 0);}); assert.equal(calls, 1);
  }
});
test('changed original catalog, item revision, definition or source cannot silently replace a selection', async () => {
  const changed = structuredClone(items[0]); changed.definition.name = 'Changed original'; changed.definitionSha256 = digest(changed.definition);
  const changedSource = structuredClone(items[0]); changedSource.source.attribution = 'Different source wording';
  for (const value of [{...items[0], catalogRevision: 'evlab-original-models@2'}, {...items[0], revision: 2}, changed, changedSource, items[1]]) {
    let calls = 0; await transport(async () => {calls++; return json(value);}, async () => {await assert.rejects(inspectOriginalModel(new Client(config), items[0]), {code: 'INVALID_RESPONSE'});}); assert.equal(calls, 1);
  }
});
test('bad digest, topology, protocol, attribution and optimistic physical claims fail closed', async () => {
  const falseId = structuredClone(items[0]);
  (falseId.definition.evses[0] as unknown as {evseId: boolean}).evseId = true;
  falseId.definitionSha256 = digest(falseId.definition);
  const definitions = [falseId,
    {...items[0], definitionSha256: '0'.repeat(64)},
    {...items[0], definition: {...items[0].definition, evses: []}},
    {...items[0], source: {...items[0].source, publisher: 'External OEM'}},
    {...items[0], protocol: 'OCPP 2.0.1'},
    {...items[0], claims: {...items[0].claims, physicalCapability: 'Qualified'}},
    {...items[0], definition: {...items[0].definition, maxPowerKw: 500}},
    {...items[0], definition: {...items[0].definition, remoteUrl: 'not-fetched'}}, null,
  ];
  for (const value of definitions) await transport(async () => json(value), async () => {await assert.rejects(inspectOriginalModel(new Client(config), items[0]), {code: 'INVALID_RESPONSE'});});
});
test('list rejects omitted filters, count inflation, duplicates, nonmatching rows and invented paging', async () => {
  for (const value of [{...window(), query: {}}, {...window(), total: 4}, {...window(), items: [items[0], items[0]], total: 2}, {...window(), nextCursor: 'invented'}, {...window(), source: {...MODEL_CATALOG_SOURCE, kind: 'external'}}, {...window({...emptyQuery, kind: 'AC'}), items: [items[1]], total: 1}]) {
    const f = (value as any).query.kind === 'AC' ? {kind: 'AC'} as const : {};
    let calls = 0; await transport(async () => {calls++; return json(value);}, async () => {await assert.rejects(listOriginalModels(new Client(config), f), {code: 'INVALID_RESPONSE'});}); assert.equal(calls, 1);
  }
});
test('invalid filters refuse before token or fetch without widening protocols or adding cursors', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}});
  await transport(async () => {calls++; return json({});}, async () => {
    for (const f of [{cursor: 'bad'}, {q: 'x'.repeat(121)}, {q: 'x\n'}, {q: '😀'.repeat(61)}, {kind: 'Other'}, {protocol: 'OCPP 2.0.1'}, {connectorType: 'Other'}]) await assert.rejects(listOriginalModels(lab, f as ModelFilters), {code: 'VALIDATION_FAILED'});
  }); assert.equal(calls, 0);
});
test('malformed or edited caller selection never starts a detail request', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}});
  await transport(async () => {calls++; return json({});}, async () => {
    for (const v of [null, {...items[0], id: 'external'}, {...items[0], definitionSha256: 'bad'}, {...items[0], definition: {...items[0].definition, name: 'Unbound edited draft'}}]) await assert.rejects(inspectOriginalModel(lab, v as OriginalModel), {code: 'INVALID_RESPONSE'});
  }); assert.equal(calls, 0);
});
test('a delayed token callback cannot mutate the original selection or filter request', async () => {
  const selected = structuredClone(items[0]); const f: ModelFilters = {kind: 'AC'};
  const lab = new Client({...config, token: async () => {selected.definition.name = 'Caller changed draft'; selected.source.attribution = 'Changed'; f.kind = 'DC'; return config.token;}});
  await transport(async url => {const u = new URL(String(url)); if (u.search) {assert.equal(u.searchParams.get('kind'), 'AC'); return json(window({...emptyQuery, kind: 'AC'}));} assert(u.pathname.endsWith('/' + items[0].id)); return json(items[0]);}, async () => {await listOriginalModels(lab, f); const detail = await inspectOriginalModel(lab, items[0]); assert.deepEqual(detail, items[0]);});
  const selection = structuredClone(items[0]);
  const second = new Client({...config, token: async () => {selection.definition.name = 'Edited during lookup'; return config.token;}});
  await transport(async () => json(items[0]), async () => {assert.deepEqual(await inspectOriginalModel(second, selection), items[0]);}); assert.equal(selection.definition.name, 'Edited during lookup');
});
test('current access and missing or unavailable source errors propagate without another request', async () => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'ACCESS_DENIED'], [404, 'NOT_FOUND'], [503, 'STORAGE_UNAVAILABLE']] as const) {
    for (const read of [(lab: Client) => listOriginalModels(lab), (lab: Client) => inspectOriginalModel(lab, items[0])]) {
      let calls = 0; await transport(async () => {calls++; return json({error: {code, requestId: 'controlled'}}, status);}, async () => {await assert.rejects(read(new Client(config)), {code, status, requestId: 'controlled'});}); assert.equal(calls, 1);
    }
  }
});
test('transport loss preserves failure identity and never returns cached success or materializes', async () => {
  let calls = 0; const failure = Error('Controlled read loss');
  await transport(async () => {calls++; if (calls === 1) return json(window()); throw failure;}, async () => {const lab = new Client(config), original = await listOriginalModels(lab); await assert.rejects(inspectOriginalModel(lab, original.items[0]), error => error === failure); assert.equal(original.total, 3);}); assert.equal(calls, 2);
});
test('pre-aborted reads and missing Web Crypto make no token or fetch call', async () => {
  let calls = 0; const lab = new Client({...config, token: () => {calls++; return config.token;}}); const abort = new AbortController(); abort.abort();
  await transport(async () => {calls++; return json({});}, async () => {await assert.rejects(listOriginalModels(lab, {}, abort.signal), {code: 'ABORTED'}); await assert.rejects(inspectOriginalModel(lab, items[0], abort.signal), {code: 'ABORTED'});}); assert.equal(calls, 0);
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!;
  Object.defineProperty(globalThis, 'crypto', {value: undefined, configurable: true});
  try {await assert.rejects(inspectOriginalModel(lab, items[0]), {code: 'CLIENT_CONFIG'});} finally {Object.defineProperty(globalThis, 'crypto', descriptor);}
  assert.equal(calls, 0);
});
