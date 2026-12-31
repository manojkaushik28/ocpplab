import {HISTORY_EMPTY,HISTORY_REVISION_BODY,HISTORY_TURN_BODY,HISTORY_DRAFT_BODY} from './assistant_history_schema';
import {deploymentPlanBody, deploymentCreateBody, deploymentChangeBody} from './fleet_deployment_schemas';
import {traceImportCreateBody,traceImportReviewBody,traceImportIfMatchHeaders} from './trace_import_records';
import {tracePayloadCreateBody,tracePayloadReviewBody} from './trace_payload_records';
import {DEVICE_WORKFLOW_BODY_SCHEMAS} from './ocpp201_device_workflow_schema';
import {testTariffBody,testAssociationBody,priceRetirementBody,authoredPricePreviewBody,costPreviewBody,costCreateBody} from './test_price_schemas';
import {CI_TRIGGER_SCHEMA} from './triggers';
import {ocpp201ModelBody,ocpp201SuiteBody,ocpp201StationBody,ocpp201StationRebindBody,ocpp201RunBody,ocpp201EmptyBody,ocpp201ValidationBody,ocpp201IfMatchHeaders} from './ocpp201_schemas';
// This catalog describes implemented environment operations, not planned features.
import { OPERATION_RESPONSE_SCHEMAS, ERROR_SCHEMA, runStates, suiteBody,modelBody,inputValues,catalogCaseInput,siteCreateBody,siteUpdateBody,siteAssignmentBody,authorizationBody,type JsonSchema } from './operation_schemas';
import { transactionStates } from './session_states';
export const CATALOG_REVISION = 'local-v1.34';
export const SUPPORTED_CLIENT_REVISIONS = ['v1','local-v1.2','local-v1.3','local-v1.4','local-v1.5','local-v1.6','local-v1.7','local-v1.8','local-v1.9','local-v1.10','local-v1.11','local-v1.12','local-v1.13','local-v1.14','local-v1.15','local-v1.16','local-v1.17','local-v1.18','local-v1.19','local-v1.20','local-v1.21','local-v1.22','local-v1.23','local-v1.24','local-v1.25','local-v1.26','local-v1.27','local-v1.28','local-v1.29','local-v1.30','local-v1.31','local-v1.32','local-v1.33',CATALOG_REVISION];
export type Capability = 'read' | 'write' | 'export';
export type Operation = { id: string; method: string; path: string; capability: Capability;
  title: string; paginated?: boolean; idempotency?: boolean; body?: Record<string, unknown>; query?: string[];
  headers?:JsonSchema;
  successStatus:number; response:JsonSchema; errors:JsonSchema; querySchema:JsonSchema; asynchronous:boolean };
