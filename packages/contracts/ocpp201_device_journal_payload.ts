/** Pure, inactive public payload boundary. Requires independently verified originals
 * and current reader/export authority; this function supplies neither. */
function freeze<T>(v:T):T{if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}

type ObjectValue = Record<string, any>;
export type JournalPayload = Readonly<
 {kind:'ProjectedPayload'; coverage:'ClosedSelectedFieldsOnly'; payload:Readonly<ObjectValue>} |
 {kind:'Unavailable'; reason:'JOURNAL_PAYLOAD_UNSUPPORTED'|'JOURNAL_PAYLOAD_LIMIT'}
>;
const ACTIONS = ['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent',
 'Reset','ChangeAvailability','GetVariables','SetVariables'];
const RPC_CODES = ['FormatViolation','GenericError','InternalError','MessageTypeNotSupported',
 'NotImplemented','NotSupported','OccurrenceConstraintViolation','PropertyConstraintViolation',
 'ProtocolError','RpcFrameworkError','SecurityError','TypeConstraintViolation','Unrecognized'];
const AUTH_STATUSES = ['Accepted','Blocked','ConcurrentTx','Expired','Invalid','NoCredit',
 'NotAllowedTypeEVSE','NotAtThisLocation','NotAtThisTime','Unknown','Pending','Rejected'];
// Catch paths compare private identities only: a hostile thrown proxy must not
// trigger another property/prototype read while its details are withheld.
const UNSUPPORTED=Symbol('journal payload unsupported'), LIMIT=Symbol('journal payload limit');
function requireValue(ok:unknown):asserts ok {
 if(!ok)throw UNSUPPORTED;
}
function limit(ok:unknown):asserts ok {
 if(!ok)throw LIMIT;
}
function shape(value:any, required:string[], optional:string[]=[]):asserts value is ObjectValue {
 requireValue(value!==null && typeof value==='object' && !Array.isArray(value));
 requireValue(required.every(k=>Object.hasOwn(value,k)) &&
  Object.keys(value).every(k=>required.includes(k)||optional.includes(k)));
}
function one(value:any, allowed:readonly any[]){requireValue(allowed.includes(value));return value;}
function integer(value:any,min:number,max:number){requireValue(Number.isSafeInteger(value)&&value>=min&&value<=max);return value;}
function timestamp(value:any){
 requireValue(typeof value==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.exec(value)?.[0]===value &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value);return value;
}
function text(value:any,max:number){
 requireValue(typeof value==='string' && value.length>0 && Array.from(value).length<=max &&
  !/[\x00-\x1f\x7f]/.test(value));return value;
}
/** Bound the whole structure and reject descriptors before reading values.
 * The resulting tree has no accessors, prototypes, symbols or caller identity. */
