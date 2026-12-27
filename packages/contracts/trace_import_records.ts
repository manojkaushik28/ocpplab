/** Scoped sanitized-envelope records; review is not protocol or test acceptance. */
import type {JsonSchema} from './operation_schemas';
export type TraceImportOperation='traceImports.create'|'traceImports.list'|'traceImports.get'|'traceImports.review'|'traceImports.delete'|'traceImports.export';
export type TraceImportRecord=Readonly<{
 format:'local-offline-trace-record@1';id:string;workspaceId:string;environmentId:string;revision:number;
 state:'Quarantined'|'Reviewed';evidenceState:'Available'|'Expired'|'Deleted';
 protocol:'OCPP1.6J'|'OCPP2.0.1';createdBy:string;createdAt:string;expiresAt:string;
 reviewedBy:string|null;reviewedAt:string|null;deletedAt:string|null;expiredAt:string|null;
 digest:string;byteLength:number;eventCount:number;connections:number;rpcAliases:number;timestampRegressions:number;
 coverage:'EnvelopeAndCorrelationOnly';payloadPolicy:'AllBodiesOmitted';validation:'WireSchemaNotValidated';
 clock:'DeclaredUnverifiedUTC';deviceEffect:'NotEvaluated';testAcceptance:'NotEvaluated';
}>;
export type TraceImportList=Readonly<{items:readonly TraceImportRecord[];limit:200;truncated:boolean}>;
export type TraceImportDetail=Readonly<{record:TraceImportRecord;bundle:string}>;
export const TRACE_IMPORT_ACKNOWLEDGEMENT='EnvelopeAndCorrelationOnly';
// The JSON string wrapper can double every ASCII quote/backslash. This is a
// transport bound only; the strict decoder independently retains its16MiB cap.
export const TRACE_IMPORT_REQUEST_BYTES=2*16*1024*1024+64;

const object=(properties:Record<string,JsonSchema>):JsonSchema=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text:JsonSchema={type:'string',minLength:1,maxLength:128},stamp:JsonSchema={type:'string',minLength:20,maxLength:32},nullableStamp:JsonSchema={type:['string','null'],maxLength:32};
export const traceImportCreateBody=object({bundle:{type:'string',minLength:1,maxLength:16*1024*1024}});
export const traceImportReviewBody=object({acknowledge:{const:TRACE_IMPORT_ACKNOWLEDGEMENT}});
export const traceImportIfMatchHeaders=object({'If-Match':{type:'string',pattern:'^"[1-9][0-9]{0,9}"$'}});
export const traceImportRecordSchema=object({
 format:{const:'local-offline-trace-record@1'},id:{type:'string',pattern:'^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'},workspaceId:text,environmentId:text,revision:{type:'integer',minimum:1},
 state:{enum:['Quarantined','Reviewed']},evidenceState:{enum:['Available','Expired','Deleted']},protocol:{enum:['OCPP1.6J','OCPP2.0.1']},createdBy:text,createdAt:stamp,expiresAt:stamp,reviewedBy:{type:['string','null'],maxLength:128},reviewedAt:nullableStamp,deletedAt:nullableStamp,expiredAt:nullableStamp,
 digest:{type:'string',pattern:'^[a-f0-9]{64}$'},byteLength:{type:'integer',minimum:1,maximum:16*1024*1024},eventCount:{type:'integer',minimum:1,maximum:8192},connections:{type:'integer',minimum:1,maximum:8192},rpcAliases:{type:'integer',minimum:1,maximum:8192},timestampRegressions:{type:'integer',minimum:0,maximum:8191},
 coverage:{const:'EnvelopeAndCorrelationOnly'},payloadPolicy:{const:'AllBodiesOmitted'},validation:{const:'WireSchemaNotValidated'},clock:{const:'DeclaredUnverifiedUTC'},deviceEffect:{const:'NotEvaluated'},testAcceptance:{const:'NotEvaluated'}
});
export const traceImportDetailSchema=object({record:traceImportRecordSchema,bundle:{type:'string',minLength:1,maxLength:16*1024*1024}});
export const traceImportListSchema=object({items:{type:'array',maxItems:200,items:traceImportRecordSchema},limit:{const:200},truncated:{type:'boolean'}});
const event=object({ordinal:{type:'integer',minimum:1,maximum:8192},line:{type:'integer',minimum:2,maximum:8193},connection:{type:'string',pattern:'^connection-[1-9][0-9]*$'},direction:{enum:['StationToCSMS','CSMSToStation']},rpc:{type:'string',pattern:'^rpc-[1-9][0-9]*$'},kind:{enum:['Call','Result','Error']},action:{enum:['BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction','TransactionEvent','Reset','ChangeAvailability','GetVariables','SetVariables',null]},correlation:{enum:['Call','Matched','Orphan','Duplicate']},observedAt:nullableStamp,relativeMicros:{type:['string','null'],maxLength:32},payload:{const:'Omitted'},errorDescription:{const:'Omitted'}});
export const traceImportExportSchema=object({format:{const:'local-offline-trace-envelope@1'},protocol:{enum:['OCPP1.6J','OCPP2.0.1']},coverage:{const:'EnvelopeAndCorrelationOnly'},payloadPolicy:{const:'AllBodiesOmitted'},validation:{const:'WireSchemaNotValidated'},clock:{const:'DeclaredUnverifiedUTC'},events:{type:'array',minItems:1,maxItems:8192,items:event},connections:{type:'integer',minimum:1,maximum:8192},rpcAliases:{type:'integer',minimum:1,maximum:8192},timestampRegressions:{type:'integer',minimum:0,maximum:8191}});
export const TRACE_IMPORT_RESPONSE_SCHEMAS:Record<TraceImportOperation,JsonSchema>={
 'traceImports.create':traceImportRecordSchema,'traceImports.list':traceImportListSchema,'traceImports.get':traceImportDetailSchema,'traceImports.review':traceImportRecordSchema,'traceImports.delete':traceImportRecordSchema,'traceImports.export':traceImportExportSchema
};
