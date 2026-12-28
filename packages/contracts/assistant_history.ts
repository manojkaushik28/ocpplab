/** Local owner-only history. No provider credential, shared context or write tool. */
export const HISTORY_REVISION='assistant-history@1';
export const HISTORY_INTENTS=['run-explanation','fleet-summary','recent-failures','sessions'] as const;
export type HistoryIntent=typeof HISTORY_INTENTS[number];
export type HistoryPolicy={revision:string;retentionSeconds:number;periodStart:string;periodEnd:string;callLimit:number;unit:'admittedAssistantJobs'};
export class HistoryInputError extends Error {constructor(){super('HISTORY_INPUT_INVALID');}}
const bad=():never=>{throw new HistoryInputError();};
export function closed(value:unknown,keys:readonly string[]):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))return bad();
 const descriptors=Object.getOwnPropertyDescriptors(value);
 if(Reflect.ownKeys(descriptors).some(k=>typeof k!=='string'||!keys.includes(k)))return bad();
 for(const d of Object.values(descriptors))if(!('value'in d)||!d.enumerable)return bad();
 return value as Record<string,unknown>;
}
export function historyId(value:unknown):string{if(typeof value!=='string'||! /^[A-Za-z0-9_.-]{1,128}$/.test(value)||value.endsWith('\n'))return bad();return value;}
export function historyRevision(value:unknown):number{if(!Number.isSafeInteger(value)||Number(value)<1)return bad();return Number(value);}
function instant(value:unknown):string{if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString()!==value)return bad();return value;}
export function historyPolicy(raw:unknown):Readonly<HistoryPolicy>{
 const v=closed(raw,['revision','retentionSeconds','periodStart','periodEnd','callLimit','unit']);
 const revision=historyId(v.revision),start=instant(v.periodStart),end=instant(v.periodEnd);
 if(!Number.isSafeInteger(v.retentionSeconds)||Number(v.retentionSeconds)<=0||!Number.isSafeInteger(v.callLimit)||Number(v.callLimit)<=0||v.unit!=='admittedAssistantJobs'||Date.parse(start)>=Date.parse(end))return bad();
 return Object.freeze({revision,retentionSeconds:Number(v.retentionSeconds),periodStart:start,periodEnd:end,callLimit:Number(v.callLimit),unit:'admittedAssistantJobs'});
}
export function draftInput(raw:unknown):{question:string;intent:HistoryIntent;runId:string|null;revision:number}{
 const v=closed(raw,['question','intent','runId','revision']);
 if(typeof v.question!=='string'||!v.question.trim()||v.question.length>2000||!HISTORY_INTENTS.includes(v.intent as HistoryIntent))return bad();
 if(v.intent==='run-explanation'?(typeof v.runId!=='string'||! /^[0-9a-f-]{36}$/.test(v.runId)||v.runId.endsWith('\n')):v.runId!==undefined&&v.runId!==null)return bad();
 return {question:v.question,intent:v.intent as HistoryIntent,runId:typeof v.runId==='string'?v.runId:null,revision:historyRevision(v.revision)};
}
export type ConversationSummary={id:string;revision:number;createdAt:string;updatedAt:string;expiresAt:string};
export type HistoryTurn={id:string;ordinal:number;state:'Draft'|'Queued'|'Running'|'Complete'|'Failed'|'Cancelled'|'Incomplete';question:string;answer:unknown|null;reason:string|null;jobId:string|null;budgetState:'None'|'Reserved'|'Spent'|'Released'|'Uncertain';evidenceAvailable:boolean};
export type HistoryDetail=ConversationSummary&{turns:HistoryTurn[];readOnly:true};
