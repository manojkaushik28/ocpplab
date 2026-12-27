import {legacyRunSql} from './protocol_scope';
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError,requireObject} from '../../packages/contracts/local';
import {write,idempotent,audit} from './run_store';
import {verifyScope,type Scope} from './store';
import {webhookConfiguration,type WebhookDestination} from './webhook_config';
export const SUBSCRIPTION_FIELDS=`id,owner_id AS "ownerId",credential_id AS "credentialId",destination_alias AS "destinationAlias",destination_revision AS "destinationRevision",revision,enabled,activated_at AS "activatedAt",created_at AS "createdAt",last_problem AS "lastProblem"`;
export function humanWebhookAdmin(scope:Scope):void{
 if(scope.role!=='Administrator'||scope.acr!=='2'||!scope.authority||scope.authority.startsWith('credential:'))throw new ControlError(403,'WEBHOOK_ADMIN_REQUIRED','Use your human Administrator account with MFA to manage result delivery.');
}
function destination(scope:Scope,alias:unknown,revision:unknown):WebhookDestination{
 const config=webhookConfiguration();if(!config)throw new ControlError(503,'WEBHOOK_NOT_CONFIGURED','Result delivery is not configured. No destination was selected.');
 const item=config.destinations.find(d=>d.alias===alias&&d.workspaceId===scope.workspaceId&&d.environmentId===scope.environmentId);
 if(!item)throw new ControlError(404,'NOT_FOUND','Approved destination is unavailable in this environment.');
 if(item.revision!==revision)throw new ControlError(409,'WEBHOOK_DESTINATION_CHANGED','Approved destination changed. Refresh and review its current revision.');return item;
}
export async function webhookGrant(client:Client,scope:Scope,id:unknown):Promise<any>{
 if(typeof id!=='string'||id.length>64)throw new ControlError(400,'VALIDATION_FAILED','Select your active read credential.');
 const row=(await client.query(`SELECT generation,scopes,allowed_operations FROM evlab.developer_credentials WHERE id=$1 AND workspace_id=$2 AND environment_id=$3 AND owner_id=$4 AND expires_at>clock_timestamp() AND revoked_at IS NULL FOR SHARE`,[id,scope.workspaceId,scope.environmentId,scope.principal])).rows[0];
 if(!row||!row.scopes.includes('read')||!row.allowed_operations.includes('runs.get'))throw new ControlError(403,'WEBHOOK_GRANT_REQUIRED','Select your current environment read credential that permits runs.get.');return row;
}
export async function webhookList(client:Client,scope:Scope):Promise<unknown>{
 humanWebhookAdmin(scope);await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{
  scope=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);humanWebhookAdmin(scope);
  const config=webhookConfiguration();const destinations=(config?.destinations||[]).filter(d=>d.workspaceId===scope.workspaceId&&d.environmentId===scope.environmentId).map(d=>({alias:d.alias,name:d.name,revision:d.revision,delivery:'approved-local-receiver'}));
  const items=(await client.query(`SELECT ${SUBSCRIPTION_FIELDS} FROM evlab.webhook_subscriptions WHERE workspace_id=$1 AND environment_id=$2 ORDER BY created_at DESC LIMIT 20`,[scope.workspaceId,scope.environmentId])).rows;
  const events=(await client.query(`SELECT e.id,e.subscription_id AS "subscriptionId",e.subscription_revision AS "subscriptionRevision",e.run_id AS "runId",e.state,e.attempts,e.created_at AS "createdAt",e.finished_at AS "finishedAt",e.last_code AS "lastCode",e.next_at AS "nextAt",CASE WHEN e.created_at>clock_timestamp()-INTERVAL '90 days' THEN e.payload->>'observedAt' ELSE NULL END AS "observedAt",CASE WHEN e.created_at>clock_timestamp()-INTERVAL '90 days' THEN e.payload->'result' ELSE NULL END AS result FROM evlab.webhook_events e JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(e.workspace_id,e.environment_id,e.run_id) WHERE e.workspace_id=$1 AND e.environment_id=$2 AND ${legacyRunSql('r')} ORDER BY e.created_at DESC,e.id DESC LIMIT 100`,[scope.workspaceId,scope.environmentId])).rows;
  const attempts=(await client.query(`SELECT a.event_id AS "eventId",a.ordinal,a.state,a.http_status AS "httpStatus",a.code,a.started_at AS "startedAt",a.finished_at AS "finishedAt" FROM evlab.webhook_attempts a JOIN evlab.webhook_events e ON e.id=a.event_id JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(e.workspace_id,e.environment_id,e.run_id) WHERE e.workspace_id=$1 AND e.environment_id=$2 AND ${legacyRunSql('r')} AND a.started_at>clock_timestamp()-INTERVAL '90 days' ORDER BY a.started_at DESC,a.event_id LIMIT 100`,[scope.workspaceId,scope.environmentId])).rows;
  await client.query('COMMIT');return {configured:config!==null,externalDelivery:false,destinations,items,events,attempts,historyLimit:100,signatureRevision:'evlab-result-webhook@1',deliverySemantics:'At least once; receivers must verify the signed timestamp and deduplicate event IDs. Delivery never changes the run verdict.'};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
export async function createWebhook(client:Client,scope:Scope,raw:unknown,key:string,requestId:string):Promise<unknown>{
 humanWebhookAdmin(scope);const value=requireObject(raw);if(Object.keys(value).length!==3||Object.keys(value).some(k=>!['destinationAlias','destinationRevision','credentialId'].includes(k)))throw new ControlError(400,'VALIDATION_FAILED','Use approved destination alias/revision and your read credential ID.');
 return write(client,scope,current=>{humanWebhookAdmin(current);return idempotent(client,current,'webhooks.create',key,JSON.stringify({destinationAlias:value.destinationAlias,destinationRevision:value.destinationRevision,credentialId:value.credentialId}),async()=>{
  humanWebhookAdmin(current);const target=destination(current,value.destinationAlias,value.destinationRevision);const grant=await webhookGrant(client,current,value.credentialId);
  if((await client.query('SELECT 1 FROM evlab.webhook_subscriptions WHERE workspace_id=$1 AND environment_id=$2 AND destination_alias=$3',[scope.workspaceId,scope.environmentId,target.alias])).rows.length)throw new ControlError(409,'STATE_CONFLICT','This approved destination already has a subscription. Review its current revision.');
  if((await client.query('SELECT count(*)::int AS n FROM evlab.webhook_subscriptions WHERE workspace_id=$1 AND environment_id=$2',[scope.workspaceId,scope.environmentId])).rows[0].n>=20)throw new ControlError(409,'WEBHOOK_LIMIT','The local environment supports 20 result subscriptions.');
  const row=(await client.query(`INSERT INTO evlab.webhook_subscriptions(workspace_id,environment_id,id,owner_id,credential_id,credential_generation,destination_alias,destination_revision) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${SUBSCRIPTION_FIELDS}`,[scope.workspaceId,scope.environmentId,randomUUID(),scope.principal,value.credentialId,grant.generation,target.alias,target.revision])).rows[0];
  await audit(client,current,'webhook.subscribed',row.id,requestId);return row;
 });});
}
export async function changeWebhook(client:Client,scope:Scope,id:string,raw:unknown,requestId:string):Promise<unknown>{
 humanWebhookAdmin(scope);const value=requireObject(raw);
 if(Object.keys(value).some(k=>!['revision','enabled','credentialId','destinationRevision'].includes(k))||!Number.isSafeInteger(value.revision)||typeof value.enabled!=='boolean'||value.credentialId!==undefined&&value.destinationRevision===undefined||value.destinationRevision!==undefined&&value.credentialId===undefined)throw new ControlError(400,'VALIDATION_FAILED','Use current revision/enabled, and both credential/destination revision when explicitly replacing a binding.');
 return write(client,scope,async current=>{
  humanWebhookAdmin(current);const old=(await client.query('SELECT * FROM evlab.webhook_subscriptions WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR UPDATE',[scope.workspaceId,scope.environmentId,id])).rows[0];
  if(!old)throw new ControlError(404,'NOT_FOUND','Result subscription unavailable.');if(old.revision!==value.revision)throw new ControlError(409,'STATE_CONFLICT','Subscription changed. Refresh before changing it.');
  const replace=value.credentialId!==undefined;
  if(value.enabled&&old.owner_id!==scope.principal&&!replace)throw new ControlError(403,'WEBHOOK_GRANT_REQUIRED','Explicitly replace the binding with your own current read credential.');
  let target:WebhookDestination|undefined,grant:any;
  if(value.enabled||replace){target=destination(current,old.destination_alias,value.destinationRevision||old.destination_revision);grant=await webhookGrant(client,current,value.credentialId||old.credential_id);if(!replace&&grant.generation!==old.credential_generation)throw new ControlError(409,'WEBHOOK_GRANT_CHANGED','Credential generation changed. Explicitly review a replacement binding.');}
  const row=(await client.query(`UPDATE evlab.webhook_subscriptions SET enabled=$4,revision=revision+1,owner_id=CASE WHEN $5::boolean THEN $6 ELSE owner_id END,credential_id=CASE WHEN $5::boolean THEN $7 ELSE credential_id END,credential_generation=CASE WHEN $5::boolean THEN $8 ELSE credential_generation END,destination_revision=CASE WHEN $5::boolean THEN $9 ELSE destination_revision END,activated_at=CASE WHEN $4::boolean THEN clock_timestamp() ELSE activated_at END,last_problem=NULL WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 RETURNING ${SUBSCRIPTION_FIELDS}`,[scope.workspaceId,scope.environmentId,id,value.enabled,replace,scope.principal,value.credentialId||old.credential_id,grant?.generation||old.credential_generation,target?.revision||old.destination_revision])).rows[0];
  await client.query("UPDATE evlab.webhook_events SET state='Blocked',last_code='SUBSCRIPTION_CHANGED',finished_at=clock_timestamp(),fence=NULL,lease_until=NULL WHERE workspace_id=$1 AND environment_id=$2 AND subscription_id=$3 AND state='Pending'",[scope.workspaceId,scope.environmentId,id]);
  await audit(client,current,value.enabled?'webhook.enabled':'webhook.disabled',id,requestId);return row;
 });
}
export async function webhookEvent(client:Client,scope:Scope,id:string):Promise<unknown>{
 humanWebhookAdmin(scope);await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{
  scope=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);humanWebhookAdmin(scope);
  const event=(await client.query(`SELECT e.id,e.subscription_id AS "subscriptionId",e.subscription_revision AS "subscriptionRevision",e.run_id AS "runId",e.state,e.attempts,e.created_at AS "createdAt",e.finished_at AS "finishedAt",e.last_code AS "lastCode",CASE WHEN e.created_at>clock_timestamp()-INTERVAL '90 days' THEN e.payload ELSE NULL END AS observation FROM evlab.webhook_events e JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(e.workspace_id,e.environment_id,e.run_id) WHERE e.workspace_id=$1 AND e.environment_id=$2 AND e.id=$3 AND ${legacyRunSql('r')}`,[scope.workspaceId,scope.environmentId,id])).rows[0];
  if(!event)throw new ControlError(404,'NOT_FOUND','Delivery event is unavailable in this environment.');
  const attempts=(await client.query(`SELECT a.ordinal,a.state,a.http_status AS "httpStatus",a.code,a.started_at AS "startedAt",a.finished_at AS "finishedAt" FROM evlab.webhook_attempts a JOIN evlab.webhook_events e ON e.id=a.event_id JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(e.workspace_id,e.environment_id,e.run_id) WHERE a.event_id=$3 AND e.workspace_id=$1 AND e.environment_id=$2 AND ${legacyRunSql('r')} AND a.started_at>clock_timestamp()-INTERVAL '90 days' ORDER BY a.ordinal`,[scope.workspaceId,scope.environmentId,id])).rows;
  await client.query('COMMIT');return {event,attempts,externalDelivery:false};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
