/** Controlled display fixture. No execution, storage or authorization claims. */
import {assertionManifest} from '../../../packages/contracts/assertions';
import {assertionEvidence,resultProjection} from '../../../apps/api/assertion_results';

const time='2026-12-29T10:00:00.000Z';
const definition={name:'Controlled interrupted cleanup',steps:[
 {kind:'connect'},{kind:'local-start'},{kind:'meter',value:1010},{kind:'assert-energy',value:1020},{kind:'local-stop'}
]};
const manifest=assertionManifest(definition as any);
const snapshot={
 suite:definition,baseline:'Local fixture',engineRevision:'Controlled input',policyRevision:manifest.revision,seed:21,
 suiteExecution:{definition,assertionManifest:manifest,inputs:{},expandedCases:[]}
};
const checks=manifest.checks.slice(0,3).map((check,index)=>({
 checkId:check.id,stepIndex:check.stepIndex,title:check.title,expected:check.expected,
 actual:index===2?1010:check.expected,passed:index!==2,resultStatus:index===2?'Failed':'Passed',
 frameSequence:[2,4,6][index],required:true
}));
const integrity={status:'Incomplete',required_count:4,recorded_count:3,missing_count:1,
 nonpassing_count:1,unexpected_count:0,inconclusive_count:0,unproven_count:0};
export const run={
 id:'fixture-run',createdBy:'fixture',state:'Failed',cleanup:'Uncertain',gate:'Blocked',evidenceState:'Available',
 captureIntegrity:'Incomplete',reason:'ASSERTION_MISMATCH',executionPhase:'Cleanup',terminationState:'Failed',
 terminationReason:'ASSERTION_MISMATCH',terminationRecordedAt:time,cancelRequested:true,
 cleanupStartedAt:time,cleanupDeadline:'2026-12-29T10:00:30.000Z',cleanupFinishedAt:'2026-12-29T10:00:30.000Z',
 cleanupReason:'Cleanup deadline elapsed',recoveryReason:'Interrupted cleanup',snapshot,checks,
 verification:{terminal:true,gate:'Blocked',blockers:['EXECUTION_NOT_PASSED','CLEANUP_NOT_COMPLETE','REQUIRED_COMPARISONS_UNQUALIFIED']},
 ...resultProjection(snapshot,'Failed','ASSERTION_MISMATCH',checks,integrity,'Cleanup'),
 assertionEvidence:assertionEvidence(snapshot,'Failed',integrity)
};
const exchanges=[
 ['BootNotification',{chargePointModel:'Fixture',chargePointVendor:'Fixture'},{status:'Accepted',currentTime:time,interval:60}],
 ['StartTransaction',{connectorId:1,idTag:'[REDACTED]',meterStart:1000,timestamp:time},{transactionId:1,idTagInfo:{status:'Accepted'}}],
 ['MeterValues',{connectorId:1,transactionId:1,meterValue:[{timestamp:time,sampledValue:[{value:'1010',unit:'Wh'}]}]},{}]
];
export const frames=exchanges.flatMap(([action,request,response],index)=>{
 const alias='message-'+(index+1);
 return [[2,alias,action,request],[3,alias,response]].map((wire,offset)=>({
  sequence:index*2+offset+1,epoch:'fixture-epoch',direction:offset?'in':'out',action,wire,
  schemaValid:true,capturedAt:time,authoredStep:index+1
 }));
});
