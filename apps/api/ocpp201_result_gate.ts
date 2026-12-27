/** Pure terminal proof. No DB, transport or private validator imports. */
import {suite201Input,type Suite201Input} from '../../packages/contracts/ocpp201_resources';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE} from '../../packages/contracts/ocpp201_runtime';
import {evaluateOcpp201Assertion,inspectOcpp201Evidence,fingerprintAssertion201,type Assertion201Scope,type Assertion201Validator,type Assertion201Frame,type Assertion201Core,type Assertion201Attempt,type Assertion201Checkpoint,type Assertion201Result,type Assertion201EvidenceRef,type Assertion201Dataset} from './ocpp201_assertions';

export const RESULT201_POLICY='local-ocpp201-result-gate@1';
export type Terminal201Recorded={state:'Queued'|'Running'|'Passed'|'Failed'|'TimedOut'|'Cancelled'|'InfrastructureError'|'Skipped';gate:'Pending'|'Passed'|'Blocked';cleanup:'Pending'|'Complete'|'Uncertain'};
export type Terminal201InventoryRef={kind:'Frame'|'EventCore'|'EventAttempt'|'Checkpoint'|'Check'|'Diagnostic';id:string;fingerprint:string};
export type Terminal201Diagnostic={scope:Assertion201Scope;id:string;epoch:string;code:string;severity:'Info'|'Blocking';occurrences:number;schemaVerdict:'Valid'|'Invalid'|'Unavailable'|'Mixed';firstAt:string;lastAt:string};
export type Terminal201Check={scope:Assertion201Scope;checkId:string;stepIndex:number;subject:string;resultStatus:'Passed'|'Failed'|'Inconclusive';resultReason:string|null;fingerprint:string;sourceCount:number;payload:Assertion201Result|null;sources:Assertion201EvidenceRef[]};
export type Terminal201SealPayload={format:'local-ocpp201-terminal-seal@1';policy:typeof RESULT201_POLICY;sourceFingerprint:string;suiteFingerprint:string;planFingerprint:string;lastCheckpointId:string|null;lastCheckpointFingerprint:string|null;recorded:Terminal201Recorded;inventoryFingerprint:string};
export type Terminal201Seal={scope:Assertion201Scope;fingerprint:string;sourceCount:number;payload:Terminal201SealPayload|null;sources:Terminal201InventoryRef[]};
/** Loader computes sourceFingerprint from the original admitted snapshot;
 * executionSourceFingerprint is the immutable execution reservation value. */
export type Terminal201Input={format:'local-ocpp201-terminal-input@1';scope:Assertion201Scope;protocol:typeof PROTOCOL;baselineId:typeof BASELINE;profile:typeof PROFILE;evaluatedAt:string;
 recorded:Terminal201Recorded;source:{state:'Available'|'Expired'|'Unavailable';complete:boolean};
 admitted:{sourceFingerprint:string;suite:Suite201Input;suiteFingerprint:string;validator:Assertion201Validator};executionSourceFingerprint:string;seal:Terminal201Seal;
 frames:Assertion201Frame[];cores:Assertion201Core[];attempts:Assertion201Attempt[];checkpoints:Assertion201Checkpoint[];checks:Terminal201Check[];diagnostics:Terminal201Diagnostic[]};
export type Terminal201Output={format:'local-ocpp201-run-result@1';protocol:typeof PROTOCOL;baselineId:typeof BASELINE;profile:typeof PROFILE;recorded:Terminal201Recorded|null;
 current:{evaluatedAt:string|null;gate:'Passed'|'Blocked';reasons:string[]};source:{state:'Available'|'Expired'|'Unavailable';integrity:'Verified'|'Unproven'};
 capture:{state:'Complete'|'Incomplete';matchedRequests:number|null;recoveredTimeouts:number|null;unclassified:number|null};
 delivery:{totalCores:number|null;acknowledged:number|null;queued:number|null;disposed:number|null;unconfirmed:number|null;activeTransactions:number|null};
 comparisonCoverage:{planned:number|null;recorded:number|null;missing:number|null;unexpected:number|null;failed:number|null;inconclusive:number|null;unproven:number|null};
 checks:{checkId:string;recordedStatus:'Passed'|'Failed'|'Inconclusive';currentStatus:'Passed'|'Failed'|'Inconclusive';currentReason:string|null}[];
 provenance:{policy:typeof RESULT201_POLICY;sourceFingerprint:string|null;terminalFingerprint:string|null;wholeInventoryVerified:boolean};protocolActionsEnabled:false};

