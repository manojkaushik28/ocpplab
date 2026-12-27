import {legacyModelSql,legacyStationSql} from './protocol_scope';
import type { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { ControlError, requireObject } from '../../packages/contracts/local';
import { write, idempotent, audit } from './run_store';
import type { Scope } from './store';
import {modelInput,modelResource,savedModel,MODEL_REVISION} from './model_policy';
export async function models(client:Client,scope:Scope,id?:string):Promise<any>{
 const rows=(await client.query(`SELECT * FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND ${legacyModelSql('models')} AND ($3::text IS NULL OR revision_id=$3) ORDER BY model_id,revision DESC LIMIT 200`,[scope.workspaceId,scope.environmentId,id || null])).rows;
 if(id && !rows.length)throw new ControlError(404,'NOT_FOUND','Model revision not found.');return id?modelResource(rows[0]):{items:rows.map(modelResource),nextCursor:null};
}
export async function saveModel(client:Client,scope:Scope,input:unknown,key:string,requestId:string,parent?:string):Promise<any>{
 return write(client,scope,async()=>{
  // Namespace is checked before receipt resolution; current/latest compatibility
  // remains inside creation so an original legacy receipt is not re-executed.
  if(parent && !(await client.query(`SELECT 1 FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND ${legacyModelSql('models')}`,[scope.workspaceId,scope.environmentId,parent])).rows.length)throw new ControlError(404,'NOT_FOUND','Model revision not found.');
  // Earlier model create/revise shared one key namespace and stored a flat
  // canonical input. Resolve that original committed response without creating
  // a new revision or silently accepting newly added fields on the same key.
  const previous=(await client.query(`SELECT body,result,created_at<now()-INTERVAL '24 hours' AS expired FROM evlab.idempotency
   WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 AND operation='models.create' AND key=$4`,[scope.workspaceId,scope.environmentId,scope.principal,key])).rows[0];
  if(previous){
   let old:any;try{old=JSON.parse(previous.body);}catch{throw new ControlError(409,'STATE_CONFLICT','The original model request cannot be safely resolved. Review saved revisions.');}
   if(!old.configuration){
    if(previous.expired)throw new ControlError(409,'STATE_CONFLICT','This request key expired. Review saved revisions before creating another.');
    const raw=requireObject(input),legacy=JSON.stringify({parent:parent || null,name:typeof raw.name==='string'?raw.name.trim():raw.name,kind:raw.kind,maxPowerKw:raw.maxPowerKw,connectorType:raw.connectorType});
    if(Object.keys(raw).some(k=>!['name','kind','maxPowerKw','connectorType'].includes(k)) || legacy!==previous.body || !previous.result)
     throw new ControlError(409,'IDEMPOTENCY_CONFLICT','The original model request used different input. Review the saved revision before changing it.');
    return previous.result;
   }
  }
 const body=modelInput(input);
 return idempotent(client,scope,parent?'models.revise':'models.create',key,JSON.stringify({parent:parent || null,...body}),async()=>{
  let modelId=randomUUID(),revision=1;
  if(parent){const previous=await models(client,scope,parent);modelId=previous.modelId;revision=(await client.query('SELECT max(revision)::int+1 AS revision FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND model_id=$3',[scope.workspaceId,scope.environmentId,modelId])).rows[0].revision;}
  const revisionId=modelId+'@'+revision;
  await client.query(`INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,revision,kind,schema_revision,parent_revision_id)
   VALUES ($1,$2,$3,$4,'OCPP 1.6J',$5::jsonb,$6,$7,$8,$9,$10)`,[scope.workspaceId,scope.environmentId,revisionId,body.name,JSON.stringify(body.configuration),modelId,revision,body.kind,MODEL_REVISION,parent || null]);
  await audit(client,scope,'model.revision.created',revisionId,requestId);return savedModel(client,scope,revisionId);
 });
 });
}
export async function sites(client:Client,scope:Scope):Promise<any>{
 return {items:(await client.query(`SELECT s.id,s.name,s.latitude,s.longitude,s.created_at AS "createdAt",
 (SELECT count(*)::int FROM evlab.stations st WHERE (st.workspace_id,st.environment_id,st.site_id)=(s.workspace_id,s.environment_id,s.id) AND st.archived_at IS NULL) AS "stationCount"
 FROM evlab.sites s WHERE workspace_id=$1 AND environment_id=$2 ORDER BY created_at,id LIMIT 200`,[scope.workspaceId,scope.environmentId])).rows,nextCursor:null};
}
export async function saveSite(client:Client,scope:Scope,input:unknown,key:string,requestId:string):Promise<any>{
 const value=requireObject(input);
 if(Object.keys(value).some(k=>!['name','latitude','longitude'].includes(k)) || typeof value.name!=='string' || !value.name.trim() || value.name.length>120 ||
  ((value.latitude===undefined)!==(value.longitude===undefined)) || value.latitude!==undefined &&
  (typeof value.latitude!=='number' || !Number.isFinite(value.latitude) || value.latitude < -90 || value.latitude>90 || typeof value.longitude!=='number' || !Number.isFinite(value.longitude) || value.longitude< -180 || value.longitude>180))throw new ControlError(400,'VALIDATION_FAILED','Use a site name and optional latitude/longitude pair within geographic bounds.');
 const body={name:value.name.trim(),latitude:value.latitude ?? null,longitude:value.longitude ?? null};
 return write(client,scope,()=>idempotent(client,scope,'sites.create',key,JSON.stringify(body),async()=>{
  const result=(await client.query(`INSERT INTO evlab.sites(workspace_id,environment_id,id,name,latitude,longitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,name,latitude,longitude`,[scope.workspaceId,scope.environmentId,randomUUID(),body.name,body.latitude,body.longitude])).rows[0];
  await audit(client,scope,'site.created',result.id,requestId);return result;
 }));
}
export async function updateStation(client:Client,scope:Scope,id:string,input:unknown,requestId:string):Promise<any>{
 const value=requireObject(input);
 if(Object.keys(value).some(k=>!['siteId','tags','archived','revision'].includes(k)) || !Number.isInteger(value.revision) || Number(value.revision)<1 ||
  value.siteId!==undefined && value.siteId!==null && (typeof value.siteId!=='string'||!/^[A-Za-z0-9-]{1,64}$/.test(value.siteId)) ||
  value.tags!==undefined && (!Array.isArray(value.tags)||value.tags.length>12 || value.tags.some(t=>typeof t!=='string'||!/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,31}$/.test(t))) ||
  value.archived!==undefined && typeof value.archived!=='boolean')throw new ControlError(400,'VALIDATION_FAILED','Use a current revision, optional siteId, up to 12 bounded tags and archived boolean.');
 return write(client,scope,async()=>{
  const previous=(await client.query(`SELECT * FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${legacyStationSql('stations')} FOR UPDATE`,[scope.workspaceId,scope.environmentId,id])).rows[0];
  if(!previous)throw new ControlError(404,'NOT_FOUND','Station not found.');
  if(previous.revision!==value.revision)throw new ControlError(409,'STATE_CONFLICT','Station changed. Refresh before updating.');
  if(value.archived===true && (await client.query("SELECT 1 FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND station_id=$3 AND state IN ('Queued','Running')",[scope.workspaceId,scope.environmentId,id])).rows.length)throw new ControlError(409,'STATE_CONFLICT','Cancel or finish admitted runs before archiving this station.');
  const siteId=value.siteId===undefined?previous.site_id:value.siteId;
  if(siteId){const site=(await client.query('SELECT archived_at FROM evlab.sites WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[scope.workspaceId,scope.environmentId,siteId])).rows[0];if(!site)throw new ControlError(404,'NOT_FOUND','Site not found in this environment.');if(site.archived_at && (value.siteId!==undefined || value.archived===false))throw new ControlError(409,'SITE_ARCHIVED','Choose an active site, explicitly unassign, or restore the site before restoring this station.');}
  const tags=value.tags===undefined?previous.tags:[...new Set(value.tags as string[])];
  const archived=value.archived===undefined?previous.archived_at!==null:value.archived;
  const result=(await client.query(`UPDATE evlab.stations SET site_id=$4,tags=$5::jsonb,archived_at=CASE WHEN $6::boolean THEN coalesce(archived_at,now()) ELSE NULL END,revision=revision+1 WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 RETURNING id,revision,site_id AS "siteId",tags,archived_at AS "archivedAt"`,[scope.workspaceId,scope.environmentId,id,siteId,JSON.stringify(tags),archived])).rows[0];
  await audit(client,scope,'station.metadata.updated',id,requestId);return result;
 });
}
