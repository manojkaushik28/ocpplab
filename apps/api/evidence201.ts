/** Original allowlisted evidence projection, independent of the 1.6 redactor. */
import type {Ocpp201Fixture,Ocpp201IdentityPort,Ocpp201WireObservation} from '../../packages/contracts/ocpp201_runtime';
import {OCPP201_INTERNAL_ACTIONS} from '../../packages/contracts/ocpp201_runtime';
export const REDACTION201_REVISION='local-ocpp201-redaction@1';
export const EVIDENCE201_RPC_CODES=['NotImplemented','NotSupported','InternalError','ProtocolError','SecurityError','FormatViolation','PropertyConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation','RpcFrameworkError','GenericError'];
export class Evidence201Fault extends Error{constructor(public readonly code:string){super('OCPP 2.0.1 evidence is unavailable.');}}
const object=(value:any):boolean=>value!==null && typeof value==='object' && !Array.isArray(value);
function fail(code:string):never{throw new Evidence201Fault(code);}
const timestamp=(value:any):boolean=>typeof value==='string' && value.length<=40 && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
const numeric=(value:any):boolean=>typeof value==='number' && Number.isFinite(value);
function bounded(value:any,depth=0,budget={nodes:0}):void{
 if(depth>16 || ++budget.nodes>4096)fail('OCPP201_REDACTION_STRUCTURE_LIMIT');
 if(value===null || typeof value==='string' || typeof value==='boolean')return;
 if(typeof value==='number'){if(!Number.isFinite(value))fail('OCPP201_REDACTION_NOT_JSON');return;}
 if(typeof value!=='object' || !Array.isArray(value) && Object.getPrototypeOf(value)!==Object.prototype && Object.getPrototypeOf(value)!==null)fail('OCPP201_REDACTION_NOT_JSON');
 for(const child of Object.values(value))bounded(child,depth+1,budget);
}
export type Evidence201Options={fixture:Ocpp201Fixture;identities:Ocpp201IdentityPort;chargingStation?:{model:string;vendorName:string;firmwareVersion?:string}};
export class Evidence201Redactor {
 private tokens=new Map<string,string>();private transactions=new Map<string,string>();private messages=new Map<string,string>();
 private identifierBytes=0;private aliasOrder:readonly string[];private publicMetadata:Record<string,string>;
 constructor(options:Evidence201Options){
  const rows=options?.fixture?.identities;
  if(!Array.isArray(rows) || rows.length>64 || !options.identities || typeof options.identities.wireToken!=='function' || typeof options.identities.wireTransactionId!=='function')fail('OCPP201_REDACTION_CONTEXT');
  this.aliasOrder=rows.map(row=>row.alias);
  if(new Set(this.aliasOrder).size!==rows.length || this.aliasOrder.some(alias=>typeof alias!=='string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(alias)))fail('OCPP201_REDACTION_CONTEXT');
  for(let index=0;index<rows.length;index++){
   const token=options.identities.wireToken(rows[index].alias);
   if(!token || token.type!=='Local' || typeof token.idToken!=='string' || token.idToken.length<1 || token.idToken.length>36 || this.tokens.has(token.idToken.toLowerCase()))fail('OCPP201_REDACTION_IDENTITY_COLLISION');
   this.tokens.set(token.idToken.toLowerCase(),'identity-'+(index+1));this.identifierBytes+=Buffer.byteLength(token.idToken);
  }
  for(let index=1;index<=256;index++){
   const id=options.identities.wireTransactionId('tx-'+index);
   if(typeof id!=='string' || id.length<1 || id.length>36 || this.transactions.has(id))fail('OCPP201_REDACTION_TRANSACTION_COLLISION');
   this.transactions.set(id,'tx-'+index);this.identifierBytes+=Buffer.byteLength(id);
  }
  this.publicMetadata={};
  const metadata=options.chargingStation;
  if(metadata){
   if(Object.keys(metadata).some(key=>!['model','vendorName','firmwareVersion'].includes(key)))fail('OCPP201_PUBLIC_METADATA_INVALID');
   for(const key of ['model','vendorName','firmwareVersion']){
    const value=(metadata as any)[key];if(value===undefined)continue;
    if(typeof value!=='string' || !value.length || value.length>(key==='model'?20:50) || /[\x00-\x1f\x7f]/.test(value))fail('OCPP201_PUBLIC_METADATA_INVALID');
    this.publicMetadata[key]=value;
   }
  }
 }
 /** Alias order/public metadata are binding facts, never inferred from wire. */
 matches(fixture:Ocpp201Fixture,metadata:Record<string,any>):boolean{
  const aliases=fixture?.identities?.map(row=>row.alias);
  return Array.isArray(aliases) && JSON.stringify(aliases)===JSON.stringify(this.aliasOrder) && JSON.stringify(this.publicMetadata)===JSON.stringify(metadata);
 }
 /** Ephemeral private-source comparison. Never returns identities or seed. */
 matchesPrivate(identities:Ocpp201IdentityPort):boolean{
  for(let index=0;index<this.aliasOrder.length;index++){
   const token=identities.wireToken(this.aliasOrder[index]);
   if(token.type!=='Local' || this.tokens.get(token.idToken.toLowerCase())!=='identity-'+(index+1))return false;
  }
  for(let index=1;index<=256;index++)if(this.transactions.get(identities.wireTransactionId('tx-'+index))!=='tx-'+index)return false;
  return true;
 }
 private message(value:string):string{
  const found=this.messages.get(value);if(found)return found;
  if(typeof value!=='string' || value.length<1 || value.length>36 || this.messages.size>=4096 || this.identifierBytes+Buffer.byteLength(value)>196608)fail('OCPP201_REDACTION_IDENTIFIER_LIMIT');
  const alias='rpc-'+(this.messages.size+1);this.messages.set(value,alias);this.identifierBytes+=Buffer.byteLength(value);return alias;
 }
 private token(value:any,group=false):any{
  const type=object(value) && typeof value.type==='string'?value.type:'Unknown';
  const known=!group && type==='Local' && typeof value.idToken==='string'?this.tokens.get(value.idToken.toLowerCase()):undefined;
  return {idToken:known || (group?'unmapped-group':'unmapped-identity'),type};
 }
 private info(value:any):any{
  const result:any={};if(!object(value))return result;
  if(typeof value.status==='string')result.status=value.status;
  if(timestamp(value.cacheExpiryDateTime))result.cacheExpiryDateTime=value.cacheExpiryDateTime;
  if(numeric(value.chargingPriority))result.chargingPriority=value.chargingPriority;
  if(Array.isArray(value.evseId))result.evseId=value.evseId.filter(numeric);
  if(value.groupIdToken)result.groupIdToken=this.token(value.groupIdToken,true);
  // Language, personal messages, additional IDs and customData are omitted.
  return result;
 }
 private samples(value:any):any[]{
  if(!Array.isArray(value))return [];
  return value.map(meter=>{
   const result:any={};if(timestamp(meter.timestamp))result.timestamp=meter.timestamp;
   if(Array.isArray(meter.sampledValue))result.sampledValue=meter.sampledValue.map((sample:any)=>{
    const safe:any={};if(numeric(sample.value))safe.value=sample.value;
    for(const field of ['context','measurand','phase','location'])if(typeof sample[field]==='string')safe[field]=sample[field];
    if(object(sample.unitOfMeasure)){
     const unit:any={};if(['Wh','kWh'].includes(sample.unitOfMeasure.unit))unit.unit=sample.unitOfMeasure.unit;else if(typeof sample.unitOfMeasure.unit==='string')unit.unit='[REDACTED UNIT]';
     if(numeric(sample.unitOfMeasure.multiplier))unit.multiplier=sample.unitOfMeasure.multiplier;safe.unitOfMeasure=unit;
    }
    if(sample.signedMeterValue!==undefined)safe.signedMeterValue={redacted:true};
    return safe;
   });return result;
  });
 }
 private payload(action:string,payload:any,response:boolean):any{
  const result:any={};if(!object(payload))return result;
  if(response){
   if(action==='BootNotification'){if(typeof payload.status==='string')result.status=payload.status;if(numeric(payload.interval))result.interval=payload.interval;}
   if(['BootNotification','Heartbeat'].includes(action) && timestamp(payload.currentTime))result.currentTime=payload.currentTime;
   if(['Authorize','TransactionEvent'].includes(action) && payload.idTokenInfo)result.idTokenInfo=this.info(payload.idTokenInfo);
   // TransactionEvent chargingPriority/cost/personal-message extensions are
   // outside this local profile and never become retained pricing evidence.
   return result;
  }
  if(action==='BootNotification'){
   if(typeof payload.reason==='string')result.reason=payload.reason;
   if(object(payload.chargingStation)){
    const station:any={};for(const key of ['model','vendorName','firmwareVersion'])if(payload.chargingStation[key]!==undefined)station[key]=this.publicMetadata[key]===payload.chargingStation[key]?payload.chargingStation[key]:'[REDACTED METADATA]';
    if(payload.chargingStation.serialNumber!==undefined)station.serialNumber='[REDACTED]';
    if(payload.chargingStation.modem!==undefined)station.modem={redacted:true};result.chargingStation=station;
   }
  }else if(action==='Authorize'){
   if(payload.idToken)result.idToken=this.token(payload.idToken);
   if(payload.certificate!==undefined)result.certificate='[REDACTED]';
  }else if(action==='StatusNotification'){
   if(timestamp(payload.timestamp))result.timestamp=payload.timestamp;
   if(typeof payload.connectorStatus==='string')result.connectorStatus=payload.connectorStatus;
   for(const key of ['evseId','connectorId'])if(numeric(payload[key]))result[key]=payload[key];
  }else if(action==='TransactionEvent'){
   for(const key of ['eventType','triggerReason'])if(typeof payload[key]==='string')result[key]=payload[key];
   if(timestamp(payload.timestamp))result.timestamp=payload.timestamp;
   for(const key of ['seqNo','numberOfPhasesUsed','cableMaxCurrent','reservationId'])if(numeric(payload[key]))result[key]=payload[key];
   if(typeof payload.offline==='boolean')result.offline=payload.offline;
   if(object(payload.transactionInfo)){
    const tx:any={transactionId:this.transactions.get(payload.transactionInfo.transactionId) || 'unmapped-transaction'};
    for(const key of ['chargingState','stoppedReason'])if(typeof payload.transactionInfo[key]==='string')tx[key]=payload.transactionInfo[key];
    if(numeric(payload.transactionInfo.timeSpentCharging))tx.timeSpentCharging=payload.transactionInfo.timeSpentCharging;result.transactionInfo=tx;
   }
   if(object(payload.evse)){const evse:any={};for(const key of ['id','connectorId'])if(numeric(payload.evse[key]))evse[key]=payload.evse[key];result.evse=evse;}
   if(payload.idToken)result.idToken=this.token(payload.idToken);
   if(payload.meterValue)result.meterValue=this.samples(payload.meterValue);
  }
  return result;
 }
 redact(observation:Ocpp201WireObservation):any[]{
  const frame=observation.frame;
  if(!Array.isArray(frame) || ![2,3,4].includes(frame[0]) || typeof frame[1]!=='string')fail('OCPP201_REDACTION_FRAME_INVALID');
  bounded(frame);if(Buffer.byteLength(JSON.stringify(frame),'utf8')>65536)fail('OCPP201_REDACTION_FRAME_LIMIT');
  const message=this.message(frame[1]);
  if(frame[0]===4)return [4,message,EVIDENCE201_RPC_CODES.includes(frame[2])?frame[2]:'GenericError','[REDACTED ERROR DESCRIPTION]',{}];
  const selected=(OCPP201_INTERNAL_ACTIONS as readonly string[]).includes(observation.action || '');
  const payload=selected && observation.validation?.valid===true?this.payload(observation.action!,frame[frame[0]===2?3:2],frame[0]===3):{redacted:true,reason:'Unvalidated payload omitted'};
  return frame[0]===2?[2,message,selected?observation.action:'Unsupported',payload]:[3,message,payload];
 }
}
