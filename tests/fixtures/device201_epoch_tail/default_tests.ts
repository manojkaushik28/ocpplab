/** Real compiled95 denial only; no identity or actor qualification. */
import {test} from 'node:test';import assert from 'node:assert/strict';
import {SourceFixture} from '../device201_session_source/fixture';
import {PgAuthorityRepository} from '../../../apps/api/device201/authority/postgres';
test('unexpanded compiled catalog remains denied before source/actor/body',async()=>{const f=new SourceFixture();await assert.rejects(new PgAuthorityRepository(f.database,f.epochs).active(f.ticket,'Session',null,'AfterAwait',1,async()=>{f.bodyCalls++;}),{code:'DEVICE_OPERATION_NOT_RELEASED'});assert.equal(f.bodyCalls,0);assert.equal(f.sourceReads,0);assert.equal(f.wireChecks,0);});
