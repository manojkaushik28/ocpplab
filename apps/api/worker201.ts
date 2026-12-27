/** Separate five-action executor on the shared queue/reservation/fence model. */
import type {Client} from 'pg';
import {ControlError,type Identity} from '../../packages/contracts/local';
import {suite201Input} from '../../packages/contracts/ocpp201_resources';
import {OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL} from '../../packages/contracts/ocpp201_runtime';
import {withDatabase} from './store';
import {fencedTransaction} from './run_fence';
import {reserveOnline,connected,releaseOnline} from './capacity';
import {ENGINE201_REVISION,ensureDispatch201,ensureFinalization201} from './ocpp201_admission';
import type {Resource201Gate} from './ocpp201_resources';
import {Ocpp201Validation,Ocpp201ValidationFault} from './ocpp201_validation';
import {Ocpp201TransportFault} from './ocpp201_transport';
import {Ocpp201ProfileFault} from './transaction_events201';
import {OwnedOcpp201Execution} from './ocpp201_execution';
import {persistAssertion201} from './ocpp201_assertion_store';
import {beginCleanup} from './run_termination';
import {finishRun201,finishBlockedRun201,type Finish201} from './ocpp201_result_store';
import {performance} from 'node:perf_hooks';
import {beginConnection201,projectConnection201,closeConnection201} from './station_observation201';

