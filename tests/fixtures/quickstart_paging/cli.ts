import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'node:test';
import {prepareCall} from '../../../apps/cli/call';
import {InputError} from '../../../apps/cli/input';
import {catalog, OPERATIONS} from '../../../packages/contracts/catalog';

const root = path.resolve('tests/fixtures/quickstart_paging');
const output = process.argv[2];
assert(output && path.resolve(output).startsWith(path.resolve('.local/qualification') + path.sep));

test('checked-in CLI envelopes select the exact current read-only paginated discovery operation', async () => {
  const document = catalog();
  assert(document && typeof document === 'object' && 'operations' in document);
  const discovery = document.operations;
  assert(Array.isArray(discovery));
  const discovered = OPERATIONS.find(operation => operation.id === 'stations.list')!;
  assert.deepEqual(discovery.find(operation => operation.id === discovered.id), discovered);
  assert(discovered);
  assert.equal(discovered.method, 'GET');
  assert.equal(discovered.capability, 'read');
  assert.equal(discovered.paginated, true);
  assert(discovered.query!.includes('cursor'));
  for (const [file, expected] of [
    ['first-stations.json', '/stations?limit=10'],
    ['next-stations.json', '/stations?limit=10&cursor=00000000-0000-4000-8000-000000000001'],
  ]) {
    const call = await prepareCall('stations.list', path.join(root, file));
    assert.equal(call.path, expected);
    assert.equal(call.operation.id, discovered.id);
    assert.equal(call.operation.method, 'GET');
    assert.equal(call.body, undefined);
    assert.equal(call.key, undefined);
  }
});

test('CLI cursor envelope is data and cannot inject a query or change the operation', async () => {
  const file = path.join(output, 'encoded.json');
  fs.writeFileSync(file, JSON.stringify({query: {limit:'10', cursor:'old&identity=foreign?'}}));
  const call = await prepareCall('stations.list', file);
  assert.equal(call.path, '/stations?limit=10&cursor=old%26identity%3Dforeign%3F');
  assert.equal(new URLSearchParams(call.path.split('?')[1]).has('identity'), false);
});

test('recovery starts from the unchanged first-page envelope, never a broadened mutation', async () => {
  const original = fs.readFileSync(path.join(root, 'first-stations.json'));
  const call = await prepareCall('stations.list', path.join(root, 'first-stations.json'));
  assert.equal(call.path, '/stations?limit=10');
  assert.deepEqual(fs.readFileSync(path.join(root, 'first-stations.json')), original);
  const file = path.join(output, 'invalid.json');
  fs.writeFileSync(file, JSON.stringify({query:{limit:'10',cursor:123}}));
  await assert.rejects(prepareCall('stations.list', file), error => error instanceof InputError && error.code === 'INPUT_QUERY');
});
