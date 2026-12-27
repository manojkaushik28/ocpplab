import {ControlError} from './local';
import {RESULT_POLICY} from './operation_schemas';

export type Verification={policyRevision:string;terminal:boolean;gate:'Passed'|'Blocked';blockers:string[]};
const states=['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'];
const coverageStates=['Complete','Incomplete','Pending','Skipped','Expired','Legacy'];
const record=(v:any)=>v!==null && typeof v==='object' && !Array.isArray(v);
const count=(v:any)=>Number.isSafeInteger(v) && v>=0;
const frame=(v:any)=>typeof v==='string'?/^[1-9][0-9]{0,18}$/.test(v):Number.isSafeInteger(v) && v>0;

// Evaluate a current authorized observation. Unknown/malformed data cannot green CI.
export function verifyResult(run:any):Verification{
 const unavailable=()=>{throw new ControlError(503,'RESULT_CONTRACT_UNAVAILABLE','The current result does not match the local verification contract.');};
 if(!record(run) || typeof run.id!=='string' || !states.includes(run.state) || !['Pending','Complete','Uncertain'].includes(run.cleanup)
  || !['Pending','Passed','Blocked'].includes(run.gate) || !['Available','Pending','Expired'].includes(run.evidenceState)
  || typeof run.captureIntegrity!=='string' || !Array.isArray(run.checks) || run.checks.length>32
  || !Array.isArray(run.captureGaps) || !record(run.assertionCoverage) || !coverageStates.includes(run.assertionCoverage.status))unavailable();
 const checks=run.checks as any[],coverage=run.assertionCoverage;
 for(const c of checks)if(!record(c) || typeof c.passed!=='boolean' || !['Passed','Failed','Inconclusive','Legacy'].includes(c.resultStatus))unavailable();
 const terminal=!['Queued','Running'].includes(run.state),blockers:string[]=[];
 if(!terminal)blockers.push('RUN_NOT_TERMINAL');
 if(run.state!=='Passed')blockers.push('EXECUTION_NOT_PASSED');
 if(run.cleanup!=='Complete')blockers.push('CLEANUP_NOT_COMPLETE');
 if(run.gate!=='Passed')blockers.push('CURRENT_GATE_NOT_PASSED');
 if(run.evidenceState!=='Available')blockers.push('EVIDENCE_NOT_AVAILABLE');
 if(run.captureIntegrity!=='Complete')blockers.push('CAPTURE_NOT_COMPLETE');
 const observed=checks.length>0 && count(run.expectedFrameCount) && run.expectedFrameCount>0
  && run.expectedCheckCount===checks.length && checks.every(c=>c.passed && frame(c.frameSequence) && ['Passed','Legacy'].includes(c.resultStatus));
 let required=false;
 if(coverage.status==='Legacy'){
  required=count(run.expectedCheckCount) && run.expectedCheckCount>0 && checks.length===run.expectedCheckCount
   && count(run.expectedFrameCount) && run.expectedFrameCount>0;
 }else{
  const plan=run.snapshot?.suiteExecution?.assertionManifest;
  required=coverage.status==='Complete' && coverage.complete===true && coverage.selected===true
   && count(coverage.requiredCount) && coverage.requiredCount>0 && checks.length===coverage.requiredCount
   && coverage.recordedCount===checks.length && ['missingRequired','nonPassing','unexpected','inconclusive','unproven'].every(k=>coverage[k]===0)
   && plan?.revision==='local-assertion-policy@1' && plan.selected===true && Array.isArray(plan.checks) && plan.checks.length===checks.length
   && Array.isArray(run.unrecordedChecks) && run.unrecordedChecks.length===0;
  if(required){
   const ids=new Set<string>();
   for(const p of plan.checks){
    if(!record(p))unavailable();
    const match=checks.filter(c=>c.checkId===p.id && c.stepIndex===p.stepIndex && c.required===true && c.resultStatus==='Passed');
    if(typeof p.id!=='string' || ids.has(p.id) || p.id!=='step-'+p.stepIndex || !Number.isInteger(p.stepIndex) || p.stepIndex<1 || p.stepIndex>32 || p.required!==true || match.length!==1)required=false;
    ids.add(p.id);
   }
  }
 }
 if(!required || !observed)blockers.push('REQUIRED_COMPARISONS_UNQUALIFIED');
 if(run.captureGaps.length)blockers.push('BLOCKING_CAPTURE_GAP');
 const selected=run.snapshot?.suiteExecution?.catalogSelection;
 if(selected || run.snapshot?.catalogSelection){
  const evidence=run.catalogEvidence;
  if(!record(selected) || selected.policyRevision!=='local-catalog-evidence@1' || !record(evidence) || evidence.policyRevision!=='local-catalog-evidence@1' || evidence.status==='Invalid')blockers.push('CATALOG_SELECTION_INVALID');
  else if(['Pending','AutomatedBlocked','Expired','NotSelected'].includes(evidence.status))blockers.push('CATALOG_CASE_UNQUALIFIED');
  else if(evidence.status!=='Qualified' || !Array.isArray(selected.manualChecks) || selected.manualChecks.length>4 || !count(evidence.requiredManualCount) || evidence.requiredManualCount!==selected.manualChecks.length || evidence.confirmedManualCount!==evidence.requiredManualCount || !Array.isArray(evidence.current) || evidence.current.length!==evidence.requiredManualCount || !selected.manualChecks.every((check:any)=>record(check) && check.required===true && check.independent===true && evidence.current.filter((current:any)=>current.checkId===check.id && current.state==='Confirmed' && typeof current.reviewerId==='string' && current.reviewerId!==run.createdBy).length===1))blockers.push('CATALOG_REQUIRED_REVIEW');
 }
 return {policyRevision:RESULT_POLICY,terminal,gate:blockers.length?'Blocked':'Passed',blockers};
}