function copy(input:unknown):any {
 let nodes=0;
 const visit=(value:unknown,depth:number):any=>{
  limit(++nodes<=8192 && depth<=16);
  if(value===null||typeof value==='boolean')return value;
  if(typeof value==='number'){requireValue(Number.isFinite(value));return value;}
  if(typeof value==='string'){limit(value.length<=65536);return value;}
  requireValue(value!==null&&typeof value==='object');
  const proto=Object.getPrototypeOf(value);
  if(Array.isArray(value)){
   limit(value.length<=4096);requireValue(proto===Array.prototype && Reflect.ownKeys(value).length===value.length+1);
   const out=[];for(let i=0;i<value.length;i++){
    const d=Object.getOwnPropertyDescriptor(value,String(i));requireValue(d&&Object.hasOwn(d,'value')&&d.enumerable);
    out.push(visit(d.value,depth+1));
   }return out;
  }
  requireValue(proto===Object.prototype||proto===null);const keys=Reflect.ownKeys(value);limit(keys.length<=256);
  const out=Object.create(null);
  for(const key of keys){requireValue(typeof key==='string');const d=Object.getOwnPropertyDescriptor(value,key);
   requireValue(d&&Object.hasOwn(d,'value')&&d.enumerable);
   Object.defineProperty(out,key,{value:visit(d.value,depth+1),enumerable:true});
  }return out;
 };
 const out=visit(input,0);limit(new TextEncoder().encode(JSON.stringify(out)).byteLength<=65536);return out;
}
function token(value:any){
 shape(value,['idToken','type']);requireValue(typeof value.idToken==='string' && /^identity-[1-9][0-9]{0,2}$/.exec(value.idToken)?.[0]===value.idToken);
 return {idToken:value.idToken,type:one(value.type,['Local'])};
}
function tokenInfo(value:any){
 shape(value,['status'],['evseId','cacheExpiryDateTime']);const out:ObjectValue={status:one(value.status,AUTH_STATUSES)};
 if(Object.hasOwn(value,'evseId')){requireValue(Array.isArray(value.evseId)&&value.evseId.length===1&&value.evseId[0]===1);out.evseId=[1];}
 if(Object.hasOwn(value,'cacheExpiryDateTime'))out.cacheExpiryDateTime=timestamp(value.cacheExpiryDateTime);
 return out;
}
function evse(value:any){shape(value,['id'],['connectorId']);return {id:one(value.id,[1]),...(Object.hasOwn(value,'connectorId')?{connectorId:one(value.connectorId,[1])}:{})};}
function variableItems(value:any,write:boolean,response:boolean){
 requireValue(Array.isArray(value)&&value.length>=1&&value.length<=16);
 const seen=new Set<string>();
 return value.map(item=>{
  shape(item,['component','variable',...(response?['attributeStatus']:[]),...(!response&&write?['attributeValue']:[])],
   ['attributeType',...(!write&&response?['attributeValue']:[])]);
  shape(item.component,['name'],['instance']);shape(item.variable,['name'],['instance']);
  const c=item.component.name,n=item.variable.name,i=item.variable.instance??'';
  requireValue(!Object.hasOwn(item.component,'instance')||item.component.instance==='');
  requireValue(!Object.hasOwn(item.variable,'instance')||typeof item.variable.instance==='string');
  requireValue(c==='EvLabCtrlr'&&['IndicatorEnabled','OutputLimit','StartupMode','ImmutableLabel'].includes(n)&&i==='' ||
   c==='DeviceDataCtrlr'&&['ItemsPerMessage','BytesPerMessage'].includes(n)&&['GetVariables','SetVariables'].includes(i));
  const component={name:c,...(Object.hasOwn(item.component,'instance')?{instance:''}:{})},
   variable={name:n,...(Object.hasOwn(item.variable,'instance')?{instance:i}:{})};
  const attribute=Object.hasOwn(item,'attributeType')?one(item.attributeType,['Actual','Target','MinSet','MaxSet']):'Actual';
  const key=JSON.stringify([c,n,i,attribute]);requireValue(!seen.has(key));seen.add(key);
  const out:ObjectValue={component,variable,...(Object.hasOwn(item,'attributeType')?{attributeType:attribute}:{})};
  if(response)out.attributeStatus=one(item.attributeStatus,['Accepted','Rejected','UnknownComponent','UnknownVariable','NotSupportedAttributeType',...(write?['RebootRequired']:[])]);
  if(Object.hasOwn(item,'attributeValue')){
   const v=item.attributeValue;requireValue(typeof v==='string');
   requireValue(n==='IndicatorEnabled'?['true','false'].includes(v):n==='OutputLimit'?/^(0|[1-9][0-9]{0,2})$/.exec(v)?.[0]===v&&Number(v)<=100:
    n==='StartupMode'?['Eco','Normal'].includes(v):n==='ImmutableLabel'?v==='EV Charging Lab virtual station':n==='ItemsPerMessage'?v==='16':v==='16384');
   requireValue(!response||out.attributeStatus==='Accepted');out.attributeValue=v;
  }
  if(response&&!write&&out.attributeStatus==='Accepted')requireValue(Object.hasOwn(out,'attributeValue'));
  return out;
 });
}
function transaction(value:any){
 shape(value,['eventType','timestamp','triggerReason','seqNo','offline','transactionInfo','evse','meterValue'],['idToken']);
 const info=value.transactionInfo;shape(info,['transactionId','chargingState'],['stoppedReason']);
 requireValue(typeof info.transactionId==='string'&&/^tx-[1-9][0-9]{0,2}$/.exec(info.transactionId)?.[0]===info.transactionId);
 const transactionInfo:ObjectValue={transactionId:info.transactionId,chargingState:one(info.chargingState,['Charging','EVConnected','SuspendedEV','SuspendedEVSE','Idle'])};
 if(Object.hasOwn(info,'stoppedReason'))transactionInfo.stoppedReason=one(info.stoppedReason,['Local','ImmediateReset','EVDisconnected','DeAuthorized']);
 requireValue(typeof value.offline==='boolean');requireValue(Array.isArray(value.meterValue)&&value.meterValue.length<=2);
 const meterValue=value.meterValue.map((meter:any)=>{
  shape(meter,['timestamp','sampledValue']);requireValue(Array.isArray(meter.sampledValue)&&meter.sampledValue.length===1);
  return {timestamp:timestamp(meter.timestamp),sampledValue:meter.sampledValue.map((sample:any)=>{
   shape(sample,['value','context','measurand','unitOfMeasure']);shape(sample.unitOfMeasure,['unit']);
   requireValue(typeof sample.value==='number'&&Number.isFinite(sample.value)&&sample.value>=0&&sample.value<=1e9);
   return {value:sample.value,context:one(sample.context,['Transaction.Begin','Sample.Periodic','Transaction.End']),
    measurand:one(sample.measurand,['Energy.Active.Import.Register']),unitOfMeasure:{unit:one(sample.unitOfMeasure.unit,['Wh','kWh'])}};
  })};
 });
 return {eventType:one(value.eventType,['Started','Updated','Ended']),timestamp:timestamp(value.timestamp),
  triggerReason:one(value.triggerReason,['Authorized','MeterValuePeriodic','ChargingStateChanged','StopAuthorized','ResetCommand','EVDeparted','Deauthorized']),
  seqNo:integer(value.seqNo,0,255),offline:value.offline,transactionInfo,evse:evse(value.evse),
  ...(Object.hasOwn(value,'idToken')?{idToken:token(value.idToken)}:{}),meterValue};
}
function project(action:string,type:2|3|4,value:any):ObjectValue {
 if(type===4){shape(value,['rpcCode','detailsOmitted']);requireValue(value.detailsOmitted===true);return {rpcCode:one(value.rpcCode,RPC_CODES),detailsOmitted:true};}
 if(action==='GetVariables'||action==='SetVariables'){
  const write=action==='SetVariables',response=type===3,key=write?(response?'setVariableResult':'setVariableData'):(response?'getVariableResult':'getVariableData');
  shape(value,[key]);return {[key]:variableItems(value[key],write,response)};
 }
 if(type===3){
  if(action==='Reset'||action==='ChangeAvailability'){shape(value,['status']);return {status:one(value.status,['Accepted','Rejected','Scheduled'])};}
  if(action==='BootNotification'){shape(value,['status','currentTime','interval']);return {status:one(value.status,['Accepted','Pending','Rejected']),currentTime:timestamp(value.currentTime),interval:integer(value.interval,0,2147483647)};}
  if(action==='Heartbeat'){shape(value,['currentTime']);return {currentTime:timestamp(value.currentTime)};}
  if(action==='Authorize'||action==='TransactionEvent'){shape(value,action==='Authorize'?['idTokenInfo']:[],['idTokenInfo']);return Object.hasOwn(value,'idTokenInfo')?{idTokenInfo:tokenInfo(value.idTokenInfo)}:{};}
  shape(value,[]);return {};
 }
 if(action==='Reset'){shape(value,['type'],['evseId']);return {type:one(value.type,['Immediate','OnIdle']),...(Object.hasOwn(value,'evseId')?{evseId:one(value.evseId,[1])}:{})};}
 if(action==='ChangeAvailability'){shape(value,['operationalStatus'],['evse']);return {operationalStatus:one(value.operationalStatus,['Operative','Inoperative']),...(Object.hasOwn(value,'evse')?{evse:evse(value.evse)}:{})};}
 if(action==='Authorize'){shape(value,['idToken']);return {idToken:token(value.idToken)};}
 if(action==='BootNotification'){
  shape(value,['reason','chargingStation']);shape(value.chargingStation,['model','vendorName'],['firmwareVersion']);
  const s=value.chargingStation;return {reason:one(value.reason,['PowerUp','RemoteReset','ApplicationReset','LocalReset','ScheduledReset','Triggered','Unknown','Watchdog']),
   chargingStation:{model:text(s.model,20),vendorName:text(s.vendorName,50),...(Object.hasOwn(s,'firmwareVersion')?{firmwareVersion:text(s.firmwareVersion,50)}:{})}};
 }
 if(action==='Heartbeat'){shape(value,[]);return {};}
 if(action==='StatusNotification'){shape(value,['timestamp','connectorStatus','evseId','connectorId']);return {timestamp:timestamp(value.timestamp),connectorStatus:one(value.connectorStatus,['Available','Occupied','Reserved','Unavailable','Faulted']),evseId:one(value.evseId,[1]),connectorId:one(value.connectorId,[1])};}
 return transaction(value);
}
export function projectDeviceJournalPayload(action:unknown,type:unknown,input:unknown):JournalPayload {
 try {
  requireValue(typeof action==='string'&&ACTIONS.includes(action)&&[2,3,4].includes(type as number));
  const payload=project(action,type as 2|3|4,copy(input));
  return freeze({kind:'ProjectedPayload',coverage:'ClosedSelectedFieldsOnly',payload});
 }catch(error){
  return freeze({kind:'Unavailable',reason:error===LIMIT?'JOURNAL_PAYLOAD_LIMIT':'JOURNAL_PAYLOAD_UNSUPPORTED'});
 }
}

