import {ASSERTION_POLICY,assertionManifest} from '../../packages/contracts/assertions';
export function resultProjection(snapshot:any,state:string,reason:string|null,checks:any[],integrity:any,executionPhase?:string):any{
 const manifest=snapshot?.suiteExecution?.assertionManifest;
 const planned=manifest?.revision===ASSERTION_POLICY && Array.isArray(manifest.checks) && manifest.checks.length<=32?manifest.checks:[];
 const legacy=!manifest || manifest.revision!==ASSERTION_POLICY;
 const selected=typeof manifest?.selected==='boolean'?manifest.selected:null;
 const pending=['Queued','Running'].includes(state) && executionPhase!=='Cleanup';
 const missing=planned.filter((p:any)=>!checks.some(c=>c.checkId===p.id && c.stepIndex===p.stepIndex && c.required===true));
 return {
  assertionCoverage:{policyRevision:manifest?.revision || null,status:integrity.status,selected,
   requiredCount:legacy?null:integrity.required_count,recordedCount:integrity.recorded_count,missingRequired:legacy?null:integrity.missing_count,
   nonPassing:legacy?null:integrity.nonpassing_count,unexpected:legacy?null:integrity.unexpected_count,inconclusive:legacy?null:integrity.inconclusive_count,unproven:legacy || integrity.status==='Expired'?null:integrity.unproven_count,
   complete:integrity.status==='Complete'},
  unrecordedChecks:missing.map((p:any)=>({checkId:p.id,stepIndex:p.stepIndex,title:p.title,required:p.required===true,
   resultStatus:selected===false?'Skipped':pending?'Pending':'NotRun',
   reason:selected===false?'NO_CASES_SELECTED':pending?'AWAITING_EXECUTION':reason || 'EXECUTION_ENDED_BEFORE_CHECK',
   source:'Planned projection; no recorded comparison',frameSequence:null}))
 };
}

// Recording completeness is independent of whether the recorded comparison passed.
// The existing qualification aggregate remains unchanged and still requires pass.
export function assertionEvidence(snapshot:any,state:string,integrity:any):any{
 const m=snapshot?.suiteExecution?.assertionManifest,definition=snapshot?.suiteExecution?.definition;
 let valid=false;
 try{
  if(m?.revision===ASSERTION_POLICY && typeof m.selected==='boolean' && Array.isArray(m.checks) && m.checks.length>0 && m.checks.length<=32 && Array.isArray(definition?.steps) && definition.steps.length<=32){
   const expected=assertionManifest(definition,m.selected);
   valid=expected.checks.length===m.checks.length && expected.checks.every((q:any,index:number)=>{
    const p=m.checks[index];return p && Object.keys(p).length===6 && p.id===q.id && p.stepIndex===q.stepIndex && p.title===q.title && p.required===true && p.evidenceStep===q.evidenceStep && JSON.stringify(p.expected)===JSON.stringify(q.expected);
   });
  }
 }catch{/* Malformed historical metadata cannot establish recording completeness. */}
 const status=integrity.status==='Expired'?'Expired':integrity.status==='Legacy'?'Legacy':!valid?'Incomplete':m.selected===false?'Skipped':['Queued','Running'].includes(state)?'Pending':
  integrity.required_count>0 && integrity.recorded_count===integrity.required_count && integrity.missing_count===0 && integrity.unexpected_count===0 && integrity.unproven_count===0 && integrity.inconclusive_count===0?'Complete':'Incomplete';
 return {status,complete:status==='Complete',requiredCount:integrity.status==='Legacy'?null:integrity.required_count,recordedCount:integrity.recorded_count,nonPassing:integrity.status==='Legacy'?null:integrity.nonpassing_count,inconclusive:integrity.status==='Legacy'?null:integrity.inconclusive_count};
}
