import type {Client} from 'pg';
import {createHash,randomUUID} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {MODEL201_FORMAT,TARGET201_DEFINITION,model201Input,suite201Input} from '../../packages/contracts/ocpp201_resources';
import {OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL} from '../../packages/contracts/ocpp201_runtime';
import {write,idempotent,audit} from './run_store';
import {verifyScope,type Scope} from './store';

/** Mandatory route-owned current-operation/source check, called inside locks. */
export type Resource201Gate=(client:Client,current:Scope,operation:string)=>Promise<void>;
export function canonical201(value:any,depth=0,budget={nodes:0}):string{
 if(depth>32 || ++budget.nodes>4096)throw new ControlError(400,'VALIDATION_FAILED','Definition exceeds the bounded local structure.');
 if(value===null || typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(item=>canonical201(item,depth+1,budget)).join(',')+']';
 return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical201(value[key],depth+1,budget)).join(',')+'}';
}
export const fingerprint201=(value:any)=>createHash('sha256').update(canonical201(value)).digest('hex');
const protocol=OCPP201_INTERNAL_PROTOCOL,baselineId=OCPP201_INTERNAL_BASELINE,profile=OCPP201_INTERNAL_PROFILE;
function createdAt(value:any):string|null{try{const date=new Date(value);return Number.isFinite(date.getTime())?date.toISOString():null;}catch{return null;}}
function identity(row:any,family:string){return {revisionId:row.revision_id,familyId:row[family],revision:row.revision,parentRevisionId:row.parent_revision_id??null,name:row.name,createdAt:createdAt(row.created_at),source:'Simulated' as const,protocol,baselineId,profile};}
export function model201Resource(row:any):any{
 const common={format:'local-ocpp201-model-resource@1',...identity(row,'model_id')};
 try{
  const definition=model201Input(row.configuration);
  if(row.protocol!==protocol || row.schema_revision!==MODEL201_FORMAT || row.name!==definition.name || row.kind!==definition.kind || !Number.isInteger(row.revision) || row.revision<1 || row.revision>10000 || !common.createdAt || canonical201(definition)!==canonical201(row.configuration))throw new Error('Unapproved original definition.');
  const fingerprint=fingerprint201([row.workspace_id,row.environment_id,row.revision_id,row.model_id,row.revision,row.parent_revision_id??null,row.protocol,row.schema_revision,definition]);
  return {...common,definition,fingerprint,runtimeCompatible:true,availability:{state:'Available',reason:null},physicalCapability:'Unverified'};
 }catch{return {...common,definition:null,fingerprint:null,runtimeCompatible:false,availability:{state:'Unavailable',reason:'MODEL_DEFINITION_UNAVAILABLE'},physicalCapability:'Unverified'};}
}
export function suite201Resource(row:any):any{
 const common={format:'local-ocpp201-suite-resource@1',...identity(row,'series_id')};
 try{
  const definition=suite201Input(row.definition);
  if(row.name!==definition.name || !Number.isInteger(row.revision) || row.revision<1 || row.revision>10000 || !common.createdAt || canonical201(definition)!==canonical201(row.definition))throw new Error('Unapproved original definition.');
  return {...common,definition,fingerprint:fingerprint201([row.workspace_id,row.environment_id,row.revision_id,row.series_id,row.revision,row.parent_revision_id??null,definition]),runtimeCompatible:true,availability:{state:'Available',reason:null}};
 }catch{return {...common,definition:null,fingerprint:null,runtimeCompatible:false,availability:{state:'Unavailable',reason:'SUITE_DEFINITION_UNAVAILABLE'}};}
}
export function target201Resource(row:any):any{
 if(!row || row.kind!=='internal' || typeof row.revision_id!=='string' || canonical201(row.definition)!==canonical201(TARGET201_DEFINITION))throw new ControlError(403,'TARGET_NOT_APPROVED','Select the exact independent internal OCPP 2.0.1 target.');
 return {format:'local-ocpp201-target-resource@1',revisionId:row.revision_id,name:row.name,kind:'internal',protocol,baselineId,profile,definition:{...TARGET201_DEFINITION},fingerprint:fingerprint201([row.workspace_id,row.environment_id,row.revision_id,row.name,row.kind,TARGET201_DEFINITION])};
}
/** Transaction-neutral loaders: never start a nested transaction. */
export async function loadModel201(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,id:string):Promise<any>{
 const row=(await client.query('SELECT * FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND protocol=$4',[scope.workspaceId,scope.environmentId,id,protocol])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','OCPP 2.0.1 model revision not found.');const item=model201Resource(row);if(!item.runtimeCompatible)throw new ControlError(403,'MODEL_NOT_APPROVED','The original 2.0.1 model definition is unavailable.');return item;
}
export async function loadSuite201(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,id:string):Promise<any>{
 const row=(await client.query("SELECT * FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND definition->>'format'='local-ocpp201-suite@1'",[scope.workspaceId,scope.environmentId,id])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','OCPP 2.0.1 suite revision not found.');const item=suite201Resource(row);if(!item.runtimeCompatible)throw new ControlError(403,'SUITE_NOT_APPROVED','The original 2.0.1 suite definition is unavailable.');return item;
}
export async function loadTarget201(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,id:string):Promise<any>{
 const row=(await client.query('SELECT * FROM evlab.targets WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[scope.workspaceId,scope.environmentId,id])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Internal OCPP 2.0.1 target revision not found.');return target201Resource(row);
}
async function read201<T>(client:Client,scope:Scope,operation:string,gate:Resource201Gate,action:(current:Scope)=>Promise<T>):Promise<T>{
 await client.query('BEGIN');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await gate(client,current,operation);
  const result=await action(current);await gate(client,current,operation);await client.query('COMMIT');return result;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
export async function models201(client:Client,scope:Scope,gate:Resource201Gate,id?:string):Promise<any>{
 return read201(client,scope,id?'models201.get':'models201.list',gate,async current=>{
  if(id)return loadModel201(client,current,id);
  const args=[current.workspaceId,current.environmentId,protocol];
  const count=Number((await client.query('SELECT count(*) AS count FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND protocol=$3',args)).rows[0].count);
  const rows=(await client.query('SELECT * FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND protocol=$3 ORDER BY created_at DESC,revision_id DESC LIMIT 200',args)).rows;
  return {format:'local-ocpp201-model-list@1',protocol,baselineId,profile,items:rows.map(model201Resource),matchedCount:count,returnedCount:rows.length,truncated:rows.length<count};
 });
}
export async function suites201(client:Client,scope:Scope,gate:Resource201Gate,id?:string):Promise<any>{
 return read201(client,scope,id?'suites201.get':'suites201.list',gate,async current=>{
  if(id)return loadSuite201(client,current,id);
  const args=[current.workspaceId,current.environmentId];
  const count=Number((await client.query("SELECT count(*) AS count FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND definition->>'format'='local-ocpp201-suite@1'",args)).rows[0].count);
  const rows=(await client.query("SELECT * FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND definition->>'format'='local-ocpp201-suite@1' ORDER BY created_at DESC,revision_id DESC LIMIT 200",args)).rows;
  return {format:'local-ocpp201-suite-list@1',protocol,baselineId,profile,items:rows.map(suite201Resource),matchedCount:count,returnedCount:rows.length,truncated:rows.length<count};
 });
}
export async function targets201(client:Client,scope:Scope,gate:Resource201Gate):Promise<any>{
 return read201(client,scope,'targets201.list',gate,async current=>{
  const count=Number((await client.query("SELECT count(*) AS count FROM evlab.targets WHERE workspace_id=$1 AND environment_id=$2 AND definition->>'protocol'='ocpp2.0.1'",[current.workspaceId,current.environmentId])).rows[0].count);
  const rows=(await client.query("SELECT * FROM evlab.targets WHERE workspace_id=$1 AND environment_id=$2 AND definition->>'protocol'='ocpp2.0.1' ORDER BY revision_id LIMIT 200",[current.workspaceId,current.environmentId])).rows;
  return {format:'local-ocpp201-target-list@1',protocol,baselineId,profile,items:rows.map(target201Resource),matchedCount:count,returnedCount:rows.length,truncated:rows.length<count};
 });
}
export async function saveModel201(client:Client,scope:Scope,input:unknown,key:string,requestId:string,gate:Resource201Gate,parent?:string):Promise<any>{
 const definition=model201Input(input),operation=parent?'models201.revise':'models201.create';
 return write(client,scope,async current=>{
  await gate(client,current,operation);
  const result=await idempotent(client,current,operation,key,canonical201({parent:parent??null,definition}),async()=>{
   let family=randomUUID(),revision=1;
   if(parent){const previous=await loadModel201(client,current,parent);family=previous.familyId;const latest=(await client.query('SELECT revision_id,revision FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND model_id=$3 ORDER BY revision DESC LIMIT 1',[current.workspaceId,current.environmentId,family])).rows[0];if(latest?.revision_id!==parent)throw new ControlError(409,'REVISION_CONFLICT','Review the current 2.0.1 model parent; keep the existing draft.');revision=Number(latest.revision)+1;}
   if(revision>10000)throw new ControlError(409,'REVISION_LIMIT','The original model family reached its revision limit.');
   const id=family+'@'+revision;
   await client.query('INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,revision,kind,schema_revision,parent_revision_id) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11)',[current.workspaceId,current.environmentId,id,definition.name,protocol,JSON.stringify(definition),family,revision,definition.kind,MODEL201_FORMAT,parent??null]);
   await gate(client,current,operation);await audit(client,current,'model201.revision.created',id,requestId);return loadModel201(client,current,id);
  });await gate(client,current,operation);return result;
 });
}
export async function saveSuite201(client:Client,scope:Scope,input:unknown,key:string,requestId:string,gate:Resource201Gate,parent?:string):Promise<any>{
 const definition=suite201Input(input),operation=parent?'suites201.revise':'suites201.create';
 return write(client,scope,async current=>{
  await gate(client,current,operation);
  const result=await idempotent(client,current,operation,key,canonical201({parent:parent??null,definition}),async()=>{
   let family=randomUUID(),revision=1;
   if(parent){const previous=await loadSuite201(client,current,parent);family=previous.familyId;const latest=(await client.query('SELECT revision_id,revision FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND series_id=$3 ORDER BY revision DESC LIMIT 1',[current.workspaceId,current.environmentId,family])).rows[0];if(latest?.revision_id!==parent)throw new ControlError(409,'REVISION_CONFLICT','Review the current 2.0.1 suite parent; keep the existing draft.');revision=Number(latest.revision)+1;}
   if(revision>10000)throw new ControlError(409,'REVISION_LIMIT','The original suite family reached its revision limit.');
   const id=family+'@'+revision;
   await client.query('INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id,revision,parent_revision_id) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9)',[current.workspaceId,current.environmentId,id,definition.name,JSON.stringify(definition),current.principal,family,revision,parent??null]);
   await gate(client,current,operation);await audit(client,current,'suite201.revision.created',id,requestId);return loadSuite201(client,current,id);
  });await gate(client,current,operation);return result;
 });
}
