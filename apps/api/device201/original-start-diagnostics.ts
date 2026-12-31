import {STARTUP_BOUNDARIES,startupBoundary} from './startup-boundary';
/** Closed deny-only startup diagnostics. Never authority, readiness or cleanup.
 * Inspect only own data properties; no raw error, message, stack or source body
 * is retained. Existing rejected promises keep their original error identity.
 */
export const ORIGINAL_START_PHASES=Object.freeze(['OriginalTransaction','CurrentAdmissionCheck','QueuedHeaderRead','QueuedShapeCheck','OriginalAdmissionOwnerCheck','OriginalSourceRead','FinalCurrentAdmissionCheck','OriginalPreflightCommit','OriginalPreflightTail','AtomicQueuedClaim','OriginalFactoryConstruction','OriginalSupervisorStartup',...STARTUP_BOUNDARIES] as const);
export type OriginalStartPhase=typeof ORIGINAL_START_PHASES[number];
const groups=Object.freeze({
 CurrentAuthorityDenied:['ACCESS_DENIED','NOT_FOUND','UNAUTHENTICATED','MFA_REQUIRED','PLAN_CREDENTIAL_REVOKED','PLAN_HUMAN_AUTHORITY_REVOKED','PLAN_ACCOUNT_POLICY_REVOKED','PLAN_MEMBERSHIP_CHANGED','ORIGINAL_HUMAN_AUTHORITY_REVOKED','ORIGINAL_CREDENTIAL_REVOKED','ORIGINAL_MEMBERSHIP_REVOKED'],
 QueuedRunMissing:['ORIGINAL_QUEUE_RUN_MISSING'],
 QueuedProfileUnavailable:['QUEUE_ORIGINAL_PROFILE_UNAVAILABLE'],
 QueuedShapeUnproven:['QUEUE_NEVER_EXECUTED_UNPROVEN','QUEUE_ORIGINAL_CAUSE_INVALID'],
 OriginalSessionUnavailable:['QUEUE_ORIGINAL_SESSION_MISSING','QUEUE_ORIGINAL_SESSION_CHANGED','ORIGINAL_SESSION_OPERATION_MISMATCH','ORIGINAL_SESSION_REQUEST_MISSING','ORIGINAL_SESSION_REQUEST_CHANGED','ORIGINAL_AUTHORITY_PAYLOAD_MISSING'],
 OriginalSourceUnavailable:['QUEUE_ORIGINAL_SOURCE_MISSING','QUEUE_ORIGINAL_SOURCE_CHANGED','QUEUE_ORIGINAL_ASSESSMENT_CHANGED','QUEUE_EXPLORATORY_ASSESSMENT_CONFLICT','ORIGINAL_ASSESSED_SESSION_REQUIRED','SOURCE_JSON_INVALID','ADMISSION_SOURCE_CORRUPT','SOURCE_UNAVAILABLE','ORIGINAL_RUN_SOURCE_MISSING'],
 OriginalClaimUnavailable:['WORKER_QUEUE_CLAIM_NOT_CURRENT','WORKER_QUEUE_STOP_REQUESTED','WORKER_ORIGINAL_CLAIM_UNAVAILABLE','WORKER_CLAIM_ALREADY_STOPPED','WORKER_LEASE_EXPIRED_AFTER_COMMIT','QUEUE_EXECUTION_SOURCE_EXISTS','QUEUE_ADMISSION_CARDINALITY_CHANGED'],
 OwnershipSourceUnavailable:['WORKER_ORIGINAL_SOURCE_CHANGED','WORKER_ORIGINAL_SOURCE_MISSING','WORKER_ORIGINAL_EXECUTION_CHANGED','WORKER_ORIGINAL_SESSION_MISSING','WORKER_CLOCK_UNAVAILABLE'],
 CommitUnconfirmed:['DEVICE_HOST_PREFLIGHT_COMMIT_UNCONFIRMED','DEVICE_HOST_ACCESS_COMMIT_UNCONFIRMED','WORKER_LEASE_COMMIT_UNCONFIRMED'],
 OwnershipStopped:['WORKER_LEASE_STOPPED','WORKER_LEASE_EXPIRED','ORIGINAL_FACTORY_STARTUP_SEALED','RUNTIME_NEW_WORK_SEALED'],
 RuntimeUnavailable:['RUNTIME_NOT_READY','RPC_TIMEOUT','SOURCE_CAPTURE_UNAVAILABLE','CLEANUP_UNCERTAIN','TERMINAL_WORK_REJECTED'],
 // Exact faults from the current peer, forwarded runtime and original source.
 // Categories locate a rejected path; they never prove delivery or root cause.
 RuntimeMessageTimeout:['MESSAGE_TIMEOUT','TIMEOUT'],
 RuntimeCaptureUnavailable:['RECORDING_FAILED','RECORDING_OR_RECEIVE_FAILED','WRITE_OR_RECORDING_FAILED','CAPTURE_RECEIPT_INVALID','CAPTURE_SOURCE_MISSING'],
 RuntimePeerUnavailable:['CONNECTION_CLOSED','SOCKET_ERROR','WRITE_FAILED','INCOMING_HANDLER_FAILED','RPC_CALL_ERROR'],
 RuntimeEvidenceUnavailable:['SOURCE_PORT_UNAVAILABLE','SESSION_SOURCE_FAILED','ORIGINAL_SOURCE_MISSING','FRAME_SOURCE_MISSING','FRAME_REFERENCE_INVALID','FRAME_REFERENCE_MISMATCH','FRAME_SOURCE_MISMATCH','ADMISSION_SOURCE_CHANGED','IMMUTABLE_SOURCE_CONFLICT'],
 RuntimeSourceUnavailable:['ORIGINAL_RUNTIME_SOURCE_UNAVAILABLE','SOURCE_IDENTITY_UNAVAILABLE','EXECUTION_SEED_INVALID'],
 RuntimeSourceMismatch:['ORIGINAL_RUNTIME_CLAIM_MISMATCH','VALIDATOR_SOURCE_CHANGED'],
 RuntimeClockUnavailable:['MONOTONIC_UNAVAILABLE'],
 RuntimeRegistrationUnavailable:['BOOT_STARTUP_BUDGET_EXHAUSTED','REGISTRATION_NOT_ACCEPTED','ACCEPTED_ZERO_INTERVAL_UNSUPPORTED'],
 UnclassifiedRuntime:['RUNTIME_UNCERTAIN'],
 StorageUnavailable:['WORKER_LEASE_STORAGE_UNAVAILABLE','STORAGE_UNAVAILABLE','55P03','57014','25P03'],
 SourceIntegrityDenied:['23514','SOURCE_LIMIT','SOURCE_FINGERPRINT_MISMATCH'],
} as const);
export type OriginalStartFault=keyof typeof groups|'Unavailable';
export type OriginalStartDiagnostic=Readonly<{phase:OriginalStartPhase|'Unavailable';fault:OriginalStartFault}>;
export function originalStartDiagnostic(phase:unknown,error:unknown):OriginalStartDiagnostic{
 const boundary=startupBoundary(error),selected=boundary!=='Unavailable'?boundary:ORIGINAL_START_PHASES.find(p=>p===phase)??'Unavailable';let fault:OriginalStartFault='Unavailable';
 try{if(error!==null&&(typeof error==='object'||typeof error==='function')){const descriptor=Object.getOwnPropertyDescriptor(error,'code');if(descriptor&&Object.hasOwn(descriptor,'value')&&typeof descriptor.value==='string'){
  for(const [category,codes]of Object.entries(groups))if((codes as readonly string[]).includes(descriptor.value)){fault=category as keyof typeof groups;break;}
 }}}catch{/* Unknown/proxy failures stay unavailable. Never inspect a message. */}
 return Object.freeze({phase:selected,fault});
}

