import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError,requireObject} from '../../packages/contracts/local';
import {MODEL_CATALOG_REVISION,ORIGINAL_MODEL_TEMPLATES,MODEL_CATALOG_SOURCE} from '../../packages/contracts/model_catalog';
import {originalModel,modelCatalogProvenance} from './model_catalog_policy';
import {modelInput,savedModel,MODEL_REVISION} from './model_policy';
import {write,idempotent,audit} from './run_store';
import {assertCurrentOperation} from './operation_authority';
import type {Scope} from './store';
function filters(params:URLSearchParams):any{
 const allowed=['q','kind','connectorType','publisher','protocol'];for(const name of params.keys())if(!allowed.includes(name) || params.getAll(name).length!==1)throw new ControlError(400,'VALIDATION_FAILED','Use each supported original-catalog filter once.');
 const text=(name:string)=>{const value=params.get(name) || '';if(value.length>120 || /[\u0000-\u001f\u007f]/.test(value))throw new ControlError(400,'VALIDATION_FAILED','Use bounded catalog query text.');return value.trim();};const query=Object.fromEntries(allowed.map(name=>[name,text(name)]));
 if(query.kind && !['AC','DC','Custom'].includes(query.kind) || query.connectorType && !['Type2','CCS2','CHAdeMO','Custom'].includes(query.connectorType) || query.protocol && query.protocol!=='OCPP 1.6J')throw new ControlError(400,'VALIDATION_FAILED','Choose a supported original kind, connector or the approved local OCPP 1.6J protocol.');return query;
}
export async function modelCatalog(client:Client,scope:Scope,url:URL,id?:string):Promise<any>{
 const query=filters(url.searchParams);if(id && url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Catalog detail does not accept filters.');
 await client.query('BEGIN');try{
  await assertCurrentOperation(client,scope,id?'modelcatalog.get':'modelcatalog.list');
  if(id){const item=originalModel(id);if(!item)throw new ControlError(404,'NOT_FOUND','Original model template unavailable.');await client.query('COMMIT');return item;}
  const items=ORIGINAL_MODEL_TEMPLATES.map(row=>originalModel(row.id)).filter(item=>(!query.q || (item.title+' '+item.description+' '+item.definition.name).toLowerCase().includes(query.q.toLowerCase())) && (!query.kind || item.definition.kind===query.kind) && (!query.connectorType || item.definition.connectorType===query.connectorType) && (!query.publisher || item.source.publisher.toLowerCase().includes(query.publisher.toLowerCase())) && (!query.protocol || item.protocol===query.protocol));
  await client.query('COMMIT');return {revision:MODEL_CATALOG_REVISION,source:MODEL_CATALOG_SOURCE,query,items,total:items.length,inventoryMeaning:'Complete finite original catalog for this revision, not an OEM hardware inventory. Additional protocol/role qualification remains separate.'};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
export async function materializeCatalogModel(client:Client,scope:Scope,id:string,raw:unknown,key:string,requestId:string):Promise<any>{
 const body=requireObject(raw);if(Object.keys(body).length!==2 || body.catalogRevision!==MODEL_CATALOG_REVISION || body.itemRevision!==1)throw new ControlError(400,'VALIDATION_FAILED','Select the exact current original catalog and item revision.');const item=originalModel(id);if(!item)throw new ControlError(404,'NOT_FOUND','Original model template unavailable.');
 return write(client,scope,async current=>{await assertCurrentOperation(client,current,'modelcatalog.create');return idempotent(client,current,'modelcatalog.create',key,JSON.stringify({id,catalogRevision:body.catalogRevision,itemRevision:body.itemRevision}),async()=>{
  const input=modelInput(item.definition),modelId=randomUUID(),revisionId=modelId+'@1';
  await client.query(`INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,revision,kind,schema_revision,parent_revision_id,catalog_provenance) VALUES($1,$2,$3,$4,'OCPP 1.6J',$5::jsonb,$6,1,$7,$8,NULL,$9::jsonb)`,[current.workspaceId,current.environmentId,revisionId,input.name,JSON.stringify(input.configuration),modelId,input.kind,MODEL_REVISION,JSON.stringify(modelCatalogProvenance(item))]);await audit(client,current,'model.catalog_revision.created',revisionId,requestId);return savedModel(client,current,revisionId);
 });});
}
