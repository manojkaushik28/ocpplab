/** Original retained Session request and bounded common execution clock. No caller authority flags. */
import {device201SessionRequest,sessionDefinition,sessionOperation} from '../../../../packages/contracts/ocpp201_device';
import {freeze,contextCopy,sameContext} from '../types';
import {SourceFault,type AdmissionRows} from '../source/types';
import {admissionSealRows,firstExecutionSealRows,sealRows,canonical,hash} from '../source/policy';
import {AuthorityFault,record} from './authority';
import type {AuthorityRecord,Ticket} from './ports';
import {requireAssessmentOriginals,type AssessmentOriginals} from './assessment_source';
function fail(code:string):never{throw new AuthorityFault(code);}
function checked<T>(body:()=>T):T{try{return body();}catch(error){if(error instanceof AuthorityFault)throw error;if(error instanceof SourceFault)throw new AuthorityFault(error.code);throw new AuthorityFault('ORIGINAL_SESSION_REQUEST_INVALID');}}
/** Safe before the unique execution row exists. Source and original request must already be retained. */
export function requireOriginalSessionRequest(rows:AdmissionRows,ticket:Ticket,authority:AuthorityRecord|null,payload:unknown,assessment?:AssessmentOriginals):AuthorityRecord{
 return checked(()=>{
  const original=record(authority,'Session',ticket,ticket.context.runId),seal=admissionSealRows(rows,ticket.context);
  if(hash(seal)!==ticket.sourceFingerprint)fail('ORIGINAL_RUN_SOURCE_MISMATCH');
  if(payload===null||payload===undefined)fail('ORIGINAL_SESSION_REQUEST_MISSING');
  const parsed=device201SessionRequest(payload),definition=sessionDefinition(parsed);
  if(original.snapshot.operation!==sessionOperation(parsed))fail('ORIGINAL_SESSION_OPERATION_MISMATCH');
  if(parsed.format==='local-device201-assessed-session-input@1'){if(!assessment)fail('ORIGINAL_ASSESSMENT_SOURCE_MISSING');requireAssessmentOriginals(ticket,parsed,assessment);}else if(assessment)fail('EXPLORATORY_ASSESSMENT_FORBIDDEN');
  if(canonical(parsed)!==canonical(payload)||hash(parsed)!==original.snapshot.requestFingerprint||definition.stationId!==ticket.context.stationId||definition.sourceSuiteRevisionId!==seal.sourceSuiteRevisionId||definition.extensionRevisionId!==seal.extensionRevisionId||definition.seed!==seal.seed)fail('ORIGINAL_SESSION_REQUEST_MISMATCH');
  return original;
 });
}
export type ExecutionBudget=Readonly<{format:'local-device201-execution-budget@1';context:Ticket['context'];startedAtMs:number;executionFence:string;sourceFingerprint:string;leaseUntilMs:number;runDeadlineMs:number}>;
/** Explicit mode: active callers cannot silently substitute pre-execution admission for a missing execution. */
export function captureExecutionBudget(rows:AdmissionRows,ticket:Ticket,mode:'BeforeFirstExecution'|'Active'):ExecutionBudget{
 return checked(()=>{
  if(mode!=='BeforeFirstExecution'&&mode!=='Active')fail('EXECUTION_BUDGET_MODE_REQUIRED');
  const seal=mode==='Active'?sealRows(rows,ticket.context,ticket.executionFence):firstExecutionSealRows(rows,ticket.context,ticket.executionFence);
  if(hash(seal)!==ticket.sourceFingerprint)fail('ORIGINAL_RUN_SOURCE_MISMATCH');
  const leaseUntilMs=Date.parse(rows.leaseUntil!),runDeadlineMs=Date.parse(rows.startedAt!)+300000;
  if(!Number.isSafeInteger(leaseUntilMs)||!Number.isSafeInteger(runDeadlineMs))fail('CURRENT_RUN_SOURCE_UNAVAILABLE');
  return freeze({format:'local-device201-execution-budget@1',context:contextCopy(ticket.context),startedAtMs:Date.parse(rows.startedAt!),executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint,leaseUntilMs,runDeadlineMs});
 });
}
/** Synchronous clock-only addition to mandatory source/identity guards, never a standalone permission. */
export function assertExecutionBudget(budget:ExecutionBudget,ticket:Ticket,nowMs:number):void{
 if(!budget||budget.format!=='local-device201-execution-budget@1'||!sameContext(budget.context,ticket.context)||budget.executionFence!==ticket.executionFence||budget.sourceFingerprint!==ticket.sourceFingerprint||!Number.isSafeInteger(budget.startedAtMs)||!Number.isFinite(nowMs)||nowMs<budget.startedAtMs||!Number.isSafeInteger(budget.leaseUntilMs)||!Number.isSafeInteger(budget.runDeadlineMs)||nowMs>=budget.leaseUntilMs||nowMs>=budget.runDeadlineMs)fail('CURRENT_RUN_SOURCE_UNAVAILABLE');
}
