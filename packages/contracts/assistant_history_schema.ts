import {HISTORY_INTENTS} from './assistant_history';
const object=(properties:Record<string,unknown>,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false});
const id={type:'string',pattern:'^[A-Za-z0-9_.-]{1,128}$'},revision={type:'integer',minimum:1},text={type:'string'},bool={type:'boolean'},nil={type:'null'};
const summary=object({id,revision,createdAt:text,updatedAt:text,expiresAt:text});
const answer=object({answer:{type:'string',maxLength:6000},citationIds:{type:'array',maxItems:40,uniqueItems:true,items:text},generated:bool});
const citation=object({id:{type:'string',maxLength:128},path:{type:'string',pattern:'^(?:analytics|runs/[A-Za-z0-9-]{1,64}(?:#frame-[1-9][0-9]{0,18})?)$'},label:{type:'string',maxLength:200}});
const cell={type:['string','number','boolean','null'],maxLength:2000};
const presentation=object({asOf:text,source:{type:'string',maxLength:200},period:{type:'string',maxLength:200},tables:{type:'array',maxItems:1,items:object({title:{type:'string',maxLength:200},columns:{type:'array',maxItems:4,items:text},rows:{type:'array',maxItems:30,items:{type:'array',maxItems:4,items:cell}}})},charts:{type:'array',maxItems:1,items:object({title:{type:'string',maxLength:200},unit:text,values:{type:'array',maxItems:16,items:object({label:text,value:{type:'number'}})}})},denominator:object({included:{type:'integer',minimum:0},available:{type:'integer',minimum:0},limit:{const:30},meaning:text})},['asOf','source','period','tables','charts']);
const turn=object({id,ordinal:{type:'integer',minimum:1},state:{enum:['Draft','Queued','Running','Complete','Failed','Cancelled','Incomplete']},question:{type:'string',maxLength:2000},jobId:{anyOf:[id,nil]},budgetState:{enum:['None','Spent']},answer:{anyOf:[answer,nil]},presentation:{anyOf:[presentation,nil]},citations:{type:'array',maxItems:40,items:citation},reason:{anyOf:[text,nil]},evidenceAvailable:bool});
export const HISTORY_EMPTY=object({});
export const HISTORY_REVISION_BODY=object({revision});
export const HISTORY_TURN_BODY=object({revision,turnId:id});
export const HISTORY_DRAFT_BODY=object({question:{type:'string',minLength:1,maxLength:2000},intent:{enum:HISTORY_INTENTS},runId:{anyOf:[id,nil]},revision},['question','intent','revision']);
const unavailable={const:'Unavailable'};
export const HISTORY_RESPONSE_SCHEMAS:Record<string,Record<string,unknown>>={
 'assistantHistory.status':object({enabled:bool,reason:{anyOf:[{const:'AI_HISTORY_NOT_CONFIGURED'},nil]},volatileDraft:bool,revision:{const:'assistant-history@1'},unit:{const:'admittedAssistantJobs'},providerEnabled:bool,streaming:{const:false},sharing:{const:false},tokenUsage:unavailable,currencyUsage:unavailable}),
 'assistantHistory.list':object({items:{type:'array',maxItems:30,items:summary},limit:{const:30}}),
 'assistantHistory.create':summary,
 'assistantHistory.get':object({...summary.properties,turns:{type:'array',maxItems:30,items:turn},turnsTruncated:bool,readOnly:{const:true},streaming:{const:false},tokenUsage:unavailable,currencyUsage:unavailable}),
 'assistantHistory.draft':object({conversation:summary,turnId:id}),
 'assistantHistory.submit':object({jobId:id,replayed:bool}),
 'assistantHistory.cancel':object({cancelRequested:bool,quotaRefunded:{const:false}}),
 'assistantHistory.delete':object({deleted:{const:true}}),
 'assistantHistory.budget':object({unit:{const:'admittedAssistantJobs'},limit:{type:'integer',minimum:1},spent:{type:'integer',minimum:0},reserved:{const:0},periodStart:text,periodEnd:text,tokenUsage:unavailable,currencyUsage:unavailable})
};
