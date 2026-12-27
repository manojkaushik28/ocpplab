import {validModelCatalogBinding} from './model_catalog_policy';
import {createHash} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError,requireObject} from '../../packages/contracts/local';
import type {Scope} from './store';
export const MODEL_REVISION='local-single-model@2';
const kinds=['AC','DC','Custom'],connectors=['Type2','CCS2','CHAdeMO','Custom'];
const wireText=(value:any,max:number)=>typeof value==='string' && value.trim().length>0 && value.length<=max && /^[\x20-\x7e]+$/.test(value);
function fail(field:string):never{throw new ControlError(400,'VALIDATION_FAILED','Use one local EVSE/connector mapping, compatible simulator connector type, explicit kW bounds and bounded protocol metadata.',{[field]:'Outside the single-station model contract.'});}
function topology(value:any,power:number,type:string):any[]{
 const expected=[{evseId:1,connectors:[{connectorId:1,ocpp16ConnectorId:1,connectorType:type,maxPowerKw:power,powerUnit:'kW'}]}];
 if(value===undefined)return expected;
 if(!Array.isArray(value) || value.length!==1)fail('evses');
 const evse=value[0];if(!evse || typeof evse!=='object' || Object.keys(evse).some(k=>!['evseId','connectors'].includes(k)) || evse.evseId!==1 || !Array.isArray(evse.connectors) || evse.connectors.length!==1)fail('evses');
 const c=evse.connectors[0];if(!c || typeof c!=='object' || Object.keys(c).length!==5 || c.connectorId!==1 || c.ocpp16ConnectorId!==1 || c.connectorType!==type || c.maxPowerKw!==power || c.powerUnit!=='kW')fail('evses');
 return expected;
}
export function modelInput(input:unknown):any{
 const v=requireObject(input);
 if(Object.keys(v).some(k=>!['name','kind','maxPowerKw','connectorType','vendor','wireModel','firmwareVersion','evses'].includes(k)))fail('$');
 if(typeof v.name!=='string' || !v.name.trim() || v.name.length>100)fail('name');
 if(!kinds.includes(String(v.kind)))fail('kind');
 if(typeof v.maxPowerKw!=='number' || !Number.isFinite(v.maxPowerKw) || v.maxPowerKw<=0 || v.maxPowerKw>1000)fail('maxPowerKw');
 if(!connectors.includes(String(v.connectorType)) || v.kind==='AC' && !['Type2','Custom'].includes(String(v.connectorType)) || v.kind==='DC' && !['CCS2','CHAdeMO','Custom'].includes(String(v.connectorType)))fail('connectorType');
 const vendor=v.vendor===undefined?'EV Charging Lab':v.vendor;
 const wireModel=v.wireModel===undefined?(wireText(v.name.trim().slice(0,20),20)?v.name.trim().slice(0,20):'Virtual '+v.kind):v.wireModel;
 if(!wireText(vendor,20))fail('vendor');if(!wireText(wireModel,20))fail('wireModel');
 if(v.firmwareVersion!==undefined && !wireText(v.firmwareVersion,50))fail('firmwareVersion');
 return {name:v.name.trim(),kind:v.kind,configuration:{schemaRevision:MODEL_REVISION,source:'Simulated',connectorCount:1,maxPowerKw:v.maxPowerKw,connectorType:v.connectorType,
  vendor,wireModel,...(v.firmwareVersion===undefined?{}:{firmwareVersion:v.firmwareVersion}),evses:topology(v.evses,v.maxPowerKw,String(v.connectorType)),protocolQualification:'Internal OCPP 1.6J subset only'}};
}
function canonical(value:any,depth=0,budget={nodes:0}):string{
 if(depth>32 || ++budget.nodes>4096)throw new ControlError(403,'MODEL_NOT_APPROVED','Model structure exceeds the safe local policy bound.');
 if(value===null || typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(v=>canonical(v,depth+1,budget)).join(',')+']';
 return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k],depth+1,budget)).join(',')+'}';
}
export function modelResource(row:any):any{
 const result={revisionId:row.revision_id,modelId:row.model_id,revision:row.revision,kind:row.kind,name:row.name,protocol:row.protocol,configuration:row.configuration,
  schemaRevision:row.schema_revision,parentRevisionId:row.parent_revision_id || null,lineageQuality:row.schema_revision===MODEL_REVISION?'Recorded':'Legacy',createdAt:row.created_at,source:'Simulated'};
 let normalized:any,fingerprint='',catalogProvenance:any=null;
 try{
  const c=row.configuration;
  if(!c || typeof c!=='object' || Array.isArray(c) || row.protocol!=='OCPP 1.6J' || c.connectorCount!==1)fail('configuration');
  if(row.schema_revision===MODEL_REVISION){
   if(c.schemaRevision!==MODEL_REVISION || c.source!=='Simulated' || c.protocolQualification!=='Internal OCPP 1.6J subset only' || Object.keys(c).some(k=>!['schemaRevision','source','connectorCount','maxPowerKw','connectorType','vendor','wireModel','firmwareVersion','evses','protocolQualification'].includes(k)))fail('configuration');
   normalized=modelInput({name:row.name,kind:row.kind,maxPowerKw:c.maxPowerKw,connectorType:c.connectorType,vendor:c.vendor,wireModel:c.wireModel,firmwareVersion:c.firmwareVersion,evses:c.evses}).configuration;
   if(canonical(normalized)!==canonical(c))fail('configuration');
  }else if(row.schema_revision==='legacy-single-connector@1'){
   if(Object.keys(c).some(k=>!['connectorCount','maxPowerKw','connectorType','protocolQualification'].includes(k)))fail('configuration');
   normalized=modelInput({name:row.name,kind:row.kind,maxPowerKw:c.maxPowerKw,connectorType:c.connectorType===undefined && row.kind==='AC'?'Type2':c.connectorType}).configuration;
  }else fail('schemaRevision');
  if(row.catalog_provenance!==undefined && row.catalog_provenance!==null){if(!validModelCatalogBinding(row,row.catalog_provenance))fail('catalogProvenance');catalogProvenance=row.catalog_provenance;}
  fingerprint=createHash('sha256').update(canonical([row.workspace_id,row.environment_id,row.revision_id,row.model_id,row.revision,row.name,row.kind,row.protocol,row.schema_revision,row.parent_revision_id,row.configuration,...(catalogProvenance?[catalogProvenance]:[])])).digest('hex');
 }catch(error){if(!(error instanceof ControlError))throw error;return {...result,runtimeCompatible:false,compatibilityReason:'MODEL_NOT_APPROVED',runtimeConfiguration:null,fingerprint:null};}
 return {...result,...(catalogProvenance?{catalogProvenance}:{}),runtimeCompatible:true,compatibilityReason:null,runtimeConfiguration:normalized,normalization:row.schema_revision===MODEL_REVISION?'Stored':'Legacy runtime projection; original configuration preserved',fingerprint};
}
export async function savedModel(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,id:string):Promise<any>{
 const row=(await client.query('SELECT * FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[scope.workspaceId,scope.environmentId,id])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Model revision not found.');
 const resource=modelResource(row);if(!resource.runtimeCompatible)throw new ControlError(403,'MODEL_NOT_APPROVED','The model revision is outside the selected single-station simulator contract. Create a reviewed revision.');
 return resource;
}
export async function checkRunModel(client:Client,w:string,e:string,id:string):Promise<void>{
 const row=(await client.query(`SELECT r.snapshot,s.model_revision_id,m.* FROM evlab.runs r
  JOIN evlab.stations s ON (s.workspace_id,s.environment_id,s.id)=(r.workspace_id,r.environment_id,r.station_id)
  JOIN evlab.models m ON (m.workspace_id,m.environment_id,m.revision_id)=(s.workspace_id,s.environment_id,s.model_revision_id)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3`,[w,e,id])).rows[0];
 const sealed=row?.snapshot?.model;
 if(!sealed)throw new ControlError(403,'MODEL_SNAPSHOT_MISSING','This run has no sealed model policy. Review the revision and submit fresh work.');
 const current=modelResource(row);
 let matches=false;try{matches=canonical(sealed)===canonical(JSON.parse(JSON.stringify(current)));}catch(error){if(!(error instanceof ControlError))throw error;}
 if(!current.runtimeCompatible || sealed.revisionId!==row.model_revision_id || current.fingerprint!==sealed.fingerprint || !matches)
  throw new ControlError(403,'MODEL_CHANGED','The admitted station model reference or definition changed. Review and submit fresh work.');
}
