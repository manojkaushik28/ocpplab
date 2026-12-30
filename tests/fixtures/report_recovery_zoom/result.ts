import {run as source,frames} from '../result_zoom/result';
import {evidenceManifest} from '../../../apps/api/artifact_manifest';

const scope={workspaceId:'pilot',environmentId:'local'};
const run={...source,recordedGate:'Blocked',evaluatedAt:'2026-12-29T10:00:30.000Z',
 suiteRevisionId:'suite-one',expectedFrameCount:6,expectedCheckCount:4,
 wireEvidence:{status:'Incomplete',originalProvenance:false}};
const inspection=evidenceManifest(scope,run,frames,'Inspection');
const manifest=evidenceManifest(scope,run,frames,'Export','fixture-preparation');
export const detail={...run,evidenceFrames:frames,evidenceManifest:inspection,verification:inspection.verification};
export const expired={...run,evidenceState:'Expired',checks:run.checks.map(check=>({...check,expected:null,actual:null,frameSequence:null}))};
export const report={schemaVersion:1,run,manifest,redacted:true,evaluatedAt:run.evaluatedAt,frames,
 redactionPolicy:manifest.redaction,verification:manifest.verification,evidenceComplete:manifest.evidenceComplete,gate:manifest.gate};
const properties={runId:run.id,baseline:manifest.versions.baseline,redactionPolicy:manifest.redaction.revision,
 evaluatedAt:run.evaluatedAt,manifestRevision:manifest.revision,preparationId:manifest.preparationId,...scope,
 evidenceSource:'Virtual station / internal reference / owned loopback',frameCount:frames.length,retainedFrameCount:frames.length,
 recordedCheckCount:run.checks.length,evidenceComplete:manifest.evidenceComplete,gate:manifest.gate,
 engineRevision:manifest.versions.engine,policyRevision:manifest.versions.policy,
 modelRevision:manifest.versions.model,targetRevision:manifest.versions.target,suiteRevision:manifest.versions.suite};
export const junit='<testsuites><testsuite><properties>'+Object.entries(properties).map(([name,value])=>
 '<property name="'+name+'" value="'+(value??'Unavailable')+'"/>').join('')+'</properties></testsuite></testsuites>';
