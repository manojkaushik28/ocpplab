import {legacyRunSql} from './protocol_scope';
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError,requireObject} from '../../packages/contracts/local';
import {CASE_CATALOG_REVISION,ORIGINAL_CASES,CASE_SOURCE,originalCase} from '../../packages/contracts/case_catalog';
import {write,idempotent,audit,getRun,RUN_FIELDS} from './run_store';
import {checkAuthority} from './auth';
import type {Scope} from './store';
import {caseSelection} from './case_policy';
export function caseCatalog():any{return {revision:CASE_CATALOG_REVISION,source:CASE_SOURCE,modules:[...new Set(ORIGINAL_CASES.map(item=>item.moduleId))],items:ORIGINAL_CASES,selectionMeaning:'Explicitly choose one unchanged saved original workflow and its catalog case. Custom suites remain available without a catalog claim.'};}
export async function caseResults(client:Client,scope:Scope,id:string):Promise<any>{
 const item=originalCase(id);if(!item)throw new ControlError(404,'NOT_FOUND','Original case unavailable.');
 const rows=(await client.query(`SELECT ${RUN_FIELDS} FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND ${legacyRunSql('runs')} AND snapshot#>>'{suiteExecution,catalogSelection,catalogRevision}'=$3 AND snapshot#>>'{suiteExecution,catalogSelection,caseId}'=$4 ORDER BY created_at DESC,id DESC LIMIT 21`,[scope.workspaceId,scope.environmentId,CASE_CATALOG_REVISION,id])).rows;
 const items=rows.slice(0,20);return {catalogRevision:CASE_CATALOG_REVISION,caseId:id,latestRun:items[0] || null,historicalRuns:items.slice(1),truncated:rows.length>20,historyLimit:20,meaning:'Latest run is a separate observation. A historical pass does not qualify the latest execution or unexecuted cases.'};
}
function humanReviewer(scope:Scope):void{if(scope.role!=='Administrator' || scope.acr!=='2' || !scope.authority || scope.authority.startsWith('credential:'))throw new ControlError(403,'CASE_REVIEWER_REQUIRED','Use a human Administrator account with MFA for independent case review.');}
export async function recordCaseReview(client:Client,scope:Scope,id:string,raw:unknown,key:string,requestId:string,withdraw=false):Promise<any>{
 humanReviewer(scope);const input=requireObject(raw),fields=withdraw?['checkId','expectedRevision','reason']:['checkId','expectedRevision','decision','reason','evidenceSequences'];
 if(Object.keys(input).some(k=>!fields.includes(k)) || input.checkId!=='capture-continuity' || !Number.isSafeInteger(input.expectedRevision) || Number(input.expectedRevision)<0 || Number(input.expectedRevision)>=128 || typeof input.reason!=='string' || input.reason.trim().length<4 || input.reason.length>1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input.reason))throw new ControlError(400,'VALIDATION_FAILED','Use the current check/review revision and a bounded original reason.');
 const rawSequences=withdraw?[]:input.evidenceSequences;
 if(!withdraw && (!['Confirmed','Inconclusive'].includes(String(input.decision)) || !Array.isArray(rawSequences) || rawSequences.length>32 || new Set(rawSequences).size!==rawSequences.length || rawSequences.some(s=>typeof s!=='string' || !/^[1-9][0-9]{0,18}$/.test(s))))throw new ControlError(400,'VALIDATION_FAILED','Use Confirmed/Inconclusive and at most 32 unique original frame sequence strings.');
 const sequences=rawSequences as string[];
 const normalized={checkId:String(input.checkId),expectedRevision:Number(input.expectedRevision),decision:withdraw?'Withdrawn':String(input.decision),reason:input.reason.trim(),evidenceSequences:sequences};
 return write(client,scope,async current=>{humanReviewer(current);await checkAuthority(current.authority!,current.principal,true,current);
  // Check only immutable protocol namespace before replay. A valid legacy
  // receipt does not requalify today's mutable case/review parent or evidence.
  if(!(await client.query(`SELECT 1 FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND ${legacyRunSql('r')} FOR SHARE OF r`,[current.workspaceId,current.environmentId,id])).rows.length)throw new ControlError(404,'NOT_FOUND','Run not found.');
  return idempotent(client,current,withdraw?'case-review.withdraw':'case-review.record',key,JSON.stringify({runId:id,...normalized}),async()=>{
   const run=await getRun(client,current,id),selection=caseSelection(run.snapshot.suiteExecution?.catalogSelection?{catalogRevision:run.snapshot.suiteExecution.catalogSelection.catalogRevision,caseId:run.snapshot.suiteExecution.catalogSelection.caseId}:undefined,run.snapshot.suite);
   if(!selection || !selection.manualChecks.some((check:any)=>check.id===normalized.checkId))throw new ControlError(409,'CASE_REVIEW_NOT_REQUIRED','This exact selected original case has no matching manual requirement.');
   const previous=(await client.query('SELECT * FROM evlab.case_review_events WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND check_id=$4 ORDER BY revision DESC LIMIT 1',[scope.workspaceId,scope.environmentId,id,normalized.checkId])).rows[0];
   if((previous?.revision || 0)!==normalized.expectedRevision)throw new ControlError(409,'CASE_REVIEW_CONFLICT','Case review changed. Inspect the current decision before submitting.');
   if(withdraw){if(!previous || previous.decision!=='Confirmed')throw new ControlError(409,'CASE_REVIEW_CONFLICT','Only the current confirmation can be withdrawn.');}
   else{
    if(current.principal===run.createdBy)throw new ControlError(403,'INDEPENDENT_REVIEW_REQUIRED','The run creator cannot confirm or review their own independent requirement.');
    if(run.evidenceState!=='Available' || run.state!=='Passed' || run.cleanup!=='Complete' || run.recordedGate!=='Passed' || run.verification.blockers.some((code:string)=>!['CURRENT_GATE_NOT_PASSED','CATALOG_REQUIRED_REVIEW'].includes(code)))throw new ControlError(409,'CASE_EVIDENCE_UNQUALIFIED','Complete retained automated evidence is required before manual review.');
    if(normalized.decision==='Confirmed'){
     if(sequences.length<6)throw new ControlError(400,'CASE_EVIDENCE_REQUIRED','Reference the original request and response for start, meter and stop.');
     const frames=(await client.query('SELECT sequence::text,action,direction,schema_valid FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND sequence::text=ANY($4::text[])',[scope.workspaceId,scope.environmentId,id,sequences])).rows;
     if(frames.length!==sequences.length || frames.some(frame=>!frame.schema_valid) || ['StartTransaction','MeterValues','StopTransaction'].some(action=>['out','in'].some(direction=>!frames.some(frame=>frame.action===action && frame.direction===direction))))throw new ControlError(400,'CASE_EVIDENCE_REQUIRED','Use retained schema-valid original request/reply references for all three charging actions in this run.');
    }
   }
   const result=(await client.query(`INSERT INTO evlab.case_review_events(workspace_id,environment_id,run_id,check_id,revision,id,decision,reviewer_id,reviewer_membership_revision,reason,evidence_sequences)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb) RETURNING id,check_id AS "checkId",revision,decision,created_at AS "createdAt"`,[scope.workspaceId,scope.environmentId,id,normalized.checkId,normalized.expectedRevision+1,randomUUID(),normalized.decision,current.principal,current.membershipRevision,normalized.reason,JSON.stringify(sequences)])).rows[0];
   await audit(client,current,withdraw?'case-review.withdrawn':'case-review.recorded',id,requestId);return {...result,meaning:'Immutable review event; inspect the current run gate separately.'};
  });
 });
}
