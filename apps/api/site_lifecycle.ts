import {legacyStationSql} from './protocol_scope';
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError,requireObject} from '../../packages/contracts/local';
import {siteChanges,assignmentInput,validRevision,SITE_POLICY} from '../../packages/contracts/sites';
import {write,idempotent,audit} from './run_store';
import {verifyScope,type Scope} from './store';
import {assertCurrentOperation} from './operation_authority';
const fields=`id,name,latitude,longitude,revision,country_code AS "countryCode",operator_label AS "operatorLabel",archived_at AS "archivedAt",created_at AS "createdAt"`;
const receiptMeaning='Original committed command receipt. Inspect the current site/assignments separately; retry never overwrites later work.';
export async function createSite(client:Client,scope:Scope,raw:unknown,key:string,requestId:string):Promise<any>{
 const body=siteChanges(raw,true),canonical={name:body.name,latitude:body.latitude,longitude:body.longitude,...(body.countryCode!==null?{countryCode:body.countryCode}:{}),...(body.operatorLabel!==null?{operatorLabel:body.operatorLabel}:{})};return write(client,scope,async current=>{await assertCurrentOperation(client,current,'sites.create');return idempotent(client,current,'sites.create',key,JSON.stringify(canonical),async()=>{
  const result=(await client.query(`INSERT INTO evlab.sites(workspace_id,environment_id,id,name,latitude,longitude,country_code,operator_label) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${fields}`,[current.workspaceId,current.environmentId,randomUUID(),body.name,body.latitude,body.longitude,body.countryCode,body.operatorLabel])).rows[0];await audit(client,current,'site.created',result.id,requestId);return result;
 });});
}
export async function changeSite(client:Client,scope:Scope,id:string,raw:unknown,key:string,requestId:string):Promise<any>{
 const body=siteChanges(raw);return write(client,scope,async current=>{await assertCurrentOperation(client,current,'sites.update');return idempotent(client,current,'sites.update',key,JSON.stringify({id,...body}),async()=>{
  const previous=(await client.query('SELECT * FROM evlab.sites WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR UPDATE',[scope.workspaceId,scope.environmentId,id])).rows[0];if(!previous)throw new ControlError(404,'NOT_FOUND','Site unavailable.');
  if(previous.revision!==body.revision)throw new ControlError(409,'STATE_CONFLICT','Site changed. Inspect the current revision before editing.');
  if(body.archived===true && (await client.query('SELECT 1 FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND site_id=$3 AND archived_at IS NULL LIMIT 1',[scope.workspaceId,scope.environmentId,id])).rows.length)throw new ControlError(409,'SITE_HAS_ASSIGNMENTS','Explicitly reassign or unassign active stations before archiving this site.');
  const values={name:body.name??previous.name,latitude:body.latitude===undefined?previous.latitude:body.latitude,longitude:body.longitude===undefined?previous.longitude:body.longitude,countryCode:body.countryCode===undefined?previous.country_code:body.countryCode,operatorLabel:body.operatorLabel===undefined?previous.operator_label:body.operatorLabel,archived:body.archived===undefined?previous.archived_at!==null:body.archived};
  const changed=values.name!==previous.name || values.latitude!==previous.latitude || values.longitude!==previous.longitude || values.countryCode!==previous.country_code || values.operatorLabel!==previous.operator_label || values.archived!==(previous.archived_at!==null);
  let result=previous;if(changed)result=(await client.query(`UPDATE evlab.sites SET name=$4,latitude=$5,longitude=$6,country_code=$7,operator_label=$8,archived_at=CASE WHEN $9::boolean THEN coalesce(archived_at,clock_timestamp()) ELSE NULL END,revision=revision+1 WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND revision=$10 RETURNING *`,[scope.workspaceId,scope.environmentId,id,values.name,values.latitude,values.longitude,values.countryCode,values.operatorLabel,values.archived,body.revision])).rows[0];
  if(!result)throw new ControlError(409,'STATE_CONFLICT','Site changed before publication.');await audit(client,current,'site.updated',id,requestId);return {id,revision:result.revision,archivedAt:result.archived_at,changed,recordedAt:new Date().toISOString(),meaning:receiptMeaning};
 });});
}
export async function assignSite(client:Client,scope:Scope,raw:unknown,key:string,requestId:string):Promise<any>{
 const body=assignmentInput(raw);return write(client,scope,async current=>{await assertCurrentOperation(client,current,'stations.assignsite');
  const selectedIds=body.stations.map((row:any)=>row.id);
  if((await client.query(`SELECT id FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND id=ANY($3::text[]) AND ${legacyStationSql('stations')}`,[scope.workspaceId,scope.environmentId,selectedIds])).rows.length!==selectedIds.length)throw new ControlError(404,'NOT_FOUND','One or more selected stations are unavailable.');
  return idempotent(client,current,'stations.assignsite',key,JSON.stringify(body),async()=>{
  if(body.siteId!==null){const site=(await client.query('SELECT revision,archived_at FROM evlab.sites WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR SHARE',[scope.workspaceId,scope.environmentId,body.siteId])).rows[0];if(!site)throw new ControlError(404,'NOT_FOUND','Target site unavailable.');if(site.archived_at || site.revision!==body.siteRevision)throw new ControlError(409,'STATE_CONFLICT','Target site changed or is archived. Review the selection.');}
  const ids=body.stations.map((row:any)=>row.id),rows=(await client.query(`SELECT id,revision,site_id,archived_at,source FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND id=ANY($3::text[]) AND ${legacyStationSql('stations')} ORDER BY id FOR UPDATE`,[scope.workspaceId,scope.environmentId,ids])).rows;
  if(rows.length!==ids.length)throw new ControlError(404,'NOT_FOUND','One or more selected stations are unavailable.');
  for(const row of rows){const expected=body.stations.find((value:any)=>value.id===row.id);if(row.archived_at || row.source!=='Simulated' || row.revision!==expected.revision)throw new ControlError(409,'STATE_CONFLICT','A selected station changed, is archived or has an unqualified source. Review the complete selection.');}
  const results=[];for(const row of rows){const changed=row.site_id!==body.siteId;let revision=row.revision;if(changed){const updated=(await client.query('UPDATE evlab.stations SET site_id=$4,revision=revision+1 WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND revision=$5 RETURNING revision',[scope.workspaceId,scope.environmentId,row.id,body.siteId,row.revision])).rows[0];if(!updated)throw new ControlError(409,'STATE_CONFLICT','A selected station changed before assignment.');revision=updated.revision;}results.push({id:row.id,revision,siteId:body.siteId,changed});}
  const id=randomUUID();await audit(client,current,'site.station_assignment.recorded',id,requestId);return {id,revision:'local-site-assignment@1',siteId:body.siteId,siteRevision:body.siteRevision,count:results.length,changedCount:results.filter(row=>row.changed).length,stations:results,recordedAt:new Date().toISOString(),meaning:receiptMeaning};
 });});
}
export async function setSiteFavorite(client:Client,scope:Scope,id:string,raw:unknown,key:string,requestId:string):Promise<any>{
 if(!scope.authority || scope.authority.startsWith('credential:'))throw new ControlError(403,'HUMAN_PREFERENCE_REQUIRED','Use your human workspace account for personal favorites.');
 const body=requireObject(raw);if(Object.keys(body).some(k=>!['revision','favorite'].includes(k)) || !validRevision(body.revision,true) || typeof body.favorite!=='boolean')throw new ControlError(400,'VALIDATION_FAILED','Use the current personal preference revision and a desired favorite boolean.');
 await client.query('BEGIN');try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[scope.workspaceId]);const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await assertCurrentOperation(client,current,'sites.favorite');
  const result=await idempotent(client,current,'sites.favorite',key,JSON.stringify({id,revision:body.revision,favorite:body.favorite}),async()=>{
   const site=(await client.query('SELECT archived_at FROM evlab.sites WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR SHARE',[scope.workspaceId,scope.environmentId,id])).rows[0];if(!site)throw new ControlError(404,'NOT_FOUND','Site unavailable.');if(site.archived_at && body.favorite)throw new ControlError(409,'SITE_ARCHIVED','Restore the site before favoriting it.');
   const previous=(await client.query('SELECT favorite,revision FROM evlab.site_favorites WHERE workspace_id=$1 AND environment_id=$2 AND site_id=$3 AND user_id=$4 FOR UPDATE',[scope.workspaceId,scope.environmentId,id,current.principal])).rows[0];if((previous?.revision || 0)!==body.revision)throw new ControlError(409,'STATE_CONFLICT','Personal favorite changed. Inspect its current revision.');
   const changed=(previous?.favorite || false)!==body.favorite;let revision=previous?.revision || 0;
   if(changed){revision+=1;await client.query('INSERT INTO evlab.site_favorites(workspace_id,environment_id,site_id,user_id,favorite,revision) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(workspace_id,environment_id,site_id,user_id) DO UPDATE SET favorite=EXCLUDED.favorite,revision=EXCLUDED.revision,updated_at=clock_timestamp()',[scope.workspaceId,scope.environmentId,id,current.principal,body.favorite,revision]);}
   await audit(client,current,'site.favorite.recorded',id,requestId);return {siteId:id,favorite:body.favorite,revision,changed,recordedAt:new Date().toISOString(),meaning:receiptMeaning};
  });await client.query('COMMIT');return result;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