class Result201Unproven extends Error{}
function need(value:unknown,reason='RESULT_SOURCE_INCONSISTENT'):asserts value{if(!value)throw new Result201Unproven(reason);}
const object=(value:unknown):value is Record<string,any>=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const closed=(value:unknown,keys:string[]):value is Record<string,any>=>object(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(',');
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const label=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(value);
const iso=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(Date.parse(value)).toISOString()===value;
const equal=(a:unknown,b:unknown):boolean=>fingerprintAssertion201(a)===fingerprintAssertion201(b);
const count=(value:unknown,max:number):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=max;
function recorded(value:unknown):value is Terminal201Recorded{return closed(value,['state','gate','cleanup'])&&['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'].includes(value.state)&&['Pending','Passed','Blocked'].includes(value.gate)&&['Pending','Complete','Uncertain'].includes(value.cleanup);}
function sameScope(value:unknown,expected:Assertion201Scope):void{need(closed(value,['workspaceId','environmentId','runId'])&&Object.values(value).every(part=>typeof part==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(part))&&equal(value,expected),'RESULT_SCOPE_MISMATCH');}
function bound(value:unknown,depth=0,budget={nodes:0,bytes:0}):void{
 need(depth<=32&&++budget.nodes<=300000,'RESULT_SOURCE_LIMIT');
 if(typeof value==='string')budget.bytes+=Buffer.byteLength(value,'utf8')+2;
 else if(typeof value==='number')need(Number.isFinite(value),'RESULT_INPUT_INVALID');
 else if(value!==null&&typeof value!=='boolean'){
  need(Array.isArray(value)||object(value),'RESULT_INPUT_INVALID');
  if(Array.isArray(value))for(const child of value)bound(child,depth+1,budget);
  else for(const [key,child] of Object.entries(value)){budget.bytes+=Buffer.byteLength(key,'utf8')+3;bound(child,depth+1,budget);}
 }
 need(budget.bytes<=16777216,'RESULT_SOURCE_LIMIT');
}
function sortedRefs<T extends {kind:string;id:string;fingerprint:string}>(refs:T[]):T[]{return refs.slice().sort((a,b)=>{const left=a.kind+':'+a.id,right=b.kind+':'+b.id;return left<right?-1:left>right?1:0;});}
export function terminal201PlanFingerprint(suite:Suite201Input):string{return fingerprintAssertion201({steps:suite.steps,checks:suite.assertions});}
export function terminal201InventoryFingerprint(refs:Terminal201InventoryRef[]):string{return fingerprintAssertion201(sortedRefs(refs));}
export function terminal201DiagnosticFingerprint(row:Terminal201Diagnostic):string{return fingerprintAssertion201(row);}
function members(values:unknown,max:number):asserts values is string[]{need(Array.isArray(values)&&values.length<=max&&values.every(value=>typeof value==='string')&&new Set(values).size===values.length,'RESULT_SOURCE_MEMBERSHIP');}
function setEqual(left:readonly string[],right:readonly string[]):boolean{return left.length===right.length&&left.every(value=>right.includes(value));}
function prefix(left:readonly string[],right:readonly string[]):boolean{return left.length<=right.length&&left.every((value,index)=>right[index]===value);}
function safeReason(value:unknown):string{return typeof value==='string'&&/^[A-Z][A-Z0-9_]{0,95}$/.test(value)?value:'RESULT_SOURCE_INVALID';}
function comparable(value:Assertion201Result):unknown{return {...value,refs:sortedRefs(value.refs)};}
function inventory(input:Terminal201Input):Terminal201InventoryRef[]{
 const refs:Terminal201InventoryRef[]=[];
 for(const frame of input.frames){sameScope(frame.scope,input.scope);refs.push({kind:'Frame',id:frame.sequence,fingerprint:fingerprintAssertion201(frame)});}
 for(const core of input.cores){sameScope(core.scope,input.scope);refs.push({kind:'EventCore',id:core.coreId,fingerprint:core.fingerprint});}
 for(const attempt of input.attempts){sameScope(attempt.scope,input.scope);refs.push({kind:'EventAttempt',id:attempt.recordId,fingerprint:attempt.fingerprint});}
 for(const checkpoint of input.checkpoints){sameScope(checkpoint.scope,input.scope);refs.push({kind:'Checkpoint',id:checkpoint.id,fingerprint:checkpoint.fingerprint});}
 for(const check of input.checks){sameScope(check.scope,input.scope);refs.push({kind:'Check',id:check.checkId,fingerprint:check.fingerprint});}
 for(const diagnostic of input.diagnostics){
  need(closed(diagnostic,['scope','id','epoch','code','severity','occurrences','schemaVerdict','firstAt','lastAt'])&&typeof diagnostic.id==='string'&&diagnostic.id.length<=128&&/^ocpp201:[1-9][0-9]{0,5}$/.test(diagnostic.epoch)&&/^[A-Z][A-Z0-9_]{0,95}$/.test(diagnostic.code)&&diagnostic.id===diagnostic.epoch+':'+diagnostic.code&&['Info','Blocking'].includes(diagnostic.severity)&&count(diagnostic.occurrences,2147483647)&&diagnostic.occurrences>0&&['Valid','Invalid','Unavailable','Mixed'].includes(diagnostic.schemaVerdict)&&iso(diagnostic.firstAt)&&iso(diagnostic.lastAt)&&diagnostic.firstAt<=diagnostic.lastAt,'RESULT_DIAGNOSTIC_INVALID');
  sameScope(diagnostic.scope,input.scope);refs.push({kind:'Diagnostic',id:diagnostic.id,fingerprint:terminal201DiagnosticFingerprint(diagnostic)});
 }
 need(refs.length<=8192&&new Set(refs.map(ref=>ref.kind+':'+ref.id)).size===refs.length,'RESULT_SOURCE_MEMBERSHIP');return refs;
}
function dataset(input:Terminal201Input,checkpoint:Assertion201Checkpoint):Assertion201Dataset{
 const receipt=checkpoint.receipt;
 members(receipt?.frameSequences,4096);members(receipt?.coreIds,256);members(receipt?.attemptRecordIds,2304);
 return {format:'local-ocpp201-assertion-input@1',scope:input.scope,protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE,suite:input.admitted.suite,suiteFingerprint:input.admitted.suiteFingerprint,validator:input.admitted.validator,checkpoint,
  source:{state:'Available',complete:true},frames:input.frames.filter(row=>receipt.frameSequences.includes(row.sequence)),cores:input.cores.filter(row=>receipt.coreIds.includes(row.coreId)),attempts:input.attempts.filter(row=>receipt.attemptRecordIds.includes(row.recordId))};
}
/** Derives a current observation, never mutates stored verdicts or grants access. */
export function evaluateOcpp201Terminal(input:unknown):Terminal201Output{
 const raw=object(input)?input:null;
 const original=recorded(raw?.recorded)?{...raw.recorded}:null;
 const checkProjection=Array.isArray(raw?.checks)?raw.checks.slice(0,32).filter((row:any)=>label(row?.checkId)&&['Passed','Failed','Inconclusive'].includes(row?.resultStatus)).map((row:any)=>({checkId:row.checkId,recordedStatus:row.resultStatus,currentStatus:'Inconclusive' as const,currentReason:'RESULT_SOURCE_UNAVAILABLE'})):[];
 const result:Terminal201Output={format:'local-ocpp201-run-result@1',protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE,recorded:original,
  current:{evaluatedAt:iso(raw?.evaluatedAt)?raw.evaluatedAt:null,gate:'Blocked',reasons:[]},source:{state:raw?.source?.state==='Expired'?'Expired':raw?.source?.state==='Unavailable'?'Unavailable':'Available',integrity:'Unproven'},
  capture:{state:'Incomplete',matchedRequests:null,recoveredTimeouts:null,unclassified:null},delivery:{totalCores:null,acknowledged:null,queued:null,disposed:null,unconfirmed:null,activeTransactions:null},
  comparisonCoverage:{planned:null,recorded:checkProjection.length,missing:null,unexpected:null,failed:null,inconclusive:null,unproven:null},checks:checkProjection,
  provenance:{policy:RESULT201_POLICY,sourceFingerprint:null,terminalFingerprint:null,wholeInventoryVerified:false},protocolActionsEnabled:false};
 try{
  bound(input);
  need(Buffer.byteLength(JSON.stringify(input),'utf8')<=16777216,'RESULT_SOURCE_LIMIT');
  need(closed(input,['format','scope','protocol','baselineId','profile','evaluatedAt','recorded','source','admitted','executionSourceFingerprint','seal','frames','cores','attempts','checkpoints','checks','diagnostics'])&&input.format==='local-ocpp201-terminal-input@1'&&input.protocol===PROTOCOL&&input.baselineId===BASELINE&&input.profile===PROFILE&&iso(input.evaluatedAt)&&original,'RESULT_CONTEXT_INVALID');
  const data=input as unknown as Terminal201Input;sameScope(data.scope,data.scope);
  need(closed(data.source,['state','complete'])&&['Available','Expired','Unavailable'].includes(data.source.state)&&typeof data.source.complete==='boolean','RESULT_SOURCE_INVALID');
  need(data.source.state!=='Expired','EVIDENCE_EXPIRED');need(data.source.state==='Available'&&data.source.complete,'RESULT_SOURCE_UNAVAILABLE');
  need(closed(data.admitted,['sourceFingerprint','suite','suiteFingerprint','validator'])&&hash(data.admitted.sourceFingerprint)&&hash(data.admitted.suiteFingerprint)&&data.executionSourceFingerprint===data.admitted.sourceFingerprint,'RESULT_EXECUTION_SOURCE_CHANGED');
  const suite=suite201Input(data.admitted.suite);need(equal(suite,data.admitted.suite),'RESULT_PLAN_UNSEALED');
  result.comparisonCoverage.planned=suite.assertions.length;result.provenance.sourceFingerprint=data.admitted.sourceFingerprint;
  need(Array.isArray(data.frames)&&data.frames.length<=4096&&Array.isArray(data.cores)&&data.cores.length<=256&&Array.isArray(data.attempts)&&data.attempts.length<=2304&&Array.isArray(data.checkpoints)&&data.checkpoints.length<=32&&Array.isArray(data.checks)&&data.checks.length<=32&&Array.isArray(data.diagnostics)&&data.diagnostics.length<=256,'RESULT_SOURCE_LIMIT');
  const seal=data.seal;need(closed(seal,['scope','fingerprint','sourceCount','payload','sources']),'RESULT_SEAL_INVALID');sameScope(seal.scope,data.scope);
  need(seal.payload!==null,'RESULT_SEAL_UNAVAILABLE');const sealed=seal.payload;
  need(closed(sealed,['format','policy','sourceFingerprint','suiteFingerprint','planFingerprint','lastCheckpointId','lastCheckpointFingerprint','recorded','inventoryFingerprint'])&&sealed.format==='local-ocpp201-terminal-seal@1'&&sealed.policy===RESULT201_POLICY&&hash(seal.fingerprint)&&fingerprintAssertion201(sealed)===seal.fingerprint,'RESULT_SEAL_INTEGRITY');
  need(sealed.sourceFingerprint===data.admitted.sourceFingerprint&&sealed.suiteFingerprint===data.admitted.suiteFingerprint&&sealed.planFingerprint===terminal201PlanFingerprint(suite)&&recorded(sealed.recorded)&&equal(sealed.recorded,data.recorded),'RESULT_SEAL_CONTEXT');
  result.provenance.terminalFingerprint=seal.fingerprint;
  need(Array.isArray(seal.sources)&&count(seal.sourceCount,8192)&&seal.sourceCount===seal.sources.length,'RESULT_SEAL_MEMBERSHIP');
  for(const ref of seal.sources)need(closed(ref,['kind','id','fingerprint'])&&['Frame','EventCore','EventAttempt','Checkpoint','Check','Diagnostic'].includes(ref.kind)&&typeof ref.id==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(ref.id)&&hash(ref.fingerprint),'RESULT_SEAL_MEMBERSHIP');
  const actual=inventory(data);
  need(new Set(seal.sources.map(ref=>ref.kind+':'+ref.id)).size===seal.sources.length&&hash(sealed.inventoryFingerprint)&&terminal201InventoryFingerprint(seal.sources)===sealed.inventoryFingerprint&&equal(sortedRefs(actual),sortedRefs(seal.sources)),'RESULT_WHOLE_INVENTORY_CHANGED');
  result.provenance.wholeInventoryVerified=true;
  const plannedIds=suite.assertions.map(assertion=>assertion.id),ids=data.checks.map(check=>check.checkId);
  result.comparisonCoverage.recorded=data.checks.length;result.comparisonCoverage.missing=plannedIds.filter(id=>!ids.includes(id)).length;result.comparisonCoverage.unexpected=ids.filter(id=>!plannedIds.includes(id)).length;
  need(new Set(ids).size===ids.length&&setEqual(plannedIds,ids),'RESULT_CHECK_MEMBERSHIP');
  const checkpoints=data.checkpoints.slice().sort((a,b)=>a.receipt?.stepIndex-b.receipt?.stepIndex);
  need(checkpoints.length===suite.steps.length,'RESULT_CHECKPOINT_MEMBERSHIP');
  let previous:Assertion201Checkpoint|null=null;
  for(let index=0;index<checkpoints.length;index++){
   const checkpoint=checkpoints[index];need(checkpoint.id==='step-'+index&&checkpoint.receipt?.stepIndex===index&&checkpoint.receipt.stepId===suite.steps[index].id,'RESULT_CHECKPOINT_MEMBERSHIP');
   if(previous)for(const key of ['frameSequences','coreIds','attemptRecordIds'] as const)need(prefix(previous.receipt[key],checkpoint.receipt[key]),'RESULT_CHECKPOINT_CUMULATIVE_MEMBERSHIP');
   const inspected=inspectOcpp201Evidence(dataset(data,checkpoint));need(inspected.valid,inspected.valid?'RESULT_SOURCE_INVALID':safeReason(inspected.reason));previous=checkpoint;
  }
  const final=checkpoints[checkpoints.length-1];
  need(final&&sealed.lastCheckpointId===final.id&&sealed.lastCheckpointFingerprint===final.fingerprint,'RESULT_FINAL_CHECKPOINT_UNAVAILABLE');
  need(setEqual(final.receipt.frameSequences,data.frames.map(row=>row.sequence))&&setEqual(final.receipt.coreIds,data.cores.map(row=>row.coreId))&&setEqual(final.receipt.attemptRecordIds,data.attempts.map(row=>row.recordId)),'RESULT_UNACCOUNTED_TERMINAL_SOURCE');
  let failed=0,inconclusive=0;
  const currentChecks:Terminal201Output['checks']=[];
  for(const stored of data.checks){
   const planned=suite.assertions.find(assertion=>assertion.id===stored.checkId)!;
   need(closed(stored,['scope','checkId','stepIndex','subject','resultStatus','resultReason','fingerprint','sourceCount','payload','sources'])&&stored.stepIndex===planned.afterStep&&stored.subject===planned.subject&&['Passed','Failed','Inconclusive'].includes(stored.resultStatus)&&hash(stored.fingerprint)&&stored.payload!==null&&fingerprintAssertion201(stored.payload)===stored.fingerprint,'RESULT_RECORDED_CHECK_INTEGRITY');
   const payload=stored.payload;
   need(payload.checkId===planned.id&&payload.afterStep===planned.afterStep&&payload.subject===planned.subject&&payload.title===planned.title&&payload.description===planned.description&&payload.required===true&&payload.expected===planned.expected&&payload.status===stored.resultStatus&&payload.reason===stored.resultReason&&count(stored.sourceCount,8192)&&Array.isArray(stored.sources)&&stored.sourceCount===stored.sources.length&&stored.sourceCount===payload.refs.length&&equal(sortedRefs(stored.sources),sortedRefs(payload.refs)),'RESULT_RECORDED_CHECK_METADATA');
   const current=evaluateOcpp201Assertion(dataset(data,checkpoints[planned.afterStep]),planned.id);
   need(equal(comparable(payload),comparable(current)),'RESULT_RECORDED_CHECK_REEVALUATION_CHANGED');
   if(current.status==='Failed')failed++;if(current.status==='Inconclusive')inconclusive++;
   currentChecks.push({checkId:stored.checkId,recordedStatus:stored.resultStatus,currentStatus:current.status,currentReason:current.reason});
  }
  result.checks=currentChecks;result.comparisonCoverage.failed=failed;result.comparisonCoverage.inconclusive=inconclusive;result.comparisonCoverage.unproven=inconclusive;
  const whole=inspectOcpp201Evidence(dataset(data,final));need(whole.valid,whole.valid?'RESULT_SOURCE_INVALID':safeReason(whole.reason));
  const unconfirmed=new Set(data.attempts.filter(row=>row.payload.outcome==='Unconfirmed').map(row=>row.payload.coreId)).size;
  result.delivery={totalCores:data.cores.length,acknowledged:whole.acknowledged,queued:whole.queued,disposed:whole.disposed,unconfirmed,activeTransactions:whole.active?1:0};
  let matched=0,recovered=0,unclassified=0;
  const laterAck=(written:Assertion201Attempt):boolean=>data.attempts.some(ack=>ack.payload.coreId===written.payload.coreId&&ack.payload.ordinal>written.payload.ordinal&&ack.payload.outcome==='Acknowledged');
  for(const attempt of data.attempts.filter(row=>row.payload.outcome==='TimedOut')){
   const written=data.attempts.find(row=>row.payload.coreId===attempt.payload.coreId&&row.payload.ordinal===attempt.payload.ordinal&&row.payload.outcome==='Written');
   if(written&&laterAck(written)&&Date.parse(attempt.payload.wallTimestamp)>=Date.parse(written.payload.wallTimestamp))recovered++;
  }
  for(const request of data.frames.filter(frame=>frame.wire[0]===2)){
   const replies=data.frames.filter(frame=>frame.wire[0]!==2&&frame.epoch===request.epoch&&frame.action===request.action&&frame.wire[1]===request.wire[1]);
   if(replies.length===1){matched++;continue;}
   const writes=data.attempts.filter(row=>row.payload.outcome==='Written'&&row.payload.sourceFrameSequence===request.sequence),written=writes[0];
   const timeout=written&&data.attempts.find(row=>row.payload.coreId===written.payload.coreId&&row.payload.ordinal===written.payload.ordinal&&row.payload.outcome==='TimedOut');
   if(request.action!=='TransactionEvent'||writes.length!==1||!timeout||!laterAck(written)||Date.parse(timeout.payload.wallTimestamp)<Date.parse(written.payload.wallTimestamp))unclassified++;
  }
  const blocking=data.diagnostics.some(row=>row.severity==='Blocking');
  result.capture={state:unclassified||blocking?'Incomplete':'Complete',matchedRequests:matched,recoveredTimeouts:recovered,unclassified};result.source.integrity='Verified';
  const reasons:string[]=[];
  if(['Queued','Running'].includes(data.recorded.state))reasons.push('RUN_NOT_TERMINAL');
  if(data.recorded.state!=='Passed')reasons.push('EXECUTION_NOT_PASSED');
  if(data.recorded.gate!=='Passed')reasons.push('ORIGINAL_GATE_NOT_PASSED');
  if(data.recorded.cleanup!=='Complete')reasons.push('CLEANUP_NOT_COMPLETE');
  if(failed)reasons.push('REQUIRED_COMPARISON_FAILED');if(inconclusive)reasons.push('REQUIRED_COMPARISON_UNPROVEN');
  if(blocking)reasons.push('BLOCKING_CAPTURE_DIAGNOSTIC');if(unclassified)reasons.push('UNCLASSIFIED_UNMATCHED_REQUEST');
  if(whole.queued)reasons.push('EVENT_DELIVERY_QUEUED');if(whole.disposed)reasons.push('EVENT_DELIVERY_DISPOSED');if(unconfirmed)reasons.push('UNCONFIRMED_ATTEMPT');if(whole.active)reasons.push('TRANSACTION_NOT_ENDED');
  if(whole.acknowledged!==data.cores.length)reasons.push('EVENT_DELIVERY_NOT_ACKNOWLEDGED');
  result.current={evaluatedAt:data.evaluatedAt,gate:reasons.length?'Blocked':'Passed',reasons};return result;
 }catch(error){
  const reason=error instanceof Result201Unproven?safeReason(error.message):'RESULT_SOURCE_INVALID';result.current.reasons=[reason];
  result.checks=result.checks.map(check=>({...check,currentStatus:'Inconclusive',currentReason:reason}));
  if(result.comparisonCoverage.planned!==null)result.comparisonCoverage.unproven=result.comparisonCoverage.planned;
  return result;
 }
}
