import {EVIDENCE_MANIFEST_REVISION} from '../../packages/contracts/artifacts';
import {REDACTION_REVISION} from './evidence';
import type {Scope} from './store';
const known=(value:any)=>typeof value==='string' && value.length>0?value:null;
export function evidenceManifest(scope:Pick<Scope,'workspaceId'|'environmentId'>,run:any,frames:any[],kind:'Inspection'|'Export',preparationId:string|null=null,retainedFrames=frames.length,truncated=false):any{
 const terminal=!['Queued','Running'].includes(run.state),complete=terminal && run.evidenceState!=='Expired' && run.cleanup==='Complete' &&
  run.wireEvidence?.status==='Complete' && run.wireEvidence.originalProvenance===true && (run.assertionEvidence?.status==='Legacy' || run.assertionEvidence?.complete===true) &&
  run.checks.length>0 && frames.length>0 && !truncated && retainedFrames===frames.length && run.checks.every((check:any)=>check.frameSequence && frames.some(frame=>String(frame.sequence)===String(check.frameSequence)));
 const verification={...run.verification,gate:complete?run.verification.gate:'Blocked',blockers:complete?run.verification.blockers:Array.from(new Set([...(run.verification?.blockers || []),'REPORT_EVIDENCE_INCOMPLETE']))};
 const s=run.snapshot || {},path='/w/'+encodeURIComponent(scope.workspaceId)+'/e/'+encodeURIComponent(scope.environmentId)+'/runs/'+encodeURIComponent(run.id);
 return {revision:EVIDENCE_MANIFEST_REVISION,kind,preparationId,scope:{workspaceId:scope.workspaceId,environmentId:scope.environmentId},runId:run.id,evaluatedAt:run.evaluatedAt,
  source:{station:'Virtual',target:'InternalReference',transport:'OwnedLoopback',capture:run.wireEvidence?.status==='Complete' && run.wireEvidence.originalProvenance===true?'QualifiedOriginalInventory':'UnavailableOrIncomplete'},
  versions:{baseline:known(s.baseline),engine:known(s.engineRevision),policy:known(s.policyRevision),model:known(s.model?.revisionId || s.station?.model_revision_id),target:known(s.target?.revisionId || s.station?.target_revision_id),suite:known(s.suite?.revision_id || run.suiteRevisionId),transport:known(s.transportRevision)},
  redaction:{revision:REDACTION_REVISION,aliasScope:'run',schemaVerdictSource:'original-wire',opaqueErrorsOmitted:true},
  execution:{state:run.state,recordedGate:run.recordedGate,terminationReason:run.terminationReason || run.reason || null,cleanup:run.cleanup,cleanupReason:run.cleanupReason || null,recoveryReason:run.recoveryReason || null,terminal},
  inventory:{expectedFrames:run.expectedFrameCount ?? null,expectedChecks:run.expectedCheckCount ?? null,retainedFrames,returnedFrames:frames.length,recordedChecks:run.checks.length,unrecordedChecks:run.unrecordedChecks?.length || 0,qualificationIntegrity:run.captureIntegrity,wireIntegrity:run.wireEvidence?.status || 'Unavailable',comparisonEvidence:run.assertionEvidence?.status || 'Unavailable',assertionCoverage:run.assertionCoverage?.status || 'Unavailable',evidenceState:run.evidenceState,truncated},
  evidenceComplete:complete,gate:verification.gate,verification,links:{run:path,frames:path+'#captured-evidence'},
  preparationMeaning:kind==='Export'?'Authorized server preparation; browser save or external receipt is not asserted.':'Authorized private inspection; no export entitlement or public share grant is created.'};
}
