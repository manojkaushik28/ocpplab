import {RuntimeNewWorkSeal,requireRuntimeNewWorkSeal} from './runtime-new-work';
import {DeviceFault,LIMITS,closed,object,freeze,type Attr,type SettingAlias,type JsonObject,type JournalPort,type SourceRef} from './types';
type Definition={alias:SettingAlias;component:string;variable:string;instance?:string;readonly:boolean;initial:string;kind:'boolean'|'integer'|'mode'|'label';reboot:boolean};
const DEFINITIONS:readonly Definition[]=freeze([
 {alias:'IndicatorEnabled',component:'EvLabCtrlr',variable:'IndicatorEnabled',readonly:false,initial:'false',kind:'boolean',reboot:false},
 {alias:'OutputLimit',component:'EvLabCtrlr',variable:'OutputLimit',readonly:false,initial:'25',kind:'integer',reboot:false},
 {alias:'StartupMode',component:'EvLabCtrlr',variable:'StartupMode',readonly:false,initial:'Eco',kind:'mode',reboot:true},
 {alias:'ImmutableLabel',component:'EvLabCtrlr',variable:'ImmutableLabel',readonly:true,initial:'EV Charging Lab virtual station',kind:'label',reboot:false},
 {alias:'GetItemLimit',component:'DeviceDataCtrlr',variable:'ItemsPerMessage',instance:'GetVariables',readonly:true,initial:'16',kind:'integer',reboot:false},
 {alias:'SetItemLimit',component:'DeviceDataCtrlr',variable:'ItemsPerMessage',instance:'SetVariables',readonly:true,initial:'16',kind:'integer',reboot:false},
 {alias:'GetByteLimit',component:'DeviceDataCtrlr',variable:'BytesPerMessage',instance:'GetVariables',readonly:true,initial:'16384',kind:'integer',reboot:false},
 {alias:'SetByteLimit',component:'DeviceDataCtrlr',variable:'BytesPerMessage',instance:'SetVariables',readonly:true,initial:'16384',kind:'integer',reboot:false}
]);
export function selection(alias:SettingAlias,attribute?:Attr):JsonObject{
 const d=DEFINITIONS.find(v=>v.alias===alias);if(!d)throw new DeviceFault('SETTING_ALIAS_UNSUPPORTED');return {component:{name:d.component},variable:{name:d.variable,...(d.instance===undefined?{}:{instance:d.instance})},...(attribute===undefined?{}:{attributeType:attribute})};
}
function key(item:JsonObject):string{return JSON.stringify([item.component.name,item.component.instance??'',item.component.evse??null,item.variable.name,item.variable.instance??'',item.attributeType??'Actual']);}
function parseItems(raw:unknown,write:boolean):JsonObject[]{
 if(!Array.isArray(raw)||!raw.length||raw.length>LIMITS.batch)throw new DeviceFault('ITEM_LIMIT');const seen=new Set<string>();
 for(const item of raw){closed(item,['component','variable','attributeType',...(write?['attributeValue']:[])]);closed(item.component,['name','instance','evse']);closed(item.variable,['name','instance']);
  for(const obj of [item.component,item.variable]){if(typeof obj.name!=='string'||obj.name.length<1||obj.name.length>50||obj.instance!==undefined&&(typeof obj.instance!=='string'||obj.instance.length>50))throw new DeviceFault('ITEM_IDENTITY_INVALID');}
  if(item.component.evse!==undefined){closed(item.component.evse,['id','connectorId']);if(!Number.isSafeInteger(item.component.evse.id)||item.component.evse.connectorId!==undefined&&!Number.isSafeInteger(item.component.evse.connectorId))throw new DeviceFault('ITEM_IDENTITY_INVALID');}
  if(item.attributeType!==undefined&&!['Actual','Target','MinSet','MaxSet'].includes(item.attributeType))throw new DeviceFault('ATTRIBUTE_INVALID');
  if(write&&(typeof item.attributeValue!=='string'||Array.from(item.attributeValue).length>1000))throw new DeviceFault('VALUE_FORMAT');
  if(write&&seen.has(key(item)))throw new DeviceFault('DUPLICATE_EFFECTIVE_WRITE');seen.add(key(item));
 }return raw;
}
function resolve(item:JsonObject):{definition?:Definition;status:string}{
 if(item.component.evse!==undefined||item.component.instance!==undefined&&item.component.instance!==''||!DEFINITIONS.some(d=>d.component===item.component.name))return {status:'UnknownComponent'};
 const definition=DEFINITIONS.find(d=>d.component===item.component.name&&d.variable===item.variable.name&&(d.instance??'')===(item.variable.instance??''));
 if(!definition)return {status:'UnknownVariable'};
 if((item.attributeType??'Actual')!=='Actual')return {definition,status:'NotSupportedAttributeType'};return {definition,status:'Accepted'};
}
function valueFor(d:Definition,text:string):string|null{
 if(d.kind==='boolean')return ['true','1'].includes(text)?'true':['false','0'].includes(text)?'false':null;
 if(d.kind==='integer'){if(!/^[+-]?[0-9]{1,3}$/.test(text))return null;const v=Number(text);return v>=0&&v<=100?String(v):null;}
 if(d.kind==='mode')return ['Eco','Normal'].includes(text)?text:null;return null;
}
function result(item:JsonObject,status:string,value?:string):JsonObject{return {component:{...item.component},variable:{...item.variable},attributeType:item.attributeType??'Actual',attributeStatus:status,...(value===undefined?{}:{attributeValue:value})};}
export class VariableModel{
 private configured=new Map<SettingAlias,string>();private runtime=new Map<SettingAlias,string>();private revision=1;
 constructor(private journal:JournalPort,private newWork=new RuntimeNewWorkSeal()){requireRuntimeNewWorkSeal(newWork);if(typeof journal?.append!=='function')throw new DeviceFault('JOURNAL_REQUIRED');for(const d of DEFINITIONS){this.configured.set(d.alias,d.initial);this.runtime.set(d.alias,d.initial);}}
 snapshot(){return freeze({revision:this.revision,values:DEFINITIONS.map(d=>({alias:d.alias,configuredActual:this.configured.get(d.alias)!,effectiveRuntime:this.runtime.get(d.alias)!,rebootPending:this.configured.get(d.alias)!==this.runtime.get(d.alias)!}))});}
 rejectWrites(raw:unknown):JsonObject[]{return parseItems(raw,true).map(item=>result(item,'Rejected'));}
 get(raw:unknown):JsonObject[]{return parseItems(raw,false).map(item=>{const r=resolve(item);return result(item,r.status,r.status==='Accepted'?this.configured.get(r.definition!.alias):undefined);});}
 async set(raw:unknown,controlId:string):Promise<{results:JsonObject[];source:SourceRef|null}>{this.newWork.assertOpen();
  const next=new Map(this.configured),effective=new Map(this.runtime),items=parseItems(raw,true),changes:any[]=[];
  const results=items.map(item=>{const r=resolve(item);if(r.status!=='Accepted')return result(item,r.status);const d=r.definition!;if(d.readonly)return result(item,'Rejected');const value=valueFor(d,item.attributeValue);if(value===null)return result(item,'Rejected');
   if(next.get(d.alias)!==value){changes.push({alias:d.alias,before:next.get(d.alias),after:value});next.set(d.alias,value);}if(!d.reboot)effective.set(d.alias,value);return result(item,d.reboot&&effective.get(d.alias)!==value?'RebootRequired':'Accepted');});
  if(!changes.length)return {results,source:null};const source=await this.journal.append('ModelCommit',controlId+':settings',{revision:this.revision+1,changes});this.newWork.assertOpen();this.configured=next;this.runtime=effective;this.revision++;return {results,source};
 }
 async applyObservedReboot(controlId:string):Promise<SourceRef>{this.newWork.assertOpen();
  const values=DEFINITIONS.map(d=>({alias:d.alias,effectiveRuntime:this.configured.get(d.alias)!}));const source=await this.journal.append('RuntimeCommit',controlId+':runtime',{revision:this.revision+1,values});this.newWork.assertOpen();this.runtime=new Map(this.configured);this.revision++;return source;
 }
}
