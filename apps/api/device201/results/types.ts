/** Original isolated device assessment candidate. No released operation or runtime default. */
import type {Device201CommandInput,Device201StepInput,Device201SessionInput,Device201Setting,Device201Target,Device201Attribute} from '../../../../packages/contracts/ocpp201_device';
import type {Context,SourceRef} from '../types';
export type Ref=Readonly<SourceRef>;
export type Value=boolean|number|'Eco'|'Normal'|'EV Charging Lab virtual station';
export type Predicate=
 | Readonly<{kind:'ControlResponse';expected:'Accepted'|'Rejected'|'Scheduled'|'PerItem'}>
 | Readonly<{kind:'SettingResult';ordinal:number;expectedStatus:'Accepted'|'Rejected'|'UnknownComponent'|'UnknownVariable'|'NotSupportedAttributeType'|'RebootRequired';expectedValue?:string}>
 | Readonly<{kind:'ConfiguredSetting'|'EffectiveSetting';setting:Device201Setting;expected:Value}>
 | Readonly<{kind:'Availability';target:Device201Target;expected:'Operative'|'Inoperative'}>
 | Readonly<{kind:'ResetObserved';expectedEpochDelta:1}>
 | Readonly<{kind:'StepLocal';expected:'Applied'|'Unchanged'|'Rejected'}>
 | Readonly<{kind:'Delivery';expected:'Acknowledged'|'NotSent'|'Rejected'}>
 | Readonly<{kind:'Transaction';expected:{seqNo:number;energyWh:number;active:boolean;eventType:'Started'|'Updated'|'Ended'}}>
 | Readonly<{kind:'Connection';expected:{state:'Ready'|'Disconnected';epochDelta:0|1;boot:'PowerUp'|'RemoteReset'|'None'}}>;
export type Comparison=Readonly<{key:string;title:string;description:string;at:Readonly<{kind:'AfterCase';caseKey:string}>|Readonly<{kind:'Terminal'}>;predicate:Predicate}>;
export type PlannedCase=Readonly<{key:string;action:Readonly<{kind:'Command';request:Device201CommandInput}>|Readonly<{kind:'ManualStep';request:Device201StepInput}>;comparisons:readonly Comparison[]}>;
export type Plan=Readonly<{format:'local-device201-comparison-plan@1';profile:'local-ocpp201-device-controls@1';title:string;description:string;cases:readonly PlannedCase[]}>;
export type AssessedInput=Readonly<{format:'local-device201-assessed-session-input@1';session:Device201SessionInput;comparisonPlanRevisionId:string}>;
export type PlanRef=Readonly<{id:string;fingerprint:string}>;
export type OriginalRow=Readonly<{table:string;key:string;context:Context;metadata:Readonly<Record<string,unknown>>;payload:unknown|null;payloadFingerprint:string|null}>;
export type Family=Readonly<{table:string;maximum:number;required:number;privatePayload:boolean;scope:'Run'|'Plan'|'Environment'}>;
export type FamilyRows=Readonly<{table:string;count:number;rows:readonly OriginalRow[]}>;
export type Inventory=Readonly<{format:'local-device201-result-inventory@1';context:Context;sourceFingerprint:string;executionFence:string;families:readonly Readonly<{table:string;count:number;fingerprint:string}>[];count:number;fingerprint:string;rows:readonly OriginalRow[]}>;
export type Observation=Readonly<{caseKey:string;comparisonKey:string;title:string;description:string;expected:unknown;actual:unknown;status:'Matched'|'Mismatched'|'Unconfirmed'|'NotReached';reason:string|null;sources:readonly Ref[]}>;
export type DeviceResult=Readonly<{format:'local-device201-assessment-result@1';policy:'local-device201-assessment@1';context:Context;sourceFingerprint:string;plan:PlanRef|null;inventoryFingerprint:string|null;authored:'Bound'|'Absent';source:'Complete'|'Incomplete'|'Expired'|'Corrupt';comparisons:'Matched'|'Mismatched'|'Unconfirmed'|'NotEvaluated';cleanup:'Complete'|'Uncertain';gate:'Passed'|'Failed'|'Blocked'|'NotEvaluated';termination:'Completed'|'Failed'|'Cancelled'|'TimedOut'|'InfrastructureError';reasons:readonly string[];checks:readonly Observation[]}>;
export type TerminalHeader=Readonly<{context:Context;executionFence:string;sourceFingerprint:string;sourceExpiredAt:string|null;phase:'Cleanup'|'Terminal';runtimePhase:'Terminal';startedAt:string;cleanupStartedAt:string;cleanupDeadline:string;observedAt:string;termination:'Completed'|'Failed'|'Cancelled'|'TimedOut'|'InfrastructureError';sourceFault:string|null;originalCause:Readonly<{state:null|'Failed'|'Cancelled'|'TimedOut'|'InfrastructureError';reason:string|null;cancelRequested:boolean}>;ledger:{limit:16777216;spent:number};plan:PlanRef|null}>;
export class ResultFault extends Error{constructor(readonly code:string){super(code);}}
