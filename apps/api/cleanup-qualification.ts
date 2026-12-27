// Private transport-failure fixture; no product run or passing result is persisted.
import {openReference} from './reference_csms';
import {Schemas,ProtocolFault} from './ocpp16';
if(process.env.LAB_MODE!=='local')throw new Error('Owned local transport fixture required.');
async function main(){
 const schemas=new Schemas();let release:()=>void=()=>{},entered=false;
 const held=new Promise<void>(resolve=>{release=resolve;});
 const connection=await openReference('OWNED-CLEANUP-DRAIN',schemas,{bootStatus:'Accepted',authorizeStatus:'Accepted'},async()=>{entered=true;await held;});
 const pending=connection.station.call('BootNotification',{chargePointVendor:'Owned cleanup',chargePointModel:'Drain fixture'},2000).catch(error=>error instanceof ProtocolFault?error.code:'FIXTURE_FAILURE');
 while(!entered)await new Promise(resolve=>setTimeout(resolve,2));
 const started=Date.now();let code='';
 try{await connection.close(started+80);}catch(error){code=error instanceof ProtocolFault?error.code:'FIXTURE_FAILURE';}
 const elapsed=Date.now()-started;
 release();const request=await pending;
 await new Promise(resolve=>setTimeout(resolve,25));
 if(code!=='CAPTURE_DRAIN_TIMEOUT' && code!=='CLEANUP_TIMEOUT')throw new Error('Held capture was incorrectly complete.');
 if(elapsed>350 || connection.station.available() || connection.state.registered || connection.state.summary().eventOrdinal!==0 || request!=='CONNECTION_CLOSED')throw new Error('Owned capture-drain budget was not enforced.');
 let repeated='';try{await connection.close();}catch(error){repeated=error instanceof ProtocolFault?error.code:'FIXTURE_FAILURE';}
 if(repeated!==code)throw new Error('Closure was retried with a new budget.');
 console.log(JSON.stringify({passed:true,checks:6,elapsedMs:elapsed,code,lateRequestNotSent:true,persistedRunResults:false}));
}
main().catch(()=>{console.error('Owned cleanup transport qualification failed.');process.exitCode=1;});