export type RunJob201={workspace_id:string;environment_id:string;id:string;station_id:string;created_by:Identity;fence:string;snapshot:any};
function code(error:unknown):string{
 const known=error instanceof ControlError||error instanceof Ocpp201ValidationFault||error instanceof Ocpp201TransportFault||error instanceof Ocpp201ProfileFault;
 return known&&/^[A-Z][A-Z0-9_]{0,95}$/.test(error.code)?error.code:'OCPP201_EXECUTION_DEPENDENCY_FAILED';
}
/** Caller supplies the centrally qualified current-operation guard. */
export async function executeRun201(job:RunJob201,validation:Ocpp201Validation,gate:Resource201Gate):Promise<void>{
 const args:[string,string,string,string]=[job.workspace_id,job.environment_id,job.id,job.fence];
 let bridge:OwnedOcpp201Execution|null=null;
 let state:Finish201['state']='Passed',reason:string|null=null,cleanup:Finish201['cleanup']='Complete',cleanupReason:string|null=null;
 let renewing=false,lostLease=false,executing=true,polling=false;
 let poll:Promise<void>|null=null;
 const dispatchGuard=async(client:Client)=>{if(lostLease)throw new ControlError(403,'LEASE_LOST','The run owner is no longer current.');await ensureDispatch201(client,args,job.created_by,gate);};
 const current=()=>withDatabase(client=>fencedTransaction(client,args,()=>dispatchGuard(client)));
 const lease=setInterval(()=>{
  if(renewing||lostLease)return;renewing=true;
  withDatabase(async client=>{
   const result=await client.query(`UPDATE evlab.runs SET lease_until=least(clock_timestamp()+INTERVAL '30 seconds',started_at+INTERVAL '5 minutes 30 seconds')
    WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4 AND state='Running' AND lease_until>clock_timestamp()
     AND started_at+INTERVAL '5 minutes 30 seconds'>clock_timestamp()`,args);
   if(result.rowCount!==1)lostLease=true;
  }).catch(()=>{lostLease=true;}).finally(()=>{renewing=false;});
 },5000);
 const monitor=setInterval(()=>{
  if(!executing||polling)return;polling=true;
  poll=current().catch(async error=>{if(!executing)return;reason=reason??code(error);if(bridge)await bridge.interrupt();}).finally(()=>{polling=false;});
 },100);
 try{
  if(job.snapshot?.protocol!==OCPP201_INTERNAL_PROTOCOL||job.snapshot.baseline!==OCPP201_INTERNAL_BASELINE||job.snapshot.profile!==OCPP201_INTERNAL_PROFILE||job.snapshot.engineRevision!==ENGINE201_REVISION)throw new ControlError(403,'OCPP201_EXECUTOR_CONTEXT','The admitted run has no selected independent executor context.');
  const suite=suite201Input(job.snapshot.suite?.definition);
  await current();await withDatabase(client=>reserveOnline(client,args[0],args[1],args[2],args[3]));await current();
  bridge=await OwnedOcpp201Execution.open({args,validation,guard:dispatchGuard});
  for(let index=0;index<suite.steps.length;index++){
   await current();if(index===0)await beginConnection201(args,job.station_id,dispatchGuard);
   await bridge.step(index);
   if(index===0)await withDatabase(client=>connected(client,args));
   await projectConnection201(args,job.station_id,dispatchGuard);
   for(const assertion of suite.assertions.filter(value=>value.afterStep===index)){
    const result=await persistAssertion201(args,assertion.id,dispatchGuard);
    if(result.status==='Inconclusive'){state='InfrastructureError';reason=reason??'OCPP201_ASSERTION_EVIDENCE_UNAVAILABLE';}
    else if(result.status==='Failed'&&state==='Passed'){state='Failed';reason=reason??'ASSERTION_MISMATCH';}
   }
  }
  await current();
 }catch(error){
  const failure=reason??code(error);reason=reason??failure;
  state=failure==='RUN_CANCELLED'?'Cancelled':['STEP_TIMEOUT','RUN_TIMEOUT','LIFECYCLE_DEADLINE_EXCEEDED','MESSAGE_TIMEOUT'].includes(failure)?'TimedOut':'InfrastructureError';
 }finally{
  executing=false;clearInterval(monitor);if(poll)try{await poll;}catch{}
  let deadline=Date.now();
  try{
   const intent=await beginCleanup(args,state,reason);deadline=intent.deadline;
   if(intent.state){state=intent.state as Finish201['state'];reason=intent.reason;}
  }catch{cleanup='Uncertain';cleanupReason='CLEANUP_PERSISTENCE_UNAVAILABLE';deadline=Date.now()+30000;if(state==='Passed'){state='InfrastructureError';reason=reason??cleanupReason;}}
  let closed=false;
  try{
   // Even without a persisted intent the process must dispose its own sockets.
   // This emergency budget cannot establish a Complete cleanup observation.
   if(bridge)await bridge.close(performance.now()+Math.max(0,Math.min(30000,deadline-Date.now())));
   closed=true;
  }catch(error){cleanup='Uncertain';cleanupReason=cleanupReason??code(error);}
  if(Date.now()>deadline){cleanup='Uncertain';cleanupReason=cleanupReason??'CLEANUP_TIMEOUT';}
  if(closed)try{await withDatabase(client=>releaseOnline(client,args));}catch{cleanup='Uncertain';cleanupReason=cleanupReason??'CLEANUP_PERSISTENCE_UNAVAILABLE';}
  if(bridge)try{await closeConnection201(args,job.station_id,closed&&bridge.snapshot()!==null);}
  catch{if(state==='Passed'){state='InfrastructureError';reason=reason??'CONNECTION_OBSERVATION_UNAVAILABLE';}}
  if(state==='Passed'&&cleanup!=='Complete'){state='InfrastructureError';reason=reason??cleanupReason??'CLEANUP_UNCERTAIN';}
  try{
   await finishRun201(args,{state,reason,cleanup,cleanupReason,cleanupFinishedAt:new Date().toISOString()},async client=>{
    if(lostLease)throw new ControlError(403,'LEASE_LOST','The run owner is no longer current.');
    await ensureFinalization201(client,args,job.created_by,gate);
   });
  }catch(error){
   try{await finishBlockedRun201(args,{state:state==='Passed'?'InfrastructureError':state,reason:reason??code(error),cleanup,cleanupReason,cleanupFinishedAt:new Date().toISOString()});}
   catch{console.error('Local OCPP 2.0.1 finalization unavailable; ownership recovery will block its gate.');}
  }
  clearInterval(lease);
 }
}
