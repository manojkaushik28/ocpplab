/** Actual unaliased default catalog boundary, no identity/SQL/bootstrap success claim. */
import {test} from 'node:test';import assert from 'node:assert/strict';import {BootstrapFixture} from './fixture';
test('actual compiled catalog95 denies bootstrap before transaction and any actor receipt',async()=>{const f=new BootstrapFixture();let accepted=false;await assert.rejects(()=>f.claimDefault().then(()=>{accepted=true;}),{code:'DEVICE_OPERATION_NOT_RELEASED'});assert.equal(f.factoryCalls,0);assert.equal(f.executionWrites,0);assert.equal(f.wireChecks,0);assert.equal(accepted,false);});
