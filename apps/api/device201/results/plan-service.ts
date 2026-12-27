/** Immutable local plan resources. No public route/catalog registration or actor dispatch. */
import type {Client} from 'pg';import {randomUUID} from 'node:crypto';
import {ControlError} from '../../../../packages/contracts/local';
import {idempotent,audit} from '../../run_store';import type {Scope} from '../../store';
import {canonical,hash} from '../source/policy';import {parsePlan} from './plan';import {loadAssessmentPlan} from '../authority/assessment_source';
import {requireCurrentPlanAccess,requirePlanOperation,compiledPlanCatalog,type PlanCatalog,type PlanOperation} from './plan-access';
const unavailable=():never=>{throw new ControlError(410,'PLAN_DEFINITION_UNAVAILABLE','The original plan definition is unavailable. Create a new revision.');};
function revision(value:unknown):string{if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(value))throw new ControlError(400,'VALIDATION_FAILED','Use an original plan revision ID.');return value;}
async function transaction<T>(client:Client,server:Scope,operation:PlanOperation,catalog:PlanCatalog,body:(current:Scope)=>Promise<T>):Promise<T>{
 requirePlanOperation(operation,catalog);await client.query('BEGIN');let committing=false;
 try{await client.query(operation==='devicePlans201.create'?'SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE':'SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[server.workspaceId]);
  const initial=await requireCurrentPlanAccess(client,server,operation,catalog),result=await body(initial.scope),final=await requireCurrentPlanAccess(client,server,operation,catalog);initial.checkFresh();final.checkFresh();committing=true;await client.query('COMMIT');return result;
 }catch(error){if(!committing)await client.query('ROLLBACK').catch(()=>{});else throw new ControlError(503,'PLAN_COMMIT_UNCONFIRMED','The plan transaction receipt is uncertain. Review the existing revision before retrying.');throw error;}
}
async function getOriginal(client:Client,current:Scope,id:string){
 const metadata=(await client.query('SELECT revision_id FROM evlab.device201_comparison_plan_metadata WHERE(workspace_id,environment_id,revision_id)=($1,$2,$3) FOR SHARE',[current.workspaceId,current.environmentId,id])).rows;
 if(metadata.length!==1)throw new ControlError(404,'NOT_FOUND','Plan revision not found.');
 try{const plan=await loadAssessmentPlan(client,current,id);return {format:'local-device201-plan-resource@1',revisionId:id,fingerprint:plan.fingerprint,definition:plan.definition,definitionState:'Retained',profile:'local-ocpp201-device-controls@1'} as const;}catch(error){if((error as any)?.code==='ORIGINAL_PLAN_SOURCE_MISSING')unavailable();throw error;}
}
export async function createDevicePlan(client:Client,scope:Scope,input:unknown,key:string,requestId:string,catalog:PlanCatalog=compiledPlanCatalog){
 requirePlanOperation('devicePlans201.create',catalog);const definition=parsePlan(input),body=canonical(definition),fingerprint=hash(definition);
 return transaction(client,scope,'devicePlans201.create',catalog,async current=>{
  const bytes=Number((await client.query('SELECT octet_length($1::jsonb::text) AS bytes',[body])).rows[0]?.bytes);if(!Number.isSafeInteger(bytes)||bytes>65536)throw new ControlError(400,'VALIDATION_FAILED','The saved plan exceeds the bounded definition size.');
  const receipt=await idempotent(client,current,'devicePlans201.create',key,body,async()=>{const id=randomUUID(),checks=definition.cases.reduce((n,c)=>n+c.comparisons.length,0);
   await client.query('INSERT INTO evlab.device201_comparison_plan_metadata(workspace_id,environment_id,revision_id,fingerprint,title,description,case_count,comparison_count,created_by,request_fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$4)',[current.workspaceId,current.environmentId,id,fingerprint,definition.title,definition.description,definition.cases.length,checks,current.principal]);
   await client.query('INSERT INTO evlab.device201_comparison_plan_payloads(workspace_id,environment_id,revision_id,payload) VALUES($1,$2,$3,$4::jsonb)',[current.workspaceId,current.environmentId,id,body]);await audit(client,current,'device201.plan.created',id,requestId);return {format:'local-device201-plan-admission@1',revisionId:id,fingerprint};});
  const original=await getOriginal(client,current,revision(receipt.revisionId));if(original.fingerprint!==fingerprint)throw new ControlError(409,'PLAN_REVISION_CONFLICT','The original plan revision differs.');return original;
 });
}
export async function getDevicePlan(client:Client,scope:Scope,id:unknown,catalog:PlanCatalog=compiledPlanCatalog){requirePlanOperation('devicePlans201.get',catalog);const selected=revision(id);return transaction(client,scope,'devicePlans201.get',catalog,current=>getOriginal(client,current,selected));}
export async function listDevicePlans(client:Client,scope:Scope,catalog:PlanCatalog=compiledPlanCatalog){
 return transaction(client,scope,'devicePlans201.list',catalog,async current=>{const args=[current.workspaceId,current.environmentId],count=Number((await client.query('SELECT count(*)::int AS count FROM evlab.device201_comparison_plan_metadata WHERE workspace_id=$1 AND environment_id=$2',args)).rows[0].count),rows=(await client.query(`SELECT m.revision_id,m.fingerprint,m.title,m.description,m.case_count,m.comparison_count,
   to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded,p.revision_id IS NOT NULL AS private_retained
   FROM evlab.device201_comparison_plan_metadata m LEFT JOIN evlab.device201_comparison_plan_payloads p USING(workspace_id,environment_id,revision_id)
   WHERE m.workspace_id=$1 AND m.environment_id=$2 ORDER BY m.recorded_at DESC,m.revision_id DESC LIMIT 200 FOR SHARE OF m`,args)).rows;
  return {format:'local-device201-plan-list@1',matchedCount:count,returnedCount:rows.length,truncated:count>rows.length,items:rows.map(row=>({revisionId:row.revision_id,fingerprint:row.fingerprint,title:row.title,description:row.description,caseCount:row.case_count,comparisonCount:row.comparison_count,recordedAt:row.recorded,definitionState:row.private_retained?'Retained':'Unavailable'}))};});
}
