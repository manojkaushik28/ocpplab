/** Pure projection; source loading and current authority belong to journal201. */
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE} from '../../packages/contracts/ocpp201_runtime';
import type {Journal201Anchor,Journal201Document,Journal201Comparison,Journal201Reference,Journal201Scope} from '../../packages/contracts/ocpp201_journal_projection';
import {evaluateOcpp201Terminal,terminal201InventoryFingerprint,RESULT201_POLICY,type Terminal201Input,type Terminal201Output} from './ocpp201_result_gate';
import {evaluateOcpp201Assertion,fingerprintAssertion201,type Assertion201Dataset,type Assertion201Result} from './ocpp201_assertions';
export class JournalProjection201Fault extends Error{
 constructor(public readonly code:string,public readonly status:number){super('The original OCPP 2.0.1 journal projection is unavailable.');this.name='JournalProjection201Fault';}
}
const object=(value:unknown):value is Record<string,any>=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const closed=(value:unknown,keys:string[]):value is Record<string,any>=>object(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(',');
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const equal=(a:unknown,b:unknown)=>fingerprintAssertion201(a)===fingerprintAssertion201(b);
function fail(code='OCPP201_JOURNAL_SOURCE_UNAVAILABLE',status=503):never{throw new JournalProjection201Fault(code,status);}
function requireScope(value:unknown):asserts value is Journal201Scope{if(!closed(value,['workspaceId','environmentId','runId'])||Object.values(value).some(part=>typeof part!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(part)))fail();}
function anchor(value:unknown):asserts value is Journal201Anchor{
 if(!closed(value,['scope','protocol','baselineId','profile','evidenceState','sourceFingerprint','terminalFingerprint','inventoryFingerprint','recorded'])||value.protocol!==PROTOCOL||value.baselineId!==BASELINE||value.profile!==PROFILE||!['Available','Expired','Unavailable'].includes(value.evidenceState))fail();
 requireScope(value.scope);
 for(const field of ['sourceFingerprint','terminalFingerprint','inventoryFingerprint'])if(value[field]!==null&&!hash(value[field]))fail();
 const r=value.recorded;if(!closed(r,['state','gate','cleanup'])||!['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'].includes(r.state)||!['Pending','Passed','Blocked'].includes(r.gate)||!['Pending','Complete','Uncertain'].includes(r.cleanup))fail();
}
function refs(values:readonly Journal201Reference[]):Journal201Reference[]{return values.map(value=>({kind:value.kind,id:value.id,fingerprint:value.fingerprint})).sort((a,b)=>{const left=a.kind+':'+a.id,right=b.kind+':'+b.id;return left<right?-1:left>right?1:0;});}
function comparable(value:Assertion201Result):unknown{return {...value,refs:refs(value.refs)};}
/** Uses only sources already accepted by terminal whole-inventory validation. */
function dataset(input:Terminal201Input,afterStep:number):Assertion201Dataset{
 const checkpoints=input.checkpoints.filter(value=>value.receipt.stepIndex===afterStep);if(checkpoints.length!==1)fail();const checkpoint=checkpoints[0],receipt=checkpoint.receipt;
 const f=new Set(receipt.frameSequences),c=new Set(receipt.coreIds),a=new Set(receipt.attemptRecordIds);
 return {format:'local-ocpp201-assertion-input@1',scope:{workspaceId:input.scope.workspaceId,environmentId:input.scope.environmentId,runId:input.scope.runId},protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE,suite:input.admitted.suite,suiteFingerprint:input.admitted.suiteFingerprint,validator:input.admitted.validator,checkpoint,source:{state:'Available',complete:true},frames:input.frames.filter(value=>f.has(value.sequence)),cores:input.cores.filter(value=>c.has(value.coreId)),attempts:input.attempts.filter(value=>a.has(value.recordId))};
}
const coreNumber=(id:string):number=>Number(id.slice(6)); // Gate already proves <=6 digits and bounded membership.
const outcomeRank=(outcome:string):number=>outcome==='Prepared'?0:outcome==='Written'?1:2;
/** No source loads, clocks, raw-ID reconstruction, protocol calls or mutation. */
export function projectOcpp201Journal(raw:unknown,trustedAnchor:unknown):Journal201Document<Terminal201Output>{
 try{
  anchor(trustedAnchor);if(!object(raw))fail();
  requireScope(raw.scope);if(!equal(raw.scope,trustedAnchor.scope)||raw.protocol!==PROTOCOL||raw.baselineId!==BASELINE||raw.profile!==PROFILE)fail('NOT_FOUND',404);
  if(trustedAnchor.evidenceState==='Expired'||raw.source?.state==='Expired')fail('EVIDENCE_EXPIRED',410);
  if(['Queued','Running'].includes(trustedAnchor.recorded.state)||['Queued','Running'].includes(raw.recorded?.state))fail('OCPP201_JOURNAL_NOT_TERMINAL',409);
  if(trustedAnchor.evidenceState!=='Available'||!hash(trustedAnchor.sourceFingerprint)||!hash(trustedAnchor.terminalFingerprint)||!hash(trustedAnchor.inventoryFingerprint))fail();
  const result=evaluateOcpp201Terminal(raw);
  if(result.current.reasons.includes('RESULT_SOURCE_LIMIT'))fail('OCPP201_JOURNAL_LIMIT');
  if(result.source.state!=='Available'||result.source.integrity!=='Verified'||!result.provenance.wholeInventoryVerified)fail();
  const input=raw as unknown as Terminal201Input;
  // A trusted loader must scope every metadata row, including comparison rows
  // whose payload does not itself contain scope. Do not infer it from an ID.
  for(const row of [...input.frames,...input.cores,...input.attempts,...input.checkpoints,...input.checks,...input.diagnostics,input.seal]){requireScope(row.scope);if(!equal(row.scope,trustedAnchor.scope))fail();}
  if(!equal(input.recorded,trustedAnchor.recorded)||result.provenance.sourceFingerprint!==trustedAnchor.sourceFingerprint||result.provenance.terminalFingerprint!==trustedAnchor.terminalFingerprint||input.seal.fingerprint!==trustedAnchor.terminalFingerprint||input.seal.payload?.inventoryFingerprint!==trustedAnchor.inventoryFingerprint||terminal201InventoryFingerprint(input.seal.sources)!==trustedAnchor.inventoryFingerprint)fail();
  const cores=input.cores.slice().sort((a,b)=>coreNumber(a.coreId)-coreNumber(b.coreId)).map(row=>{const c=row.payload;return {coreId:row.coreId,fingerprint:row.fingerprint,core:{format:c.format,id:c.id,transactionAlias:c.transactionAlias,eventType:c.eventType,seqNo:c.seqNo,timestamp:c.timestamp,triggerReason:c.triggerReason,chargingState:c.chargingState,identityAlias:c.identityAlias,stoppedReason:c.stoppedReason,samples:c.samples.map(s=>({timestamp:s.timestamp,energyWh:s.energyWh,context:s.context}))}};});
  const attempts=input.attempts.slice().sort((a,b)=>coreNumber(a.payload.coreId)-coreNumber(b.payload.coreId)||a.payload.ordinal-b.payload.ordinal||outcomeRank(a.payload.outcome)-outcomeRank(b.payload.outcome)||(a.recordId<b.recordId?-1:a.recordId>b.recordId?1:0)).map(row=>{const a=row.payload;return {recordId:row.recordId,fingerprint:row.fingerprint,attempt:{coreId:a.coreId,attemptAlias:a.attemptAlias,ordinal:a.ordinal,epoch:a.epoch,offline:a.offline,wallTimestamp:a.wallTimestamp,logicalTimestamp:a.logicalTimestamp,outcome:a.outcome,responsePermission:a.responsePermission,sourceFrameSequence:a.sourceFrameSequence??null}};});
  const comparisons:Journal201Comparison[]=input.admitted.suite.assertions.map(plan=>{
   const stored=input.checks.find(value=>value.checkId===plan.id);if(!stored?.payload||stored.fingerprint!==fingerprintAssertion201(stored.payload))fail();
   const current=evaluateOcpp201Assertion(dataset(input,plan.afterStep),plan.id),original=stored.payload;
   if(!equal(comparable(original),comparable(current))||!equal(refs(stored.sources),refs(original.refs)))fail();
   return {checkId:plan.id,title:original.title,description:original.description,afterStep:plan.afterStep,stepId:input.admitted.suite.steps[plan.afterStep].id,subject:original.subject,required:true,expected:original.expected,fingerprint:stored.fingerprint,recorded:{status:original.status,reason:original.reason,actual:original.actual},current:{status:current.status,reason:current.reason,actual:current.actual},refs:refs(original.refs),diagnostics:{queuedCount:original.diagnostics.queuedCount,disposedCount:original.diagnostics.disposedCount}};
  });
  const value:Journal201Document<Terminal201Output>={format:'local-ocpp201-journal-document@1',protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE,scope:{workspaceId:input.scope.workspaceId,environmentId:input.scope.environmentId,runId:input.scope.runId},evaluatedAt:input.evaluatedAt,proof:{mode:'TerminalWholeInventory',policy:RESULT201_POLICY,sourceIntegrity:'Verified',wholeInventoryVerified:true,sourceFingerprint:trustedAnchor.sourceFingerprint,terminalFingerprint:trustedAnchor.terminalFingerprint,inventoryFingerprint:trustedAnchor.inventoryFingerprint},result,cores,attempts,comparisons,protocolQualification:'InternalFiveActionSubset'};
  if(Buffer.byteLength(JSON.stringify(value),'utf8')>16777216)fail('OCPP201_JOURNAL_LIMIT');return value;
 }catch(error){if(error instanceof JournalProjection201Fault)throw error;fail();}
}
