// Private production-capture fixture, restricted to a verified disposable DB.
import {existsSync} from 'node:fs';
import {withDatabase} from './store';
import {persistCapture} from './evidence_capture';
import {EvidenceRedactor} from './evidence';
import {Schemas} from './ocpp16';
import {openReference} from './reference_csms';
if(process.env.LAB_MODE!=='local' || process.env.LAB_AUTH_MODE!=='development' || process.env.LAB_DB_NAME!=='ev_charging_lab_test' || process.env.LAB_DB_PORT==='55439')throw new Error('Owned lifecycle database required.');
const directory=process.env.LAB_TEST_DATA_DIRECTORY || '';
if(!directory.startsWith(process.cwd()+'/.local/qualification/dev007-') || !directory.endsWith('/workspace/.local/postgres') || directory.includes('/../'))throw new Error('Unexpected owned directory.');
const marker=directory.slice(0,-'/workspace/.local/postgres'.length)+'/lifecycle-continue';
const args=[process.env.LAB_JOB_WORKSPACE || '',process.env.LAB_JOB_ENVIRONMENT || '',process.env.LAB_JOB_ID || '',process.env.LAB_JOB_FENCE || ''];
if(args.some(v=>!v || v.length>128 || !/^[A-Za-z0-9_.-]+$/.test(v)))throw new Error('Invalid owned run context.');
async function main(){
 await withDatabase(async client=>{if((await client.query("SELECT current_setting('data_directory') AS directory")).rows[0].directory!==directory)throw new Error('Foreign database.');});
 let captured=0;const redactor=new EvidenceRedactor(JSON.stringify(args.slice(0,3)));
 const c=await openReference('OWNED-DECIMAL-STORAGE',new Schemas(),{bootStatus:'Accepted',authorizeStatus:'Accepted'},async entry=>{await withDatabase(client=>persistCapture(client,args,entry,redactor,false));captured++;});
 try{
  await c.station.call('BootNotification',{chargePointVendor:'Owned decimal lab',chargePointModel:'Native register'});
  await c.station.call('Authorize',{idTag:'owned-decimal-tag'});
  const time='2026-12-25T00:00:00Z';
  const start=await c.station.call('StartTransaction',{connectorId:1,idTag:'owned-decimal-tag',meterStart:1,timestamp:time});
  await c.station.call('MeterValues',{connectorId:1,transactionId:start.transactionId,meterValue:[{timestamp:time,sampledValue:[{value:'0.0011',unit:'kWh'}]}]});
  console.log(JSON.stringify({phase:'meter-observed',captured}));
  const deadline=Date.now()+5000;
  while(!existsSync(marker)){if(Date.now()>=deadline)throw new Error('Owned continuation deadline.');await new Promise(resolve=>setTimeout(resolve,20));}
  // Two Wh is an explicit new owned fixture reading, never an inferred reply.
  await c.station.call('StopTransaction',{transactionId:start.transactionId,meterStop:2,timestamp:time,reason:'Local'});
  console.log(JSON.stringify({phase:'stop-observed',captured}));
 }finally{await c.close();}
}
main().catch(()=>{console.error('Owned decimal storage qualification failed.');process.exitCode=1;});
