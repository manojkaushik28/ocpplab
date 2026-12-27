import assert from 'node:assert/strict';
import test from 'node:test';
import {projectDeviceJournalFrames as project} from '../../../apps/api/device201/results/journal-frames';
import {BASELINE,PROFILE,RECEIPT} from '../../../apps/api/device201/source/types';
const time='2026-12-27T12:00:00.000Z',wall='2026-12-27T12:00:01.000Z',fingerprint='b'.repeat(64);
const item={component:{name:'EvLabCtrlr'},variable:{name:'IndicatorEnabled'}};
const examples:[string,2|3|4,any][]=[
 ['BootNotification',2,{reason:'PowerUp',chargingStation:{model:'EVLab',vendorName:'EV Charging Lab'}}],
 ['BootNotification',3,{status:'Accepted',currentTime:time,interval:30}],['Heartbeat',2,{}],['Heartbeat',3,{currentTime:time}],
 ['Authorize',2,{idToken:{idToken:'identity-1',type:'Local'}}],['Authorize',3,{idTokenInfo:{status:'Accepted'}}],
 ['StatusNotification',2,{timestamp:time,connectorStatus:'Occupied',evseId:1,connectorId:1}],['StatusNotification',3,{}],
 ['TransactionEvent',2,{eventType:'Updated',timestamp:time,triggerReason:'MeterValuePeriodic',seqNo:1,offline:true,
  transactionInfo:{transactionId:'tx-1',chargingState:'Charging'},evse:{id:1,connectorId:1},meterValue:[{timestamp:time,sampledValue:[{value:900,context:'Sample.Periodic',measurand:'Energy.Active.Import.Register',unitOfMeasure:{unit:'Wh'}}]}]}],
 ['TransactionEvent',3,{}],['Reset',2,{type:'Immediate'}],['Reset',3,{status:'Accepted'}],
 ['ChangeAvailability',2,{operationalStatus:'Inoperative'}],['ChangeAvailability',3,{status:'Scheduled'}],
 ['GetVariables',2,{getVariableData:[item]}],['GetVariables',3,{getVariableResult:[{...item,attributeStatus:'Accepted',attributeValue:'true'}]}],
 ['SetVariables',2,{setVariableData:[{...item,attributeValue:'false'}]}],['SetVariables',3,{setVariableResult:[{...item,attributeStatus:'Accepted'}]}],
 ['Reset',4,{rpcCode:'InternalError',detailsOmitted:true}],
];
function frame(example=examples[0],index=1):any{
 const[action,type,payload]=example;return {kind:'CapturedFrame',source:{kind:'DeviceFrame',id:'frame-'+index,fingerprint},wire:{kind:'WireIdentity',id:'rpc-'+index,fingerprint},wireEpoch:1,
  role:'Station',direction:'Outbound',stage:'Written',action,type,wallTimestamp:wall,logicalTimestamp:time,projection:'Supported',omissions:[],payload:structuredClone(payload),
  validation:{valid:true,kind:type===4?'RpcErrorEnvelope':'PayloadSchema',faultCode:null,schemaId:type===4?null:'urn:controlled-schema',schemaPath:type===4?null:'schemas/'+action+(type===2?'Request':'Response')+'.json',schemaSha256:type===4?null:fingerprint,buildId:fingerprint,manifestSha256:fingerprint,profile:PROFILE,baseline:BASELINE,receiptSha256:RECEIPT},
  basis:type===4?'OriginalRpcErrorEnvelope':'OriginalFrameAndSelectedPayload'};
}
function unavailable(input:any,reason='JOURNAL_FRAMES_UNSUPPORTED'){
 const out=project(input);assert.deepEqual(out,{kind:'Unavailable',reason});assert(Object.isFrozen(out));assert(!JSON.stringify(out).includes('DO_NOT_EXPOSE'));return out;
}
function accepted(input:any[]){
 const before=JSON.stringify(input),out=project(input);assert.equal(out.kind,'ProjectedFrames');if(out.kind!=='ProjectedFrames')throw Error('EXPECTED_FRAMES');
 assert.equal(out.coverage,'ClosedSelectedFieldsOnly');assert.equal(out.ordering,'OriginalCaptureEnumerationNotCrossClockChronology');assert.equal(JSON.stringify(input),before);
 assert.equal(out.frames.length,input.length);assert(!JSON.stringify(out).includes('schemaPath'));assert(!JSON.stringify(out).includes('schemaId'));assert(!JSON.stringify(out).includes('receiptSha256'));
 const frozen=(v:any)=>{if(v&&typeof v==='object'){assert(Object.isFrozen(v));for(const x of Object.values(v))frozen(x);}};frozen(out);return out;
}
for(const example of examples)test(example[0]+' '+example[1]+' exact closed frame',()=>{
 const input=frame(example),out=accepted([input]);assert.deepEqual(JSON.parse(JSON.stringify(out.frames[0])),{
  source:input.source,wire:input.wire,wireEpoch:1,role:'Station',direction:'Outbound',stage:'Written',action:example[0],type:example[1],wallTimestamp:wall,logicalTimestamp:time,payload:example[2],
  validation:{valid:true,kind:input.validation.kind,faultCode:null,buildId:fingerprint,manifestSha256:fingerprint}});
});
for(const example of examples)test(example[0]+' '+example[1]+' nested private payload is atomic failure',()=>{
 const f=frame(example,2);f.payload.customData={secret:'DO_NOT_EXPOSE'};unavailable([frame(),f]);
});
test('empty subset states no cross-clock chronology or transaction coverage',()=>assert.deepEqual(accepted([]).frames,[]));
test('all roles, directions and stages remain distinct',()=>{
 for(const role of ['Station','CSMS'])for(const direction of ['Inbound','Outbound']){
  const f=frame();f.role=role;f.direction=direction;f.stage=direction==='Inbound'?'Received':'Written';const out=accepted([f]);assert.equal(out.frames[0].role,role);assert.equal(out.frames[0].stage,f.stage);
 }
});
test('original enumeration and distinct clocks are preserved without sorting',()=>{
 const a=frame(examples[0],2),b=frame(examples[0],1);a.wallTimestamp=time;a.logicalTimestamp=wall;const out=accepted([a,b]);assert.deepEqual(out.frames.map(x=>x.source.id),['frame-2','frame-1']);assert.equal(out.frames[0].logicalTimestamp,wall);
});
test('same wire carries independent capture records and is not an ACK claim',()=>{
 const a=frame(),b=frame();b.source.id='frame-2';b.role='CSMS';b.direction='Inbound';b.stage='Received';const out=accepted([a,b]);assert.equal(out.frames.length,2);assert(!JSON.stringify(out).includes('Acknowledged'));
});
for(const key of ['fingerprint','action','wireEpoch'])test('conflicting same-wire '+key+' denied',()=>{
 const a=frame(),b=frame(examples[key==='action'?2:0],2);b.wire.id=a.wire.id;
 if(key==='fingerprint')b.wire.fingerprint='c'.repeat(64);if(key==='wireEpoch')b.wireEpoch=2;unavailable([a,b]);
});
test('duplicate capture pointer denied even when otherwise equal',()=>unavailable([frame(),frame()]));
test('different logical wire IDs are not merged by fingerprint',()=>assert.equal(accepted([frame(),frame(examples[0],2)]).frames.length,2));
for(const [label,edit]of [
 ['unknown frame metadata',(f:any)=>{f.rpcId='DO_NOT_EXPOSE';}],['partial projection',(f:any)=>{f.projection='Unproven';}],
 ['omitted semantics',(f:any)=>{f.omissions=['SemanticExtras'];}],['wrong stage',(f:any)=>{f.stage='Received';}],
 ['wrong role',(f:any)=>{f.role='DO_NOT_EXPOSE';}],['bad type',(f:any)=>{f.type='2';}],['bad basis',(f:any)=>{f.basis='OriginalRpcErrorEnvelope';}],
 ['noninteger epoch',(f:any)=>{f.wireEpoch=1.5;}],['zero epoch',(f:any)=>{f.wireEpoch=0;}],['overflow epoch',(f:any)=>{f.wireEpoch=1000000;}],
 ['source kind',(f:any)=>{f.source.kind='PrivateWire';}],['source extra',(f:any)=>{f.source.secret='DO_NOT_EXPOSE';}],
 ['wire kind',(f:any)=>{f.wire.kind='Authority';}],['bad fingerprint',(f:any)=>{f.source.fingerprint='B'.repeat(64);}],
 ['trailing newline reference',(f:any)=>{f.source.id+='\n';}],['bad time',(f:any)=>{f.wallTimestamp='2026-02-30T12:00:00.000Z';}],
 ['trailing newline time',(f:any)=>{f.logicalTimestamp+='\n';}],['unknown validation',(f:any)=>{f.validation.secret='DO_NOT_EXPOSE';}],
 ['schema type',(f:any)=>{f.validation.kind='UnsupportedAction';}],['schema mismatch',(f:any)=>{f.validation.schemaPath='schemas/ResetRequest.json';}],
 ['wrong profile',(f:any)=>{f.validation.profile='DO_NOT_EXPOSE';}],['wrong baseline',(f:any)=>{f.validation.baseline='DO_NOT_EXPOSE';}],
 ['wrong receipt',(f:any)=>{f.validation.receiptSha256='c'.repeat(64);}],['bad build',(f:any)=>{f.validation.buildId='DO_NOT_EXPOSE';}],
 ['valid with fault',(f:any)=>{f.validation.faultCode='FRAME_INVALID';}],['invalid without fault',(f:any)=>{f.validation.valid=false;}],
]as const)test(label,()=>{const f=frame();edit(f);unavailable([f]);});
test('negative selected validation remains negative, never changed into Passed',()=>{
 const f=frame();f.validation.valid=false;f.validation.faultCode='PAYLOAD_SCHEMA_INVALID';const out=accepted([f]);assert.equal(out.frames[0].validation.valid,false);assert.equal(out.frames[0].validation.faultCode,'PAYLOAD_SCHEMA_INVALID');
});
test('RPC error cannot claim payload schema identity',()=>{const f=frame(examples.at(-1));f.validation.schemaPath='DO_NOT_EXPOSE';unavailable([f]);});
test('metadata accessors are never executed',()=>{
 let reads=0;for(const target of ['frame','source','validation']){const f=frame(),o=target==='frame'?f:f[target],key=target==='frame'?'role':target==='source'?'id':'valid';Object.defineProperty(o,key,{enumerable:true,get(){reads++;throw Error('DO_NOT_EXPOSE');}});unavailable([f]);}assert.equal(reads,0);
});
test('hidden, symbol and inherited metadata refused',()=>{
 const hidden=frame();Object.defineProperty(hidden,'secret',{value:'DO_NOT_EXPOSE'});unavailable([hidden]);
 unavailable([{...frame(),[Symbol('DO_NOT_EXPOSE')]:true}]);unavailable([Object.assign(Object.create({secret:'DO_NOT_EXPOSE'}),frame())]);
});
test('null prototype records copied into fresh plain output',()=>accepted([Object.assign(Object.create(null),frame())]));
test('sparse, extended, inherited and accessor arrays refused',()=>{
 unavailable(Array(1));const extra:any=[frame()];extra.secret='DO_NOT_EXPOSE';unavailable(extra);
 const inherited=[frame()];Object.setPrototypeOf(inherited,[]);unavailable(inherited);
 let calls=0;const access=[frame()];Object.defineProperty(access,'0',{get(){calls++;return frame();}});unavailable(access);assert.equal(calls,0);
});
test('4096 captures accepted, next capture fails atomically',()=>{
 const all=Array.from({length:4096},(_,i)=>frame(examples[2],i+1));assert.equal(accepted(all).frames.length,4096);unavailable([...all,frame(examples[2],4097)],'JOURNAL_FRAMES_LIMIT');
});
test('payload limit becomes whole-frame-array limit',()=>{const f=frame(examples[0],2);f.payload.secret='DO_NOT_EXPOSE'+'x'.repeat(65536);unavailable([frame(),f],'JOURNAL_FRAMES_LIMIT');});
test('hostile thrown proxies do not escape catch or get inspected',()=>{
 let reads=0;const thrown=new Proxy({},{get(){reads++;throw Error('DO_NOT_EXPOSE');},getPrototypeOf(){reads++;throw Error('DO_NOT_EXPOSE');}});
 unavailable(new Proxy([],{getPrototypeOf(){throw thrown;}}));unavailable([new Proxy({},{ownKeys(){throw thrown;}})]);assert.equal(reads,0);
});
test('caller hooks are rejected without invocation',()=>{let calls=0;const f=frame();f.toJSON=()=>{calls++;return {};};unavailable([f]);assert.equal(calls,0);});
test('output does not share caller references or payload',()=>{
 const f=frame(examples[4]),out=accepted([f]);f.source.id='DO_NOT_EXPOSE';f.payload.idToken.idToken='DO_NOT_EXPOSE';f.validation.valid=false;
 assert.equal(out.frames[0].source.id,'frame-1');assert.deepEqual(out.frames[0].payload,{idToken:{idToken:'identity-1',type:'Local'}});assert.equal(out.frames[0].validation.valid,true);
});
