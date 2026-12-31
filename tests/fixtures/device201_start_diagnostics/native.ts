/** Actual error classes and unchanged classifier; no actor or service work. */
import {SourceFault} from '../../../apps/api/device201/source/types';
import {DeviceFault} from '../../../apps/api/device201/types';
import {AuthorityFault} from '../../../apps/api/device201/authority/authority';
import {ControlError} from '../../../packages/contracts/local';
import {originalStartDiagnostic} from '../../../apps/api/device201/original-start-diagnostics';
if(process.env.EVLAB_NATIVE_START_REFLECTION!=='root-slot-approved'||process.argv.length!==3||process.argv[2]!=='--run'){
 console.log(JSON.stringify({format:'native-original-start-reflection@1',status:'Refused'}));process.exit(2);
}
function descriptorShape(value:unknown):string{
 try{const d=Object.getOwnPropertyDescriptor(value,'code');if(!d)return 'Absent';return Object.hasOwn(d,'value')?'Data':'Accessor';}catch{return 'Unavailable';}
}
function inspect(kind:string,error:{code:string},code:string,expected:string){const value=originalStartDiagnostic('OriginalSupervisorStartup',error);return {kind,category:value.fault,expectedCategory:expected,categoryMatches:value.fault===expected,ownDescriptor:descriptorShape(error),directKnownValue:error.code===code};}
try{
 const source=inspect('SourceFault',new SourceFault('SOURCE_JSON_INVALID'),'SOURCE_JSON_INVALID','OriginalSourceUnavailable');
 const device=inspect('DeviceFault',new DeviceFault('RUNTIME_NEW_WORK_SEALED'),'RUNTIME_NEW_WORK_SEALED','OwnershipStopped');
 const authority=inspect('AuthorityFault',new AuthorityFault('ORIGINAL_MEMBERSHIP_REVOKED'),'ORIGINAL_MEMBERSHIP_REVOKED','CurrentAuthorityDenied');
 const control=inspect('ControlError',new ControlError(401,'UNAUTHENTICATED','Static fixture'),'UNAUTHENTICATED','CurrentAuthorityDenied');
 const plain=inspect('PlainOwnData',{code:'SOURCE_JSON_INVALID'},'SOURCE_JSON_INVALID','OriginalSourceUnavailable');
 const unknown=originalStartDiagnostic('OriginalSupervisorStartup',{code:'NATIVE_FIXTURE_UNKNOWN'});let accessor='Unsupported',getterReads=0;
 try{const object={};Object.defineProperty(object,'code',{get(){getterReads++;return 'SOURCE_JSON_INVALID';}});const value=originalStartDiagnostic('OriginalSupervisorStartup',object);accessor=value.fault==='Unavailable'&&getterReads===0?'RefusedWithoutGetter':'Unexpected';}catch{/* Optional descriptor surface unsupported. */}
 const startupCodes=[['ORIGINAL_RUNTIME_SOURCE_UNAVAILABLE','RuntimeSourceUnavailable'],['SOURCE_IDENTITY_UNAVAILABLE','RuntimeSourceUnavailable'],['EXECUTION_SEED_INVALID','RuntimeSourceUnavailable'],['ORIGINAL_RUNTIME_CLAIM_MISMATCH','RuntimeSourceMismatch'],['VALIDATOR_SOURCE_CHANGED','RuntimeSourceMismatch'],['MONOTONIC_UNAVAILABLE','RuntimeClockUnavailable'],['BOOT_STARTUP_BUDGET_EXHAUSTED','RuntimeRegistrationUnavailable'],['REGISTRATION_NOT_ACCEPTED','RuntimeRegistrationUnavailable'],['ACCEPTED_ZERO_INTERVAL_UNSUPPORTED','RuntimeRegistrationUnavailable'],['RUNTIME_UNCERTAIN','UnclassifiedRuntime']] as const;
 const startupRows=startupCodes.map(([code,expected])=>inspect('StaticStartupGuard',new DeviceFault(code),code,expected));
 const rows=[source,device,authority,control,plain,...startupRows];const reflectionCompatible=rows.every(v=>v.categoryMatches&&v.directKnownValue&&v.ownDescriptor==='Data');
 if(!reflectionCompatible||unknown.fault!=='Unavailable')throw new Error('NATIVE_STATIC_CLASSIFIER_ASSERTION_FAILED');
 console.log(JSON.stringify({format:'native-original-start-reflection@2',status:'Passed',reflectionCompatible,staticStartupGuards:startupRows.length,rows,unknownCategory:unknown.fault,accessor,getterReads,proxy:'NotRun',servicesStarted:false}));
}catch{
 console.log(JSON.stringify({format:'native-original-start-reflection@1',status:'Failed',code:'NATIVE_CLASSIFIER_FIXTURE_FAILED'}));process.exit(2);
}
