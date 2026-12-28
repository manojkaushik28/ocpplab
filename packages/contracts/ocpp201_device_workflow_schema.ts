/** Candidate original logical control API schemas; no normative wire schemas or
 * public source authority. Existing typed parsers remain authoritative. */
import {DEVICE201_SETTINGS} from './ocpp201_device';
type S=Record<string,any>;
const o=(properties:Record<string,S>,required=Object.keys(properties)):S=>({type:'object',properties,required,additionalProperties:false});
const a=(items:S,maxItems:number,minItems=0):S=>({type:'array',items,maxItems,minItems});
const e=(...values:any[]):S=>({enum:values}),c=(value:any):S=>({const:value}),n=(maximum:number,minimum=0):S=>({type:'integer',minimum,maximum});
const t=(maxLength=128,minLength=1,pattern?:string):S=>({type:'string',minLength,maxLength,...(pattern?{pattern}:{})});
const id=t(128,1,'^[A-Za-z0-9][A-Za-z0-9@_.-]*$'),key=t(48,1,'^[A-Za-z][A-Za-z0-9_-]*$'),fp=t(64,64,'^[a-f0-9]{64}$'),time:S={type:'string',format:'date-time'},bool:S={type:'boolean'},empty=o({});
const profile=c('local-ocpp201-device-controls@1');
const target:S={oneOf:[o({kind:c('Station')}),o({kind:c('Evse'),evse:c(1)}),o({kind:c('Connector'),evse:c(1),connector:c(1)})]};
const attribute=e('Actual','Target','MinSet','MaxSet');
const readItem=o({setting:e(...DEVICE201_SETTINGS),attribute},['setting']);
const writeItem:S={oneOf:[o({setting:c('IndicatorEnabled'),value:bool,attribute},['setting','value']),o({setting:c('OutputLimit'),value:n(100),attribute},['setting','value']),o({setting:c('StartupMode'),value:e('Eco','Normal'),attribute},['setting','value'])]};
const commands:Record<string,S>={Reset:o({kind:c('Reset'),mode:e('Immediate','OnIdle'),target:o({kind:c('Station')})}),Availability:o({kind:c('Availability'),state:e('Operative','Inoperative'),target}),ReadSettings:o({kind:c('ReadSettings'),items:a(readItem,16,1)}),WriteSettings:o({kind:c('WriteSettings'),items:a(writeItem,16,1)})};
const request=(command:S)=>o({title:t(100),description:t(500,0),command});
const commandRequest=request({oneOf:Object.values(commands)});
const step:S={oneOf:[...['Plug','Unplug','BeginCharging','Disconnect','Reconnect'].map(kind=>o({kind:c(kind)})),...['Authorize','Stop'].map(kind=>o({kind:c(kind),alias:key})),o({kind:c('Meter'),energyWh:n(1000000000)})]};
const stepRequest=o({title:t(100),description:t(500,0),step});
const settingExpectation:Record<string,S>={IndicatorEnabled:bool,OutputLimit:n(100),StartupMode:e('Eco','Normal'),ImmutableLabel:c('EV Charging Lab virtual station'),GetItemLimit:c(16),SetItemLimit:c(16),GetByteLimit:c(16384),SetByteLimit:c(16384)};
const predicates:S={oneOf:[o({kind:c('ControlResponse'),expected:e('Accepted','Rejected','Scheduled','PerItem')}),o({kind:c('SettingResult'),ordinal:n(15),expectedStatus:e('Accepted','Rejected','UnknownComponent','UnknownVariable','NotSupportedAttributeType','RebootRequired'),expectedValue:t(2500,0)},['kind','ordinal','expectedStatus']),...['ConfiguredSetting','EffectiveSetting'].flatMap(kind=>Object.entries(settingExpectation).map(([setting,expected])=>o({kind:c(kind),setting:c(setting),expected}))),o({kind:c('Availability'),target,expected:e('Operative','Inoperative')}),o({kind:c('ResetObserved'),expectedEpochDelta:c(1)}),o({kind:c('StepLocal'),expected:e('Applied','Unchanged','Rejected')}),o({kind:c('Delivery'),expected:e('Acknowledged','NotSent','Rejected')}),o({kind:c('Transaction'),expected:o({seqNo:n(255),energyWh:n(1000000000),active:bool,eventType:e('Started','Updated','Ended')})}),o({kind:c('Connection'),expected:o({state:e('Ready','Disconnected'),epochDelta:e(0,1),boot:e('PowerUp','RemoteReset','None')})})]};
const comparison=o({key,title:t(100),description:t(500,0),at:{oneOf:[o({kind:c('Terminal')}),o({kind:c('AfterCase'),caseKey:key})]},predicate:predicates});
const plannedCase=o({key,action:{oneOf:[o({kind:c('Command'),request:commandRequest}),o({kind:c('ManualStep'),request:stepRequest})]},comparisons:a(comparison,8,1)});
export const DEVICE_PLAN_SCHEMA=o({format:c('local-device201-comparison-plan@1'),profile,title:t(100),description:t(500,0),cases:a(plannedCase,64,1)});
const planResource=o({format:c('local-device201-plan-resource@1'),revisionId:id,fingerprint:fp,definition:DEVICE_PLAN_SCHEMA,definitionState:c('Retained'),profile});
const session=o({format:c('local-device201-session-input@1'),profile,stationId:id,sourceSuiteRevisionId:id,extensionRevisionId:c('local-device201-extension@1'),seed:n(2147483647)});
const assessed=o({format:c('local-device201-assessed-session-input@1'),session,comparisonPlanRevisionId:id});
const admission=o({format:c('local-device201-session-admission@1'),profile,protocol:c('OCPP 2.0.1'),baselineId:c('ocpp201-ed4-errata-2026-11-app15'),id,stationId:id,sourceSuiteRevisionId:id,sourceSuiteUse:c('FixtureOnlyNotAuthoredSteps'),admissionState:c('Queued'),ready:c(false),acceptedAt:time,assessment:o({format:c('local-device201-assessment-binding@1'),planRevisionId:id,planFingerprint:fp,requestFingerprint:fp})});
const ids:Record<string,string>={Reset:'deviceControls201.reset',Availability:'deviceControls201.availability',ReadSettings:'deviceControls201.getVariables',WriteSettings:'deviceControls201.setVariables'};
export const DEVICE_COMMAND_BODY_SCHEMAS:Record<string,S>=Object.fromEntries(Object.entries(ids).map(([kind,operation])=>[operation,o({format:c('local-device201-planned-command-intent@1'),caseKey:key,request:request(commands[kind]),confirmation:c('ExecuteOnOwnedLocalVirtualStation')})]));
export const DEVICE_WORKFLOW_BODY_SCHEMAS:Record<string,S>={...DEVICE_COMMAND_BODY_SCHEMAS,'deviceProfile201.initialize':empty,'devicePlans201.create':DEVICE_PLAN_SCHEMA,'deviceTests201.create':assessed,'deviceRuns201.finish':empty};
const controlResponses=Object.fromEntries(Object.values(ids).map(operation=>[operation,o({format:c('local-device201-command-admission@1'),id,runId:id,operation:c(operation),admission:c('OriginalResourceRecorded'),delivery:c('NotReportedByAdmission'),effect:c('NotReportedByAdmission')})]));
export const DEVICE_WORKFLOW_RESPONSE_SCHEMAS:Record<string,S>={...controlResponses,
 'deviceProfile201.initialize':o({format:c('local-device201-profile-initialization@1'),profile,extensionRevisionId:c('local-device201-extension@1'),physicalCapability:c('Unverified')}),
 'devicePlans201.create':planResource,'devicePlans201.get':planResource,
 'devicePlans201.list':o({format:c('local-device201-plan-list@1'),matchedCount:n(2147483647),returnedCount:n(200),truncated:bool,items:a(o({revisionId:id,fingerprint:fp,title:t(100),description:t(500,0),caseCount:n(64),comparisonCount:n(128),recordedAt:time,definitionState:e('Retained','Unavailable')}),200)}),
 'deviceTests201.create':admission,
 'deviceRuns201.get':o({format:c('local-device201-session-metadata@1'),id,stationId:id,profile,state:e('Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'),executionPhase:e(null,'Executing','Cleanup','Finished'),cleanup:e('Pending','Complete','Uncertain'),recordedGate:e('Pending','Passed','Blocked'),createdAt:time,finishedAt:{anyOf:[time,{type:'null'}]},checkpointMetadataKeys:a(key,64),sourceState:e('NotInspected','Expired'),ownerPhase:e('NotAttached','Claiming','Unavailable','Constructed','Starting','Live','Closing','Closed','Uncertain'),physicalCapability:c('Unverified')}),
 'deviceRuns201.finish':o({format:c('local-device201-finish-receipt@1'),id,requested:c('FinishAndEvaluate'),assessment:c('ReadRetainedResultSeparately')})};
