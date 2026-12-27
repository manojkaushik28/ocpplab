// Actual owned native exchanges plus explicitly controlled capture-edge variants.
import {SuiteEvidence} from './suite_assertions';
import {Schemas,type Capture} from './ocpp16';
import {openReference} from './reference_csms';
if(process.env.LAB_MODE!=='local')throw new Error('Owned local fixture required.');
const schemas=new Schemas();
const assert=(v:unknown)=>{if(!v)throw new Error('Owned authoring evidence assertion failed.');};
async function main(){
 const captures:Capture[]=[];let active=0;
 const c=await openReference('OWNED-AUTHORING-EVIDENCE',schemas,{bootStatus:'Accepted',authorizeStatus:'Accepted'},async f=>{captures.push(JSON.parse(JSON.stringify(f)));});
 try{
  await c.station.call('BootNotification',{chargePointVendor:'Owned lab',chargePointModel:'Assertion evidence'});
  await c.station.call('Authorize',{idTag:'owned-assertion'});
  const start=await c.station.call('StartTransaction',{connectorId:1,idTag:'owned-assertion',meterStart:0,timestamp:'2026-12-25T00:00:00Z'});active=start.transactionId;
  await c.station.call('StopTransaction',{transactionId:active,meterStop:0,timestamp:'2026-12-25T00:00:00Z'});active=0;
  const pair=captures.filter(f=>f.action==='StopTransaction');assert(pair.length===2);let checks=0;
  const index=(frames:Capture[])=>{const evidence=new SuiteEvidence();evidence.begin(1,'local-stop');frames.forEach((f,i)=>evidence.accept(f,String(i+1)));return evidence;};
  const payload={type:'payload' as const,step:1,field:'idTagInfo.status',equals:null};
  const original=index(pair);assert(original.evaluate({type:'envelope',step:1,equals:'CALLRESULT'},c.state.summary()).passed);checks++;
  assert(original.evaluate({type:'schema',step:1,equals:true},c.state.summary()).passed);checks++;
  assert(original.evaluate({type:'payload',step:1,field:'idTagInfo.status',equals:'Accepted'},c.state.summary()).passed);checks++;
  // These variants test the projection boundary and never change persisted data.
  const omitted=JSON.parse(JSON.stringify(pair)) as Capture[];omitted[1].frame=[3,pair[1].frame[1],{}];assert(schemas.validate('StopTransaction',{},true).length===0);checks++;
  const missing=index(omitted).evaluate(payload,c.state.summary());assert(!missing.passed && missing.actual.unavailable===true);checks++;
  for(const variant of [pair.slice(1),pair.slice(0,1),[pair[0],pair[1],pair[1]],[pair[0],{...pair[1],epoch:'owned-other-epoch'}],[pair[0],{...pair[1],schemaValid:false}],[{...pair[0],schemaValid:false},pair[1]]]){
   const evidence=index(variant);assert(!evidence.evaluate({type:'schema',step:1,equals:true},c.state.summary()).passed);assert(!evidence.evaluate({type:'envelope',step:1,equals:'CALLRESULT'},c.state.summary()).passed);checks+=2;
  }
  const reversed=[{...pair[0],capturedAt:'2026-12-25T00:00:01Z'},{...pair[1],capturedAt:'2026-12-25T00:00:00Z'}];assert(!index(reversed).evaluate({type:'latency',step:1,maxMs:30000},c.state.summary()).passed);checks++;
  const absent=new SuiteEvidence();assert(!absent.evaluate({type:'state',field:'registered',equals:true},c.state.summary()).passed);checks++;
  console.log(JSON.stringify({passed:true,checks,actualNativeExchanges:captures.length/2,controlledCaptureEdgeVariants:true,persistedRunResults:false}));
 }finally{if(active)await c.station.call('StopTransaction',{transactionId:active,meterStop:0,timestamp:'2026-12-25T00:00:00Z'});await c.close();}
}
main().catch(()=>{console.error('Owned authoring evidence qualification failed.');process.exitCode=1;});
