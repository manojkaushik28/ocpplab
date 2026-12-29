/** Finite controlled SQL source-lock batching; no database/runtime/native/IAM performance claim. */
import test from 'node:test';import assert from 'node:assert/strict';import {Fixture} from './fixture';
import {hash} from '../../../apps/api/device201/source/policy';
for (const first of ['get', 'list'] as const) {
 test('a later locked read cannot replace the first '+first+' observation',async()=>{
  const f=new Fixture();
  const row=f.row('one');
  const read=()=>f.scoped.source.get(row.kind,row.id);
  const list=()=>f.scoped.source.list(row.kind);
  await (first==='get'?read():list());
  // Both independent and locked reads now agree on a different, valid epoch.
  f.row(row.id,row.kind,1);
  await assert.rejects(first==='get'?list:read,{code:'ORIGINAL_SOURCE_CHANGED'});
  f.row(row.id);
  f.life.phase='Checking';
  assert.throws(f.scoped.recheck,{code:'ORIGINAL_SOURCE_CHANGED'});
 });
}
test('a previously observed row cannot disappear during a later filtered list',async()=>{
 const f=new Fixture(),row=f.row('one');
 await f.scoped.source.get(row.kind,row.id);
 f.storage.clear();
 await assert.rejects(()=>f.scoped.source.list(row.kind),{code:'ORIGINAL_SOURCE_CHANGED'});
});
test('a previously observed row cannot disappear during a later get',async()=>{
 const f=new Fixture(),row=f.row('one');
 await f.scoped.source.list();
 f.storage.clear();
 await assert.rejects(()=>f.scoped.source.get(row.kind,row.id),{code:'ORIGINAL_SOURCE_CHANGED'});
});
test('list keeps independent original snapshot and batches all actual locks plus final reread',async()=>{const f=new Fixture(),expected=[f.row('one'),f.row('two'),f.row('three')];assert.deepEqual(await f.scoped.source.list(),expected);assert.equal(f.originalReads,1);assert.equal(f.batchQueries,1);assert.equal(f.singleLocks,0);f.life.phase='Checking';await f.scoped.recheck();assert.equal(f.batchQueries,2);assert.equal(f.calls[1].values.length,4);assert(f.calls[0].sql.includes('FOR SHARE) m'));assert(f.calls[0].sql.includes('FOR SHARE) p'));assert.deepEqual(f.calls[0].values.slice(0,3),['workspace-1','environment-1','run-1']);});
test('batch order does not replace the independent original list order',async()=>{const f=new Fixture(),rows=[f.row('one'),f.row('two')];f.reverse=true;assert.deepEqual(await f.scoped.source.list(),rows);});
test('kind-filtered source snapshot is preserved and parameterized',async()=>{const f=new Fixture(),row=f.row('one');f.row('other','RuntimeCommit');assert.deepEqual(await f.scoped.source.list('ModelCommit'),[row]);assert.equal(f.calls[0].values[3],'ModelCommit');});
test('empty original list still makes fresh scoped batch query to detect new membership',async()=>{const f=new Fixture();assert.deepEqual(await f.scoped.source.list(),[]);assert.equal(f.batchQueries,1);await f.scoped.recheck();assert.equal(f.batchQueries,1);});
test('new metadata tuple between original list and locked query is not hidden',async()=>{const f=new Fixture();f.row('one');f.beforeOriginalReturn=()=>{f.row('two');};await assert.rejects(()=>f.scoped.source.list(),{code:'ORIGINAL_SOURCE_MISSING'});});
test('new tuple after empty independent snapshot cannot be missed by an empty IN set',async()=>{const f=new Fixture();f.beforeOriginalReturn=()=>{f.row('new');};await assert.rejects(()=>f.scoped.source.list());assert.equal(f.batchQueries,1);});
test('deleted original metadata tuple fails cardinality before result is returned',async()=>{const f=new Fixture();f.row('one');f.beforeBatch=()=>f.storage.clear();await assert.rejects(()=>f.scoped.source.list(),{code:'ORIGINAL_SOURCE_MISSING'});});
test('missing nullable payload is surfaced and never disappears through inner join',async()=>{const f=new Fixture();f.row('one');f.payloadMissing=true;await assert.rejects(()=>f.scoped.source.list(),{code:'ORIGINAL_SOURCE_MISSING'});});
for(const change of ['payload','fingerprint','bytes','epoch','semantics'] as const)test('changed original '+change+' is rejected after locked read',async()=>{const f=new Fixture();f.row('one');f.batchTransform=rows=>rows.map(r=>({...r,...(change==='payload'?{payload:{corrupt:true}}:change==='fingerprint'?{fingerprint:hash('wrong')}:change==='bytes'?{bytes:r.bytes+1}:change==='epoch'?{epoch:2}:{semantics:'Observation'})}));await assert.rejects(()=>f.scoped.source.list());});
test('same cardinality with unexpected tuple cannot replace a selected source',async()=>{const f=new Fixture();f.row('one');f.batchTransform=rows=>rows.map(r=>({...r,id:'foreign'}));await assert.rejects(()=>f.scoped.source.list(),{code:'ORIGINAL_SOURCE_CHANGED'});});
test('duplicate locked tuple cannot satisfy expected membership',async()=>{const f=new Fixture();f.row('one');f.row('two');f.batchTransform=rows=>[rows[0],rows[0]];await assert.rejects(()=>f.scoped.source.list(),{code:'ORIGINAL_SOURCE_CHANGED'});});
test('duplicate independent snapshot is rejected before any lock query',async()=>{const f=new Fixture(),row=f.row('one');f.originalOverride=[row,row];await assert.rejects(()=>f.scoped.source.list(),{code:'ORIGINAL_SOURCE_CHANGED'});assert.equal(f.batchQueries,0);});
test('final seen reread independently detects deleted payload/source',async()=>{const f=new Fixture();f.row('one');await f.scoped.source.list();f.payloadMissing=true;f.life.phase='Checking';await assert.rejects(()=>f.scoped.recheck(),{code:'ORIGINAL_SOURCE_MISSING'});});
test('final seen reread independently detects corrupt original payload',async()=>{const f=new Fixture();f.row('one');await f.scoped.source.list();f.storage.get('ModelCommit:one')!.payload={corrupt:true};f.life.phase='Checking';await assert.rejects(()=>f.scoped.recheck());});
test('final seen selects exact read set and does not advertise whole-run inventory completeness',async()=>{const f=new Fixture();f.row('one');await f.scoped.source.list();f.row('later-unseen');f.life.phase='Checking';await f.scoped.recheck();const selected=JSON.parse(f.calls.at(-1)!.values[3]);assert.deepEqual(selected,[{kind:'ModelCommit',id:'one'}]);});
test('own newly inserted source is included in final exact seen set',async()=>{const f=new Fixture();f.row('one');await f.scoped.source.list();const row=f.row('two');f.storage.delete('ModelCommit:two');await f.scoped.source.insert(row);assert.equal(f.singleLocks,1);f.life.phase='Checking';await f.scoped.recheck();assert.equal(JSON.parse(f.calls.at(-1)!.values[3]).length,2);});
test('get remains independently locked and uses fresh batched final seen reread',async()=>{const f=new Fixture(),row=f.row('one');assert.deepEqual(await f.scoped.source.get(row.kind,row.id),row);assert.equal(f.singleLocks,1);f.life.phase='Checking';await f.scoped.recheck();assert.equal(f.batchQueries,1);});
test('closed lifecycle rejects list/final reread before original or backend calls',async()=>{const f=new Fixture();f.life.phase='Closed';await assert.rejects(async()=>f.scoped.source.list(),{code:'EXECUTION_SCOPE_CLOSED'});await assert.rejects(async()=>f.scoped.recheck(),{code:'EXECUTION_SCOPE_CLOSED'});assert.equal(f.calls.length,0);assert.equal(f.originalReads,0);});
test('swallowed forbidden write remains sticky through batched read checking',async()=>{const f=new Fixture();f.row('one');await f.scoped.source.list();f.life.phase='Checking';await assert.rejects(async()=>f.scoped.source.insert({} as any),{code:'EXECUTION_CHECK_ONLY'});await assert.rejects(async()=>f.scoped.recheck(),{code:'EXECUTION_CHECK_ONLY'});assert.equal(f.batchQueries,1);});
test('bounded oversized independent list is refused before constructing a lock query',async()=>{const f=new Fixture(),row=f.row('one');f.originalOverride=Array(8194).fill(row);await assert.rejects(()=>f.scoped.source.list(),{code:'ORIGINAL_SOURCE_LIMIT'});assert.equal(f.batchQueries,0);});
test('1024 long source refs use bounded internal roster rather than the 64KiB source JSON serializer',async()=>{const f=new Fixture();for(let n=0;n<1024;n++)f.row(String(n).padStart(5,'0')+'x'.repeat(123));await f.scoped.source.list();f.life.phase='Checking';await f.scoped.recheck();assert.equal(JSON.parse(f.calls.at(-1)!.values[3]).length,1024);assert(Buffer.byteLength(f.calls.at(-1)!.values[3])>65536);});
test('8192 valid long source refs retain the admitted source-count capacity with a bounded internal roster',async()=>{const f=new Fixture();for(let n=0;n<8192;n++)f.row(String(n).padStart(5,'0')+'x'.repeat(123));await f.scoped.source.list();f.life.phase='Checking';await f.scoped.recheck();assert.equal(JSON.parse(f.calls.at(-1)!.values[3]).length,8192);assert(Buffer.byteLength(f.calls.at(-1)!.values[3])<=2097152);assert.equal(f.batchQueries,2);});
