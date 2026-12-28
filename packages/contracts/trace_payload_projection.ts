/** Pure selected-field minimization, not schema validation/source proof/authority.
 * Raw bodies and equality maps are transient. No transport, clock sampling or IO. */
import {importTraceEnvelopes,canonicalTraceEnvelopes,TRACE_IMPORT_LIMITS,type SanitizedTrace,type TraceEvent} from './imported_trace';
export type TraceProjectionProtocol=SanitizedTrace['protocol'];
export type TraceProjectionAction='BootNotification'|'Heartbeat'|'StatusNotification'|'Authorize'|'StartTransaction'|'MeterValues'|'StopTransaction'|'TransactionEvent'|'Reset'|'ChangeAvailability'|'GetVariables'|'SetVariables';
export type TraceNumericValue=Readonly<{kind:'ParsedNumber';value:number}>|Readonly<{kind:'DecimalText';value:string}>;
export type TraceProjectionAlias<G extends string=string>=`${G}-${number}`;
const omissionCodes=['UnknownFieldsOmitted','UnsafeOrUnrecognizedFieldOmitted','IdentityValuesAliased','AttributeValuesOmitted','SignedDataOmitted','ErrorDescriptionAndDetailsOmitted','UnattributedPayloadOmitted']as const;
export type TraceProjectionOmission=typeof omissionCodes[number];
const policy=['IdentifiersUsePerConnectionOpaqueEqualityAliases','AttributeValuesAlwaysOmitted','ArbitraryTextEndpointsCredentialsOmitted','CustomDataSignaturesUnknownFieldsOmitted','NoUnitOrPhysicsNormalization','NotRawSourceAuthenticityOrSchemaProof']as const;
export class TracePayloadProjectionFault extends Error{constructor(readonly code:'TRACE_PROJECTION_INVALID'|'TRACE_PROJECTION_LIMIT',readonly line=0){super(code);this.name='TracePayloadProjectionFault';}}
const INVALID=Symbol('trace projection invalid'),LIMIT=Symbol('trace projection limit'),SKIP=Symbol('trace projection skip');
const branded=new WeakSet<object>();
const maxNumber=Number.MAX_SAFE_INTEGER;
type AliasGroup='transaction'|'token'|'component'|'variable'|'identity';
type Rule={kind:'number'|'integer'|'boolean'|'utc'|'measurement'}|{kind:'enum';values:readonly string[];fallback?:string}|{kind:'literal';value:string}|{kind:'alias';group:AliasGroup;domain:string}|{kind:'object';fields:Record<string,Field>;sample16?:boolean}|{kind:'array';item:Rule};
type Field={source:readonly string[];rule:Rule;rawOnly?:boolean};
const field=<R extends Rule>(rule:R,...source:string[])=>({source,rule});
const object=<F extends Record<string,Field>>(fields:F,sample16=false)=>({kind:'object' as const,fields,sample16});
const array=<R extends Rule>(item:R)=>({kind:'array' as const,item});
const enumeration=<const V extends readonly string[]>(...values:V)=>({kind:'enum' as const,values});
const unknown=<const V extends readonly string[]>(...values:V)=>({kind:'enum' as const,values:[...values,'Unknown']as readonly(V[number]|'Unknown')[],fallback:'Unknown'});
const alias=<G extends AliasGroup>(group:G,domain:string=group)=>({kind:'alias' as const,group,domain});
const number={kind:'number'}as const,boolean={kind:'boolean'}as const,integer={kind:'integer'}as const,utc={kind:'utc'}as const,measurement={kind:'measurement'}as const;
const omitted={kind:'literal',value:'Omitted'}as const,unknownUnit={kind:'literal',value:'Unknown'}as const;
const registration=enumeration('Accepted','Pending','Rejected');
const authorization16=enumeration('Accepted','Blocked','Expired','Invalid','ConcurrentTx');
const authorization201=enumeration('Accepted','Blocked','ConcurrentTx','Expired','Invalid','NoCredit','NotAllowedTypeEVSE','NotAtThisLocation','NotAtThisTime','Unknown','Pending');
const availability=enumeration('Accepted','Rejected','Scheduled');
const context=unknown('Interruption.Begin','Interruption.End','Other','Sample.Clock','Sample.Periodic','Transaction.Begin','Transaction.End','Trigger');
const measurand=unknown('Energy.Active.Import.Register','Energy.Active.Export.Register','Energy.Reactive.Import.Register','Energy.Reactive.Export.Register','Energy.Active.Import.Interval','Energy.Active.Export.Interval','Energy.Reactive.Import.Interval','Energy.Reactive.Export.Interval','Power.Active.Import','Power.Active.Export','Power.Offered','Power.Reactive.Import','Power.Reactive.Export','Power.Factor','Current.Import','Current.Export','Current.Offered','Voltage','Frequency','Temperature','SoC','RPM');
const unit=unknown('Wh','kWh','varh','kvarh','W','kW','VA','kVA','var','kvar','A','V','K','Celsius','Fahrenheit','Percent','Hz');
const phase=unknown('L1','L2','L3','N','L1-N','L2-N','L3-N','L1-L2','L2-L3','L3-L1');
const location=unknown('Body','Cable','EV','Inlet','Outlet');
const attr=enumeration('Actual','Target','MinSet','MaxSet');
const attrStatus=enumeration('Accepted','Rejected','UnknownComponent','UnknownVariable','NotSupportedAttributeType','RebootRequired');
const bootReason=enumeration('ApplicationReset','FirmwareUpdate','LocalReset','PowerUp','RemoteReset','ScheduledReset','Triggered','Unknown','Watchdog');
const stopped201=enumeration('DeAuthorized','EmergencyStop','EnergyLimitReached','EVDisconnected','GroundFault','ImmediateReset','Local','LocalOutOfCredit','MasterPass','Other','OvercurrentFault','PowerLoss','PowerQuality','Reboot','Remote','SOCLimitReached','StoppedByEV','TimeLimitReached','Timeout');
const stopped16=enumeration('DeAuthorized','EmergencyStop','EVDisconnected','HardReset','Local','Other','PowerLoss','Reboot','Remote','SoftReset','UnlockCommand');
const rpc16=['NotImplemented','NotSupported','InternalError','ProtocolError','SecurityError','FormationViolation','PropertyConstraintViolation','OccurenceConstraintViolation','TypeConstraintViolation','GenericError']as const;
const rpc201=['NotImplemented','NotSupported','InternalError','ProtocolError','SecurityError','FormatViolation','PropertyConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation','RpcFrameworkError','GenericError']as const;
const token16=object({status:field(authorization16,'status'),expiry:field(utc,'expiryDate'),parentToken:field(alias('token'),'parentIdTag')});
const token201=object({alias:field(alias('token'),'idToken'),type:field(enumeration('Central','eMAID','ISO14443','ISO15693','KeyCode','Local','MacAddress','NoAuthorization'),'type')});
const info201=object({status:field(authorization201,'status'),expiry:field(utc,'cacheExpiryDateTime'),groupToken:field(token201,'groupIdToken')});
const station201=object({vendor:field(alias('identity','vendor'),'vendorName'),model:field(alias('identity','model'),'model'),serial:field(alias('identity','stationSerial'),'serialNumber'),firmware:field(alias('identity','firmware'),'firmwareVersion')});
const component=object({name:field(alias('component'),'name'),instance:field(alias('identity','componentInstance'),'instance'),evseId:field(integer,'evse','id'),connectorId:field(integer,'evse','connectorId')});
const variable=object({name:field(alias('variable'),'name'),instance:field(alias('identity','variableInstance'),'instance')});
const variableFields={component:field(component,'component'),variable:field(variable,'variable'),attributeType:field(attr,'attributeType'),attributeValue:field(omitted,'attributeValue')};
const variableCall=object(variableFields),getResult=object({...variableFields,attributeStatus:field(enumeration('Accepted','Rejected','UnknownComponent','UnknownVariable','NotSupportedAttributeType'),'attributeStatus')}),setResult=object({...variableFields,attributeStatus:field(attrStatus,'attributeStatus')});
const sample16=object({value:{...field(measurement,'value'),rawOnly:true},format:field(unknown('Raw','SignedData'),'format'),context:field(context,'context'),measurand:field(measurand,'measurand'),phase:field(phase,'phase'),location:field(location,'location'),unit:field(unit,'unit')},true);
const sample201=object({value:field(measurement,'value'),context:field(context,'context'),measurand:field(measurand,'measurand'),phase:field(phase,'phase'),location:field(location,'location'),unit:field(unit,'unitOfMeasure','unit'),multiplier:field(integer,'unitOfMeasure','multiplier')});
const meter16=object({timestamp:field(utc,'timestamp'),samples:field(array(sample16),'sampledValue')});
const meter201=object({timestamp:field(utc,'timestamp'),samples:field(array(sample201),'sampledValue')});
const empty=object({});
const specs={
 'OCPP1.6J':{
  'BootNotification.Call':object({vendor:field(alias('identity','vendor'),'chargePointVendor'),model:field(alias('identity','model'),'chargePointModel'),serial:field(alias('identity','stationSerial'),'chargePointSerialNumber'),boxSerial:field(alias('identity','boxSerial'),'chargeBoxSerialNumber'),firmware:field(alias('identity','firmware'),'firmwareVersion'),meterSerial:field(alias('identity','meterSerial'),'meterSerialNumber')}),
  'BootNotification.Result':object({status:field(registration,'status'),currentTime:field(utc,'currentTime'),interval:field(integer,'interval')}),
  'Heartbeat.Call':empty,'Heartbeat.Result':object({currentTime:field(utc,'currentTime')}),
  'StatusNotification.Call':object({connectorId:field(integer,'connectorId'),status:field(enumeration('Available','Preparing','Charging','SuspendedEVSE','SuspendedEV','Finishing','Reserved','Unavailable','Faulted'),'status'),errorCode:field(enumeration('ConnectorLockFailure','EVCommunicationError','GroundFailure','HighTemperature','InternalError','LocalListConflict','NoError','OtherError','OverCurrentFailure','PowerMeterFailure','PowerSwitchFailure','ReaderFailure','ResetFailure','UnderVoltage','OverVoltage','WeakSignal'),'errorCode'),timestamp:field(utc,'timestamp')}),'StatusNotification.Result':empty,
  'Authorize.Call':object({token:field(alias('token'),'idTag')}),'Authorize.Result':object({tokenInfo:field(token16,'idTagInfo')}),
  'StartTransaction.Call':object({connectorId:field(integer,'connectorId'),token:field(alias('token'),'idTag'),meterStart:field(measurement,'meterStart'),unit:field(unknownUnit),timestamp:field(utc,'timestamp'),reservation:field(alias('identity','reservation'),'reservationId')}),
  'StartTransaction.Result':object({transaction:field(alias('transaction'),'transactionId'),tokenInfo:field(token16,'idTagInfo')}),
  'MeterValues.Call':object({connectorId:field(integer,'connectorId'),transaction:field(alias('transaction'),'transactionId'),meters:field(array(meter16),'meterValue')}),'MeterValues.Result':empty,
  'StopTransaction.Call':object({transaction:field(alias('transaction'),'transactionId'),token:field(alias('token'),'idTag'),meterStop:field(measurement,'meterStop'),unit:field(unknownUnit),timestamp:field(utc,'timestamp'),reason:field(stopped16,'reason'),meters:field(array(meter16),'transactionData')}),'StopTransaction.Result':object({tokenInfo:field(token16,'idTagInfo')})
 },
 'OCPP2.0.1':{
  'BootNotification.Call':object({reason:field(bootReason,'reason'),station:field(station201,'chargingStation')}),'BootNotification.Result':object({status:field(registration,'status'),currentTime:field(utc,'currentTime'),interval:field(integer,'interval')}),
  'Heartbeat.Call':empty,'Heartbeat.Result':object({currentTime:field(utc,'currentTime')}),
  'Authorize.Call':object({token:field(token201,'idToken')}),'Authorize.Result':object({tokenInfo:field(info201,'idTokenInfo')}),
  'StatusNotification.Call':object({timestamp:field(utc,'timestamp'),evseId:field(integer,'evseId'),connectorId:field(integer,'connectorId'),status:field(enumeration('Available','Occupied','Reserved','Unavailable','Faulted'),'connectorStatus')}),'StatusNotification.Result':empty,
  'TransactionEvent.Call':object({eventType:field(enumeration('Started','Updated','Ended'),'eventType'),timestamp:field(utc,'timestamp'),triggerReason:field(enumeration('Authorized','CablePluggedIn','ChargingRateChanged','ChargingStateChanged','Deauthorized','EnergyLimitReached','EVCommunicationLost','EVConnectTimeout','MeterValueClock','MeterValuePeriodic','TimeLimitReached','Trigger','UnlockCommand','StopAuthorized','EVDeparted','EVDetected','RemoteStop','RemoteStart','AbnormalCondition','SignedDataReceived','ResetCommand'),'triggerReason'),seqNo:field(integer,'seqNo'),offline:field(boolean,'offline'),transaction:field(alias('transaction'),'transactionInfo','transactionId'),chargingState:field(enumeration('Charging','EVConnected','SuspendedEV','SuspendedEVSE','Idle'),'transactionInfo','chargingState'),stoppedReason:field(stopped201,'transactionInfo','stoppedReason'),evseId:field(integer,'evse','id'),connectorId:field(integer,'evse','connectorId'),token:field(token201,'idToken'),meters:field(array(meter201),'meterValue')}),'TransactionEvent.Result':object({tokenInfo:field(info201,'idTokenInfo')}),
  'Reset.Call':object({type:field(enumeration('Immediate','OnIdle'),'type'),evseId:field(integer,'evseId')}),'Reset.Result':object({status:field(availability,'status')}),
  'ChangeAvailability.Call':object({status:field(enumeration('Operative','Inoperative'),'operationalStatus'),evseId:field(integer,'evse','id'),connectorId:field(integer,'evse','connectorId')}),'ChangeAvailability.Result':object({status:field(availability,'status')}),
  'GetVariables.Call':object({items:field(array(variableCall),'getVariableData')}),'GetVariables.Result':object({items:field(array(getResult),'getVariableResult')}),
  'SetVariables.Call':object({items:field(array(variableCall),'setVariableData')}),'SetVariables.Result':object({items:field(array(setResult),'setVariableResult')})
 }
}as const;
type Output<R>=R extends{kind:'enum';values:readonly(infer V)[]}?V:R extends{kind:'literal';value:infer V}?V:R extends{kind:'alias';group:infer G extends string}?TraceProjectionAlias<G>:R extends{kind:'measurement'}?TraceNumericValue:R extends{kind:'boolean'}?boolean:R extends{kind:'utc'}?string:R extends{kind:'number'|'integer'}?number:R extends{kind:'array';item:infer I}?readonly Readonly<{index:number;fields:Output<I>|null}>[]:R extends{kind:'object';fields:infer F}?Readonly<{[K in keyof F]?:F[K]extends{rule:infer V}?Output<V>:never}>:never;
type PayloadFor<P extends TraceProjectionProtocol>={[K in keyof typeof specs[P]]:Readonly<{tag:K;fields:Output<typeof specs[P][K]>}>}[keyof typeof specs[P]];
export type TraceSafePayload=PayloadFor<'OCPP1.6J'>|PayloadFor<'OCPP2.0.1'>|Readonly<{tag:'Unattributed';fields:null}>|Readonly<{tag:'CallError';fields:Readonly<{code:typeof rpc16[number]|typeof rpc201[number]|'Omitted'}>}>;
export type TraceProjectedEvent=Readonly<{ordinal:number;action:TraceProjectionAction|null;kind:TraceEvent['kind'];payload:TraceSafePayload;omissions:readonly TraceProjectionOmission[]}>;
export type TracePayloadProjection=Readonly<{format:'local-offline-trace-safe-fields@1';protocol:TraceProjectionProtocol;coverage:'SelectedAllowlistedFieldsOnly';validation:'WireSchemaNotValidated';clock:'DeclaredUnverifiedUTC';identityPolicy:'PerConnectionOpaqueEqualityAliases';deviceEffect:'NotEvaluated';testAcceptance:'NotEvaluated';policy:readonly typeof policy[number][];events:readonly TraceProjectedEvent[]}>;
export type TracePayloadProjectionResult=Readonly<{envelope:SanitizedTrace;projection:TracePayloadProjection}>;
function plain(v:unknown):v is Record<string,unknown>{return !!v&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);}
function numeric(v:unknown,whole=false):v is number{return typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=maxNumber&&(!whole||Number.isSafeInteger(v));}
function timestamp(v:unknown):v is string{if(typeof v!=='string')return false;const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?Z$/.exec(v);if(!m||m[0]!==v)return false;const [y,mo,day,h,mi,s]=m.slice(1,7).map(Number),d=new Date(0);d.setUTCFullYear(y,mo-1,day);d.setUTCHours(h,mi,s,0);return d.getUTCFullYear()===y&&d.getUTCMonth()===mo-1&&d.getUTCDate()===day&&d.getUTCHours()===h&&d.getUTCMinutes()===mi&&d.getUTCSeconds()===s;}
function decimal(v:unknown):v is string{if(typeof v!=='string'||v.length>64)return false;const match=/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]{1,3})?$/.exec(v);return match?.[0]===v&&numeric(Number(v));}
function encoded(v:unknown){const text=JSON.stringify(v);if(text.length>TRACE_IMPORT_LIMITS.inputBytes||new TextEncoder().encode(text).length>TRACE_IMPORT_LIMITS.inputBytes)throw LIMIT;return text;}
function freeze<T>(v:T):T{if(v&&typeof v==='object'){for(const item of Object.values(v))freeze(item);Object.freeze(v);}return v;}
function ownCopy(v:unknown,depth=0,budget={nodes:0}):any{
 if(++budget.nodes>TRACE_IMPORT_LIMITS.nodes||depth>TRACE_IMPORT_LIMITS.depth)throw LIMIT;
 if(v===null||typeof v==='string'||typeof v==='boolean')return v;if(typeof v==='number'){if(!Number.isFinite(v))throw INVALID;return v;}
 if(!v||typeof v!=='object')throw INVALID;const keys=Reflect.ownKeys(v);if(keys.some(k=>typeof k!=='string'))throw INVALID;
 if(Array.isArray(v)){const length=Object.getOwnPropertyDescriptor(v,'length');if(!length||!('value'in length)||!Number.isSafeInteger(length.value)||length.value<0||length.value>TRACE_IMPORT_LIMITS.nodes||Object.getPrototypeOf(v)!==Array.prototype||keys.length!==length.value+1)throw INVALID;const a=[];for(let i=0;i<length.value;i++){const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d||!('value'in d)||!d.enumerable)throw INVALID;a.push(ownCopy(d.value,depth+1,budget));}return a;}
 if(!plain(v))throw INVALID;const result=Object.create(null);for(const key of keys as string[]){const d=Object.getOwnPropertyDescriptor(v,key);if(!d||!('value'in d)||!d.enumerable)throw INVALID;result[key]=ownCopy(d.value,depth+1,budget);}return result;
}
function closed(v:unknown,keys:readonly string[]):asserts v is Record<string,any>{if(!plain(v)||Object.keys(v).length!==keys.length||Object.keys(v).some(k=>!keys.includes(k)))throw INVALID;}
class Aliases{
 private source=new Map<string,string>();private seen=new Map<AliasGroup,Map<string,string>>();
 create(group:AliasGroup,domain:string,connection:string,raw:unknown):string|typeof SKIP{
  if(!(typeof raw==='string'&&raw.length>0&&raw.length<=512||numeric(raw,true)))return SKIP;
  const key=JSON.stringify([group,domain,connection,typeof raw,raw]),prior=this.source.get(key);if(prior)return prior;
  const seen=this.seen.get(group)??new Map<string,string>(),value=group+'-'+(seen.size+1);this.seen.set(group,seen);seen.set(value,connection+'\0'+domain);this.source.set(key,value);return value;
 }
 check(group:AliasGroup,domain:string,connection:string,v:unknown){if(typeof v!=='string')throw INVALID;const m=new RegExp('^'+group+'-([1-9][0-9]{0,6})$').exec(v);if(!m||m[0]!==v||Number(m[1])>TRACE_IMPORT_LIMITS.nodes)throw INVALID;const seen=this.seen.get(group)??new Map<string,string>(),owner=connection+'\0'+domain;if(seen.has(v)){if(seen.get(v)!==owner)throw INVALID;}else{if(Number(m[1])!==seen.size+1)throw INVALID;seen.set(v,owner);this.seen.set(group,seen);}return v;}
}
type Context={connection:string;aliases:Aliases;omissions:Set<TraceProjectionOmission>};
function at(v:unknown,path:readonly string[]):unknown{let value=v;for(const key of path){if(!plain(value))return undefined;value=value[key];}return value;}
function project(rule:Rule,raw:unknown,c:Context):unknown|typeof SKIP{
 if(rule.kind==='literal'){if(rule.value==='Omitted')c.omissions.add('AttributeValuesOmitted');return rule.value;}
 if(rule.kind==='enum'){if(typeof raw==='string'&&rule.values.includes(raw))return raw;if(rule.fallback!==undefined){if(raw!==undefined)c.omissions.add('UnsafeOrUnrecognizedFieldOmitted');return rule.fallback;}}
 else if(rule.kind==='number'&&numeric(raw)||rule.kind==='integer'&&numeric(raw,true))return raw;
 else if(rule.kind==='boolean'&&typeof raw==='boolean')return raw;
 else if(rule.kind==='utc'&&timestamp(raw))return raw;
 else if(rule.kind==='measurement'){if(numeric(raw))return {kind:'ParsedNumber',value:raw};if(decimal(raw))return {kind:'DecimalText',value:raw};}
 else if(rule.kind==='alias'){const v=c.aliases.create(rule.group,rule.domain,c.connection,raw);if(v!==SKIP){c.omissions.add('IdentityValuesAliased');return v;}}
 else if(rule.kind==='array'&&Array.isArray(raw))return raw.map((v,index)=>{const fields=project(rule.item,v,c);return {index:index+1,fields:fields===SKIP?null:fields};});
 else if(rule.kind==='object'&&plain(raw)){
  const allowed=new Set(Object.values(rule.fields).map(f=>f.source[0]));if(Object.keys(raw).some(k=>!allowed.has(k)))c.omissions.add('UnknownFieldsOmitted');const result:Record<string,unknown>={};
  for(const [key,f]of Object.entries(rule.fields)){if(f.rawOnly&&raw.format!==undefined&&raw.format!=='Raw'){c.omissions.add(raw.format==='SignedData'?'SignedDataOmitted':'UnsafeOrUnrecognizedFieldOmitted');continue;}const value=project(f.rule,at(raw,f.source),c);if(value!==SKIP)result[key]=value;}
  return result;
 }
 if(raw!==undefined)c.omissions.add('UnsafeOrUnrecognizedFieldOmitted');return SKIP;
}
function decode(rule:Rule,v:unknown,c:Context):unknown{
 if(rule.kind==='literal'){if(v!==rule.value)throw INVALID;if(rule.value==='Omitted')c.omissions.add('AttributeValuesOmitted');return v;}
 if(rule.kind==='enum'){if(typeof v!=='string'||!rule.values.includes(v))throw INVALID;return v;}
 if(rule.kind==='number'||rule.kind==='integer'){if(!numeric(v,rule.kind==='integer'))throw INVALID;return v;}
 if(rule.kind==='boolean'){if(typeof v!=='boolean')throw INVALID;return v;}
 if(rule.kind==='utc'){if(!timestamp(v))throw INVALID;return v;}
 if(rule.kind==='measurement'){closed(v,['kind','value']);if(v.kind==='ParsedNumber'?numeric(v.value):v.kind==='DecimalText'?decimal(v.value):false)return {kind:v.kind,value:v.value};throw INVALID;}
 if(rule.kind==='alias'){c.omissions.add('IdentityValuesAliased');return c.aliases.check(rule.group,rule.domain,c.connection,v);}
 if(rule.kind==='array'){if(!Array.isArray(v))throw INVALID;return v.map((entry,index)=>{closed(entry,['index','fields']);if(entry.index!==index+1)throw INVALID;return {index:index+1,fields:entry.fields===null?null:decode(rule.item,entry.fields,c)};});}
 if(rule.kind==='object'){if(!plain(v)||Object.keys(v).some(k=>!Object.hasOwn(rule.fields,k)))throw INVALID;const result:Record<string,unknown>={};for(const [key,f]of Object.entries(rule.fields)){if(Object.hasOwn(v,key))result[key]=decode(f.rule,v[key],c);else if(f.rule.kind==='literal'||f.rule.kind==='enum'&&f.rule.fallback!==undefined)throw INVALID;}if(rule.sample16&&result.format==='SignedData'){if(Object.hasOwn(result,'value'))throw INVALID;c.omissions.add('SignedDataOmitted');}return result;}
 throw INVALID;
}
function specFor(protocol:TraceProjectionProtocol,e:TraceEvent):{tag:string;rule:Rule}|null{if(e.action===null)return null;const tag=e.action+'.'+e.kind,value=(specs[protocol]as Record<string,Rule>)[tag];if(!value)throw INVALID;return {tag,rule:value};}
function projectionHeader(protocol:TraceProjectionProtocol,events:unknown[]){return {format:'local-offline-trace-safe-fields@1',protocol,coverage:'SelectedAllowlistedFieldsOnly',validation:'WireSchemaNotValidated',clock:'DeclaredUnverifiedUTC',identityPolicy:'PerConnectionOpaqueEqualityAliases',deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated',policy:[...policy],events};}
function pairBound(envelope:SanitizedTrace,projection:unknown){encoded({envelope,projection});}
/** The returned envelope is the actual original importer object/brand. */
export function buildTracePayloadProjection(rawNDJSON:string):TracePayloadProjectionResult{
 try{
  if(typeof rawNDJSON!=='string')throw INVALID;if(rawNDJSON.length>TRACE_IMPORT_LIMITS.inputBytes||new TextEncoder().encode(rawNDJSON).length>TRACE_IMPORT_LIMITS.inputBytes)throw LIMIT;const envelope=importTraceEnvelopes(rawNDJSON);
  const text=rawNDJSON.charCodeAt(0)===0xfeff?rawNDJSON.slice(1):rawNDJSON,lines=text.split('\n');if(lines.at(-1)==='')lines.pop();const aliases=new Aliases(),events=[];
  for(const e of envelope.events){const raw=JSON.parse(lines[e.line-1]),frame=raw.frame,c:Context={connection:e.connection,aliases,omissions:new Set};let payload:any;
   if(e.kind==='Error'){const codes=envelope.protocol==='OCPP1.6J'?rpc16:rpc201,code=(codes as readonly string[]).includes(frame[2])?frame[2]:'Omitted';payload={tag:'CallError',fields:{code}};c.omissions.add('ErrorDescriptionAndDetailsOmitted');}
   else{const spec=specFor(envelope.protocol,e);if(spec){const fields=project(spec.rule,frame[frame.length-1],c);payload={tag:spec.tag,fields:fields===SKIP?{}:fields};}else{payload={tag:'Unattributed',fields:null};c.omissions.add('UnattributedPayloadOmitted');}}
   events.push({ordinal:e.ordinal,action:e.action,kind:e.kind,payload,omissions:omissionCodes.filter(code=>c.omissions.has(code))});
  }
  const projection=decodeProjection(projectionHeader(envelope.protocol,events),envelope);pairBound(envelope,projection);return Object.freeze({envelope,projection});
 }catch(error){throw new TracePayloadProjectionFault(error===LIMIT?'TRACE_PROJECTION_LIMIT':'TRACE_PROJECTION_INVALID');}
}
/** DTO coherence/minimization only. Never original raw provenance/current access. */
function decodeProjection(input:unknown,envelope:SanitizedTrace):TracePayloadProjection{
  canonicalTraceEnvelopes(envelope);let raw=input;if(typeof raw==='string'){if(raw.length>TRACE_IMPORT_LIMITS.inputBytes||new TextEncoder().encode(raw).length>TRACE_IMPORT_LIMITS.inputBytes)throw LIMIT;raw=JSON.parse(raw);}const d=ownCopy(raw);encoded(d);closed(d,['format','protocol','coverage','validation','clock','identityPolicy','deviceEffect','testAcceptance','policy','events']);const header=projectionHeader(envelope.protocol,[]);for(const key of ['format','protocol','coverage','validation','clock','identityPolicy','deviceEffect','testAcceptance']as const)if(d[key]!==header[key])throw INVALID;if(!Array.isArray(d.policy)||d.policy.length!==policy.length||d.policy.some((v:any,i:number)=>v!==policy[i])||!Array.isArray(d.events)||d.events.length!==envelope.events.length)throw INVALID;
  const aliases=new Aliases(),events=[];
  for(let i=0;i<d.events.length;i++){const e=envelope.events[i],v=d.events[i];closed(v,['ordinal','action','kind','payload','omissions']);if(v.ordinal!==e.ordinal||v.action!==e.action||v.kind!==e.kind||!Array.isArray(v.omissions)||v.omissions.some((code:any,index:number)=>!omissionCodes.includes(code)||index>0&&omissionCodes.indexOf(code)<=omissionCodes.indexOf(v.omissions[index-1])))throw INVALID;closed(v.payload,['tag','fields']);const c:Context={connection:e.connection,aliases,omissions:new Set};let payload:any;
   if(e.kind==='Error'){if(v.payload.tag!=='CallError')throw INVALID;closed(v.payload.fields,['code']);const codes=envelope.protocol==='OCPP1.6J'?rpc16:rpc201;if(v.payload.fields.code!=='Omitted'&&!(codes as readonly unknown[]).includes(v.payload.fields.code))throw INVALID;payload={tag:'CallError',fields:{code:v.payload.fields.code}};c.omissions.add('ErrorDescriptionAndDetailsOmitted');}
   else{const spec=specFor(envelope.protocol,e);if(spec){if(v.payload.tag!==spec.tag)throw INVALID;payload={tag:spec.tag,fields:decode(spec.rule,v.payload.fields,c)};}else{if(v.payload.tag!=='Unattributed'||v.payload.fields!==null)throw INVALID;payload={tag:'Unattributed',fields:null};c.omissions.add('UnattributedPayloadOmitted');}}
   if([...c.omissions].some(code=>!v.omissions.includes(code)))throw INVALID;
   events.push({ordinal:e.ordinal,action:e.action,kind:e.kind,payload,omissions:v.omissions});
  }
  const result=projectionHeader(envelope.protocol,events);pairBound(envelope,result);freeze(result);branded.add(result);return result as TracePayloadProjection;
}
export function decodeTracePayloadProjection(input:unknown,envelope:SanitizedTrace):TracePayloadProjection{try{return decodeProjection(input,envelope);}catch(error){throw new TracePayloadProjectionFault(error===LIMIT?'TRACE_PROJECTION_LIMIT':'TRACE_PROJECTION_INVALID');}}
export function canonicalTracePayloadProjection(projection:TracePayloadProjection):string{if(!projection||typeof projection!=='object'||!branded.has(projection))throw new TracePayloadProjectionFault('TRACE_PROJECTION_INVALID');try{return encoded(projection);}catch(error){throw new TracePayloadProjectionFault(error===LIMIT?'TRACE_PROJECTION_LIMIT':'TRACE_PROJECTION_INVALID');}}