export type OriginalStartObserver=(diagnostic:OriginalStartDiagnostic)=>void;
/** Telemetry only. Native Promise rejection is observed without awaiting it;
 * arbitrary thenables are never inspected or invoked. */
function observeNativeRejection(value:unknown):void{
 if(value instanceof Promise)void Promise.prototype.then.call(value,undefined,()=>undefined);
}
export function notifyOriginalStartDenied(observer:OriginalStartObserver|undefined,diagnostic:OriginalStartDiagnostic):void{
 if(!observer)return;try{const value:unknown=observer(diagnostic);observeNativeRejection(value);}catch{/* Telemetry cannot replace the original failure. */}
}
/** A server-owned synchronous writer receives only a fixed prefix and closed
 * two-scalar JSON. The returned callback never returns the writer's value. */
export function fixedStartupDiagnosticEmitter(writer:(line:string)=>void):OriginalStartObserver{
 return diagnostic=>{let phase:OriginalStartDiagnostic['phase']='Unavailable',fault:OriginalStartFault='Unavailable';try{
  const p=Object.getOwnPropertyDescriptor(diagnostic,'phase'),f=Object.getOwnPropertyDescriptor(diagnostic,'fault');
  if(p&&Object.hasOwn(p,'value'))phase=ORIGINAL_START_PHASES.find(v=>v===p.value)??'Unavailable';
  if(f&&Object.hasOwn(f,'value')&&typeof f.value==='string'&&Object.hasOwn(groups,f.value))fault=f.value as keyof typeof groups;
 }catch{/* Foreign diagnostics have no printable private data. */}
 try{const value:unknown=writer('EVLAB_LOCAL_START_DENIED '+JSON.stringify({phase,fault}));observeNativeRejection(value);}catch{/* Writer failures stay telemetry-only. */}
 };
}
