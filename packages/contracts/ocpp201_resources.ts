/** Original control definitions. They are not normative protocol schemas. */
import {ControlError,requireObject} from './local';
import {OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL,OCPP201_LOCAL_LIMITS} from './ocpp201_runtime';
import type {Ocpp201Fixture,Ocpp201LocalIdentity} from './ocpp201_runtime';

export const MODEL201_FORMAT='local-ocpp201-model@1';
export const SUITE201_FORMAT='local-ocpp201-suite@1';
export const TARGET201_DEFINITION={runtime:'owned-loopback',protocol:'ocpp2.0.1',implementation:'local-reference201@1',policy:'internal-201@1',baselineId:OCPP201_INTERNAL_BASELINE,profile:OCPP201_INTERNAL_PROFILE} as const;
const context={protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,profile:OCPP201_INTERNAL_PROFILE} as const;
function fail(field:string,message='Use the selected closed local OCPP 2.0.1 control format.'):never{throw new ControlError(400,'VALIDATION_FAILED',message,{[field]:'Outside the selected local definition contract.'});}
function closed(value:Record<string,unknown>,keys:readonly string[],required:readonly string[],field:string):void{if(Object.keys(value).some(key=>!keys.includes(key)) || required.some(key=>!Object.prototype.hasOwnProperty.call(value,key)))fail(field);}
function text(value:unknown,field:string,minimum:number,maximum:number,ascii=false):string{
 if(typeof value!=='string' || value.trim().length<minimum || value.length>maximum || /[\u0000-\u001f\u007f]/.test(value) || ascii && !/^[\x20-\x7e]+$/.test(value))fail(field);
 return value.trim();
}
function exactContext(value:Record<string,unknown>,field:string):void{for(const [key,expected] of Object.entries(context))if(value[key]!==expected)fail(field+'.'+key,'Explicitly select the approved protocol, baseline and internal profile.');}
export function utc201(value:unknown,field:string):string{
 if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value))fail(field,'Use a valid explicit UTC fixture timestamp.');
 const date=new Date(value),millis=date.getTime();
 if(!Number.isFinite(millis))fail(field);
 const normalized=date.toISOString();if(normalized.slice(0,19)!==value.slice(0,19))fail(field);
 return normalized;
}
function integer(value:unknown,field:string,maximum:number,minimum=0):number{if(typeof value!=='number' || !Number.isSafeInteger(value) || value<minimum || value>maximum)fail(field);return value;}

export type Model201Input={format:typeof MODEL201_FORMAT;protocol:typeof OCPP201_INTERNAL_PROTOCOL;baselineId:typeof OCPP201_INTERNAL_BASELINE;profile:typeof OCPP201_INTERNAL_PROFILE;name:string;description:string;kind:'AC'|'DC'|'Custom';maxPowerKw:number;connectorType:'Type2'|'CCS2'|'CHAdeMO'|'Custom';vendorName:string;wireModel:string;firmwareVersion:string|null};
export function model201Input(input:unknown):Model201Input{
 const value=requireObject(input),keys=['format','protocol','baselineId','profile','name','description','kind','maxPowerKw','connectorType','vendorName','wireModel','firmwareVersion'];
 closed(value,keys,keys,'model');exactContext(value,'model');if(value.format!==MODEL201_FORMAT)fail('model.format');
 if(typeof value.kind!=='string' || !['AC','DC','Custom'].includes(value.kind))fail('model.kind');
 if(typeof value.maxPowerKw!=='number' || !Number.isFinite(value.maxPowerKw) || value.maxPowerKw<=0 || value.maxPowerKw>1000)fail('model.maxPowerKw');
 if(typeof value.connectorType!=='string' || !['Type2','CCS2','CHAdeMO','Custom'].includes(value.connectorType) || value.kind==='AC' && !['Type2','Custom'].includes(value.connectorType) || value.kind==='DC' && !['CCS2','CHAdeMO','Custom'].includes(value.connectorType))fail('model.connectorType');
 return {format:MODEL201_FORMAT,...context,name:text(value.name,'model.name',1,100),description:text(value.description,'model.description',0,500),kind:value.kind as Model201Input['kind'],maxPowerKw:value.maxPowerKw,connectorType:value.connectorType as Model201Input['connectorType'],vendorName:text(value.vendorName,'model.vendorName',1,50,true),wireModel:text(value.wireModel,'model.wireModel',1,20,true),firmwareVersion:value.firmwareVersion===null?null:text(value.firmwareVersion,'model.firmwareVersion',1,50,true)};
}

