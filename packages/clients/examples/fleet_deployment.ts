import {LabError} from '@ev-lab/client';
import type {Client, JsonRecord} from '@ev-lab/client';

export interface FleetPlan {
  prefix:string;count:number;siteId:string;siteRevision:number;modelRevisionId:string;targetRevisionId:string;
}
export interface OriginalCreation {readonly bodyJson:string;readonly idempotencyKey:string;readonly count:number;}
export interface FailedRetry {readonly deploymentId:string;readonly revision:number;readonly failedIdentities:readonly string[];readonly createdStationIds:readonly string[];}
const PLAN_KEYS=['prefix','count','siteId','siteRevision','modelRevisionId','targetRevisionId'];
const resourceId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.exec(value)?.[0]===value;
function requireShape(condition:unknown,message='The deployment observation did not match the original request.'):asserts condition {
  if(!condition)throw new LabError('INVALID_RESPONSE',message);
}
function plan(value:JsonRecord):FleetPlan {
  requireShape(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===6&&PLAN_KEYS.every(key=>Object.hasOwn(value,key)));
  requireShape(typeof value.prefix==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,60}$/.exec(value.prefix)?.[0]===value.prefix);
  requireShape(Number.isInteger(value.count)&&value.count>=1&&value.count<=10);
  requireShape(typeof value.siteId==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.exec(value.siteId)?.[0]===value.siteId);
  requireShape(Number.isSafeInteger(value.siteRevision)&&value.siteRevision>=1&&value.siteRevision<=2147483646);
  requireShape(['modelRevisionId','targetRevisionId'].every(key=>typeof value[key]==='string'&&value[key].length>=1&&value[key].length<=128));
  return {prefix:value.prefix,count:value.count,siteId:value.siteId,siteRevision:value.siteRevision,modelRevisionId:value.modelRevisionId,targetRevisionId:value.targetRevisionId};
}
function checkedPreview(value:JsonRecord):FleetPlan {
  requireShape(value&&typeof value==='object');const selected=plan(value.plan);
  requireShape(typeof value.fingerprint==='string'&&/^[a-f0-9]{64}$/.exec(value.fingerprint)?.[0]===value.fingerprint);
  requireShape(typeof value.ready==='boolean'&&value.createsConnections===false&&Number.isInteger(value.onlineSlotsAvailable)&&value.onlineSlotsAvailable>=0&&value.onlineSlotsAvailable<=10);
  requireShape(Array.isArray(value.items)&&value.items.length===selected.count);
  value.items.forEach((item:JsonRecord,index:number)=>{
    requireShape(item&&item.ordinal===index+1&&item.identity===selected.prefix+'-'+String(index+1).padStart(2,'0'));
    requireShape(item.modelRevisionId===selected.modelRevisionId&&item.targetRevisionId===selected.targetRevisionId&&typeof item.available==='boolean');
  });
  requireShape(value.ready===value.items.every((item:JsonRecord)=>item.available));return selected;
}
export async function previewDeployment(lab:Client,input:FleetPlan,signal?:AbortSignal):Promise<JsonRecord> {
  let selected:FleetPlan;
  try{selected=plan(input);}catch(error){
    if(error instanceof LabError)throw new LabError('VALIDATION_FAILED','Choose an exact active site/revision, saved model/target and 1–10 identities.');
    throw error;
  }
  const value=await lab.call('fleetDeployments.preview',{body:selected,signal});
  requireShape(JSON.stringify(checkedPreview(value))===JSON.stringify(selected));return value;
}
export function prepareCreation(preview:JsonRecord,originalKey:string):OriginalCreation {
  const selected=checkedPreview(preview);
  if(!preview.ready)throw new LabError('VALIDATION_FAILED','Inspect unavailable identities before preparing a separate submission.');
  if(typeof originalKey!=='string'||/^[A-Za-z0-9_.:-]{1,128}$/.exec(originalKey)?.[0]!==originalKey)throw new LabError('VALIDATION_FAILED','Supply the original explicit request key.');
  return Object.freeze({bodyJson:JSON.stringify({plan:selected,fingerprint:preview.fingerprint}),idempotencyKey:originalKey,count:selected.count});
}
export async function submitCreation(lab:Client,original:OriginalCreation,signal?:AbortSignal):Promise<JsonRecord> {
  // One explicit write; never re-preview or replace this original key after uncertainty.
  const receipt=await lab.call('fleetDeployments.create',{body:JSON.parse(original.bodyJson),idempotencyKey:original.idempotencyKey,signal});
  requireShape(resourceId(receipt?.id)&&receipt.state==='Queued'&&receipt.revision===1&&receipt.count===original.count,'Creation receipt is unconfirmed; preserve the original body/key.');
  return receipt; // Retain ID/revision before a separate detail read can fail.
}
function checkedJob(value:JsonRecord):JsonRecord {
  requireShape(value&&resourceId(value.id)&&['Queued','Running','Paused','Stopped','Complete','Partial'].includes(value.state)&&Number.isSafeInteger(value.revision)&&value.revision>=1&&value.revision<=2147483647);
  const selected=plan(value.plan);requireShape(Array.isArray(value.items)&&value.items.length===selected.count);const created=new Set<string>();
  value.items.forEach((item:JsonRecord,index:number)=>{
    requireShape(item&&item.ordinal===index+1&&item.identity===selected.prefix+'-'+String(index+1).padStart(2,'0'));
    if(item.state==='Created'){requireShape(resourceId(item.stationId)&&item.errorCode===null&&!created.has(item.stationId));created.add(item.stationId);}
    else if(item.state==='Failed')requireShape(item.stationId===null&&resourceId(item.errorCode));
    else requireShape(['Queued','Stopped'].includes(item.state)&&item.stationId===null&&item.errorCode===null);
  });return value;
}
export async function inspectDeployment(lab:Client,originalId:string,minimumRevision=1,signal?:AbortSignal):Promise<JsonRecord> {
  if(!resourceId(originalId)||!Number.isSafeInteger(minimumRevision)||minimumRevision<1||minimumRevision>2147483647)throw new LabError('VALIDATION_FAILED','Use the original ID and acknowledged revision floor.');
  const value=checkedJob(await lab.call('fleetDeployments.get',{id:originalId,signal}));requireShape(value.id===originalId&&value.revision>=minimumRevision);return value;
}
export function reviewFailedRetry(observed:JsonRecord):FailedRetry {
  const job=checkedJob(observed);
  if(job.state!=='Partial'||job.revision>2147483646)throw new LabError('VALIDATION_FAILED','Read the current Partial deployment before reviewing failed items.');
  requireShape(job.items.every((item:JsonRecord)=>['Created','Failed'].includes(item.state)));
  const failed=job.items.filter((item:JsonRecord)=>item.state==='Failed').map((item:JsonRecord)=>item.identity as string);
  if(!failed.length)throw new LabError('VALIDATION_FAILED','There are no failed items to retry.');
  return Object.freeze({deploymentId:job.id,revision:job.revision,failedIdentities:Object.freeze(failed),createdStationIds:Object.freeze(job.items.filter((item:JsonRecord)=>item.state==='Created').map((item:JsonRecord)=>item.stationId as string))});
}
export async function retryFailed(lab:Client,selected:FailedRetry,signal?:AbortSignal):Promise<JsonRecord> {
  // One explicit action. Any uncertainty requires a fresh original-ID read.
  const receipt=await lab.call('fleetDeployments.retry',{id:selected.deploymentId,body:{revision:selected.revision},signal});
  requireShape(receipt?.id===selected.deploymentId&&receipt.state==='Queued'&&receipt.revision===selected.revision+1,'Retry receipt is unconfirmed; refresh the original deployment before acting.');
  return receipt; // No invented key: retry uses the original body revision precondition.
}
