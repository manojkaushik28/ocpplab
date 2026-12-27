import {legacyRunSql} from './protocol_scope';
import {request as httpRequest} from 'node:http';
import {randomUUID} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {WEBHOOK_REVISION,webhookSignature} from '../../packages/contracts/webhook_signature';
import {webhookConfiguration,type WebhookDestination} from './webhook_config';
import {withDatabase,verifyScope,type Scope} from './store';
import {getRun} from './run_store';
import {assertServiceOwner} from './auth';
const BACKOFF=[1000,5000,30000,120000];
async function legacyDeliveryRun(client:Client,row:any):Promise<boolean>{
 return (await client.query(`SELECT 1 FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND ${legacyRunSql('r')} FOR SHARE`,[row.workspace_id,row.environment_id,row.run_id])).rows.length===1;
}
async function currentScope(client:Client,row:any):Promise<Scope>{
 const grant=(await client.query(`SELECT c.owner_id,c.generation,c.scopes,c.allowed_operations,m.role FROM evlab.developer_credentials c JOIN evlab.members m ON m.workspace_id=c.workspace_id AND m.identity=c.owner_id WHERE c.id=$1 AND c.workspace_id=$2 AND c.environment_id=$3 AND c.owner_id=$4 AND c.generation=$5 AND c.revoked_at IS NULL AND c.expires_at>clock_timestamp() AND m.active=true FOR SHARE OF c,m`,[row.credential_id,row.workspace_id,row.environment_id,row.owner_id,row.credential_generation])).rows[0];
 if(!grant||grant.role!=='Administrator'||!grant.scopes.includes('read')||!grant.allowed_operations.includes('runs.get'))throw new ControlError(403,'WEBHOOK_AUTHORITY_LOST','Original result-delivery authority is unavailable.');
 return verifyScope(client,row.owner_id,row.workspace_id,row.environment_id,'machine','credential:'+row.credential_id+':'+row.credential_generation);
}
export async function enqueueWebhookEvents():Promise<number>{
 const config=webhookConfiguration();if(!config)return 0;let created=0;
 for(const destination of config.destinations){
  created+=await withDatabase(async client=>{
   await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
   try{
    await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[destination.workspaceId]);
    const subscription=(await client.query('SELECT * FROM evlab.webhook_subscriptions WHERE workspace_id=$1 AND environment_id=$2 AND destination_alias=$3 AND destination_revision=$4 AND enabled=true FOR SHARE',[destination.workspaceId,destination.environmentId,destination.alias,destination.revision])).rows[0];
    if(!subscription){await client.query('COMMIT');return 0;}
    let scope:Scope;
    try{scope=await currentScope(client,subscription);}catch(error){if(error instanceof ControlError&&error.status<500){await client.query('UPDATE evlab.webhook_subscriptions SET last_problem=$4 WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[subscription.workspace_id,subscription.environment_id,subscription.id,error.code]);await client.query('COMMIT');return 0;}throw error;}
    const total=(await client.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE state IN ('Pending','Sending'))::int AS active FROM evlab.webhook_events WHERE workspace_id=$1 AND environment_id=$2",[scope.workspaceId,scope.environmentId])).rows[0];
    const budget=Math.max(0,Math.min(20,20000-total.total,5000-total.active));
    if(!budget){await client.query("UPDATE evlab.webhook_subscriptions SET last_problem='WEBHOOK_QUEUE_LIMIT' WHERE workspace_id=$1 AND environment_id=$2 AND id=$3",[scope.workspaceId,scope.environmentId,subscription.id]);await client.query('COMMIT');return 0;}
    const candidates=(await client.query(`SELECT id FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND ${legacyRunSql('runs')} AND state NOT IN ('Queued','Running') AND cleanup<>'Pending' AND coalesce(cleanup_finished_at,finished_at)>=$3 AND NOT EXISTS(SELECT 1 FROM evlab.webhook_events e WHERE e.workspace_id=runs.workspace_id AND e.environment_id=runs.environment_id AND e.run_id=runs.id AND e.subscription_id=$4 AND e.subscription_revision=$5) ORDER BY coalesce(cleanup_finished_at,finished_at),id LIMIT $6`,[scope.workspaceId,scope.environmentId,subscription.activated_at,subscription.id,subscription.revision,budget])).rows;
    for(const candidate of candidates){
     const run=await getRun(client,scope,candidate.id),id=randomUUID();
     const payload={revision:WEBHOOK_REVISION,eventId:id,type:'run.result.observed',workspaceId:scope.workspaceId,environmentId:scope.environmentId,runId:run.id,observedAt:new Date().toISOString(),result:{state:run.state,cleanup:run.cleanup,gate:run.verification.gate,evidenceState:run.evidenceState,captureIntegrity:run.captureIntegrity,gateBlockers:run.verification.blockers},source:`/v1/workspaces/${scope.workspaceId}/environments/${scope.environmentId}/runs/${run.id}`};
     const body=JSON.stringify(payload);if(Buffer.byteLength(body)>4096)throw new ControlError(503,'WEBHOOK_RESULT_LIMIT','Result notification exceeds its bound.');
     await client.query('INSERT INTO evlab.webhook_events(id,workspace_id,environment_id,subscription_id,subscription_revision,run_id,destination_revision,payload,body) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) ON CONFLICT DO NOTHING',[id,scope.workspaceId,scope.environmentId,subscription.id,subscription.revision,run.id,destination.revision,body,body]);
    }
    await client.query('UPDATE evlab.webhook_subscriptions SET last_problem=NULL WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[scope.workspaceId,scope.environmentId,subscription.id]);
    await client.query('COMMIT');return candidates.length;
   }catch(error){await client.query('ROLLBACK');throw error;}
  });
 }
 return created;
}
export async function claimWebhookEvent():Promise<any>{
 // No configured destinations means no queue claim and no network effect.
 if(!webhookConfiguration())return null;
 return withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   const row=(await client.query(`SELECT * FROM evlab.webhook_events WHERE state IN ('Pending','Sending') AND next_at<=clock_timestamp() AND(lease_until IS NULL OR lease_until<clock_timestamp()) ORDER BY next_at,id FOR UPDATE SKIP LOCKED LIMIT 1`)).rows[0];
   if(!row){await client.query('COMMIT');return null;}
   if(row.state==='Sending')await client.query("UPDATE evlab.webhook_attempts SET state='Uncertain',code='WORKER_LOST',finished_at=clock_timestamp() WHERE event_id=$1 AND ordinal=$2 AND state='Sending'",[row.id,row.attempts]);
   // Existing pending records are not grandfathered into a new protocol scope.
   if(!await legacyDeliveryRun(client,row)){
    await client.query("UPDATE evlab.webhook_events SET state='Blocked',last_code='WEBHOOK_PROTOCOL_UNAVAILABLE',finished_at=clock_timestamp(),fence=NULL,lease_until=NULL WHERE id=$1",[row.id]);
    await client.query('COMMIT');return null;
   }
   if(row.attempts>=5){await client.query("UPDATE evlab.webhook_events SET state='Exhausted',last_code='ATTEMPTS_EXHAUSTED',finished_at=clock_timestamp(),fence=NULL,lease_until=NULL WHERE id=$1",[row.id]);await client.query('COMMIT');return null;}
   const fence=randomUUID(),updated=(await client.query("UPDATE evlab.webhook_events SET state='Sending',attempts=attempts+1,fence=$2,lease_until=clock_timestamp()+INTERVAL '10 seconds' WHERE id=$1 RETURNING *",[row.id,fence])).rows[0];
   await client.query("INSERT INTO evlab.webhook_attempts(event_id,ordinal,fence,state) VALUES($1,$2,$3,'Sending')",[row.id,updated.attempts,fence]);await client.query('COMMIT');return updated;
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
type Delivery={state:'Acknowledged'|'Rejected'|'Retryable'|'Uncertain'|'Blocked';code:string;status:number|null};
function deliver(destination:WebhookDestination,id:string,body:string):Promise<Delivery>{
 return new Promise(resolve=>{
  let settled=false;const timestamp=Math.floor(Date.now()/1000);
  const finish=(value:Delivery)=>{if(settled)return;settled=true;clearTimeout(timer);resolve(value);};
  const request=httpRequest(new URL(destination.url),{method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),'Webhook-Id':id,'Webhook-Timestamp':String(timestamp),'Webhook-Signature':webhookSignature(destination.secret,id,timestamp,body)}},response=>{
   let bytes=0;response.on('data',chunk=>{bytes+=chunk.length;if(bytes>4096){response.destroy();finish({state:'Uncertain',code:'RESPONSE_LIMIT',status:response.statusCode||null});}});
   response.on('aborted',()=>finish({state:'Uncertain',code:'RESPONSE_INTERRUPTED',status:response.statusCode||null}));response.on('error',()=>finish({state:'Uncertain',code:'RESPONSE_INTERRUPTED',status:response.statusCode||null}));
   response.on('end',()=>{const status=response.statusCode||0;finish({state:status>=200&&status<300?'Acknowledged':status>=500||[408,429].includes(status)?'Retryable':'Rejected',code:status>=200&&status<300?'RECEIVER_ACKNOWLEDGED':status>=300&&status<400?'REDIRECT_DENIED':'RECEIVER_REJECTED',status:status||null});});
  });
  const timer=setTimeout(()=>{request.destroy();finish({state:'Uncertain',code:'DELIVERY_TIMEOUT',status:null});},3000);
  request.on('error',()=>finish({state:'Uncertain',code:'TRANSPORT_UNAVAILABLE',status:null}));request.end(body);
 });
}
export async function dispatchWebhookEvent(row:any):Promise<void>{
 // Hold current scope/subscription/grant and event locks across the bounded send.
 // Disable/revoke/archive waits for an already-admitted three-second delivery;
 // no later delivery can borrow that authority.
 await withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[row.workspace_id]);
   const subscription=(await client.query('SELECT * FROM evlab.webhook_subscriptions WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR SHARE',[row.workspace_id,row.environment_id,row.subscription_id])).rows[0];
   let delivery:Delivery|undefined;
   if(!subscription||!subscription.enabled||subscription.revision!==row.subscription_revision)delivery={state:'Blocked',code:'SUBSCRIPTION_CHANGED',status:null};
   if(!delivery){try{await currentScope(client,subscription);}catch(error){if(!(error instanceof ControlError)||error.status>=500)throw error;delivery={state:'Blocked',code:'WEBHOOK_AUTHORITY_LOST',status:null};}}
   const owned=(await client.query('SELECT *,lease_until>clock_timestamp() AS live FROM evlab.webhook_events WHERE id=$1 FOR UPDATE',[row.id])).rows[0];
   if(!owned||owned.fence!==row.fence||owned.state!=='Sending'||!owned.live){await client.query('ROLLBACK');return;}
   if(!delivery && (owned.workspace_id!==row.workspace_id || owned.environment_id!==row.environment_id || owned.subscription_id!==row.subscription_id || owned.run_id!==row.run_id || !await legacyDeliveryRun(client,owned)))delivery={state:'Blocked',code:'WEBHOOK_PROTOCOL_UNAVAILABLE',status:null};
   const target=webhookConfiguration()?.destinations.find(d=>d.workspaceId===row.workspace_id&&d.environmentId===row.environment_id&&d.alias===subscription?.destination_alias&&d.revision===row.destination_revision);
   if(!delivery&&(!target||subscription.destination_revision!==row.destination_revision))delivery={state:'Blocked',code:'DESTINATION_CHANGED',status:null};
   if(!delivery&&(!owned.body||owned.created_at.getTime()<=Date.now()-90*86400000))delivery={state:'Blocked',code:'DELIVERY_PAYLOAD_EXPIRED',status:null};
   if(!delivery){
    try{await assertServiceOwner(subscription.owner_id);await currentScope(client,subscription);}
    catch(error){if(!(error instanceof ControlError)||error.status>=500)throw error;delivery={state:'Blocked',code:'WEBHOOK_AUTHORITY_LOST',status:null};}
   }
   const live=(await client.query("SELECT lease_until>clock_timestamp() AS live FROM evlab.webhook_events WHERE id=$1 AND fence=$2 AND state='Sending'",[row.id,row.fence])).rows[0]?.live;
   if(!live){await client.query('ROLLBACK');return;}
   if(!delivery)delivery=await deliver(target!,owned.id,owned.body);
   await recordDelivery(client,row,delivery);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
async function recordDelivery(client:Client,row:any,delivery:Delivery):Promise<void>{
 const retry=['Retryable','Uncertain'].includes(delivery.state),state=retry?(row.attempts>=5?'Exhausted':'Pending'):delivery.state;
 // Re-evaluate after the network wait. A stale lease cannot publish an ACK.
 const updated=await client.query(`UPDATE evlab.webhook_events SET state=$3,last_code=$4,finished_at=CASE WHEN $3='Pending' THEN NULL ELSE clock_timestamp() END,next_at=clock_timestamp()+$5::int*INTERVAL '1 millisecond',fence=NULL,lease_until=NULL WHERE id=$1 AND fence=$2 AND state='Sending' AND lease_until>clock_timestamp()`,[row.id,row.fence,state,delivery.code,BACKOFF[row.attempts-1]||120000]);
 if(updated.rowCount)await client.query('UPDATE evlab.webhook_attempts SET state=$4,code=$5,http_status=$6,finished_at=clock_timestamp() WHERE event_id=$1 AND ordinal=$2 AND fence=$3',[row.id,row.attempts,row.fence,delivery.state,delivery.code,delivery.status]);
}
export function startWebhookWorker():void{
 let busy=false;const tick=async()=>{if(busy)return;busy=true;try{await enqueueWebhookEvents();const row=await claimWebhookEvent();if(row)await dispatchWebhookEvent(row);}catch{console.error('Result delivery dependency unavailable; original event remains inspectable.');}finally{busy=false;}};
 const timer=setInterval(()=>{void tick();},500);timer.unref();void tick();
}
