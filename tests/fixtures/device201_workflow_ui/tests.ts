/** Controlled UI/ports; actual component and logical parsers, no source/IAM proof. */
import test from 'node:test';import assert from 'node:assert/strict';import {setMaxListeners} from 'node:events';
import {deviceWorkflowScreen,startingDevicePlan,bindDeviceWorkflow} from '../../../apps/console/device_workflow';
import {parsePlan} from '../../../apps/api/device201/results/plan';
import {DEVICE_CONTROL_OPERATIONS,parseDeviceCommandIntent} from '../../../packages/contracts/ocpp201_device_command_http';
import {fixtureDOM,Node} from './dom';import {loseAccess} from './auth-fixture';
setMaxListeners(0);
const settle=()=>new Promise<void>(resolve=>setImmediate(resolve));
const profile='local-ocpp201-device-controls@1',baseline='ocpp201-ed4-errata-2026-11-app15';
function fixture(){const d=fixtureDOM(deviceWorkflowScreen()),calls:{path:string;options:any}[]=[],state:any={principal:'human-1',owner:'Live',state:'Running',hold:null,fail:null,checkpoints:[]};const plan=startingDevicePlan();
 const request=async(path:string,options:any={})=>{calls.push({path,options});if(path==='/api/auth/session')return {identity:'human-1'};if(path==='/v1/workspaces/w/e')return {};
 if(path==='/v1/workspaces/w/environments/e')return {workspaceId:'w',environmentId:'e',role:'Operator',deviceJournal:{format:'local-device201-journal-capability@1',operation:'deviceResults201.journal',workspaceId:'w',environmentId:'e',availability:'Available',reasonCode:null}};
 if(state.hold)await state.hold;if(state.fail)throw state.fail;
 if(path.endsWith('/plans'))return {format:'local-device201-plan-resource@1',revisionId:'plan@1',fingerprint:'a'.repeat(64),definition:plan,definitionState:'Retained',profile};
 if(path.endsWith('/tests'))return {format:'local-device201-session-admission@1',profile,protocol:'OCPP 2.0.1',baselineId:baseline,id:'22222222-2222-4222-8222-222222222222',stationId:'station-1',sourceSuiteRevisionId:'suite@1',sourceSuiteUse:'FixtureOnlyNotAuthoredSteps',admissionState:'Queued',ready:false,acceptedAt:'2026-12-27T00:00:00.000Z',assessment:{format:'local-device201-assessment-binding@1',planRevisionId:'plan@1',planFingerprint:'a'.repeat(64),requestFingerprint:'b'.repeat(64)}};
 if(path.endsWith('/runs/22222222-2222-4222-8222-222222222222'))return {format:'local-device201-session-metadata@1',id:'22222222-2222-4222-8222-222222222222',stationId:'station-1',profile,state:state.state,executionPhase:'Executing',cleanup:'Pending',recordedGate:'Pending',createdAt:'2026-12-27T00:00:00.000Z',finishedAt:null,sourceState:'NotInspected',ownerPhase:state.owner,checkpointMetadataKeys:state.checkpoints,physicalCapability:'Unverified',...state.metadata};
 if(path.endsWith('/finish'))return {format:'local-device201-finish-receipt@1',id:'22222222-2222-4222-8222-222222222222',requested:'FinishAndEvaluate',assessment:'ReadRetainedResultSeparately',...state.finish};
 if(path.includes('/controls/')){const op=path.endsWith('/set-variables')?'deviceControls201.setVariables':path.endsWith('/get-variables')?'deviceControls201.getVariables':path.endsWith('/availability')?'deviceControls201.availability':'deviceControls201.reset';return {format:'local-device201-command-admission@1',id:'resource-1',runId:'22222222-2222-4222-8222-222222222222',operation:op,admission:'OriginalResourceRecorded',delivery:'NotReportedByAdmission',effect:'NotReportedByAdmission'};}
 throw Error('UNEXPECTED_CONTROLLED_REQUEST');};
 const binding=bindDeviceWorkflow(d.root as any,{apiBase:'/v1/workspaces/w/environments/e',principal:'human-1',role:'Operator',currentPrincipal:()=>state.principal},request);return {...d,calls,state,binding};}
