// Private original native qualification. Every socket is a run-owned loopback pair.
import {openReference,type ReferenceProfile} from './reference_csms';
import {Schemas,ProtocolFault,type Capture} from './ocpp16';
import {REFERENCE_ACTIONS,REFERENCE_ERRORS} from '../../packages/contracts/reference';
if(process.env.LAB_MODE!=='local')throw new Error('Owned local fixture required.');
const mode=process.env.LAB_REFERENCE_CASE || '',schemas=new Schemas();
const tick='2026-12-24T00:00:00Z',tag='owned-reference-tag';
const payloads:Record<string,any>={BootNotification:{chargePointVendor:'Owned fixture',chargePointModel:'Native reference'},Heartbeat:{},
 Authorize:{idTag:tag},StatusNotification:{connectorId:1,errorCode:'NoError',status:'Charging'},StartTransaction:{connectorId:1,idTag:tag,meterStart:0,timestamp:tick},
 MeterValues:{connectorId:1,transactionId:1,meterValue:[{timestamp:tick,sampledValue:[{value:'123',measurand:'Energy.Active.Import.Register',unit:'Wh'}]}]},
 StopTransaction:{transactionId:1,meterStop:123,timestamp:tick,reason:'Local'}};
const clone=(value:any)=>JSON.parse(JSON.stringify(value));
const assert=(condition:unknown,message:string)=>{if(!condition)throw new Error(message);};
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
const business=(state:any)=>JSON.stringify([state.registered,state.transactionId,state.meterWh,state.connectorStatus]);
async function code(fn:()=>Promise<any>){try{await fn();return 'UNEXPECTED_SUCCESS';}catch(error){return error instanceof ProtocolFault?error.code:'FIXTURE_FAILURE';}}
const profile:ReferenceProfile={bootStatus:'Accepted',authorizeStatus:'Accepted'};
async function owned(p:ReferenceProfile=profile,seed=17){
 const captures:Capture[]=[],diagnostics:string[]=[];
 const connection=await openReference('OWNED-REFERENCE',schemas,p,async entry=>{captures.push(entry);},name=>diagnostics.push(name),seed);
 return {...connection,captures,diagnostics,call:(action:string,value:any=payloads[action],timeout=1000)=>connection.station.call(action,clone(value),timeout)};
}
async function setup(c:Awaited<ReturnType<typeof owned>>,action:string){
 if(action!=='BootNotification')await c.call('BootNotification');
 if(['StartTransaction','MeterValues','StopTransaction'].includes(action))await c.call('Authorize');
 if(['MeterValues','StopTransaction'].includes(action))await c.call('StartTransaction');
 if(action==='StopTransaction')await c.call('MeterValues');
}
async function cleanup(c:Awaited<ReturnType<typeof owned>>){
 if(c.state.transactionId!==null)await c.call('StopTransaction',{...payloads.StopTransaction,transactionId:c.state.transactionId,meterStop:c.state.meterWh});
 await c.close();assert(c.state.summary().phase==='Closed','Owned state not closed.');
}
async function main(){
 const checks:any[]=[];
 if(mode==='errors' || mode==='delays'){
  for(const action of REFERENCE_ACTIONS)for(const errorCode of (mode==='errors'?REFERENCE_ERRORS:[''])){
   const c=await owned({...profile,rules:[{action,onCall:1,...(mode==='errors'?{errorCode}:{delayMs:100})}]});
   try{
    await setup(c,action);const original=business(c.state),started=Date.now();
    if(mode==='errors'){
     assert(await code(()=>c.call(action))===errorCode,'Wrong configured protocol error.');assert(business(c.state)===original,'Configured error changed business state.');
     const error=c.captures.at(-1)!;assert(error.frame[0]===4 && error.schemaValid && error.validationReference.kind==='rpc-error-envelope','Error lacks original envelope provenance.');
     await c.call(action);
    }else{await c.call(action);assert(Date.now()-started>=80,'Synthetic logical clock accelerated a transport delay.');}
    checks.push({action,errorCode:errorCode || null,atomic:mode==='errors',recovered:true});
   }finally{await cleanup(c);}
  }
 }else if(mode==='profiles'){
  for(const bootStatus of ['Accepted','Pending','Rejected'] as const){
   const c=await owned({...profile,bootStatus});try{
    const boot=await c.call('BootNotification');assert(boot.status===bootStatus,'Wrong boot profile.');assert(c.state.registered===(bootStatus==='Accepted'),'Registration fabricated.');
    if(bootStatus==='Accepted')await c.call('Heartbeat');else assert(await code(()=>c.call('Heartbeat'))==='SecurityError','Unregistered heartbeat succeeded.');
    checks.push({bootStatus,registered:c.state.registered});
   }finally{await cleanup(c);}
  }
  for(const authorizeStatus of ['Accepted','Invalid','Blocked'] as const){
   const c=await owned({...profile,authorizeStatus});try{
    await c.call('BootNotification');const auth=await c.call('Authorize');assert(auth.idTagInfo.status===authorizeStatus,'Wrong authorization profile.');
    const start=await c.call('StartTransaction');assert(start.idTagInfo.status===(authorizeStatus==='Accepted'?'Accepted':'Invalid'),'Rejected authorization started a transaction.');
    assert((c.state.transactionId!==null)===(authorizeStatus==='Accepted'),'Authorization state mismatch.');checks.push({authorizeStatus,active:c.state.transactionId!==null});
   }finally{await cleanup(c);}
  }
 }else if(mode==='atomic'){
  const c=await owned();try{
   await c.call('BootNotification');const original=business(c.state);
   await c.call('StartTransaction',{...payloads.StartTransaction,meterStart:500});assert(business(c.state)===original,'Rejected start changed the meter.');
   await c.call('Authorize');await c.call('StartTransaction',{...payloads.StartTransaction,meterStart:100});
   const invalid=clone(payloads.MeterValues);invalid.meterValue[0].sampledValue=[{value:'300',measurand:'Energy.Active.Import.Register',unit:'Wh'},{value:'50',measurand:'Energy.Active.Import.Register',unit:'Wh'}];
   const before=business(c.state);assert(await code(()=>c.call('MeterValues',invalid))==='PropertyConstraintViolation','Descending meter batch accepted.');
   assert(business(c.state)===before,'Partially invalid meter batch changed state.');
   assert(await code(()=>c.call('StatusNotification',{...payloads.StatusNotification,connectorId:2}))==='PropertyConstraintViolation','Foreign connector accepted.');
   assert(business(c.state)===before,'Invalid connector changed state.');
   assert(await code(()=>c.call('StopTransaction',{...payloads.StopTransaction,meterStop:99}))==='PropertyConstraintViolation','Decreasing stop accepted.');
   assert(business(c.state)===before,'Invalid stop changed state.');
   await c.call('MeterValues');checks.push({rejectedStartAtomic:true,meterBatchAtomic:true,invalidConnectorAtomic:true,invalidStopAtomic:true});
  }finally{await cleanup(c);}
 }else if(mode==='isolation'){
  const a=await owned(),b=await owned();try{
   await Promise.all([a.call('BootNotification'),b.call('BootNotification')]);await a.call('Authorize');await a.call('StartTransaction');await a.call('MeterValues');
   assert((await b.call('StartTransaction')).idTagInfo.status==='Invalid','Authorization leaked to another reference.');assert(b.state.transactionId===null && b.state.meterWh===0,'State leaked across instances.');
   await b.call('Authorize');await b.call('StartTransaction');await b.call('MeterValues',{...payloads.MeterValues,meterValue:[{timestamp:tick,sampledValue:[{value:'700',measurand:'Energy.Active.Import.Register',unit:'Wh'}]}]});
   assert(a.state.meterWh===123 && b.state.meterWh===700,'Concurrent meters share state.');assert(a.station.epoch!==b.station.epoch,'Connection epochs reused.');checks.push({isolated:true});
  }finally{await Promise.all([cleanup(a),cleanup(b)]);}
 }else if(mode==='clocks'){
  const run=async(seed:number)=>{const c=await owned(profile,seed);try{const boot=await c.call('BootNotification'),beat=await c.call('Heartbeat');return {boot,beat,state:c.state.summary()};}finally{await cleanup(c);}};
  const a=await run(17),b=await run(17),c=await run(18);
  assert(JSON.stringify(a)===JSON.stringify(b),'Same fixture and seed are not deterministic.');assert(Date.parse(c.boot.currentTime)-Date.parse(a.boot.currentTime)===1,'Seed clock offset differs.');
  assert(Date.parse(a.beat.currentTime)-Date.parse(a.boot.currentTime)===1000,'Logical tick differs.');checks.push({repeatable:true,seedOffsetMs:1,tickMs:1000});
 }else if(mode==='close-delay' || mode==='timeout'){
  const c=await owned({...profile,rules:[{action:'StartTransaction',onCall:1,delayMs:500}]});
  try{
   await setup(c,'StartTransaction');const pending=code(()=>c.call('StartTransaction',payloads.StartTransaction,mode==='timeout'?40:1000));
   if(mode==='close-delay')await delay(30);else assert(await pending==='STEP_TIMEOUT','Configured delay did not time out.');
   const started=Date.now();await c.close();assert(Date.now()-started<450,'Closing retained a delayed handler.');
   if(mode==='close-delay')assert(await pending==='CONNECTION_CLOSED','Close did not settle the pending call.');
   await delay(550);assert(c.state.transactionId===null && c.state.meterWh===0,'Delayed side effect ran after owned closure.');
   assert(c.captures.filter(f=>f.action==='StartTransaction').length===1,'Missing response was reconstructed.');checks.push({deadlineUsesWallTime:true,closedBeforeEffect:true});
  }finally{if(c.state.summary().phase!=='Closed')await c.close();}
 }else if(mode==='unsupported'){
  const c=await owned();try{
   await c.call('BootNotification');const before=business(c.state);assert(await code(()=>c.call('Reset',{type:'Soft'}))==='NotSupported','Unselected known action was successful.');
   const count=c.captures.length;assert(await code(()=>c.call('OwnedUnknown',{}))==='NotImplemented','Unknown schema was accepted.');assert(c.captures.length===count,'Unknown outgoing action reached the wire.');
   assert(business(c.state)===before,'Unsupported action changed state.');await c.call('Heartbeat');checks.push({unsupportedDenied:true,unknownPreflightDenied:true,recovered:true});
  }finally{await cleanup(c);}
 }else throw new Error('Unknown native reference fixture.');
 console.log(JSON.stringify({mode,passed:true,checks}));
}
main().catch(()=>{console.error('Native owned reference qualification failed: '+mode);process.exitCode=1;});
