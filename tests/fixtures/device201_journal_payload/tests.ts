import assert from 'node:assert/strict';
import test from 'node:test';
import {projectDeviceJournalPayload as project} from '../../../apps/api/device201/results/journal-payload';
const time='2026-12-27T12:00:00.000Z';
const item={component:{name:'EvLabCtrlr'},variable:{name:'IndicatorEnabled'}};
const requestTransaction={eventType:'Started',timestamp:time,triggerReason:'Authorized',seqNo:0,offline:false,
 transactionInfo:{transactionId:'tx-1',chargingState:'Charging'},evse:{id:1,connectorId:1},
 idToken:{idToken:'identity-1',type:'Local'},meterValue:[{timestamp:time,sampledValue:[{value:0,
 context:'Transaction.Begin',measurand:'Energy.Active.Import.Register',unitOfMeasure:{unit:'Wh'}}]}]};
const positives:[string,2|3|4,any][]=[
 ['BootNotification',2,{reason:'PowerUp',chargingStation:{model:'EVLab',vendorName:'EV Charging Lab',firmwareVersion:'1'}}],
 ['BootNotification',3,{status:'Accepted',currentTime:time,interval:30}],
 ['Heartbeat',2,{}],['Heartbeat',3,{currentTime:time}],
 ['Authorize',2,{idToken:{idToken:'identity-1',type:'Local'}}],
 ['Authorize',3,{idTokenInfo:{status:'Accepted',evseId:[1],cacheExpiryDateTime:time}}],
 ['StatusNotification',2,{timestamp:time,connectorStatus:'Occupied',evseId:1,connectorId:1}],
 ['StatusNotification',3,{}],['TransactionEvent',2,requestTransaction],['TransactionEvent',3,{}],
 ['Reset',2,{type:'OnIdle'}],['Reset',3,{status:'Scheduled'}],
 ['ChangeAvailability',2,{operationalStatus:'Inoperative',evse:{id:1,connectorId:1}}],
 ['ChangeAvailability',3,{status:'Accepted'}],
 ['GetVariables',2,{getVariableData:[item]}],
 ['GetVariables',3,{getVariableResult:[{...item,attributeType:'Actual',attributeStatus:'Accepted',attributeValue:'true'}]}],
 ['SetVariables',2,{setVariableData:[{...item,attributeValue:'false'}]}],
 ['SetVariables',3,{setVariableResult:[{...item,attributeStatus:'RebootRequired'}]}],
 ['Reset',4,{rpcCode:'InternalError',detailsOmitted:true}],
];
function accepted(action:string,type:number,input:any){
 const before=JSON.stringify(input),out=project(action,type,input);assert.equal(out.kind,'ProjectedPayload');
 if(out.kind!=='ProjectedPayload')throw Error('EXPECTED_PROJECTED');
 assert.equal(out.coverage,'ClosedSelectedFieldsOnly');assert.equal(JSON.stringify(input),before);
 assert.notEqual(out.payload,input);assert.deepEqual(JSON.parse(JSON.stringify(out.payload)),JSON.parse(before));
 const frozen=(v:any)=>{if(v&&typeof v==='object'){assert.equal(Object.isFrozen(v),true);for(const x of Object.values(v))frozen(x);}};
 frozen(out);return out;
}
function unavailable(action:any,type:any,input:any,reason='JOURNAL_PAYLOAD_UNSUPPORTED'){
 const out=project(action,type,input);assert.deepEqual(out,{kind:'Unavailable',reason});assert.equal(Object.isFrozen(out),true);
 assert.equal(JSON.stringify(out).includes('DO_NOT_EXPOSE'),false);
}
for(const [action,type,input]of positives)test(`${action} ${type} closed logical payload`,()=>accepted(action,type,input));
for(const [action,type,input]of positives)test(`${action} ${type} top-level private extension rejected atomically`,()=>{
 unavailable(action,type,{...input,customData:{vendorId:'DO_NOT_EXPOSE'}});
});
for(const [name,payload]of [
 ['raw token',{idToken:{idToken:'DO_NOT_EXPOSE',type:'Local'}}],
 ['unmapped token',{idToken:{idToken:'unmapped-identity',type:'Local'}}],
 ['alias trailing newline',{idToken:{idToken:'identity-1\n',type:'Local'}}],
 ['token type',{idToken:{idToken:'identity-1',type:'Central'}}],
 ['nested sensitive token data',{idToken:{idToken:'identity-1',type:'Local',additionalInfo:[{additionalIdToken:'DO_NOT_EXPOSE'}]}}],
]as const)test(name,()=>unavailable('Authorize',2,payload));
test('raw transaction identity refused',()=>unavailable('TransactionEvent',2,{...requestTransaction,transactionInfo:{transactionId:'DO_NOT_EXPOSE',chargingState:'Charging'}}));
test('transaction nested customData refused',()=>unavailable('TransactionEvent',2,{...requestTransaction,meterValue:[{...requestTransaction.meterValue[0],customData:{vendorId:'DO_NOT_EXPOSE'}}]}));
test('meter signatures refused',()=>unavailable('TransactionEvent',2,{...requestTransaction,meterValue:[{timestamp:time,sampledValue:[{...requestTransaction.meterValue[0].sampledValue[0],signedMeterValue:{signedMeterData:'DO_NOT_EXPOSE'}}]}]}));
test('no inferred meter values',()=>unavailable('TransactionEvent',2,{...requestTransaction,meterValue:[{timestamp:time,sampledValue:[{...requestTransaction.meterValue[0].sampledValue[0],value:null}]}]}));
test('original Wh and kWh observations preserved without conversion',()=>{
 for(const unit of ['Wh','kWh']){const p=structuredClone(requestTransaction);p.meterValue[0].sampledValue[0].value=1.25;p.meterValue[0].sampledValue[0].unitOfMeasure.unit=unit;accepted('TransactionEvent',2,p);}
});
test('offline replay retains logical alias and original event timestamp',()=>accepted('TransactionEvent',2,{...requestTransaction,offline:true}));
test('unended active event remains Updated',()=>accepted('TransactionEvent',2,{...requestTransaction,eventType:'Updated',triggerReason:'MeterValuePeriodic',seqNo:1}));
test('unsupported EVSE refused',()=>unavailable('ChangeAvailability',2,{operationalStatus:'Operative',evse:{id:2}}));
test('RPC error descriptions and details refused',()=>unavailable('Reset',4,{rpcCode:'InternalError',detailsOmitted:true,errorDescription:'DO_NOT_EXPOSE',details:{secret:'DO_NOT_EXPOSE'}}));
test('RPC error mask must be explicit',()=>unavailable('Reset',4,{rpcCode:'InternalError',detailsOmitted:false}));
test('unsupported action and message types refused',()=>{for(const [a,t]of [['GetLog',2],['Reset',5],['Reset','2'],[null,2]])unavailable(a,t,{});});
test('arbitrary variable selectors and values refused',()=>{
 for(const v of ['DO_NOT_EXPOSE','1000','true\n'])unavailable('SetVariables',2,{setVariableData:[{...item,attributeValue:v}]});
 unavailable('GetVariables',2,{getVariableData:[{component:{name:'DO_NOT_EXPOSE'},variable:{name:'ApiSecret'}}]});
 unavailable('GetVariables',2,{getVariableData:[{...item,variable:{...item.variable,instance:null}}]});
});
test('all admitted nonsecret variable domains preserved',()=>{
 for(const [name,value]of [['IndicatorEnabled','false'],['OutputLimit','100'],['StartupMode','Eco'],['ImmutableLabel','EV Charging Lab virtual station']])
  accepted('GetVariables',3,{getVariableResult:[{component:{name:'EvLabCtrlr'},variable:{name},attributeType:'Actual',attributeStatus:'Accepted',attributeValue:value}]});
 for(const name of ['ItemsPerMessage','BytesPerMessage'])for(const instance of ['GetVariables','SetVariables'])
  accepted('GetVariables',3,{getVariableResult:[{component:{name:'DeviceDataCtrlr'},variable:{name,instance},attributeType:'Actual',attributeStatus:'Accepted',attributeValue:name==='ItemsPerMessage'?'16':'16384'}]});
});
test('unapproved variable contexts and status descriptions refused',()=>{
 unavailable('GetVariables',3,{getVariableResult:[{...item,attributeStatus:'Accepted',attributeValue:'true',attributeStatusInfo:{reasonCode:'DO_NOT_EXPOSE'}}]});
 unavailable('GetVariables',2,{getVariableData:[{...item,component:{...item.component,evse:{id:1}}}]});
});
test('accepted Get value required; rejected value forbidden',()=>{
 unavailable('GetVariables',3,{getVariableResult:[{...item,attributeStatus:'Accepted'}]});
 unavailable('GetVariables',3,{getVariableResult:[{...item,attributeStatus:'Rejected',attributeValue:'true'}]});
 accepted('GetVariables',3,{getVariableResult:[{...item,attributeStatus:'Rejected'}]});
});
test('item bounds and duplicate selectors refused',()=>{
 for(const a of [[],Array(17).fill(item),[item,item]])unavailable('GetVariables',2,{getVariableData:a});
});
test('omission markers refused',()=>unavailable('GetVariables',3,{getVariableResult:[{...item,attributeStatus:'Accepted',attributeValue:'true',valueOmitted:true}]}));
test('missing authorization response refused',()=>unavailable('Authorize',3,{}));
test('invalid timestamp and integer facts refused',()=>{
 for(const currentTime of ['2026-02-30T12:00:00.000Z',time+'\n',null])unavailable('Heartbeat',3,{currentTime});
 for(const interval of [NaN,Infinity,-1,1.5,2147483648])unavailable('BootNotification',3,{status:'Accepted',currentTime:time,interval});
});
test('accessors never executed and their thrown values never exposed',()=>{
 let calls=0;const p={};Object.defineProperty(p,'status',{enumerable:true,get(){calls++;throw Error('DO_NOT_EXPOSE');}});
 unavailable('Reset',3,p);assert.equal(calls,0);
});
test('symbol, hidden and inherited fields refused',()=>{
 const p={status:'Accepted'};Object.defineProperty(p,'secret',{value:'DO_NOT_EXPOSE'});unavailable('Reset',3,p);
 unavailable('Reset',3,{status:'Accepted',[Symbol('DO_NOT_EXPOSE')]:'secret'});
 unavailable('Reset',3,Object.assign(Object.create({secret:'DO_NOT_EXPOSE'}),{status:'Accepted'}));
});
test('null prototype safe data supported',()=>accepted('Reset',3,Object.assign(Object.create(null),{status:'Accepted'})));
test('sparse and extended arrays refused',()=>{
 unavailable('GetVariables',2,{getVariableData:Array(1)});
 const a:any=[item];a.secret='DO_NOT_EXPOSE';unavailable('GetVariables',2,{getVariableData:a});
});
test('cycles and excess nesting are bounded without partial facts',()=>{
 const cycle:any={};cycle.self=cycle;unavailable('Reset',3,cycle,'JOURNAL_PAYLOAD_LIMIT');
 let deep:any={};for(let i=0;i<17;i++)deep={x:deep};unavailable('Reset',3,deep,'JOURNAL_PAYLOAD_LIMIT');
});
test('oversize structures and text have static limit reasons',()=>{
 unavailable('Reset',3,{secret:'DO_NOT_EXPOSE'+'x'.repeat(65536)},'JOURNAL_PAYLOAD_LIMIT');
 unavailable('Reset',3,{x:Array(4097).fill(0)},'JOURNAL_PAYLOAD_LIMIT');
 const wide=Object.fromEntries(Array.from({length:257},(_,i)=>['k'+i,0]));unavailable('Reset',3,wide,'JOURNAL_PAYLOAD_LIMIT');
});
test('fresh output shares no caller nested data',()=>{
 const input=structuredClone(requestTransaction),out=accepted('TransactionEvent',2,input);
 input.idToken.idToken='DO_NOT_EXPOSE';input.meterValue[0].sampledValue[0].value=999;
 assert.equal(out.payload.idToken.idToken,'identity-1');assert.equal(out.payload.meterValue[0].sampledValue[0].value,0);
});
test('hostile thrown proxy never escapes the static catch boundary',()=>{
 let reads=0;const thrown=new Proxy({},{getPrototypeOf(){reads++;throw Error('DO_NOT_EXPOSE');},get(){reads++;throw Error('DO_NOT_EXPOSE');}});
 const input=new Proxy({},{getPrototypeOf(){throw thrown;}});
 unavailable('Reset',3,input);assert.equal(reads,0);
});
test('caller toJSON and constructor hooks are never invoked',()=>{
 let calls=0;const input={status:'Accepted',toJSON(){calls++;return {};},constructor(){calls++;}};
 unavailable('Reset',3,input);assert.equal(calls,0);
});
