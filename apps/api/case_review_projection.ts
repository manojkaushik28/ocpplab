import type {Client} from 'pg';
import type {Scope} from './store';
import {CASE_EVIDENCE_POLICY,checkCaseSelection} from './case_policy';
import {readEvidence} from './evidence_read';
export async function caseEvidence(client:Client,scope:Scope,run:any):Promise<any>{
 let selection:any;try{selection=checkCaseSelection(run.snapshot);}catch{return {policyRevision:CASE_EVIDENCE_POLICY,status:'Invalid',selection:null,requiredManualCount:0,confirmedManualCount:0,current:[],history:[],historyTruncated:false};}
 if(!selection)return null;
 const expired=run.evidenceState==='Expired';
 const rows=(await client.query(`SELECT id,check_id AS "checkId",revision,decision,reviewer_id AS "reviewerId",reviewer_membership_revision AS "reviewerMembershipRevision",created_at AS "createdAt",
  CASE WHEN $4::boolean THEN NULL ELSE reason END AS reason,CASE WHEN $4::boolean THEN NULL ELSE evidence_sequences END AS "evidenceSequences"
  FROM evlab.case_review_events WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY check_id,revision DESC LIMIT 129`,[scope.workspaceId,scope.environmentId,run.id,expired])).rows;
 const history=rows.slice(0,128).map(row=>({...row,reason:row.reason===null?null:readEvidence(row.reason,JSON.stringify([scope.workspaceId,scope.environmentId,run.id]))})),current=selection.manualChecks.map((check:any)=>{const last=history.find((row:any)=>row.checkId===check.id);return {checkId:check.id,title:check.title,required:true,independent:true,revision:last?.revision || 0,state:expired?'Expired':last?.decision || 'NotReviewed',reviewerId:last?.reviewerId || null,reviewedAt:last?.createdAt || null};});
 const confirmed=current.filter((value:any)=>value.state==='Confirmed' && value.reviewerId!==run.createdBy).length;
 const automated=run.state==='Passed' && run.cleanup==='Complete' && run.recordedGate==='Passed' && run.captureIntegrity==='Complete' && run.wireEvidence?.status==='Complete' && run.assertionEvidence?.status==='Complete' && run.checks.length>0 && run.checks.every((check:any)=>check.passed && check.frameSequence);
 const status=expired?'Expired':run.state==='Skipped'?'NotSelected':['Queued','Running'].includes(run.state)?'Pending':!automated?'AutomatedBlocked':current.some((v:any)=>v.state==='Withdrawn')?'Withdrawn':current.some((v:any)=>v.state==='Inconclusive')?'Inconclusive':confirmed===current.length?'Qualified':'NeedsReview';
 return {policyRevision:CASE_EVIDENCE_POLICY,status,selection,requiredManualCount:current.length,confirmedManualCount:confirmed,current,history,historyTruncated:rows.length>128,meaning:'Review is an original human attestation of this run. It never replaces automated checks or historical execution.'};
}
