/** Construction/denial checks only. No retained socket, PostgreSQL or IAM qualification. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRetainedDeviceRuntime,createRetainedDeviceSession} from '../../../apps/api/device201/retained-runtime';
import {AsyncDeviceRuntime} from '../../../apps/api/device201/runtime';
import {LiveClock} from '../../../apps/api/device201/runtime-primitives';
import {ControlledRuntimeFixture,ControlledDeviceRuntime} from '../device201_runtime/fixture';
import {ownedEffectProducer,createOwnedEffectProducer} from '../../../apps/api/device201/effects/owned';
import {createOwnedRuntimeBinding,type OwnedRuntimeBinding} from '../../../apps/api/device201/owned-runtime';
import type {RuntimeTicket} from '../../../apps/api/device201/runtime-ports';
import {hash} from '../../../apps/api/device201/source/policy';

function fixture(){
 const f=new ControlledRuntimeFixture();let databaseCalls=0;
 const options={database:async<T>(_body:unknown):Promise<T>=>{databaseCalls++;throw Error('DATABASE_MUST_NOT_RUN');},input:{context:f.repository.rows.context,executionFence:'fence-1',sourceFingerprint:hash(f.repository.rows.payload)},validation:f.validation,clock:new LiveClock(f.clock.logicalNowIso())};
 return {options,calls:()=>databaseCalls};
}
test('concrete retained factory constructs one idle actor with zero database or socket work',async()=>{
 const f=fixture(),actor=createRetainedDeviceRuntime(f.options);assert(actor instanceof AsyncDeviceRuntime);
 assert.equal(f.calls(),0);assert.equal(actor.snapshot().status.state,'NotStarted');assert.equal(actor.snapshot().status.wireEpoch,0);assert.equal(actor.snapshot().captures,0);await actor.close();assert.equal(f.calls(),0);
});
test('current compiled catalog denies factory start before database and cannot be bypassed by a second start',async()=>{
 const f=fixture(),actor=createRetainedDeviceRuntime(f.options);await assert.rejects(()=>actor.start());
 assert.equal(f.calls(),0);assert.equal(actor.snapshot().status.state,'Blocked');assert.equal(actor.snapshot().status.wireEpoch,0);assert.equal(actor.snapshot().captures,0);await assert.rejects(()=>actor.start());assert.equal(f.calls(),0);await actor.close();
});
test('explicit empty controlled catalog still denies; construction creates no catalog permission',async()=>{
 const f=fixture(),actor=createRetainedDeviceRuntime({...f.options,catalog:{classification:'ControlledFixture',find:()=>null}});await assert.rejects(()=>actor.start());assert.equal(f.calls(),0);await actor.close();
});
test('structural validator/clock substitutions cannot replace actual selected validator and live clock',()=>{
 const f=fixture();assert.throws(()=>createRetainedDeviceRuntime({...f.options,validation:{recheck(){}} as any}),{code:'MANDATORY_RETAINED_RUNTIME_COMPOSITION'});
 assert.throws(()=>createRetainedDeviceRuntime({...f.options,clock:{...f.options.clock,start(){}} as any}),{code:'MANDATORY_RETAINED_RUNTIME_COMPOSITION'});assert.equal(f.calls(),0);
});
test('retained original binding unavailable before claim; no effect producer fallback snapshot',()=>{
 const producer=ownedEffectProducer(createOwnedRuntimeBinding());assert.throws(()=>producer.current({} as any),{code:'ORIGINAL_RUNTIME_REFERENCE_REQUIRED'});assert.throws(()=>producer.actualState({} as any,'Model'),{code:'ORIGINAL_RUNTIME_REFERENCE_REQUIRED'});
});
test('shared-binding producer uses actual Node actor state and exact original ticket without a second bind',async()=>{
 const f=new ControlledRuntimeFixture(),actor=new ControlledDeviceRuntime(f);try{
  await actor.start();const ticket=(actor as any).ticket as RuntimeTicket;
  // Controlled ownership facade over an actual VolatileFixture actor; never a retained grant.
  const controlled={classification:'OwnedRuntime',assertOriginal(t:RuntimeTicket){assert.equal(t,ticket);},original:()=>ticket,snapshot:(t:RuntimeTicket)=>actor.ownedSnapshot(t)} as OwnedRuntimeBinding;
  const producer=ownedEffectProducer(controlled),legacy=createOwnedEffectProducer();legacy.bind(actor,ticket);
  for(const kind of ['Model','Availability','Reboot'] as const){assert.deepEqual(producer.actualState(ticket,kind),legacy.producer.actualState(ticket,kind));assert(Object.isFrozen(producer.actualState(ticket,kind)));}
  assert.equal(producer.current(ticket),1);assert.throws(()=>producer.actualState({...ticket},'Model'));
  await actor.submit({kind:'Availability',target:{kind:'Station'},state:'Inoperative'});await actor.settled();
  assert.deepEqual(producer.actualState(ticket,'Availability').actualState,actor.snapshot().station!.availability);
  assert.throws(()=>producer.actualState(ticket,'Invalid' as any),{code:'OWNED_ACTOR_STATE_UNAVAILABLE'});
 }finally{await actor.close();}
});
test('shared-binding producer rejects missing ownership methods at construction',()=>{
 assert.throws(()=>ownedEffectProducer({classification:'OwnedRuntime',snapshot(){}} as any),{code:'MANDATORY_OWNED_EFFECT_BINDING'});
});
test('private session handle requires its explicit common cleanup owner',()=>{
 const f=fixture();assert.throws(()=>createRetainedDeviceSession(f.options as any),{code:'MANDATORY_COMMON_CLEANUP_OWNER'});assert.equal(f.calls(),0);
});
test('private terminal handle cannot invent an original ticket or cleanup budget before claim',async()=>{
 const f=fixture();let cleanupCalls=0;const session=createRetainedDeviceSession({...f.options,beginCommonCleanup:async()=>{cleanupCalls++;throw Error('COMMON_CLEANUP_MUST_NOT_RUN');}});
 assert(session.runtime instanceof AsyncDeviceRuntime);assert(Object.isFrozen(session));assert.throws(()=>session.terminate({outcome:'Cancelled',reason:'OWNER_REQUESTED_CLOSE'}),{code:'RUNTIME_NOT_BOUND'});assert.equal(cleanupCalls,0);assert.equal(f.calls(),0);await session.runtime.close();
});