export function fixture201Input(input:unknown):Ocpp201Fixture{
 const value=requireObject(input),keys=['format','profile','bootResponses','identities','logicalEpoch','meterUnit','initialEnergyWh'];closed(value,keys,keys,'fixture');
 if(value.format!=='local-ocpp201-reference@1' || value.profile!==OCPP201_INTERNAL_PROFILE)fail('fixture.format');
 const logicalEpoch=utc201(value.logicalEpoch,'fixture.logicalEpoch');
 if(!Array.isArray(value.bootResponses) || value.bootResponses.length<1 || value.bootResponses.length>64)fail('fixture.bootResponses');
 const bootResponses=value.bootResponses.map((raw,index)=>{
  const row=requireObject(raw),field='fixture.bootResponses['+index+']';closed(row,['status','intervalSeconds'],['status','intervalSeconds'],field);
  if(typeof row.status!=='string' || !['Accepted','Pending','Rejected'].includes(row.status))fail(field+'.status');
  return {status:row.status as 'Accepted'|'Pending'|'Rejected',intervalSeconds:integer(row.intervalSeconds,field+'.intervalSeconds',86400)};
 });
 if(!Array.isArray(value.identities) || value.identities.length>OCPP201_LOCAL_LIMITS.maxIdentities)fail('fixture.identities');
 const seen=new Set<string>();
 const identities:Ocpp201LocalIdentity[]=value.identities.map((raw,index)=>{
  const row=requireObject(raw),field='fixture.identities['+index+']',keys=['alias','decision','validUntil','cacheExpiry','evseIds'];closed(row,keys,keys,field);
  if(typeof row.alias!=='string' || !/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(row.alias) || seen.has(row.alias))fail(field+'.alias');seen.add(row.alias);
  if(typeof row.decision!=='string' || !['Accepted','Blocked','Invalid','Expired','Unknown'].includes(row.decision))fail(field+'.decision');
  const validUntil=row.validUntil===null?null:utc201(row.validUntil,field+'.validUntil');
  const cacheExpiry=row.cacheExpiry===null?null:utc201(row.cacheExpiry,field+'.cacheExpiry');
  if(row.decision==='Expired' && (validUntil===null || Date.parse(validUntil)>Date.parse(logicalEpoch)))fail(field+'.validUntil','An Expired fixture requires an actual already-expired validity bound.');
  if(row.evseIds!==null && (!Array.isArray(row.evseIds) || row.evseIds.length!==1 || row.evseIds[0]!==1))fail(field+'.evseIds','Use null for unrestricted or the owned EVSE 1. Raw malformed/foreign-EVSE faults require the separate negative fixture path.');
  return {alias:row.alias,decision:row.decision as Ocpp201LocalIdentity['decision'],validUntil,cacheExpiry,evseIds:row.evseIds===null?null:[1]};
 }).sort((a,b)=>a.alias<b.alias?-1:a.alias>b.alias?1:0);
 if(value.meterUnit!=='Wh' && value.meterUnit!=='kWh')fail('fixture.meterUnit');
 return {format:'local-ocpp201-reference@1',profile:OCPP201_INTERNAL_PROFILE,bootResponses,identities,logicalEpoch,meterUnit:value.meterUnit,initialEnergyWh:integer(value.initialEnergyWh,'fixture.initialEnergyWh',OCPP201_LOCAL_LIMITS.maxRegisterWh)};
}

