/** Original bounded device-session requests. This does not release API operations. */
import {ControlError} from './local';
export const DEVICE201_PROFILE='local-ocpp201-device-controls@1';
export const DEVICE201_BASELINE='ocpp201-ed4-errata-2026-11-app15';
export const DEVICE201_SETTINGS=['IndicatorEnabled','OutputLimit','StartupMode','ImmutableLabel','GetItemLimit','SetItemLimit','GetByteLimit','SetByteLimit'] as const;
export type Device201Setting=typeof DEVICE201_SETTINGS[number];
export type Device201Attribute='Actual'|'Target'|'MinSet'|'MaxSet';
export type Device201Target={kind:'Station'}|{kind:'Evse';evse:1}|{kind:'Connector';evse:1;connector:1};
export type Device201Item={setting:Device201Setting;attribute?:Device201Attribute};
export type Device201WriteItem=Device201Item&{value:boolean|number|'Eco'|'Normal'};
export type Device201Command={kind:'Reset';mode:'Immediate'|'OnIdle';target:{kind:'Station'}}|{kind:'Availability';state:'Operative'|'Inoperative';target:Device201Target}|{kind:'ReadSettings';items:Device201Item[]}|{kind:'WriteSettings';items:Device201WriteItem[]};
export type Device201SessionInput={format:'local-device201-session-input@1';profile:typeof DEVICE201_PROFILE;stationId:string;sourceSuiteRevisionId:string;extensionRevisionId:string;seed:number};
export type Device201CommandInput={title:string;description:string;command:Device201Command};
export type Device201StepInput={title:string;description:string;step:{kind:'Plug'|'Unplug'|'BeginCharging'|'Disconnect'|'Reconnect'}|{kind:'Authorize'|'Stop';alias:string}|{kind:'Meter';energyWh:number}};
function fail(field:string):never{throw new ControlError(400,'VALIDATION_FAILED','Use the bounded local device-session input.',{[field]:'Outside the selected device request contract.'});}
function closed(value:unknown,required:readonly string[],optional:readonly string[],field:string):asserts value is Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)||(Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)||Reflect.ownKeys(value).some(k=>typeof k!=='string'||![...required,...optional].includes(k))||required.some(k=>!Object.hasOwn(value,k)))fail(field);
}
function freeze<T>(value:T):T{if(value&&typeof value==='object'){for(const item of Object.values(value))freeze(item);Object.freeze(value);}return value;}
function text(value:unknown,field:string,max:number,empty=false):string{
 if(typeof value!=='string'||value.length>max||!empty&&!value.length||value.trim()!==value||/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(value))fail(field);
 for(let i=0;i<value.length;i++){const c=value.charCodeAt(i);if(c>=0xd800&&c<=0xdbff){const d=value.charCodeAt(++i);if(!(d>=0xdc00&&d<=0xdfff))fail(field);}else if(c>=0xdc00&&c<=0xdfff)fail(field);}
 return value;
}
function number(value:unknown,field:string,max:number):number{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0||value>max)fail(field);return value;}
function revision(value:unknown,field:string):string{if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(value))fail(field);return value;}
function bounded<T>(value:T):T{const data=JSON.stringify(value);let bytes=0;for(let i=0;i<data.length;i++){const c=data.charCodeAt(i);bytes+=c<128?1:c<2048?2:c>=0xd800&&c<=0xdbff?(i++,4):3;}if(bytes>16384)fail('request');return freeze(value);}
export function device201SessionInput(input:unknown):Device201SessionInput{
 closed(input,['format','profile','stationId','sourceSuiteRevisionId','extensionRevisionId','seed'],[],'session');
 if(input.format!=='local-device201-session-input@1'||input.profile!==DEVICE201_PROFILE)fail('session.profile');
 if(typeof input.stationId!=='string'||!/^[A-Za-z0-9-]{1,64}$/.test(input.stationId))fail('stationId');
 return bounded({format:'local-device201-session-input@1',profile:DEVICE201_PROFILE,stationId:input.stationId,sourceSuiteRevisionId:revision(input.sourceSuiteRevisionId,'sourceSuiteRevisionId'),extensionRevisionId:revision(input.extensionRevisionId,'extensionRevisionId'),seed:number(input.seed,'seed',2147483647)});
}
function target(input:unknown,reset=false):Device201Target{
 if(reset){closed(input,['kind'],[],'target');if(input.kind!=='Station')fail('target');return {kind:'Station'};}
 closed(input,['kind'],['evse','connector'],'target');
 if(input.kind==='Station'){if(Object.hasOwn(input,'evse')||Object.hasOwn(input,'connector'))fail('target');return {kind:'Station'};}
 if(input.kind==='Evse'){if(input.evse!==1||Object.hasOwn(input,'connector'))fail('target');return {kind:'Evse',evse:1};}
 if(input.kind==='Connector'&&input.evse===1&&input.connector===1)return {kind:'Connector',evse:1,connector:1};return fail('target');
}
function items(input:unknown,write:boolean):Device201WriteItem[]|Device201Item[]{
 if(!Array.isArray(input)||input.length<1||input.length>16)fail('items');for(let i=0;i<input.length;i++)if(!Object.hasOwn(input,i))fail('items');const seen=new Set<string>();
 return input.map((raw,index)=>{if(!Object.hasOwn(input,index))fail('items');closed(raw,write?['setting','value']:['setting'],['attribute'],'items');if(typeof raw.setting!=='string'||!(DEVICE201_SETTINGS as readonly string[]).includes(raw.setting))fail('items.setting');
  if(Object.hasOwn(raw,'attribute')&&(typeof raw.attribute!=='string'||!['Actual','Target','MinSet','MaxSet'].includes(raw.attribute)))fail('items.attribute');
  const key=raw.setting+':'+(raw.attribute??'Actual');if(seen.has(key))fail('items');seen.add(key);
  const result:Device201Item={setting:raw.setting as Device201Setting,...(raw.attribute===undefined?{}:{attribute:raw.attribute as Device201Attribute})};
  if(!write)return result;
  if(raw.setting==='IndicatorEnabled'?typeof raw.value!=='boolean':raw.setting==='OutputLimit'?typeof raw.value!=='number'||!Number.isSafeInteger(raw.value)||raw.value<0||raw.value>100:raw.setting==='StartupMode'?raw.value!=='Eco'&&raw.value!=='Normal':true)fail('items.value');
  return {...result,value:raw.value as Device201WriteItem['value']};
 });
}
export function device201Command(input:unknown):Device201Command{
 if(!input||typeof input!=='object'||Array.isArray(input))fail('command');const kind=(input as Record<string,unknown>).kind;
 if(kind==='Reset'){closed(input,['kind','mode','target'],[],'command');if(input.mode!=='Immediate'&&input.mode!=='OnIdle')fail('mode');return bounded({kind,mode:input.mode,target:target(input.target,true) as {kind:'Station'}});}
 if(kind==='Availability'){closed(input,['kind','state','target'],[],'command');if(input.state!=='Operative'&&input.state!=='Inoperative')fail('state');return bounded({kind,state:input.state,target:target(input.target)});}
 if(kind==='ReadSettings'||kind==='WriteSettings'){closed(input,['kind','items'],[],'command');return bounded(kind==='ReadSettings'?{kind,items:items(input.items,false)}:{kind,items:items(input.items,true) as Device201WriteItem[]});}
 return fail('command.kind');
}
export function device201CommandInput(input:unknown):Device201CommandInput{
 closed(input,['title','description','command'],[],'request');return bounded({title:text(input.title,'title',100),description:text(input.description,'description',500,true),command:device201Command(input.command)});
}
export function device201StepInput(input:unknown):Device201StepInput{
 closed(input,['title','description','step'],[],'request');const header={title:text(input.title,'title',100),description:text(input.description,'description',500,true)};const raw=input.step;
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail('step');const kind=(raw as Record<string,unknown>).kind;
 if(typeof kind==='string'&&['Plug','Unplug','BeginCharging','Disconnect','Reconnect'].includes(kind)){closed(raw,['kind'],[],'step');return bounded({...header,step:{kind:kind as 'Plug'|'Unplug'|'BeginCharging'|'Disconnect'|'Reconnect'}});}
 if(kind==='Authorize'||kind==='Stop'){closed(raw,['kind','alias'],[],'step');if(typeof raw.alias!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(raw.alias))fail('step.alias');return bounded({...header,step:{kind,alias:raw.alias}});}
 if(kind==='Meter'){closed(raw,['kind','energyWh'],[],'step');return bounded({...header,step:{kind,energyWh:number(raw.energyWh,'step.energyWh',1000000000)}});}
 return fail('step.kind');
}

