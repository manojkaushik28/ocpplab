export const EVIDENCE_MANIFEST_REVISION='local-evidence-manifest@1';
export const EVIDENCE_FRAME_BOUND=4096;
// Browser validation checks the obtained artifact, never infers missing evidence.
export function artifactMatches(value:any,workspaceId:string,environmentId:string,runId:string):boolean{
 const m=value?.manifest;
 return value?.schemaVersion===1 && value.redacted===true && value.run?.id===runId && Array.isArray(value.frames) && Array.isArray(value.run.checks) &&
  !!m && m.revision===EVIDENCE_MANIFEST_REVISION && m.kind==='Export' && typeof m.preparationId==='string' && m.preparationId.length>0 &&
  m.scope?.workspaceId===workspaceId && m.scope?.environmentId===environmentId && m.runId===runId &&
  m.evaluatedAt===value.evaluatedAt && m.gate===value.gate && value.verification?.gate===m.gate && m.verification?.gate===m.gate && ['Passed','Blocked'].includes(m.gate) &&
  typeof m.evidenceComplete==='boolean' && m.evidenceComplete===value.evidenceComplete && typeof m.inventory?.truncated==='boolean' && Number.isSafeInteger(m.inventory?.returnedFrames) && m.inventory.returnedFrames>=0 && m.inventory.returnedFrames<=EVIDENCE_FRAME_BOUND && Number.isSafeInteger(m.inventory?.retainedFrames) && m.inventory.retainedFrames>=m.inventory.returnedFrames && m.inventory.returnedFrames===value.frames.length && !(m.inventory.truncated && m.evidenceComplete) &&
  Number.isSafeInteger(m.inventory.recordedChecks) && m.inventory.recordedChecks>=0 && m.inventory.recordedChecks===value.run.checks.length && m.redaction?.revision===value.redactionPolicy?.revision &&
  (m.gate!=='Passed' || m.evidenceComplete===true && value.verification?.gate==='Passed' && m.inventory.truncated===false);
}
