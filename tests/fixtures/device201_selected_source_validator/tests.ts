/** Actual pinned private validator; original synthetic payloads only, no schema body export. */
import test from 'node:test';import assert from 'node:assert/strict';
import {Ocpp201Validation} from '../../../apps/api/ocpp201_validation';
import {Device201Validation} from '../../../apps/api/device201/profile';
import {SelectedDeviceSourceValidator} from '../../../apps/api/device201/source/validator';
import {ControlledRepository} from '../device201_source/fixture';
import {validation} from '../../../apps/api/device201/source/policy';
import type {SourceSeal} from '../../../apps/api/device201/source/types';
const root=process.cwd(),selected=new Device201Validation(new Ocpp201Validation(root+'/.local/ocpp201-runtime/artifacts'),root,root+'/docs/standards/ocpp201-device-action-selection.json'),adapter=new SelectedDeviceSourceValidator(selected);
function seal(){const value=JSON.parse(JSON.stringify(new ControlledRepository().rows.payload)) as SourceSeal;value.validator={buildId:selected.provenance.original.buildId,manifestSha256:selected.provenance.original.manifestSha256,schemas:JSON.parse(JSON.stringify(selected.schemaSources))};return value;}
const time='2026-12-26T00:00:00.000Z',selector={component:{name:'LabSettings'},variable:{name:'OutputLimit'}};
const cases:[string,unknown,unknown][]=[
 ['BootNotification',{reason:'PowerUp',chargingStation:{model:'EVLabLocal201',vendorName:'EV Charging Lab'}},{status:'Accepted',currentTime:time,interval:30}],
 ['Heartbeat',{}, {currentTime:time}],
 ['Authorize',{idToken:{idToken:'lab-synthetic-token',type:'Local'}},{idTokenInfo:{status:'Accepted'}}],
 ['StatusNotification',{timestamp:time,connectorStatus:'Available',evseId:1,connectorId:1},{}],
 ['TransactionEvent',{eventType:'Started',timestamp:time,triggerReason:'Authorized',seqNo:0,transactionInfo:{transactionId:'lab-synthetic-transaction'}},{}],
 ['Reset',{type:'Immediate'},{status:'Accepted'}],
 ['ChangeAvailability',{operationalStatus:'Inoperative',evse:{id:1,connectorId:1}},{status:'Accepted'}],
 ['GetVariables',{getVariableData:[selector]},{getVariableResult:[{...selector,attributeType:'Actual',attributeStatus:'Accepted',attributeValue:'25'}]}],
 ['SetVariables',{setVariableData:[{...selector,attributeValue:'30'}]},{setVariableResult:[{...selector,attributeType:'Actual',attributeStatus:'Accepted'}]}]
];
test('all18 request/response verdicts bind actual selected schema identities',async()=>{for(const [action,request,response]of cases){const original=seal();for(const [type,payload]of [[2,request],[3,response]] as const){const frame=type===2?[2,'source-validator-id',action,payload]:[3,'source-validator-id',payload],v=await adapter.validate(frame,action,original);assert.equal(v.valid,true,action+':'+type);assert.equal(v.kind,'PayloadSchema');assert.equal(v.schemaSha256,selected.schemaSources[action+(type===2?'Request':'Response')+'.json'].schemaSha256);validation(v,original,action,type);assert(Object.isFrozen(v));}}});
test('invalid actual payload verdicts remain invalid and source-qualified',async()=>{for(const payload of [{type:'UnsupportedMode'},{type:17},{}]){const original=seal(),v=await adapter.validate([2,'invalid-request','Reset',payload],'Reset',original);assert.equal(v.valid,false);assert(v.faultCode);validation(v,original,'Reset',2);}const v=await adapter.validate([3,'invalid-response',{currentTime:'invalid-date-time'}],'Heartbeat',seal());assert.equal(v.valid,false);});
test('RPC errors use the actual closed selected envelope parser, no invented payload schema',async()=>{const original=seal(),v=await adapter.validate([4,'rpc-error','OccurrenceConstraintViolation','Bounded synthetic error',{}],'Reset',original);assert.equal(v.valid,true);assert.equal(v.kind,'RpcErrorEnvelope');assert.equal(v.schemaId,null);assert.equal(v.schemaPath,null);assert.equal(v.schemaSha256,null);validation(v,original,'Reset',4);await assert.rejects(()=>adapter.validate([4,'rpc-error','MadeUpError','',{}],'Reset',original),{code:'FRAME_INVALID'});});
test('malformed envelopes, wrong CALL action, oversized text and unselected actions refuse',async()=>{for(const frame of [[2,'id','Reset'],[9,'id'],[3,'x'.repeat(37),{}],[2,'id','Reset',{type:'Immediate',extra:'x'.repeat(65536)}]])await assert.rejects(()=>adapter.validate(frame,'Reset',seal()));await assert.rejects(()=>adapter.validate([2,'id','Heartbeat',{}],'Reset',seal()),{code:'FRAME_CONTEXT_MISMATCH'});await assert.rejects(()=>adapter.validate([2,'id','UnlockConnector',{}],'UnlockConnector',seal()),{code:'WIRE_ACTION_UNSUPPORTED'});});
test('coherent declared build/manifest/schema replacements cannot become selected source',async()=>{for(const mutate of [(s:SourceSeal)=>s.validator.buildId='0'.repeat(64),(s:SourceSeal)=>s.validator.manifestSha256='0'.repeat(64),(s:SourceSeal)=>s.validator.schemas['ResetRequest.json'].schemaSha256='0'.repeat(64),(s:SourceSeal)=>s.validator.schemas['ResetRequest.json'].schemaId='replacement',(s:SourceSeal)=>s.receiptSha256='0'.repeat(64) as any]){const value=seal();mutate(value);await assert.rejects(()=>adapter.validate([2,'id','Reset',{type:'Immediate'}],'Reset',value),{code:'ORIGINAL_SELECTED_VALIDATOR_MISMATCH'});}});
test('a classifier-only validator cannot construct the actual adapter',()=>{assert.throws(()=>new SelectedDeviceSourceValidator({classification:'QualifiedPort',recheck:()=>{}} as any),{code:'ACTUAL_SELECTED_VALIDATOR_REQUIRED'});});