/** Separate immutable assessed request; never accepted by the exploratory v1 parser. */
export type Device201AssessedSessionInput={format:'local-device201-assessed-session-input@1';session:Device201SessionInput;comparisonPlanRevisionId:string};
export type Device201SessionRequest=Device201SessionInput|Device201AssessedSessionInput;
export type Device201AssessmentBinding=Readonly<{format:'local-device201-assessment-binding@1';planRevisionId:string;planFingerprint:string;requestFingerprint:string}>;
export function device201AssessedSessionInput(input:unknown):Device201AssessedSessionInput{
 closed(input,['format','session','comparisonPlanRevisionId'],[],'assessment');
 // This original wrapper must not invoke accessors while capturing an authority fingerprint.
 for(const key of Reflect.ownKeys(input)){const d=Object.getOwnPropertyDescriptor(input,key);if(!d||!('value' in d))fail('assessment');}
 if(input.format!=='local-device201-assessed-session-input@1')fail('assessment.format');
 return bounded({format:'local-device201-assessed-session-input@1',session:device201SessionInput(input.session),comparisonPlanRevisionId:revision(input.comparisonPlanRevisionId,'comparisonPlanRevisionId')});
}
export function device201SessionRequest(input:unknown):Device201SessionRequest{
 if(input&&typeof input==='object'&&!Array.isArray(input)){
  const descriptor=Object.getOwnPropertyDescriptor(input,'format');
  if(descriptor&&'value'in descriptor&&descriptor.value==='local-device201-assessed-session-input@1')return device201AssessedSessionInput(input);
 }
 return device201SessionInput(input);
}
export function sessionDefinition(request:Device201SessionRequest):Device201SessionInput{return request.format==='local-device201-assessed-session-input@1'?request.session:request;}
export function sessionOperation(request:Device201SessionRequest):'deviceRuns201.create'|'deviceTests201.create'{return request.format==='local-device201-assessed-session-input@1'?'deviceTests201.create':'deviceRuns201.create';}