async function admit(f:ReturnType<typeof fixture>){f.node('plan-form').emit('submit');await settle();f.node('station').value='station-1';f.node('suite').value='suite@1';f.node('seed').value='0';f.node('session-form').emit('submit');await settle();assert.match(f.node('run').textContent,/22222222-2222-4222-8222-222222222222/);}
async function refresh(f:ReturnType<typeof fixture>){f.node('refresh').click();await settle();}
test('starting four-command input is accepted by actual plan and intent parsers',()=>{const plan=parsePlan(startingDevicePlan());assert.equal(plan.cases.length,4);for(const c of plan.cases){assert.equal(c.action.kind,'Command');if(c.action.kind==='Command')assert.equal(parseDeviceCommandIntent(DEVICE_CONTROL_OPERATIONS[c.action.request.command.kind],{format:'local-device201-planned-command-intent@1',caseKey:c.key,request:c.action.request,confirmation:'ExecuteOnOwnedLocalVirtualStation'}).caseKey,c.key);}});
test('mount performs no request or source reconstruction',()=>{const f=fixture();assert.equal(f.calls.length,0);assert.match(f.node('status').textContent,/No device history/);assert.equal(f.node('metadata').textContent,'');f.binding.dispose();});
test('failed original startup has explicit journal recovery, no automatic restart or command',async()=>{const f=fixture();await admit(f);f.state.owner='Unavailable';f.state.state='InfrastructureError';await refresh(f);assert.match(f.node('status').textContent,/No automatic restart/);assert(f.root.querySelectorAll<Node>('[data-dw-case]').every(b=>b.disabled));const before=f.calls.length;f.node('inspect').click();assert.equal(f.calls.length,before);assert.equal(f.root.querySelector<Node>('[data-djp-run]')!.value,'22222222-2222-4222-8222-222222222222');f.binding.dispose();});
test('commands require an explicit metadata refresh and confirmation',async()=>{const f=fixture();await admit(f);const button=f.root.querySelector<Node>('[data-dw-case]')!;assert(button.disabled);await refresh(f);const active=f.root.querySelector<Node>('[data-dw-case]')!;assert(!active.disabled);const before=f.calls.length;active.click();await settle();assert.equal(f.calls.length,before);assert.match(f.node('status').textContent,/explicitly confirm/);f.binding.dispose();});
test('original202 is admission only and cannot be dispatched twice by this view',async()=>{const f=fixture();await admit(f);await refresh(f);const box=f.root.querySelector<Node>('[data-dw-case]')!.parentElement!;box.querySelector<Node>('input')!.checked=true;box.querySelector<Node>('button')!.click();await settle();assert.match(f.node('status').textContent,/NOT reported by admission/);assert(f.root.querySelector<Node>('[data-dw-case]')!.disabled);assert.equal(f.calls.filter(c=>c.path.includes('/controls/')).length,1);f.binding.dispose();});
test('uncertain command retries the exact original body and key only explicitly',async()=>{const f=fixture();await admit(f);await refresh(f);f.state.fail={status:503};const box=f.root.querySelector<Node>('[data-dw-case]')!.parentElement!;box.querySelector<Node>('input')!.checked=true;box.querySelector<Node>('button')!.click();await settle();const a=f.calls.find(c=>c.path.includes('/controls/'))!;assert(!f.node('pending').hidden);assert.equal(f.calls.filter(c=>c.path.includes('/controls/')).length,1);f.state.fail=null;f.node('retry').click();await settle();const b=f.calls.filter(c=>c.path.includes('/controls/'))[1];assert.equal(a.options.body,b.options.body);assert.equal(a.options.headers['Idempotency-Key'],b.options.headers['Idempotency-Key']);f.binding.dispose();});
test('metadata pending focuses status and clears previous values before disabling',async()=>{const f=fixture();await admit(f);await refresh(f);assert(f.node('metadata').textContent);let release!:()=>void;f.state.hold=new Promise<void>(r=>release=r);f.node('status').focusHook=()=>assert(!f.node('refresh').disabled);f.node('refresh').click();assert.equal(f.node('metadata').textContent,'');assert.equal(f.document.activeElement,f.node('status'));assert(f.node('refresh').disabled);release();await settle();f.binding.dispose();});
test('access invalidation aborts and drops late private responses',async()=>{const f=fixture();await admit(f);let release!:()=>void;f.state.hold=new Promise<void>(r=>release=r);f.node('refresh').click();await settle();loseAccess();assert.equal(f.node('run').textContent,'');assert.equal(f.node('plan').value,'');release();await settle();assert.equal(f.node('metadata').textContent,'');assert.equal(f.root.querySelectorAll('[data-dw-case]').length,0);f.binding.dispose();});
test('dispose clears input and all retrieved private text, late work cannot remount',async()=>{const f=fixture();await admit(f);await refresh(f);f.binding.dispose();assert.equal(f.node('plan').value,'');assert.equal(f.node('metadata').textContent,'');assert.equal(f.node('run').textContent,'');assert(f.node('start').disabled);});

