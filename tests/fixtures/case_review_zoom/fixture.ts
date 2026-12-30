import {CASE_CATALOG_REVISION,CASE_SOURCE,ORIGINAL_CASES,originalCase} from '../../../packages/contracts/case_catalog';
import {suiteInput,resolveSuite} from '../../../packages/contracts/runs';
import {referenceInput} from '../../../packages/contracts/reference';
import {caseSelection} from '../../../apps/api/case_policy';
import {assertionManifest} from '../../../packages/contracts/assertions';
import {assertionEvidence,resultProjection} from '../../../apps/api/assertion_results';

export const catalog={revision:CASE_CATALOG_REVISION,source:CASE_SOURCE,items:ORIGINAL_CASES,
 modules:ORIGINAL_CASES.map(item=>item.moduleId),selectionMeaning:'Choose one exact original case.'};
const item=originalCase('internal-charge')!;
const normalized=suiteInput(item.definition);
const suite={name:item.title,definition:{...normalized,reference:referenceInput(normalized.reference)},revisionId:'charging@1'};
export const selection=caseSelection({catalogRevision:CASE_CATALOG_REVISION,caseId:item.id},suite);
const time='2026-12-29T10:00:00.000Z';
const resolved=resolveSuite(suite.definition);
const manifest=assertionManifest(resolved.definition);
const snapshot={suite,baseline:'Local fixture',engineRevision:'Controlled input',seed:123,catalogSelection:selection,
 suiteExecution:{revision:'local-suite-execution@3',catalogSelection:selection,definition:resolved.definition,assertionManifest:manifest,inputs:{},expandedCases:[]}};
const checks=manifest.checks.map((check,index)=>({checkId:check.id,stepIndex:check.stepIndex,title:check.title,
 expected:check.expected,actual:check.expected,passed:true,resultStatus:'Passed',frameSequence:[2,4,6,8,10][index],required:true}));
const integrity={status:'Complete',required_count:checks.length,recorded_count:checks.length,missing_count:0,
 nonpassing_count:0,unexpected_count:0,inconclusive_count:0,unproven_count:0};
export const run={
 id:'11111111-1111-4111-8111-111111111111',createdBy:'operator',createdAt:time,stationId:'virtual-1',
 state:'Passed',cleanup:'Complete',recordedGate:'Passed',gate:'Blocked',evidenceState:'Available',
 captureIntegrity:'Complete',executionPhase:'Finished',cancelRequested:false,snapshot,checks,catalogSelection:selection,
 verification:{terminal:true,gate:'Blocked',blockers:['CATALOG_REQUIRED_REVIEW']},
 ...resultProjection(snapshot,'Passed',null,checks,integrity,'Finished'),
 assertionEvidence:assertionEvidence(snapshot,'Passed',integrity)
};
export const frames=['BootNotification','Authorize','StartTransaction','MeterValues','StopTransaction'].flatMap((action,index)=>{
 const alias='message-'+(index+1);
 return [[2,alias,action,{}],[3,alias,{}]].map((wire,offset)=>({
  sequence:index*2+offset+1,epoch:'fixture-epoch',direction:offset?'in':'out',action,wire,
  schemaValid:true,capturedAt:time,authoredStep:index+1
 }));
});
