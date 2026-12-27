/** Same-client original assessed admission proofs. No grants, plan cache or source-seal extension. */
import type {Client} from 'pg';
import type {Device201AssessedSessionInput,Device201AssessmentBinding} from '../../../../packages/contracts/ocpp201_device';
import {parsePlan} from '../results/plan';
import {hash,canonical,digest,iso,closed} from '../source/policy';
import {freeze} from '../types';
import {AuthorityFault} from './authority';
import type {Ticket} from './ports';
const fail=(code:string):never=>{throw new AuthorityFault(code);};
export type AssessmentPlan=Readonly<{id:string;fingerprint:string;recordedAt:string;definition:ReturnType<typeof parsePlan>}>;
export type AssessmentOriginals=Readonly<{snapshot:unknown;binding:Record<string,any>;plan:AssessmentPlan;runCreatedAt:string}>;
export function assessmentSibling(input:unknown):Device201AssessmentBinding{
 try{closed(input,['format','planRevisionId','planFingerprint','requestFingerprint']);
  if(input.format!=='local-device201-assessment-binding@1'||typeof input.planRevisionId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(input.planRevisionId)||!digest(input.planFingerprint)||!digest(input.requestFingerprint))fail('ORIGINAL_ASSESSMENT_BINDING_INVALID');
  return freeze(JSON.parse(canonical(input))) as Device201AssessmentBinding;
 }catch(error){if(error instanceof AuthorityFault)throw error;return fail('ORIGINAL_ASSESSMENT_BINDING_INVALID');}
}
export async function loadAssessmentPlan(client:Client,scope:Readonly<{workspaceId:string;environmentId:string}>,id:string):Promise<AssessmentPlan>{
 if(typeof id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(id))fail('ORIGINAL_PLAN_REVISION_INVALID');
 const rows=(await client.query(`SELECT m.workspace_id,m.environment_id,m.revision_id,m.fingerprint,m.title,m.description,m.created_by,m.case_count,m.comparison_count,m.request_fingerprint,p.payload,
  to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded
  FROM evlab.device201_comparison_plan_metadata m JOIN evlab.device201_comparison_plan_payloads p USING(workspace_id,environment_id,revision_id)
  WHERE(m.workspace_id,m.environment_id,m.revision_id)=($1,$2,$3) FOR SHARE OF m,p`,[scope.workspaceId,scope.environmentId,id])).rows;
 if(rows.length!==1||!rows[0]?.payload)fail('ORIGINAL_PLAN_SOURCE_MISSING');const row=rows[0];
 try{const plan=parsePlan(row.payload),fingerprint=hash(plan);
  if(canonical(plan)!==canonical(row.payload)||row.workspace_id!==scope.workspaceId||row.environment_id!==scope.environmentId||row.revision_id!==id||row.fingerprint!==fingerprint||row.request_fingerprint!==fingerprint||row.title!==plan.title||row.description!==plan.description||typeof row.created_by!=='string'||!row.created_by||row.case_count!==plan.cases.length||row.comparison_count!==plan.cases.reduce((n,c)=>n+c.comparisons.length,0)||!iso(row.recorded))fail('ORIGINAL_PLAN_SOURCE_MISMATCH');
  return freeze({id,fingerprint,recordedAt:row.recorded,definition:plan});
 }catch(error){if(error instanceof AuthorityFault)throw error;return fail('ORIGINAL_PLAN_SOURCE_INVALID');}
}
export function requireAssessmentOriginals(ticket:Ticket,request:Device201AssessedSessionInput,originals:AssessmentOriginals):Device201AssessmentBinding{
 if(!originals)fail('ORIGINAL_ASSESSMENT_SOURCE_MISSING');const sibling=assessmentSibling(originals.snapshot),b=originals.binding,p=originals.plan,requestFingerprint=hash(request),c=ticket.context;
 if(!b||!p||sibling.planRevisionId!==request.comparisonPlanRevisionId||sibling.planFingerprint!==p.fingerprint||sibling.requestFingerprint!==requestFingerprint||p.id!==request.comparisonPlanRevisionId||b.workspace_id!==c.workspaceId||b.environment_id!==c.environmentId||b.run_id!==c.runId||b.plan_revision_id!==p.id||b.plan_fingerprint!==p.fingerprint||b.source_fingerprint!==ticket.sourceFingerprint||b.assessed_request_fingerprint!==requestFingerprint||b.policy!=='local-device201-assessment@1'||!iso(originals.runCreatedAt)||!iso(p.recordedAt)||Date.parse(p.recordedAt)>Date.parse(originals.runCreatedAt))fail('ORIGINAL_ASSESSMENT_SOURCE_MISMATCH');
 // Re-evaluate the original private definition rather than accepting a caller-supplied plan fingerprint.
 const plan=parsePlan(p.definition);if(hash(plan)!==p.fingerprint)fail('ORIGINAL_PLAN_SOURCE_MISMATCH');return sibling;
}
export async function loadAssessmentOriginals(client:Client,ticket:Ticket,request:Device201AssessedSessionInput,snapshot:unknown,runCreatedAt:string):Promise<AssessmentOriginals>{
 const c=ticket.context,rows=(await client.query(`SELECT * FROM evlab.device201_run_plan_bindings WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) FOR SHARE`,[c.workspaceId,c.environmentId,c.runId])).rows;
 if(rows.length!==1)fail('ORIGINAL_ASSESSMENT_SOURCE_MISSING');const plan=await loadAssessmentPlan(client,c,request.comparisonPlanRevisionId),originals={snapshot,binding:rows[0],plan,runCreatedAt};requireAssessmentOriginals(ticket,request,originals);return originals;
}
