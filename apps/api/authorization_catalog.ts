import {legacyRunSql} from './protocol_scope';
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {authorizationInput} from '../../packages/contracts/authorization_catalog';
import {authorizationResource,savedAuthorization} from './authorization_policy';
import {write,idempotent,audit} from './run_store';
import {verifyScope,type Scope} from './store';
import {assertCurrentOperation} from './operation_authority';
export async function authorizationCatalog(client:Client,scope:Scope,url:URL,id?:string):Promise<any>{
 for(const key of url.searchParams.keys())if(!['store','q'].includes(key) || url.searchParams.getAll(key).length!==1 || id)throw new ControlError(400,'VALIDATION_FAILED','Use each supported catalog filter once; detail has no query fields.');
 const store=url.searchParams.get('store') || 'StationTest',q=(url.searchParams.get('q') || '').trim();
 if(!['StationTest','ProxyTest','RoamingTest'].includes(store) || q.length>100 || /[\u0000-\u001f\u007f]/.test(q))throw new ControlError(400,'VALIDATION_FAILED','Select a supported store and bounded title search.');
 await client.query('BEGIN');try{
  await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const rows=id?(await client.query('SELECT * FROM evlab.authorization_catalogs WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[scope.workspaceId,scope.environmentId,id])).rows:(await client.query(`WITH matches AS MATERIALIZED(SELECT * FROM evlab.authorization_catalogs WHERE workspace_id=$1 AND environment_id=$2 AND $3='StationTest' AND($4='' OR strpos(lower(definition->>'name'),lower($4))>0)) SELECT (SELECT count(*)::int FROM matches) AS total,(SELECT coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) FROM(SELECT * FROM matches ORDER BY created_at DESC,revision_id DESC LIMIT 200)p) AS items`,[scope.workspaceId,scope.environmentId,store,q])).rows;
  await assertCurrentOperation(client,scope,id?'authorizationcatalog.get':'authorizationcatalog.list');
  if(id){if(!rows.length)throw new ControlError(404,'NOT_FOUND','Authorization revision not found.');const result=authorizationResource(rows[0]);await client.query('COMMIT');return result;}
  const items=rows[0].items.map(authorizationResource),available=store==='StationTest';await client.query('COMMIT');
  return {revision:'local-authorization-catalog@1',query:{store,q},source:{store,status:available?'Available':'NotImplemented',meaning:available?'Synthetic internal station-test definitions. No physical local list is installed.':'This test store adapter is not implemented. An unavailable count is not an empty store.'},items,matchedCount:available?rows[0].total:null,returnedCount:items.length,limit:200,truncated:rows[0].total>items.length};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
export async function validateAuthorization(client:Client,scope:Scope,raw:unknown):Promise<any>{
 const definition=authorizationInput(raw);await client.query('BEGIN');try{await assertCurrentOperation(client,scope,'authorizationcatalog.validate');await client.query('COMMIT');return {valid:true,definition,persisted:false,dispatched:false};}catch(error){await client.query('ROLLBACK');throw error;}
}
export async function saveAuthorization(client:Client,scope:Scope,raw:unknown,key:string,requestId:string,parent?:string):Promise<any>{
 const definition=authorizationInput(raw),operation=parent?'authorizationcatalog.revise':'authorizationcatalog.create';
 return write(client,scope,async current=>{await assertCurrentOperation(client,current,operation);return idempotent(client,current,operation,key,JSON.stringify({parent:parent || null,definition}),async()=>{
  let familyId=randomUUID(),revision=1;
  if(parent){const previous=await savedAuthorization(client,current,parent);familyId=previous.familyId;const latest=(await client.query('SELECT revision_id,revision FROM evlab.authorization_catalogs WHERE workspace_id=$1 AND environment_id=$2 AND family_id=$3 ORDER BY revision DESC LIMIT 1',[scope.workspaceId,scope.environmentId,familyId])).rows[0];if(latest.revision_id!==parent)throw new ControlError(409,'REVISION_CONFLICT','A newer authorization revision exists. Keep your draft and explicitly review the latest revision.');revision=latest.revision+1;if(revision>10000)throw new ControlError(409,'REVISION_LIMIT','This catalog family reached its reviewed local revision limit.');}
  const revisionId=familyId+'@'+revision;
  await client.query('INSERT INTO evlab.authorization_catalogs(workspace_id,environment_id,revision_id,family_id,revision,parent_revision_id,definition,created_by) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',[scope.workspaceId,scope.environmentId,revisionId,familyId,revision,parent || null,JSON.stringify(definition),scope.principal]);
  await audit(client,current,'authorization.revision.created',revisionId,requestId);return savedAuthorization(client,current,revisionId);
 });});
}
export async function authorizationState(client:Client,scope:Scope,id:string):Promise<any>{
 await client.query('BEGIN');try{
  await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const row=(await client.query(`SELECT snapshot->'testIdentityFixture' AS fixture,reference_state->'testIdentity' AS observed,state,
   (evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired,
   (SELECT i.status FROM evlab.run_evidence_integrity i WHERE(i.workspace_id,i.environment_id,i.id)=(runs.workspace_id,runs.environment_id,runs.id)) AS integrity,
   (SELECT coalesce(jsonb_agg(jsonb_build_object('stepIndex',o.step_index,'kind',o.kind,'revision',o.revision,'beforeCount',o.before_count,'afterCount',o.after_count,'logicalAt',o.logical_at,'recordedAt',o.recorded_at,'sourceFingerprint',o.source_fingerprint) ORDER BY o.step_index),'[]'::jsonb) FROM evlab.authorization_fixture_operations o WHERE(o.workspace_id,o.environment_id,o.run_id)=(runs.workspace_id,runs.environment_id,runs.id)) AS operations
   FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${legacyRunSql('runs')}`,[scope.workspaceId,scope.environmentId,id])).rows[0];
  await assertCurrentOperation(client,scope,'authorizationstate.get');if(!row)throw new ControlError(404,'NOT_FOUND','Run not found.');if(row.expired)throw new ControlError(410,'EVIDENCE_EXPIRED','Run authorization observations expired.');
  if((await client.query("SELECT 1 FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND(evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days')",[scope.workspaceId,scope.environmentId,id])).rows.length)throw new ControlError(410,'EVIDENCE_EXPIRED','Run authorization observations expired during preparation.');
  await client.query('COMMIT');return {revision:'local-authorization-observation@1',runId:id,fixture:row.fixture || null,observed:row.observed || null,operations:row.operations,integrity:row.integrity || 'Unverified',meaning:'Actual run-owned synthetic authorization/cache observations and fixture-control journal. No device cache-clear command or installed physical local list is claimed.'};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