const object = (properties: Record<string,unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });
const text = { type: 'string', minLength: 1, maxLength: 128 };
const RELEASED: Omit<Operation,'successStatus'|'response'|'errors'|'querySchema'|'asynchronous'>[] = [
 {id:'assistantHistory.status',method:'GET',path:'assistant/conversations/status',capability:'read',title:'Read private history configuration availability'},
 {id:'assistantHistory.budget',method:'GET',path:'assistant/conversations/budget',capability:'read',title:'Read your explicitly configured admitted-job quota'},
 {id:'assistantHistory.list',method:'GET',path:'assistant/conversations',capability:'read',title:'List your recent conversations in this scope'},
 {id:'assistantHistory.create',method:'POST',path:'assistant/conversations',capability:'write',title:'Create an owner-only conversation under configured retention',body:HISTORY_EMPTY,idempotency:true},
 {id:'assistantHistory.get',method:'GET',path:'assistant/conversations/{id}',capability:'read',title:'Read your redacted history with current citation authorization'},
 {id:'assistantHistory.draft',method:'POST',path:'assistant/conversations/{id}/draft',capability:'write',title:'Save a redacted question at the expected revision',body:HISTORY_DRAFT_BODY,idempotency:true},
 {id:'assistantHistory.submit',method:'POST',path:'assistant/conversations/{id}/submit',capability:'write',title:'Admit the original draft under configured job quota and current source guards',body:HISTORY_TURN_BODY,idempotency:true},
 {id:'assistantHistory.cancel',method:'POST',path:'assistant/conversations/{id}/cancel',capability:'write',title:'Cancel your original draft or pending job without refund fiction',body:HISTORY_TURN_BODY},
 {id:'assistantHistory.delete',method:'POST',path:'assistant/conversations/{id}/delete',capability:'write',title:'Tombstone your conversation and clear retained content',body:HISTORY_REVISION_BODY},
 {id:'fleetDeployments.preview',method:'POST',path:'fleet/deployments/preview',capability:'read',title:'Preview a local fleet deployment',body:deploymentPlanBody},
 {id:'fleetDeployments.create',method:'POST',path:'fleet/deployments',capability:'write',title:'Create a local fleet deployment',body:deploymentCreateBody,idempotency:true},
 {id:'fleetDeployments.get',method:'GET',path:'fleet/deployments/{id}',capability:'read',title:'Get a local fleet deployment'},
 {id:'fleetDeployments.pause',method:'POST',path:'fleet/deployments/{id}/pause',capability:'write',title:'Pause a local fleet deployment',body:deploymentChangeBody},
 {id:'fleetDeployments.resume',method:'POST',path:'fleet/deployments/{id}/resume',capability:'write',title:'Resume a local fleet deployment',body:deploymentChangeBody},
 {id:'fleetDeployments.stop',method:'POST',path:'fleet/deployments/{id}/stop',capability:'write',title:'Stop a local fleet deployment',body:deploymentChangeBody},
 {id:'fleetDeployments.retry',method:'POST',path:'fleet/deployments/{id}/retry',capability:'write',title:'Retry a local fleet deployment',body:deploymentChangeBody},
 {id:'traceImports.validateCreate',method:'POST',path:'trace-imports/validated',capability:'write',title:'Validate a transient local trace and quarantine sanitized fields',idempotency:true,body:tracePayloadCreateBody},
 {id:'traceImports.projection',method:'GET',path:'trace-imports/{id}/projection',capability:'read',title:'Read selected sanitized fields and local payload checks'},
 {id:'traceImports.reviewProjection',method:'POST',path:'trace-imports/{id}/projection/review',capability:'write',title:'Acknowledge selected fields and limited local payload checks',body:tracePayloadReviewBody,headers:traceImportIfMatchHeaders},
 {id:'traceImports.exportProjection',method:'GET',path:'trace-imports/{id}/projection/export',capability:'export',title:'Export reviewed sanitized fields and local payload checks'},
 {id:'traceImports.create',method:'POST',path:'trace-imports',capability:'write',title:'Quarantine a sanitized offline trace envelope',idempotency:true,body:traceImportCreateBody},
 {id:'traceImports.list',method:'GET',path:'trace-imports',capability:'read',title:'List scoped sanitized offline trace imports'},
 {id:'traceImports.get',method:'GET',path:'trace-imports/{id}',capability:'read',title:'Read a retained sanitized offline trace import'},
 {id:'traceImports.review',method:'POST',path:'trace-imports/{id}/review',capability:'write',title:'Acknowledge envelope-only offline trace review',body:traceImportReviewBody,headers:traceImportIfMatchHeaders},
 {id:'traceImports.delete',method:'DELETE',path:'trace-imports/{id}',capability:'write',title:'Delete scoped offline trace payload',headers:traceImportIfMatchHeaders},
 {id:'traceImports.export',method:'GET',path:'trace-imports/{id}/export',capability:'export',title:'Export sanitized offline trace envelope only'},

 {id:'deviceProfile201.initialize',method:'POST',path:'ocpp201-device/profile/initialize',capability:'write',title:'Initialize the original approved local device profile',body:DEVICE_WORKFLOW_BODY_SCHEMAS['deviceProfile201.initialize'],idempotency:true},
 {id:'devicePlans201.create',method:'POST',path:'ocpp201-device/plans',capability:'write',title:'Save an immutable authored device comparison plan',body:DEVICE_WORKFLOW_BODY_SCHEMAS['devicePlans201.create'],idempotency:true},
 {id:'devicePlans201.list',method:'GET',path:'ocpp201-device/plans',capability:'read',title:'List scoped original device comparison plans'},
 {id:'devicePlans201.get',method:'GET',path:'ocpp201-device/plans/{id}',capability:'read',title:'Read an original immutable device comparison plan'},
 {id:'deviceTests201.create',method:'POST',path:'ocpp201-device/tests',capability:'write',title:'Admit a local device session bound to an authored command plan',body:DEVICE_WORKFLOW_BODY_SCHEMAS['deviceTests201.create'],idempotency:true},
 {id:'deviceRuns201.get',method:'GET',path:'ocpp201-device/runs/{id}',capability:'read',title:'Read recorded local device session metadata, separate from proof'},
 {id:'deviceRuns201.finish',method:'POST',path:'ocpp201-device/runs/{id}/finish',capability:'write',title:'Close the original local device session and independently evaluate retained evidence',body:DEVICE_WORKFLOW_BODY_SCHEMAS['deviceRuns201.finish']},
 {id:'deviceControls201.reset',method:'POST',path:'ocpp201-device/runs/{id}/controls/reset',capability:'write',title:'Confirm and dispatch an original local Reset case',body:DEVICE_WORKFLOW_BODY_SCHEMAS['deviceControls201.reset'],idempotency:true},
 {id:'deviceControls201.availability',method:'POST',path:'ocpp201-device/runs/{id}/controls/availability',capability:'write',title:'Confirm and dispatch an original local ChangeAvailability case',body:DEVICE_WORKFLOW_BODY_SCHEMAS['deviceControls201.availability'],idempotency:true},
 {id:'deviceControls201.getVariables',method:'POST',path:'ocpp201-device/runs/{id}/controls/get-variables',capability:'write',title:'Confirm and dispatch an original local GetVariables case',body:DEVICE_WORKFLOW_BODY_SCHEMAS['deviceControls201.getVariables'],idempotency:true},
 {id:'deviceControls201.setVariables',method:'POST',path:'ocpp201-device/runs/{id}/controls/set-variables',capability:'write',title:'Confirm and dispatch an original local SetVariables case',body:DEVICE_WORKFLOW_BODY_SCHEMAS['deviceControls201.setVariables'],idempotency:true},
 {id:'deviceResults201.journal',method:'GET',path:'ocpp201-device/runs/{id}/journal',capability:'read',title:'Read the complete retained device journal under current exact access'},
 { id:'environment.get',method:'GET',path:'',capability:'read',title:'Read workspace environment and current access' },
 { id:'fleet.stations',method:'GET',path:'inventory/stations',capability:'read',title:'Query source-separated fleet inventory and availability',paginated:true,query:['source','q','connection','modelRevisionId','targetRevisionId','siteId','tag','sort','limit','cursor'] },
 { id:'stations.list',method:'GET',path:'stations',capability:'read',title:'List virtual stations',paginated:true,query:['limit','cursor','identity'] },
 { id:'testtariffs.list',method:'GET',path:'test-tariffs',capability:'read',title:'Query original test tariff revisions and source availability',query:['store', 'q'] },
 { id:'testtariffs.get',method:'GET',path:'test-tariffs/{id}',capability:'read',title:'Inspect an immutable test tariff revision' },
 { id:'testtariffs.create',method:'POST',path:'test-tariffs',capability:'write',title:'Save an original test tariff revision',body:testTariffBody,idempotency:true },
 { id:'testtariffs.revise',method:'POST',path:'test-tariffs/{id}/revisions',capability:'write',title:'Revise a test tariff from its current parent',body:testTariffBody,idempotency:true },
 { id:'testtariffs.retire',method:'POST',path:'test-tariffs/{id}/retire',capability:'write',title:'Append retirement without rewriting historical tariff evidence',body:priceRetirementBody,idempotency:true },
 { id:'testtariffassociations.list',method:'GET',path:'test-tariff-associations',capability:'read',title:'Query original test association revisions and source availability',query:['store', 'q', 'stationId'] },
 { id:'testtariffassociations.get',method:'GET',path:'test-tariff-associations/{id}',capability:'read',title:'Inspect an immutable test association revision' },
 { id:'testtariffassociations.create',method:'POST',path:'test-tariff-associations',capability:'write',title:'Save an original test association revision',body:testAssociationBody,idempotency:true },
 { id:'testtariffassociations.revise',method:'POST',path:'test-tariff-associations/{id}/revisions',capability:'write',title:'Revise a test association from its current parent',body:testAssociationBody,idempotency:true },
 { id:'testtariffassociations.retire',method:'POST',path:'test-tariff-associations/{id}/retire',capability:'write',title:'Append retirement without rewriting historical association evidence',body:priceRetirementBody,idempotency:true },
 { id:'testtariffs.validate',method:'POST',path:'test-tariffs/validate',capability:'read',title:'Validate a synthetic tariff without saving or dispatching',body:testTariffBody },
 { id:'testtariffs.preview',method:'POST',path:'test-tariffs/preview',capability:'read',title:'Calculate an authored exact-decimal example without claiming session evidence',body:authoredPricePreviewBody },
 { id:'sessioncost.preview',method:'POST',path:'session-history/{id}/cost-preview',capability:'read',title:'Preview a retrospective retained-session test estimate with explicit Unknown states',body:costPreviewBody },
 { id:'sessioncost.create',method:'POST',path:'session-history/{id}/cost-estimates',capability:'write',title:'Seal an exact reviewed retained-session cost observation',body:costCreateBody,idempotency:true },
 { id:'sessioncost.list',method:'GET',path:'session-history/{id}/cost-estimates',capability:'read',title:'Inspect bounded immutable session cost estimate metadata' },
 { id:'sessioncost.get',method:'GET',path:'session-cost-estimates/{id}',capability:'read',title:'Read an original sealed retrospective test estimate' },
 { id:'sessioncost.export',method:'GET',path:'session-cost-estimates/{id}/export',capability:'export',title:'Export entitled retained test-cost evidence' },
 { id:'authorizationcatalog.list',method:'GET',path:'authorization-catalogs',capability:'read',title:'Inspect source-separated synthetic authorization revisions',query:['store','q'] },
 { id:'authorizationcatalog.get',method:'GET',path:'authorization-catalogs/{id}',capability:'read',title:'Read an immutable synthetic authorization revision' },
 { id:'authorizationcatalog.validate',method:'POST',path:'authorization-catalogs/validate',capability:'read',title:'Validate project test aliases without saving or dispatching',body:authorizationBody },
 { id:'authorizationcatalog.create',method:'POST',path:'authorization-catalogs',capability:'write',title:'Save an immutable synthetic station-test authorization catalog',idempotency:true,body:authorizationBody },
 { id:'authorizationcatalog.revise',method:'POST',path:'authorization-catalogs/{id}/revisions',capability:'write',title:'Save a new synthetic authorization revision from the current parent',idempotency:true,body:authorizationBody },
 { id:'authorizationstate.get',method:'GET',path:'runs/{id}/authorization',capability:'read',title:'Inspect retained run-owned authorization/cache observations and fixture reset journal' },
 { id:'stationinvestigation.get',method:'GET',path:'stations/{id}/investigation',capability:'read',title:'Inspect declared virtual configuration, current connection observations and retained station evidence' },
 { id:'stations.get',method:'GET',path:'stations/{id}',capability:'read',title:'Read a virtual station' },
 { id:'stations.create',method:'POST',path:'stations',capability:'write',title:'Create a virtual station configuration',idempotency:true,
   body:object({identity:text,modelRevisionId:text,targetRevisionId:text},['identity','modelRevisionId','targetRevisionId']) },
 { id:'modelcatalog.list',method:'GET',path:'model-catalog',capability:'read',title:'Discover project-original simulator templates and source claims',query:['q','kind','connectorType','publisher','protocol'] },
 { id:'modelcatalog.get',method:'GET',path:'model-catalog/{id}',capability:'read',title:'Inspect an unchanged original simulator template revision' },
 { id:'modelcatalog.create',method:'POST',path:'model-catalog/{id}/models',capability:'write',title:'Create an immutable model from an unchanged original template',idempotency:true,body:object({catalogRevision:{const:'evlab-original-models@1'},itemRevision:{const:1}},['catalogRevision','itemRevision']) },
 { id:'models.list',method:'GET',path:'models',capability:'read',title:'List saved station model revisions' },
 { id:'models.get',method:'GET',path:'models/{id}',capability:'read',title:'Read an immutable station model revision' },
 { id:'models.create',method:'POST',path:'models',capability:'write',title:'Create an original single-connector AC/DC/custom model',idempotency:true,body:object({name:text,kind:{enum:['AC','DC','Custom']},maxPowerKw:{type:'number',exclusiveMinimum:0,maximum:1000},connectorType:{enum:['Type2','CCS2','CHAdeMO','Custom']}},['name','kind','maxPowerKw','connectorType']) },
 { id:'models.revise',method:'POST',path:'models/{id}/revisions',capability:'write',title:'Save a new model revision without changing existing stations',idempotency:true,body:object({name:text,kind:{enum:['AC','DC','Custom']},maxPowerKw:{type:'number',exclusiveMinimum:0,maximum:1000},connectorType:{enum:['Type2','CCS2','CHAdeMO','Custom']}},['name','kind','maxPowerKw','connectorType']) },
 { id:'sites.list',method:'GET',path:'sites',capability:'read',title:'Query private virtual sites, source availability and current personal context',paginated:true,query:['source','q','countryCode','operatorLabel','hasCoordinates','favoritesOnly','connection','includeArchived','sort','limit','cursor'] },
 { id:'sites.get',method:'GET',path:'sites/{id}',capability:'read',title:'Inspect current site revision, supplied location and assignments' },
 { id:'sites.create',method:'POST',path:'sites',capability:'write',title:'Create a private virtual site with optional supplied grouping/location',idempotency:true,body:siteCreateBody },
 { id:'sites.update',method:'PATCH',path:'sites/{id}',capability:'write',title:'Change, archive or restore a site using its current revision',idempotency:true,body:siteUpdateBody },
 { id:'stations.assignsite',method:'POST',path:'stations/site-assignment',capability:'write',title:'Atomically assign or unassign an explicit revision-checked station selection',idempotency:true,body:siteAssignmentBody },
 { id:'stations.update',method:'PATCH',path:'stations/{id}',capability:'write',title:'Assign site/tags or archive an idle station using its current revision',body:object({revision:{type:'integer',minimum:1},siteId:{type:['string','null']},tags:{type:'array',maxItems:12,items:text},archived:{type:'boolean'}},['revision']) },
 { id:'suites.validate',method:'POST',path:'suites/validate',capability:'read',title:'Validate a bounded typed suite without saving or dispatching',body:suiteBody },
 { id:'suites.get',method:'GET',path:'suites/{id}',capability:'read',title:'Read an immutable suite revision' },
 { id:'targets.get',method:'GET',path:'targets/{id}',capability:'read',title:'Read a sealed internal target revision' },
 { id:'targets.list',method:'GET',path:'targets',capability:'read',title:'List internal target revisions' },
 { id:'suites.list',method:'GET',path:'suites',capability:'read',title:'List immutable test suite revisions',paginated:true,query:['limit','cursor'] },
 { id:'suites.create',method:'POST',path:'suites',capability:'write',title:'Save an immutable bounded test suite',idempotency:true,
   body:object({name:text,steps:{type:'array',minItems:1,maxItems:32,items:object({kind:{enum:['connect','heartbeat','authorize','local-start','meter','local-stop','assert-energy','wait']},value:{type:'integer',minimum:0,maximum:1000000},expect:{enum:['Accepted','Pending','Rejected','Invalid','Blocked']}},['kind'])},reference:object({bootStatus:{enum:['Accepted','Pending','Rejected']},authorizeStatus:{enum:['Accepted','Invalid','Blocked']}})},['name','steps']) },
 { id:'suites.revise',method:'POST',path:'suites/{id}/revisions',capability:'write',title:'Save a new immutable suite revision',idempotency:true,body:object({name:text,steps:{type:'array',minItems:1,maxItems:32},reference:{type:'object'}},['name','steps']) },
 { id:'runs.list',method:'GET',path:'runs',capability:'read',title:'List test runs',paginated:true,query:['limit','cursor'] },
 { id:'runs.create',method:'POST',path:'runs',capability:'write',title:'Admit an internal charging test run',idempotency:true,
   body:object({stationId:text,suiteRevisionId:text,seed:{type:'integer',minimum:0,maximum:2147483647},inputs:inputValues,caseId:{type:'string',pattern:'^[A-Za-z][A-Za-z0-9_-]{0,31}$'},caseSelection:{const:'none'},trigger:CI_TRIGGER_SCHEMA,catalogCase:catalogCaseInput,authorizationSelection:object({catalogRevisionId:text,alias:{type:'string',pattern:'^[Ll][Aa][Bb]_[A-Za-z0-9_]{1,16}$'}},['catalogRevisionId','alias'])},['stationId','suiteRevisionId','seed']) },
 { id:'cases.list',method:'GET',path:'cases',capability:'read',title:'Inspect original local regression cases and manual requirements' },
 { id:'cases.results',method:'GET',path:'cases/{id}/results',capability:'read',title:'Separate the latest case run from historical evidence' },
 { id:'runs.get',method:'GET',path:'runs/{id}',query:['includeEvidence'],capability:'read',title:'Read run outcome, cleanup, gate and checks' },
 { id:'runs.frames',method:'GET',path:'runs/{id}/frames',capability:'read',title:'Read redacted captured protocol frames' },
 { id:'runs.cancel',method:'POST',path:'runs/{id}/cancel',capability:'write',title:'Request explicit run cancellation',body:object({}) },
 { id:'runs.report',method:'GET',path:'runs/{id}/report',capability:'export',title:'Download authorized evidence as JSON or JUnit',query:['format'] },
 { id:'traces.list',method:'GET',path:'traces',capability:'read',title:'Search scoped redacted protocol traces',paginated:true,query:['limit','cursor','action','runId','stationId','messageId','epoch','direction','from','to','schemaValid'] },
 { id:'schedules.list',method:'GET',path:'schedules',capability:'read',title:'Read local schedules and their tick/run history' },
 { id:'schedules.create',method:'POST',path:'schedules',capability:'write',title:'Create a bounded non-overlapping schedule using your write grant',idempotency:true,body:object({name:text,stationId:text,suiteRevisionId:text,seed:{type:'integer',minimum:0,maximum:2147483647},credentialId:text,intervalSeconds:{type:'integer',minimum:60,maximum:86400}},['name','stationId','suiteRevisionId','seed','credentialId','intervalSeconds']) },
 { id:'schedules.update',method:'PATCH',path:'schedules/{id}',capability:'write',title:'Enable or disable a schedule using its current revision',body:object({enabled:{type:'boolean'},revision:{type:'integer',minimum:1}},['enabled','revision']) },
 { id:'events.list',method:'GET',path:'events',capability:'read',title:'Resume durable scoped run events',query:['after','cursor','limit','runId'] },
 { id:'runs.events',method:'GET',path:'runs/{id}/events',capability:'read',title:'Resume one run event feed',query:['after','cursor','limit'] },
 { id:'operations.get',method:'GET',path:'operations/{id}',capability:'read',title:'Poll an admitted run operation' },
 { id:'analytics.get',method:'GET',path:'analytics',capability:'read',title:'Read actual run outcomes, current gates and daily activity' },
 { id:'sessions.list',method:'GET',path:'sessions',capability:'read',title:'Read retained virtual charging-session evidence' },
 { id:'sessionhistory.list',method:'GET',path:'session-history',capability:'read',title:'Page retained original virtual session attempts with explicit denominators',paginated:true,query:['stationId','runId','runState','transactionState','from','to','limit','cursor'] },
 { id:'sessionhistory.get',method:'GET',path:'session-history/{id}',capability:'read',title:'Inspect one original session attempt and acknowledged measurements',query:['from','to'] },
 { id:'sessionhistory.export',method:'GET',path:'session-history/{id}/export',capability:'export',title:'Export entitled original session measurements as JSON',query:['from','to'] },
 { id:'health.get',method:'GET',path:'health',capability:'read',title:'Read observed worker and protocol health' },
 { id:'retention.get',method:'GET',path:'retention',capability:'read',title:'Read policy and retention activity' },
 { id:'protocol.actions',method:'GET',path:'protocol/actions',capability:'read',title:'Read private offline action forms and original synthetic examples' },
 { id:'protocol.validate',method:'POST',path:'protocol/validate',capability:'read',title:'Validate an OCPP frame offline',body:object({frame:{type:'array'},action:text},['frame']) },
 { id:'models201.list',method:'GET',path:'ocpp201/models',capability:'read',title:'List independent OCPP 2.0.1 model revisions' },
 { id:'models201.get',method:'GET',path:'ocpp201/models/{id}',capability:'read',title:'Read an original OCPP 2.0.1 model revision' },
 { id:'models201.create',method:'POST',path:'ocpp201/models',capability:'write',title:'Save an original OCPP 2.0.1 model',idempotency:true,body:ocpp201ModelBody },
 { id:'models201.revise',method:'POST',path:'ocpp201/models/{id}/revisions',capability:'write',title:'Revise an original OCPP 2.0.1 model',idempotency:true,body:ocpp201ModelBody },
 { id:'targets201.list',method:'GET',path:'ocpp201/targets',capability:'read',title:'List selected internal OCPP 2.0.1 targets' },
 { id:'stations201.list',method:'GET',path:'ocpp201/stations',capability:'read',title:'List independent virtual OCPP 2.0.1 stations' },
 { id:'stations201.get',method:'GET',path:'ocpp201/stations/{id}',capability:'read',title:'Read original OCPP 2.0.1 station connection evidence' },
 { id:'stations201.create',method:'POST',path:'ocpp201/stations',capability:'write',title:'Create a virtual OCPP 2.0.1 station',idempotency:true,body:ocpp201StationBody },
 { id:'stations201.rebind',method:'POST',path:'ocpp201/stations/{id}/rebind',capability:'write',title:'Rebind an idle OCPP 2.0.1 station at its expected revision',idempotency:true,body:ocpp201StationRebindBody,headers:ocpp201IfMatchHeaders },
 { id:'stations201.archive',method:'POST',path:'ocpp201/stations/{id}/archive',capability:'write',title:'Archive an idle OCPP 2.0.1 station at its expected revision',idempotency:true,body:ocpp201EmptyBody,headers:ocpp201IfMatchHeaders },
 { id:'suites201.list',method:'GET',path:'ocpp201/suites',capability:'read',title:'List independent OCPP 2.0.1 suite revisions' },
 { id:'suites201.get',method:'GET',path:'ocpp201/suites/{id}',capability:'read',title:'Read an original typed OCPP 2.0.1 suite revision' },
 { id:'suites201.create',method:'POST',path:'ocpp201/suites',capability:'write',title:'Save an original typed OCPP 2.0.1 suite',idempotency:true,body:ocpp201SuiteBody },
 { id:'suites201.revise',method:'POST',path:'ocpp201/suites/{id}/revisions',capability:'write',title:'Revise an original typed OCPP 2.0.1 suite',idempotency:true,body:ocpp201SuiteBody },
 { id:'runs201.list',method:'GET',path:'ocpp201/runs',capability:'read',title:'List recorded OCPP 2.0.1 run metadata without qualifying evidence' },
 { id:'runs201.get',method:'GET',path:'ocpp201/runs/{id}',capability:'read',title:'Verify retained original OCPP 2.0.1 run evidence' },
 { id:'runs201.create',method:'POST',path:'ocpp201/runs',capability:'write',title:'Admit a selected internal OCPP 2.0.1 run',idempotency:true,body:ocpp201RunBody },
 { id:'runs201.cancel',method:'POST',path:'ocpp201/runs/{id}/cancel',capability:'write',title:'Request cancellation of an owned OCPP 2.0.1 run',body:ocpp201EmptyBody },
 { id:'runs201.frames',method:'GET',path:'ocpp201/runs/{id}/frames',capability:'read',title:'Read original redacted OCPP 2.0.1 frame evidence' },
 { id:'runs201.journal',method:'GET',path:'ocpp201/runs/{id}/journal',capability:'read',title:'Read independently verified terminal event, attempt and comparison journal' },
 { id:'runs201.report',method:'GET',path:'ocpp201/runs/{id}/report',capability:'export',title:'Export entitled original OCPP 2.0.1 evidence as JSON' },
 { id:'protocol201.validate',method:'POST',path:'ocpp201/protocol/validate',capability:'read',title:'Validate a selected OCPP 2.0.1 action payload without dispatch',body:ocpp201ValidationBody }
];
export const OPERATIONS:Operation[]=RELEASED.map(source=>{
 const response=OPERATION_RESPONSE_SCHEMAS[source.id];
 if(!response)throw new Error('Released operation has no response contract: '+source.id);
 const op={...source};
 if(['suites.create','suites.revise'].includes(op.id))op.body=suiteBody;
 if(['models.create','models.revise'].includes(op.id))op.body=modelBody;
 if(op.id==='sites.create')op.body=siteCreateBody;if(op.id==='sites.update')op.body=siteUpdateBody;if(op.id==='stations.assignsite')op.body=siteAssignmentBody;
 const properties:Record<string,unknown>={};for(const name of op.query || [])properties[name]={type:'string'};
 if(op.id==='fleet.stations'){
  properties.source={enum:['Simulated','Physical','Proxy','All']};properties.connection={enum:['','NeverConnected','Connected','Connecting','BootPending','BootRejected','Ready','Disconnected','Unknown']};properties.sort={enum:['created-asc','created-desc','identity-asc','identity-desc']};
  properties.limit={type:'string',pattern:'^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|200)$'};for(const name of ['q','modelRevisionId','targetRevisionId','siteId','tag','cursor'])properties[name]={type:'string',maxLength:name==='q'||name==='cursor'?64:name==='tag'?32:128,pattern:'^[^\\u0000-\\u001f\\u007f]*$'};
 }
 if(op.id==='sites.list'){
  for(const name of ['hasCoordinates','favoritesOnly','includeArchived'])properties[name]={enum:['true','false',...(name==='hasCoordinates'?['']:[])]};properties.source={enum:['Simulated','Managed','All']};properties.sort={enum:['created-asc','created-desc','name-asc','name-desc']};properties.connection={enum:['','NeverConnected','Connected','Connecting','BootPending','BootRejected','Ready','Disconnected','Unknown']};properties.limit={type:'string',pattern:'^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|200)$'};
  for(const name of ['q','countryCode','operatorLabel','cursor'])properties[name]={type:'string',maxLength:name==='countryCode'?12:name==='cursor'?64:120,pattern:'^[^\\u0000-\\u001f\\u007f]*$'};
 }
 if(op.id.startsWith('sessionhistory.')){for(const name of op.query || [])properties[name]={type:'string',maxLength:['from','to'].includes(name)?30:name==='limit'?3:64,pattern:'^[^\\u0000-\\u001f\\u007f]*$'};if(op.id==='sessionhistory.list')properties.limit={type:'string',pattern:'^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|200)$'};}
 if(op.id==='sessionhistory.list'){
  properties.runState={type:'string',enum:runStates};
  properties.transactionState={type:'string',enum:transactionStates};
 }
 return {...op,successStatus:(['runs.create','runs201.create','deviceTests201.create','fleetDeployments.create','assistantHistory.submit'].includes(op.id)||op.id.startsWith('deviceControls201.'))?202:op.id==='traceImports.validateCreate'||op.id==='deviceProfile201.initialize'||op.id.endsWith('.create') || op.id.endsWith('.revise')?201:200,
  response,errors:ERROR_SCHEMA,querySchema:{type:'object',properties,additionalProperties:false},asynchronous:['runs.create','runs201.create','deviceTests201.create','fleetDeployments.create','assistantHistory.submit'].includes(op.id)||op.id.startsWith('deviceControls201.')};
});
export function operationFor(method: string, suffix: string): Operation | undefined {
 return OPERATIONS.find(op => op.method === method && new RegExp('^'+op.path.replace('{id}','[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}')+'$').test(suffix));
}
export function catalog(): unknown { return { revision:CATALOG_REVISION,apiVersion:'v1',scope:'workspace/environment',operations:OPERATIONS,
 supportedClientRevisions:SUPPORTED_CLIENT_REVISIONS,eventResume:'Use opaque nextAfter/nextCursor; after=0 starts retained history; after=now establishes a cursor before refreshing the snapshot.',
 exclusions:{account:'Human OIDC only',membership:'Administrator UI/API only',credentials:'Human MFA only',retentionSweep:'Administrator only',webhooks:'Human Administrator MFA only; owner-approved local destination aliases',caseReviews:'Human Administrator MFA only; independent review and append-only withdrawal',siteFavorites:'Human-only personal setting; Viewer may change their own preference without operational write access; machine favorite state is unavailable',mcpWrites:'Disabled'},
 errorSchema:{error:{code:'string',message:'string',fieldErrors:'object',retryable:'boolean',requestId:'string'}},
 retryPolicy:'No automatic mutation retry; reuse the original idempotency key for an uncertain admission.' }; }