/** Precise public types are additional exports; the loose stable function/type
 * ABI above remains unchanged for existing callers and original fixtures. */
export type Device201JournalAction='BootNotification'|'Heartbeat'|'Authorize'|'StatusNotification'|'TransactionEvent'|'Reset'|'ChangeAvailability'|'GetVariables'|'SetVariables';
export type Device201JournalToken=Readonly<{idToken:string;type:'Local'}>;
export type Device201JournalTokenInfo=Readonly<{status:'Accepted'|'Blocked'|'ConcurrentTx'|'Expired'|'Invalid'|'NoCredit'|'NotAllowedTypeEVSE'|'NotAtThisLocation'|'NotAtThisTime'|'Unknown'|'Pending'|'Rejected';evseId?:readonly [1];cacheExpiryDateTime?:string}>;
export type Device201JournalEvse=Readonly<{id:1;connectorId?:1}>;
export type Device201JournalVariable=Readonly<{component:Readonly<{name:'EvLabCtrlr'|'DeviceDataCtrlr';instance?:''}>;variable:Readonly<{name:'IndicatorEnabled'|'OutputLimit'|'StartupMode'|'ImmutableLabel'|'ItemsPerMessage'|'BytesPerMessage';instance?:string}>;attributeType?:'Actual'|'Target'|'MinSet'|'MaxSet'}>;
export type Device201JournalVariableResult=Device201JournalVariable&Readonly<{attributeStatus:'Accepted'|'Rejected'|'UnknownComponent'|'UnknownVariable'|'NotSupportedAttributeType';attributeValue?:string}>;
export type Device201JournalMeter=Readonly<{timestamp:string;sampledValue:readonly Readonly<{value:number;context:'Transaction.Begin'|'Sample.Periodic'|'Transaction.End';measurand:'Energy.Active.Import.Register';unitOfMeasure:Readonly<{unit:'Wh'|'kWh'}>}>[]}>;
export type Device201JournalTransactionRequest=Readonly<{eventType:'Started'|'Updated'|'Ended';timestamp:string;triggerReason:'Authorized'|'MeterValuePeriodic'|'ChargingStateChanged'|'StopAuthorized'|'ResetCommand'|'EVDeparted'|'Deauthorized';seqNo:number;offline:boolean;transactionInfo:Readonly<{transactionId:string;chargingState:'Charging'|'EVConnected'|'SuspendedEV'|'SuspendedEVSE'|'Idle';stoppedReason?:'Local'|'ImmediateReset'|'EVDisconnected'|'DeAuthorized'}>;evse:Device201JournalEvse;idToken?:Device201JournalToken;meterValue:readonly Device201JournalMeter[]}>;
export type Device201JournalRequestMap={
 BootNotification:Readonly<{reason:'PowerUp'|'RemoteReset'|'ApplicationReset'|'LocalReset'|'ScheduledReset'|'Triggered'|'Unknown'|'Watchdog';chargingStation:Readonly<{model:string;vendorName:string;firmwareVersion?:string}>}>;
 Heartbeat:Readonly<Record<string,never>>;
 Authorize:Readonly<{idToken:Device201JournalToken}>;
 StatusNotification:Readonly<{timestamp:string;connectorStatus:'Available'|'Occupied'|'Reserved'|'Unavailable'|'Faulted';evseId:1;connectorId:1}>;
 TransactionEvent:Device201JournalTransactionRequest;
 Reset:Readonly<{type:'Immediate'|'OnIdle';evseId?:1}>;
 ChangeAvailability:Readonly<{operationalStatus:'Operative'|'Inoperative';evse?:Device201JournalEvse}>;
 GetVariables:Readonly<{getVariableData:readonly Device201JournalVariable[]}>;
 SetVariables:Readonly<{setVariableData:readonly (Device201JournalVariable&Readonly<{attributeValue:string}>)[]}>;
};
export type Device201JournalResponseMap={
 BootNotification:Readonly<{status:'Accepted'|'Pending'|'Rejected';currentTime:string;interval:number}>;
 Heartbeat:Readonly<{currentTime:string}>;
 Authorize:Readonly<{idTokenInfo:Device201JournalTokenInfo}>;
 StatusNotification:Readonly<Record<string,never>>;
 TransactionEvent:Readonly<{idTokenInfo?:Device201JournalTokenInfo}>;
 Reset:Readonly<{status:'Accepted'|'Rejected'|'Scheduled'}>;
 ChangeAvailability:Readonly<{status:'Accepted'|'Rejected'|'Scheduled'}>;
 GetVariables:Readonly<{getVariableResult:readonly Device201JournalVariableResult[]}>;
 SetVariables:Readonly<{setVariableResult:readonly (Omit<Device201JournalVariableResult,'attributeStatus'|'attributeValue'>&Readonly<{attributeStatus:Device201JournalVariableResult['attributeStatus']|'RebootRequired'}>)[]}>;
};
export type Device201JournalRpcError=Readonly<{rpcCode:'FormatViolation'|'GenericError'|'InternalError'|'MessageTypeNotSupported'|'NotImplemented'|'NotSupported'|'OccurrenceConstraintViolation'|'PropertyConstraintViolation'|'ProtocolError'|'RpcFrameworkError'|'SecurityError'|'TypeConstraintViolation'|'Unrecognized';detailsOmitted:true}>;
export type Device201JournalSelectedPayload={ [A in Device201JournalAction]:Readonly<{action:A;type:2;payload:Device201JournalRequestMap[A]}>|Readonly<{action:A;type:3;payload:Device201JournalResponseMap[A]}>|Readonly<{action:A;type:4;payload:Device201JournalRpcError}> }[Device201JournalAction];
