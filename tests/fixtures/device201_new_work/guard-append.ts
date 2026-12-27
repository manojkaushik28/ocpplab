/** Controlled authority/journal ports, actual Station/Tx/model and original selected validation. No SQL or sockets. */
import assert from 'node:assert/strict';import {test} from 'node:test';
import {DeviceStation} from '../../../apps/api/device201/station';import {TransactionModel} from '../../../apps/api/device201/transactions';import {RuntimeNewWorkSeal} from '../../../apps/api/device201/runtime-new-work';
import {ControlledRuntimeFixture} from '../../../tests/fixtures/device201_runtime/fixture';import {CONTEXT} from '../../../tests/fixtures/device201_source/fixture';import {PROFILE,type Action} from '../../../apps/api/device201/types';
const ref=()=>({kind:'ControlledIntent',id:'intent-one',fingerprint:'2'.repeat(64),classification:'VolatileFixture' as const});
const clock={monotonicMs:()=>1,logicalIso:()=> '2026-12-26T00:00:00.000Z'};
function deferred(){let resolve!:()=>void;const promise=new Promise<void>(yes=>resolve=yes);return {promise,resolve};}
function stationFixture(action:Action,when:'BeforeAppend'|'InsideAppend'){
 const validation=new ControlledRuntimeFixture().validation,seal=new RuntimeNewWorkSeal(),kind=action==='Reset'?'ResetStarted':'AvailabilityCommit',rows:string[]=[],entered=deferred(),release=deferred();let stage='',effectGuards=0,scheduled=0,reboots=0,status=0;
 const journal={append:async(name:string)=>{rows.push(name);if(name===kind&&when==='InsideAppend'){entered.resolve();await release.promise;}return ref();}};
 const tx=new TransactionModel(CONTEXT,clock,journal,{send:async()=>{throw Error('UNEXPECTED_EVENT');}},300001,seal);
 const actor=new DeviceStation(CONTEXT,1,clock,journal,{assert:async(_op,_cap,next)=>{stage=next;}},{classification:'QualifiedPort',assert:(a,d,p)=>validation.assert(a,d,p)},
 {sendStatus:async()=>{status++;return ref();},reboot:async()=>{reboots++;throw Error('UNEXPECTED_REBOOT');}},tx,{assertReady:()=>{if(stage==='Effect'){effectGuards++;if(when==='BeforeAppend'&&effectGuards===(action==='Reset'?2:1)){scheduled++;queueMicrotask(()=>seal.seal());}}}},300001,
 {assert:async()=>{},assertCurrent:async()=>{},assertUnplug:async()=>{},assertDetachIntent:async()=>{}},seal);
 return {actor,seal,kind,rows,entered,release,counts:()=>({effectGuards,scheduled,reboots,status})};
}
for(const action of ['ChangeAvailability','Reset'] as const)test('resolved '+action+' guard stop denies successor actuation intent before append',async()=>{
 const f=stationFixture(action,'BeforeAppend'),before=f.actor.snapshot(),payload=action==='Reset'?{type:'Immediate'}:{operationalStatus:'Inoperative'},meta={context:CONTEXT,profile:PROFILE,coreId:'control-1',epoch:1};
 const plan=await f.actor.receive(action,payload,meta);assert(plan.afterWritten);await assert.rejects(()=>plan.afterWritten!(ref()),{code:'RUNTIME_NEW_WORK_SEALED'});
 assert.equal(f.counts().scheduled,1);assert.equal(f.counts().effectGuards,action==='Reset'?2:1);assert.equal(f.rows.filter(k=>k===f.kind).length,0);assert.equal(f.actor.snapshot().ready,before.ready);assert.deepEqual(f.actor.snapshot().availability,before.availability);assert.equal(f.counts().reboots,0);assert.equal(f.counts().status,0);
});
for(const action of ['ChangeAvailability','Reset'] as const)test('already invoked '+action+' append remains original intent while local mutation denies',async()=>{
 const f=stationFixture(action,'InsideAppend'),before=f.actor.snapshot(),payload=action==='Reset'?{type:'Immediate'}:{operationalStatus:'Inoperative'},plan=await f.actor.receive(action,payload,{context:CONTEXT,profile:PROFILE,coreId:'control-1',epoch:1});assert(plan.afterWritten);
 const pending=plan.afterWritten!(ref());await f.entered.promise;f.seal.seal();f.release.resolve();await assert.rejects(()=>pending,{code:'RUNTIME_NEW_WORK_SEALED'});assert.equal(f.rows.filter(k=>k===f.kind).length,1);assert.equal(f.actor.snapshot().ready,before.ready);assert.deepEqual(f.actor.snapshot().availability,before.availability);assert.equal(f.counts().reboots,0);assert.equal(f.counts().status,0);
});
