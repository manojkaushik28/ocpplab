/** Unaliased production default catalog proof only. No DB/native/real identity claim. */
import {test} from 'node:test';import assert from 'node:assert/strict';
import {Fixture} from './fixture';import {PgCleanupTransactions} from '../../../apps/api/device201/effects/cleanup-transactions';
test('actual unaliased compiled catalog denies unreleased cleanup command before database or authority',async()=>{const f=new Fixture(),factory=new PgCleanupTransactions(f.database,f.owned);let called=false;await assert.rejects(()=>factory.scoped(f.ticket201,{stage:'Begin',request:f.drainRequest(),reference:null,original:null},async()=>{called=true;}),{code:'DEVICE_OPERATION_NOT_RELEASED'});assert.equal(called,false);assert.equal(f.factoryCalls,0);assert.deepEqual(f.queries,[]);});
