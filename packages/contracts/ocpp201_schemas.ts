/** Original public control DTOs only. No normative schemas or private code. */
import type {JsonSchema} from './operation_schemas';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE,OCPP201_INTERNAL_ACTIONS as ACTIONS} from './ocpp201_runtime';
const o=(properties:Record<string,JsonSchema>,required=Object.keys(properties)):JsonSchema=>({type:'object',properties,required,additionalProperties:false});
const a=(items:JsonSchema,maxItems=200,minItems=0):JsonSchema=>({type:'array',items,maxItems,minItems});
const n=(schema:JsonSchema):JsonSchema=>({anyOf:[schema,{type:'null'}]});
const c=(value:unknown):JsonSchema=>({const:value});
const e=(values:readonly unknown[]):JsonSchema=>({enum:values});
const s:JsonSchema={type:'string'},b:JsonSchema={type:'boolean'},i:JsonSchema={type:'integer',minimum:0,maximum:Number.MAX_SAFE_INTEGER};
const text=(maxLength:number,minLength=0):JsonSchema=>({type:'string',minLength,maxLength,pattern:'^[^\\u0000-\\u001f\\u007f]*$',...(minLength?{allOf:[{pattern:'\\S'}]}:{})});
const id:JsonSchema={type:'string',minLength:1,maxLength:128,pattern:'^[A-Za-z0-9][A-Za-z0-9_.:@-]*$'};
const stationId:JsonSchema={type:'string',pattern:'^[A-Za-z0-9-]{1,64}$'},alias:JsonSchema={type:'string',pattern:'^[A-Za-z][A-Za-z0-9_-]{0,47}$'},label:JsonSchema={type:'string',pattern:'^[A-Za-z][A-Za-z0-9_-]{0,31}$'};
const sha:JsonSchema={type:'string',pattern:'^[a-f0-9]{64}$'},date:JsonSchema={type:'string',format:'date-time'},digits:JsonSchema={type:'string',pattern:'^[1-9][0-9]{0,18}$'};
const ctx={protocol:c(PROTOCOL),baselineId:c(BASELINE),profile:c(PROFILE)};
const scope=o({workspaceId:id,environmentId:id,runId:id});
const count=n(i),codes=a({type:'string',pattern:'^[A-Z][A-Z0-9_]{0,95}$'},128);
export const ocpp201IfMatchHeaders=o({'If-Match':{type:'string',pattern:'^"(?:[1-9][0-9]{0,8}|1[0-9]{9}|20[0-9]{8}|21[0-3][0-9]{7}|214[0-6][0-9]{6}|2147[0-3][0-9]{5}|21474[0-7][0-9]{4}|214748[0-2][0-9]{3}|2147483[0-5][0-9]{2}|21474836[0-3][0-9]|214748364[0-6])"$'}});
export const ocpp201ModelBody=o({format:c('local-ocpp201-model@1'),...ctx,name:text(100,1),description:text(500),kind:e(['AC','DC','Custom']),maxPowerKw:{type:'number',exclusiveMinimum:0,maximum:1000},connectorType:e(['Type2','CCS2','CHAdeMO','Custom']),vendorName:{type:'string',minLength:1,maxLength:50,pattern:'^[ -~]*[!-~][ -~]*$'},wireModel:{type:'string',minLength:1,maxLength:20,pattern:'^[ -~]*[!-~][ -~]*$'},firmwareVersion:n({type:'string',minLength:1,maxLength:50,pattern:'^[ -~]*[!-~][ -~]*$'})});
ocpp201ModelBody.allOf=[{if:{properties:{kind:c('AC')}},then:{properties:{connectorType:e(['Type2','Custom'])}}},{if:{properties:{kind:c('DC')}},then:{properties:{connectorType:e(['CCS2','CHAdeMO','Custom'])}}}];
const utcDate:JsonSchema={type:'string',format:'date-time',pattern:'^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?Z$'};
const localIdentity=o({alias,decision:e(['Accepted','Blocked','Invalid','Expired','Unknown']),validUntil:n(utcDate),cacheExpiry:n(utcDate),evseIds:n(a(c(1),1,1))});
const fixture=o({format:c('local-ocpp201-reference@1'),profile:c(PROFILE),bootResponses:a(o({status:e(['Accepted','Pending','Rejected']),intervalSeconds:{type:'integer',minimum:0,maximum:86400}}),64,1),identities:a(localIdentity,64),logicalEpoch:utcDate,meterUnit:e(['Wh','kWh']),initialEnergyWh:{type:'integer',minimum:0,maximum:1000000000}});
const stepCommon={id:label,title:text(100,1),description:text(500)};
const step={oneOf:[o({...stepCommon,kind:e(['connect','boot','plug','unplug','begin-charging','suspend','resume','heartbeat','disconnect','reconnect'])}),o({...stepCommon,kind:e(['authorize','stop']),alias}),o({...stepCommon,kind:c('meter'),value:{type:'integer',minimum:0,maximum:1000000000}}),o({...stepCommon,kind:c('advance'),value:{type:'integer',minimum:0,maximum:1000000}})]};
const assertionCommon={id:label,title:text(100,1),description:text(500),afterStep:{type:'integer',minimum:0,maximum:31},required:c(true)};
const assertion={oneOf:[o({...assertionCommon,subject:c('registration'),expected:e(['Unknown','Accepted','Pending','Rejected'])}),o({...assertionCommon,subject:e(['authorized','transaction-active','interrupted']),expected:b}),o({...assertionCommon,subject:e(['event-count','acknowledged-count','queued-count']),expected:{type:'integer',minimum:0,maximum:256}}),o({...assertionCommon,subject:c('energy-wh'),expected:{type:'integer',minimum:0,maximum:1000000000}})]};
export const ocpp201SuiteBody=o({format:c('local-ocpp201-suite@1'),...ctx,name:text(100,1),description:text(500),fixture,steps:a(step,32,1),assertions:a(assertion,32,1)});
export const ocpp201StationBody=o({identity:{type:'string',pattern:'^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$'},modelRevisionId:id,targetRevisionId:id});
export const ocpp201StationRebindBody=o({modelRevisionId:id,targetRevisionId:id});
export const ocpp201RunBody=o({stationId,suiteRevisionId:{type:'string',pattern:'^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$'},seed:{type:'integer',minimum:0,maximum:2147483647}});
export const ocpp201EmptyBody=o({});
export const ocpp201ValidationBody=o({...ctx,action:e(ACTIONS),direction:e(['Request','Response']),payload:{type:'object'}});
const availability=o({state:e(['Available','Unavailable']),reason:n(s)});
const family={revisionId:id,familyId:id,revision:{type:'integer',minimum:1,maximum:10000},parentRevisionId:n(id),name:text(100,1),createdAt:n(date),source:c('Simulated'),...ctx,fingerprint:n(sha),runtimeCompatible:b,availability};
export const ocpp201ModelResource=o({format:c('local-ocpp201-model-resource@1'),...family,definition:n(ocpp201ModelBody),physicalCapability:c('Unverified')});
export const ocpp201SuiteResource=o({format:c('local-ocpp201-suite-resource@1'),...family,definition:n(ocpp201SuiteBody)});
export const ocpp201TargetResource=o({format:c('local-ocpp201-target-resource@1'),revisionId:id,name:text(100,1),kind:c('internal'),...ctx,definition:o({runtime:c('owned-loopback'),protocol:c('ocpp2.0.1'),implementation:c('local-reference201@1'),policy:c('internal-201@1'),baselineId:c(BASELINE),profile:c(PROFILE)}),fingerprint:sha});
export const ocpp201StationResource=o({format:c('local-ocpp201-station-resource@1'),id:stationId,identity:ocpp201StationBody.properties.identity,revision:{type:'integer',minimum:1,maximum:2147483647},modelRevisionId:id,targetRevisionId:id,createdAt:date,archivedAt:n(date),source:c('Simulated'),...ctx,physicalCapability:c('Unverified'),connection:o({source:c('Simulated'),state:e(['NeverConnected','Connecting','Connected','BootPending','BootRejected','Ready','Disconnected','Unknown']),observedAt:n(date),qualification:e(['ObservedInternal','Unverified'])})});
function list(format:string,item:JsonSchema,extra:Record<string,JsonSchema>={}):JsonSchema{return o({format:c(format),...ctx,items:a(item),matchedCount:i,returnedCount:{type:'integer',minimum:0,maximum:200},truncated:b,...extra});}
const states=e(['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped']);
const recorded=o({state:states,gate:e(['Pending','Passed','Blocked']),cleanup:e(['Pending','Complete','Uncertain'])});
const status=e(['Passed','Failed','Inconclusive']);
export const ocpp201TerminalResult=o({format:c('local-ocpp201-run-result@1'),...ctx,recorded:n(recorded),current:o({evaluatedAt:n(date),gate:e(['Passed','Blocked']),reasons:codes}),source:o({state:e(['Available','Expired','Unavailable']),integrity:e(['Verified','Unproven'])}),capture:o({state:e(['Complete','Incomplete']),matchedRequests:count,recoveredTimeouts:count,unclassified:count}),delivery:o({totalCores:count,acknowledged:count,queued:count,disposed:count,unconfirmed:count,activeTransactions:count}),comparisonCoverage:o({planned:count,recorded:count,missing:count,unexpected:count,failed:count,inconclusive:count,unproven:count}),checks:a(o({checkId:label,recordedStatus:status,currentStatus:status,currentReason:n(s)}),32),provenance:o({policy:c('local-ocpp201-result-gate@1'),sourceFingerprint:n(sha),terminalFingerprint:n(sha),wholeInventoryVerified:b}),protocolActionsEnabled:c(false)});
export const ocpp201RunAdmission=o({format:c('local-ocpp201-run-admission@1'),...ctx,id,stationId,suiteRevisionId:id,state:c('Queued'),cleanup:c('Pending'),gate:c('Pending'),createdAt:date});
const validationReference=o({revision:c('local-ocpp201-validation@1'),baseline:c(BASELINE),kind:e(['payload-schema','rpc-error-envelope','unsupported-action']),schemaId:n(s),schemaPath:n(s),schemaSha256:n(sha),buildId:sha,manifestSha256:sha});
// Tuple content is already redacted and independently qualified. This original
// DTO describes retained structure, never a normative action-payload schema.
export const ocpp201Frame=o({scope,sequence:digits,epoch:{type:'string',pattern:'^ocpp201:[1-9][0-9]{0,5}$'},captureOrdinal:digits,direction:e(['out','in']),captureRole:c('Station'),captureStage:e(['Written','Received']),action:text(64,1),wire:{type:'array',minItems:3,maxItems:5},schemaValid:b,schemaFaultCode:n(s),validationReference,capturedAt:date});
export const OCPP201_RESPONSE_SCHEMAS:Record<string,JsonSchema>={
 'models201.list':list('local-ocpp201-model-list@1',ocpp201ModelResource),'models201.get':ocpp201ModelResource,'models201.create':ocpp201ModelResource,'models201.revise':ocpp201ModelResource,
 'suites201.list':list('local-ocpp201-suite-list@1',ocpp201SuiteResource),'suites201.get':ocpp201SuiteResource,'suites201.create':ocpp201SuiteResource,'suites201.revise':ocpp201SuiteResource,
 'targets201.list':o({format:c('local-ocpp201-target-list@1'),...ctx,items:a(ocpp201TargetResource)}),
 'stations201.list':list('local-ocpp201-station-list@1',ocpp201StationResource,{source:c('Simulated'),denominator:c('Active OCPP 2.0.1 stations in the selected environment')}),'stations201.get':ocpp201StationResource,'stations201.create':ocpp201StationResource,'stations201.rebind':ocpp201StationResource,'stations201.archive':ocpp201StationResource,
 'runs201.create':ocpp201RunAdmission
};
const runFields={id,stationId,suiteRevisionId:id,createdAt:n(date),startedAt:n(date),finishedAt:n(date),reason:n({type:'string',pattern:'^[A-Z][A-Z0-9_]{0,95}$'}),bindings:o({modelRevisionId:n(id),targetRevisionId:n(id),suiteRevisionId:id})};
export const ocpp201RunResource=o({format:c('local-ocpp201-run-resource@1'),...ctx,...runFields,result:ocpp201TerminalResult});
export const ocpp201RunList=list('local-ocpp201-run-list@1',o({...runFields,recorded,evidenceState:e(['Pending','Available','Expired','Unavailable']),qualification:c('NotEvaluated')}));
export const ocpp201RunCancellation=o({format:c('local-ocpp201-run-cancellation@1'),...ctx,id,state:states,cancelRequested:b,terminationState:n(e(['Failed','TimedOut','Cancelled','InfrastructureError'])),recordedGate:e(['Pending','Passed','Blocked']),accepted:b});
export const ocpp201FrameDocument=o({format:c('local-ocpp201-frame-document@1'),...ctx,runId:id,items:a(ocpp201Frame,4096),expectedCount:count,returnedCount:i,availability:e(['Available','Incomplete']),reason:n(s)});
export const ocpp201Report=o({format:c('local-ocpp201-report@1'),...ctx,run:ocpp201RunResource,frames:ocpp201FrameDocument});
const schemaCode=e(['ProtocolError','TypeConstraintViolation','OccurrenceConstraintViolation','PropertyConstraintViolation']);
export const ocpp201ValidationVerdict=o({format:c('local-ocpp201-payload-verdict@1'),...ctx,action:e(ACTIONS),direction:e(['Request','Response']),verdict:o({valid:b,code:n(schemaCode),message:s,issues:a(o({keyword:s,path:s,pathAvailable:b,code:schemaCode,message:s}),32),baselineId:c(BASELINE),buildId:sha,schemaId:s,schemaSha256:sha,phase:c('validator-only'),protocolActionsEnabled:c(false)})});
// Safe original retained journal. This is not a normative protocol schema.
const coreId:JsonSchema={type:'string',pattern:'^event-[1-9][0-9]{0,5}$'};
const logicalTransaction:JsonSchema={type:'string',pattern:'^tx-[1-9][0-9]{0,5}$'};
const eventCore=o({format:c('local-ocpp201-event-core@1'),id:coreId,transactionAlias:logicalTransaction,eventType:e(['Started','Updated','Ended']),seqNo:{type:'integer',minimum:0,maximum:255},timestamp:date,triggerReason:e(['Authorized','CablePluggedIn','ChargingStateChanged','MeterValuePeriodic','StopAuthorized','EVDeparted','Deauthorized']),chargingState:e(['EVConnected','Charging','SuspendedEV']),identityAlias:n(alias),stoppedReason:n(e(['Local','EVDisconnected','DeAuthorized'])),samples:a(o({timestamp:date,energyWh:{type:'integer',minimum:0,maximum:1000000000},context:e(['Transaction.Begin','Sample.Periodic','Transaction.End'])}),2)});
const eventAttempt=o({coreId,attemptAlias:{type:'string',pattern:'^attempt-[1-9][0-9]{0,5}$'},ordinal:{type:'integer',minimum:1,maximum:3},epoch:{type:'integer',minimum:1,maximum:1000000},offline:b,wallTimestamp:date,logicalTimestamp:date,outcome:e(['Prepared','Written','Acknowledged','RpcRejected','TimedOut','Unconfirmed']),responsePermission:e(['Accepted','Rejected','Unknown']),sourceFrameSequence:n(digits)});
const journalRef=o({kind:e(['Checkpoint','Fixture','Frame','EventCore','EventAttempt']),id:text(128,1),fingerprint:sha});
const journalScalar:JsonSchema={anyOf:[text(128),b,{type:'integer',minimum:0,maximum:1000000000},{type:'null'}]};
const comparisonState=o({status,reason:n(text(128)),actual:journalScalar});
const journalComparison=o({checkId:label,title:text(100,1),description:text(500),afterStep:{type:'integer',minimum:0,maximum:31},stepId:label,subject:e(['registration','authorized','transaction-active','interrupted','event-count','acknowledged-count','queued-count','energy-wh']),required:c(true),expected:{anyOf:[text(128),b,{type:'integer',minimum:0,maximum:1000000000}]},fingerprint:sha,recorded:comparisonState,current:comparisonState,refs:a(journalRef,8192),diagnostics:o({queuedCount:count,disposedCount:count})});
export const ocpp201JournalDocument=o({format:c('local-ocpp201-journal-document@1'),...ctx,scope,evaluatedAt:date,proof:o({mode:c('TerminalWholeInventory'),policy:c('local-ocpp201-result-gate@1'),sourceIntegrity:c('Verified'),wholeInventoryVerified:c(true),sourceFingerprint:sha,terminalFingerprint:sha,inventoryFingerprint:sha}),result:ocpp201TerminalResult,cores:a(o({coreId,fingerprint:sha,core:eventCore}),256),attempts:a(o({recordId:text(128,1),fingerprint:sha,attempt:eventAttempt}),2304),comparisons:a(journalComparison,32),protocolQualification:c('InternalFiveActionSubset')});
Object.assign(OCPP201_RESPONSE_SCHEMAS,{
 'targets201.list':list('local-ocpp201-target-list@1',ocpp201TargetResource),
 'runs201.list':ocpp201RunList,'runs201.get':ocpp201RunResource,'runs201.cancel':ocpp201RunCancellation,'runs201.frames':ocpp201FrameDocument,'runs201.report':ocpp201Report,'runs201.journal':ocpp201JournalDocument,'protocol201.validate':ocpp201ValidationVerdict
});
