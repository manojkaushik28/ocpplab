import {ProtocolFault} from './ocpp16';
import type {Client} from 'pg';

type BootConnection={station:{epoch:string;call:(action:string,payload:Record<string,any>,timeout?:number)=>Promise<any>};close:(deadline?:number)=>Promise<void>};
const retryable=new Set(['CONNECTION_CLOSED','CONNECTION_ERROR','HANDSHAKE_TIMEOUT','HANDSHAKE_REJECTED','SEND_FAILED','STEP_TIMEOUT']);
// Initial attempt plus the two already-approved safe-operation retries. This
// helper only negotiates a fresh connection and boot; it never replays charging.
export async function connectAndBoot<T extends BootConnection>(open:(timeout:number)=>Promise<T>,payload:Record<string,any>,check:()=>Promise<void>,opened:(connection:T)=>Promise<void>,stepMs=30000):Promise<{connection:T;reply:any;attempts:number}>{
 if(!Number.isInteger(stepMs) || stepMs<1 || stepMs>30000)throw new Error('Invalid connection budget.');
 const deadline=Date.now()+stepMs;let first:unknown;
 for(let attempt=0;attempt<3;attempt++){
  await check();const remaining=deadline-Date.now();if(remaining<=0)throw first || new ProtocolFault('STEP_TIMEOUT','Connection step deadline expired.');
  let connection:T|undefined;
  try{
   connection=await open(remaining);await opened(connection);await check();
   const left=deadline-Date.now();if(left<=0)throw new ProtocolFault('STEP_TIMEOUT','Connection step deadline expired.');
   const reply=await connection.station.call('BootNotification',payload,left);
   return {connection,reply,attempts:attempt+1};
  }catch(error){
   if(first===undefined)first=error;
   if(connection)try{await connection.close(deadline);}catch{throw first;}
   if(!(error instanceof ProtocolFault) || !retryable.has(error.code))throw error;
   if(attempt===2)throw first;
   const backoff=200*2**attempt;
   if(deadline-Date.now()<=backoff)throw first;
   const until=Date.now()+backoff;
   while(Date.now()<until){await new Promise(resolve=>setTimeout(resolve,Math.min(50,until-Date.now())));await check();}
  }
 }
 throw first || new ProtocolFault('CONNECTION_CLOSED','Connection is unavailable.');
}

// Caller owns a fenced transaction. Only original validated incoming replies
// establish boot/heartbeat observations; capture time is real wall time.
export async function observeConnectionReply(client:Client,args:string[],stationId:string,entry:{epoch:string;action:string;direction:string;frame:any;schemaValid:boolean;capturedAt:string}):Promise<void>{
 if(entry.direction!=='in' || entry.frame[0]!==3 || !entry.schemaValid)return;
 if(entry.action==='BootNotification'){
  const payload=entry.frame[2],status=payload.status;
  if(!['Accepted','Pending','Rejected'].includes(status) || !Number.isSafeInteger(payload.interval) || payload.interval!==60)throw new ProtocolFault('PropertyConstraintViolation','Internal boot timing is outside the saved reference contract.');
  await client.query(`UPDATE evlab.stations SET connection_run_id=$3,connection_epoch=$4,registration_status=$5,last_boot_at=$6::timestamptz,
   heartbeat_interval_seconds=$7,last_heartbeat_at=NULL,connection_fresh_until=CASE WHEN $5='Accepted' THEN $6::timestamptz+make_interval(secs=>$7::integer*2+30) ELSE NULL END,
   connection_state=CASE WHEN $5='Accepted' THEN 'Ready' WHEN $5='Pending' THEN 'BootPending' ELSE 'BootRejected' END,observed_at=clock_timestamp()
   WHERE workspace_id=$1 AND environment_id=$2 AND id=$8`,[...args.slice(0,3),entry.epoch,status,entry.capturedAt,payload.interval,stationId]);
 }else{
  await client.query(`UPDATE evlab.stations SET last_heartbeat_at=CASE WHEN $7='Heartbeat' THEN $5::timestamptz ELSE last_heartbeat_at END,connection_fresh_until=$5::timestamptz+make_interval(secs=>heartbeat_interval_seconds*2+30),observed_at=clock_timestamp()
   WHERE workspace_id=$1 AND environment_id=$2 AND id=$4 AND connection_run_id=$3 AND connection_epoch=$6 AND registration_status='Accepted' AND connection_state='Ready'`,[...args.slice(0,3),stationId,entry.capturedAt,entry.epoch,entry.action]);
 }
}
