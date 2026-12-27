// Original owned native protocol and decimal fixtures. No external device/data.
import {aggregateEnergy,deliveredWh,energyRegister,ENERGY_REVISION,EnergyFault} from '../../packages/contracts/energy';
import {openReference} from './reference_csms';
import {Schemas,ProtocolFault,type Capture} from './ocpp16';
import {EvidenceRedactor,REDACTION_REVISION} from './evidence';
import {projectSessions} from './session_evidence';
if(process.env.LAB_MODE!=='local')throw new Error('Owned local fixture required.');
const mode=process.env.LAB_LIFECYCLE_CASE || '',schemas=new Schemas(),tag='owned-lifecycle-tag',clock='2026-12-25T00:00:00Z';
const assert=(value:unknown)=>{if(!value)throw new Error('Owned lifecycle assertion failed.');};
const fault=async(fn:()=>Promise<any>)=>{try{await fn();return 'UNEXPECTED_SUCCESS';}catch(error){return error instanceof ProtocolFault?error.code:'FIXTURE_FAILURE';}};
async function owned(){
 const frames:any[]=[];let sequence=0;const redactor=new EvidenceRedactor(JSON.stringify(['owned-native-lifecycle',mode,Date.now()]));
 const c=await openReference('OWNED-LIFECYCLE',schemas,{bootStatus:'Accepted',authorizeStatus:'Accepted'},async(f:Capture)=>{
  redactor.identifier(f.frame[1]);const wire=redactor.clean(f.frame);if(wire[0]===4){wire[3]='[REDACTED ERROR DESCRIPTION]';wire[4]={redacted:true};}
  frames.push({sequence:String(++sequence),epoch:f.epoch,direction:f.direction,action:f.action,wire,schemaValid:f.schemaValid,
   redactionRevision:REDACTION_REVISION,captureOrdinal:String(f.captureOrdinal),capturedAt:f.capturedAt});
 });
 const call=(name:string,payload:any)=>c.station.call(name,payload,1000);
 await call('BootNotification',{chargePointVendor:'Owned lab',chargePointModel:'Native lifecycle'});await call('Authorize',{idTag:tag});
 return {...c,call,frames};
}
const start=(base=100)=>({connectorId:1,idTag:tag,meterStart:base,timestamp:clock});
const meter=(id:number,samples:any[])=>({connectorId:1,transactionId:id,meterValue:[{timestamp:clock,sampledValue:samples}]});
const stop=(id:number,value:number)=>({transactionId:id,meterStop:value,timestamp:clock,reason:'Local'});
const row={runId:'owned-native-run',stationId:'owned-station',stationIdentity:'OWNED-LIFECYCLE',runState:'InfrastructureError',cleanup:'Complete',createdAt:clock,finishedAt:clock};
async function main(){
 let assertions=0;
 if(mode==='decimal'){
  for(const [value,unit,expected] of [['123','Wh',123],['0.123','kWh',123],['0.0011','kWh',1.1],['1e-3','kWh',1],['.1','Wh',.1],['-0','Wh',0],['9007199254740991','Wh',9007199254740991]] as const){assert(energyRegister(value,unit).wh===expected);assertions++;}
  assert(deliveredWh(1000000,1000000.1)===.1);assert(deliveredWh(100,123)===23);assert(deliveredWh(100,99)===null);assertions+=3;
  for(const value of ['',' 1 ','0x10','-1','1e309','9007199254740992','0.100000000000000005']){let denied=false;try{energyRegister(value);}catch(error){denied=error instanceof EnergyFault;}assert(denied);assertions++;}
  assert(aggregateEnergy({value:'1.1'})===1.1);assert(aggregateEnergy({value:'5',phase:'L1'})===null);assert(aggregateEnergy({value:'5',measurand:'Power.Active.Import',unit:'W'})===null);assertions+=3;
 }else{
  const c=await owned();let id:number|null=null;
  try{
   if(mode==='concurrent'){
    const results=await Promise.all([c.call('StartTransaction',start()).then(v=>v.idTagInfo.status,error=>error instanceof ProtocolFault?error.code:'OTHER'),c.call('StartTransaction',start()).then(v=>v.idTagInfo.status,error=>error instanceof ProtocolFault?error.code:'OTHER')]);
    assert(results.filter(v=>v==='Accepted').length===1);assert(results.filter(v=>v==='OccurenceConstraintViolation').length===1);id=c.state.transactionId;assertions+=2;
   }else{id=(await c.call('StartTransaction',start())).transactionId;}
   if(id===null)throw new Error('Missing owned transaction.');
   if(mode==='units'){
    await c.call('MeterValues',meter(id,[{value:'.123',unit:'kWh'}]));assert(c.state.meterWh===123);assertions++;
    await c.call('MeterValues',meter(id,[{value:'0.1231',unit:'kWh'}]));assert(c.state.meterWh===123.1);assertions++;
    assert(await fault(()=>c.call('MeterValues',meter(id!,[{value:'125'},{value:'120'}])))==='PropertyConstraintViolation');assert(c.state.meterWh===123.1);assertions+=2;
    assert(await fault(()=>c.call('MeterValues',meter(id!,[{value:'126',format:'SignedData'}])))==='NotSupported');assert(c.state.meterWh===123.1);assertions+=2;
    await c.call('MeterValues',meter(id,[{value:'999',phase:'L1'}]));assert(c.state.meterWh===123.1);assertions++;
    await c.call('StopTransaction',stop(id,124));id=null;
   }else if(mode==='projection'){
    await c.call('MeterValues',meter(id,[{value:'123'}]));await c.call('StopTransaction',stop(id,123));id=null;
    const projected=projectSessions(row,c.frames);assert(projected.length===1 && projected[0].startAcknowledged && projected[0].stopAcknowledged);assert(projected[0].energyWh===23);assertions+=2;
    const errorFrames=JSON.parse(JSON.stringify(c.frames));const last=errorFrames.slice().reverse().find((f:any)=>f.action==='StopTransaction' && f.direction==='in');last.wire=[4,last.wire[1],'InternalError','',{}];
    const errored=projectSessions(row,errorFrames)[0];assert(!errored.stopAcknowledged && errored.state==='Stop failed');assert(errored.energyWh===23);assertions+=2;
    const missing=projectSessions(row,c.frames.filter(f=>f!==c.frames.slice().reverse().find(x=>x.action==='StopTransaction' && x.direction==='in')))[0];assert(!missing.stopAcknowledged && missing.state==='Stop unconfirmed');assertions++;
    const legacy=projectSessions(row,c.frames.map(f=>({...f,redactionRevision:'legacy-scrub@2'})))[0];assert(!legacy.startAcknowledged && legacy.transactionId===null && legacy.energyWh===null);assertions++;
    const wrong=JSON.parse(JSON.stringify(c.frames));wrong.slice().reverse().find((f:any)=>f.action==='StopTransaction' && f.direction==='in').epoch='unrelated-epoch';assert(!projectSessions(row,wrong)[0].stopAcknowledged);assertions++;
   }else if(mode==='repeat-identities'){
    const first=id;await c.call('StopTransaction',stop(id,100));id=(await c.call('StartTransaction',start(100))).transactionId;
    assert(id!==first);assertions++;await c.call('StopTransaction',stop(id!,100));id=null;assert(projectSessions(row,c.frames).length===2);assertions++;
   }else if(mode!=='concurrent')throw new Error('Unknown lifecycle fixture mode.');
  }finally{
   if(id!==null)await c.call('StopTransaction',stop(id,Math.ceil(c.state.meterWh)));
   await c.close();
  }
 }
 console.log(JSON.stringify({mode,passed:true,assertions,meteringRevision:ENERGY_REVISION}));
}
main().catch(()=>{console.error('Owned native lifecycle qualification failed: '+mode);process.exitCode=1;});
