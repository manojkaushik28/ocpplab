// Actual protocol/capture fixture; refused outside its own disposable database.
import {existsSync} from 'node:fs';
import {withDatabase} from './store';
import {persistCapture} from './evidence_capture';
import {EvidenceRedactor} from './evidence';
import {Schemas} from './ocpp16';
import {openReference} from './reference_csms';
if(process.env.LAB_MODE!=='local' || process.env.LAB_AUTH_MODE!=='development' || process.env.LAB_DB_NAME!=='ev_charging_lab_test' || process.env.LAB_DB_PORT==='55439')throw new Error('Owned history database required.');
const directory=process.env.LAB_TEST_DATA_DIRECTORY || '';
if(!directory.startsWith(process.cwd()+'/.local/qualification/dev007-') || !directory.endsWith('/workspace/.local/postgres') || directory.includes('/../'))throw new Error('Unexpected owned directory.');
const marker=directory.slice(0,-'/workspace/.local/postgres'.length)+'/session-history-continue';
const args=[process.env.LAB_JOB_WORKSPACE || '',process.env.LAB_JOB_ENVIRONMENT || '',process.env.LAB_JOB_ID || '',process.env.LAB_JOB_FENCE || ''];
if(args.some(value=>!value || value.length>128 || !/^[A-Za-z0-9_.-]+$/.test(value)))throw new Error('Invalid owned context.');
async function main(){
 await withDatabase(async client=>{if((await client.query("SELECT current_setting('data_directory') AS directory")).rows[0].directory!==directory)throw new Error('Foreign database.');});
 let captured=0;const redactor=new EvidenceRedactor(JSON.stringify(args.slice(0,3))),connection=await openReference('OWNED-SESSION-HISTORY',new Schemas(),{bootStatus:'Accepted',authorizeStatus:'Accepted'},async entry=>{await withDatabase(client=>persistCapture(client,args,entry,redactor,false));captured++;});
 try{
  await connection.station.call('BootNotification',{chargePointVendor:'Owned history lab',chargePointModel:'Native measurements'});await connection.station.call('Authorize',{idTag:'owned-history-tag'});const time='2026-12-25T00:00:00Z';
  const first=await connection.station.call('StartTransaction',{connectorId:1,idTag:'owned-history-tag',meterStart:1,timestamp:time});
  await connection.station.call('MeterValues',{connectorId:1,transactionId:first.transactionId,meterValue:[{timestamp:time,sampledValue:[{value:'0.0011',unit:'kWh'},{value:'3.7',unit:'kW',measurand:'Power.Active.Import'}]}]});
  console.log(JSON.stringify({phase:'first-active',captured}));const deadline=Date.now()+5000;while(!existsSync(marker)){if(Date.now()>=deadline)throw new Error('Owned continuation deadline.');await new Promise(resolve=>setTimeout(resolve,20));}
  await connection.station.call('StopTransaction',{transactionId:first.transactionId,meterStop:2,timestamp:time,reason:'Local'});
  const second=await connection.station.call('StartTransaction',{connectorId:1,idTag:'owned-history-tag',meterStart:10,timestamp:time});
  await connection.station.call('MeterValues',{connectorId:1,transactionId:second.transactionId,meterValue:[{timestamp:time,sampledValue:[{value:'15',unit:'Wh'},{value:'0',unit:'W',measurand:'Power.Active.Import'}]}]});
  await connection.station.call('StopTransaction',{transactionId:second.transactionId,meterStop:15,timestamp:time,reason:'Local'});console.log(JSON.stringify({phase:'two-completed',captured}));
 }finally{await connection.close();}
}
main().catch(()=>{console.error('Owned session history capture qualification failed.');process.exitCode=1;});