test('owner Live alone cannot authorize a command after closure or during cleanup',async()=>{
 const f=fixture();
 await admit(f);
 for(const metadata of [
  {state:'InfrastructureError'},{executionPhase:'Cleanup'},{cleanup:'Uncertain'},
  {recordedGate:'Blocked'},{finishedAt:'2026-12-27T00:00:03.000Z'}
 ]){
  f.state.metadata=metadata;
  await refresh(f);
  assert(f.root.querySelectorAll<Node>('[data-dw-case]').every(b=>b.disabled));
  assert.equal(f.calls.filter(c=>c.path.includes('/controls/')).length,0);
 }
 f.binding.dispose();
});

test('hiding the workspace invalidates earlier confirmations and requires fresh metadata',async()=>{
 const f=fixture();
 await admit(f);
 await refresh(f);
 const original=f.root.querySelector<Node>('[data-dw-case]')!;
 original.parentElement!.querySelector<Node>('input')!.checked=true;
 f.document.visibilityState='hidden';
 for(const event of f.document.listeners.get('visibilitychange')??[])event();
 const current=f.root.querySelector<Node>('[data-dw-case]')!;
 assert(current.disabled);
 assert.equal(f.node('metadata').textContent,'');
 original.emit('click');
 await settle();
 assert.equal(f.calls.filter(c=>c.path.includes('/controls/')).length,0);
 f.binding.dispose();
});

test('a finish request invalidates observed readiness even if its response is lost',async()=>{
 for(const mode of ['confirmed','lost','wrong-run']){
  const f=fixture();
  await admit(f);
  await refresh(f);
  if(mode==='lost')f.state.fail={status:503};
  if(mode==='wrong-run')f.state.finish={id:'different-run'};
  f.node('finish').click();
  await settle();
  assert.equal(f.node('metadata').textContent,'');
  assert(f.root.querySelectorAll<Node>('[data-dw-case]').every(b=>b.disabled));
  assert.equal(f.calls.filter(c=>c.path.endsWith('/finish')).length,1);
  assert.equal(f.calls.filter(c=>c.path.includes('/controls/')).length,0);
  if(mode==='confirmed'){
   assert.match(f.node('status').textContent,/Finish\/evaluation receipt received/);
   assert.equal(f.root.querySelector<Node>('[data-djp-run]')!.value,'22222222-2222-4222-8222-222222222222');
  }else{
   assert.match(f.node('status').textContent,/unconfirmed/);
   assert.equal(f.root.querySelector('[data-djp-run]'),null);
  }
  f.binding.dispose();
 }
});