export type Step201Kind='connect'|'boot'|'plug'|'unplug'|'authorize'|'begin-charging'|'suspend'|'resume'|'meter'|'advance'|'heartbeat'|'stop'|'disconnect'|'reconnect';
export type Step201={id:string;title:string;description:string;kind:Step201Kind;alias?:string;value?:number};
export type Assertion201Subject='registration'|'authorized'|'transaction-active'|'event-count'|'acknowledged-count'|'queued-count'|'energy-wh'|'interrupted';
export type Assertion201={id:string;title:string;description:string;afterStep:number;subject:Assertion201Subject;expected:string|boolean|number;required:true};
export type Suite201Input={format:typeof SUITE201_FORMAT;protocol:typeof OCPP201_INTERNAL_PROTOCOL;baselineId:typeof OCPP201_INTERNAL_BASELINE;profile:typeof OCPP201_INTERNAL_PROFILE;name:string;description:string;fixture:Ocpp201Fixture;steps:Step201[];assertions:Assertion201[]};
export type FamilyResource201<T>={format:string;revisionId:string;familyId:string;revision:number;parentRevisionId:string|null;name:string;createdAt:string|null;source:'Simulated';protocol:typeof OCPP201_INTERNAL_PROTOCOL;baselineId:typeof OCPP201_INTERNAL_BASELINE;profile:typeof OCPP201_INTERNAL_PROFILE;definition:T|null;fingerprint:string|null;runtimeCompatible:boolean;availability:{state:'Available'|'Unavailable';reason:string|null}};
export type ModelResource201=FamilyResource201<Model201Input>&{format:'local-ocpp201-model-resource@1';physicalCapability:'Unverified'};
export type SuiteResource201=FamilyResource201<Suite201Input>&{format:'local-ocpp201-suite-resource@1'};
export type ResourceList201<T>={format:string;protocol:typeof OCPP201_INTERNAL_PROTOCOL;baselineId:typeof OCPP201_INTERNAL_BASELINE;profile:typeof OCPP201_INTERNAL_PROFILE;items:T[];matchedCount:number;returnedCount:number;truncated:boolean};
const kinds:readonly string[]=['connect','boot','plug','unplug','authorize','begin-charging','suspend','resume','meter','advance','heartbeat','stop','disconnect','reconnect'];
const identifier=(value:unknown,field:string)=>{if(typeof value!=='string' || !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(value))fail(field);return value;};
export function suite201Input(input:unknown):Suite201Input{
 const value=requireObject(input),keys=['format','protocol','baselineId','profile','name','description','fixture','steps','assertions'];closed(value,keys,keys,'suite');exactContext(value,'suite');if(value.format!==SUITE201_FORMAT)fail('suite.format');
 const fixture=fixture201Input(value.fixture);
 if(!Array.isArray(value.steps) || value.steps.length<1 || value.steps.length>32)fail('suite.steps');
 const aliases=new Set(fixture.identities.map(row=>row.alias)),stepIds=new Set<string>();let connected=false,totalAdvance=0;
 const steps:Step201[]=value.steps.map((raw,index)=>{
  const row=requireObject(raw),field='suite.steps['+index+']';closed(row,['id','title','description','kind','alias','value'],['id','title','description','kind'],field);
  const id=identifier(row.id,field+'.id');if(stepIds.has(id))fail(field+'.id');stepIds.add(id);
  if(typeof row.kind!=='string' || !kinds.includes(row.kind) || index===0 && row.kind!=='connect' || index>0 && row.kind==='connect')fail(field+'.kind','Begin with one explicit owned connection. Do not translate a 1.6 action graph.');
  if(row.kind==='connect')connected=true;
  else if(row.kind==='disconnect'){if(!connected)fail(field+'.kind');connected=false;}
  else if(row.kind==='reconnect'){if(connected)fail(field+'.kind');connected=true;}
  else if(!connected && !['advance','meter'].includes(row.kind))fail(field+'.kind');
  const needsAlias=row.kind==='authorize' || row.kind==='stop',needsValue=row.kind==='meter' || row.kind==='advance';
  if(needsAlias ? typeof row.alias!=='string' || !aliases.has(row.alias) : row.alias!==undefined)fail(field+'.alias');
  let numeric:number|undefined;
  if(needsValue){numeric=integer(row.value,field+'.value',row.kind==='meter'?OCPP201_LOCAL_LIMITS.maxRegisterWh:1000000);if(row.kind==='advance'){totalAdvance+=numeric;if(totalAdvance>1000000)fail(field+'.value','The authored logical advance exceeds the bounded local event schedule.');}}
  else if(row.value!==undefined)fail(field+'.value');
  return {id,title:text(row.title,field+'.title',1,100),description:text(row.description,field+'.description',0,500),kind:row.kind as Step201Kind,...(needsAlias?{alias:row.alias as string}:{}),...(numeric===undefined?{}:{value:numeric})};
 });
 if(!Array.isArray(value.assertions) || value.assertions.length<1 || value.assertions.length>32)fail('suite.assertions','Select at least one stable required assertion.');
 const assertionIds=new Set<string>();
 const assertions:Assertion201[]=value.assertions.map((raw,index)=>{
  const row=requireObject(raw),field='suite.assertions['+index+']',keys=['id','title','description','afterStep','subject','expected','required'];closed(row,keys,keys,field);
  const id=identifier(row.id,field+'.id');if(assertionIds.has(id))fail(field+'.id');assertionIds.add(id);
  const afterStep=integer(row.afterStep,field+'.afterStep',steps.length-1);
  if(row.required!==true)fail(field+'.required');
  if(typeof row.subject!=='string')fail(field+'.subject');
  if(row.subject==='registration'){if(typeof row.expected!=='string' || !['Unknown','Accepted','Pending','Rejected'].includes(row.expected))fail(field+'.expected');}
  else if(['authorized','transaction-active','interrupted'].includes(row.subject)){if(typeof row.expected!=='boolean')fail(field+'.expected');}
  else if(['event-count','acknowledged-count','queued-count','energy-wh'].includes(row.subject))integer(row.expected,field+'.expected',row.subject==='energy-wh'?OCPP201_LOCAL_LIMITS.maxRegisterWh:OCPP201_LOCAL_LIMITS.maxTransactionEvents);
  else fail(field+'.subject');
  return {id,title:text(row.title,field+'.title',1,100),description:text(row.description,field+'.description',0,500),afterStep,subject:row.subject as Assertion201Subject,expected:row.expected as string|boolean|number,required:true};
 });
 return {format:SUITE201_FORMAT,...context,name:text(value.name,'suite.name',1,100),description:text(value.description,'suite.description',0,500),fixture,steps,assertions};
}
export type Run201Input={stationId:string;suiteRevisionId:string;seed:number};
export function run201Input(input:unknown):Run201Input{
 const row=requireObject(input),keys=['stationId','suiteRevisionId','seed'];closed(row,keys,keys,'run');
 if(typeof row.stationId!=='string' || !/^[A-Za-z0-9-]{1,64}$/.test(row.stationId))fail('run.stationId');
 if(typeof row.suiteRevisionId!=='string' || !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(row.suiteRevisionId))fail('run.suiteRevisionId');
 return {stationId:row.stationId,suiteRevisionId:row.suiteRevisionId,seed:integer(row.seed,'run.seed',2147483647)};
}
