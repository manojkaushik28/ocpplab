import {OCPP201_LOCAL_LIMITS} from '../../packages/contracts/ocpp201_runtime';
import type {Ocpp201EventCore,Ocpp201IdentityPort,Ocpp201MeterSample,Ocpp201Object} from '../../packages/contracts/ocpp201_runtime';

export class Ocpp201ProfileFault extends Error {
 readonly code:string;
 constructor(code:string){super(code);this.name='Ocpp201ProfileFault';this.code=code;}
}
export function wholeRegisterWh(value:number):number{
 if(!Number.isSafeInteger(value)||value<0||value>OCPP201_LOCAL_LIMITS.maxRegisterWh)throw new Ocpp201ProfileFault('METER_REGISTER_UNSUPPORTED');
 return value;
}
/** Decimal point placement is exact; no binary float accumulation or Wh multiplication. */
export function encodeRegister201(value:number,unit:'Wh'|'kWh'):number{
 wholeRegisterWh(value);
 if(unit==='Wh')return value;
 if(unit!=='kWh')throw new Ocpp201ProfileFault('METER_UNIT_UNSUPPORTED');
 const digits=String(value).padStart(4,'0'),decimal=digits.slice(0,-3)+'.'+digits.slice(-3);
 return Number(decimal);
}
export function immutableCore201(core:Ocpp201EventCore):Ocpp201EventCore{
 if(!/^event-[1-9][0-9]{0,5}$/.test(core.id)||!/^tx-[1-9][0-9]{0,5}$/.test(core.transactionAlias)||!Number.isSafeInteger(core.seqNo)||core.seqNo<0)throw new Ocpp201ProfileFault('EVENT_CORE_INVALID');
 const samples=core.samples.map(sample=>Object.freeze({timestamp:sample.timestamp,energyWh:wholeRegisterWh(sample.energyWh),context:sample.context}));
 return Object.freeze({...core,samples:Object.freeze(samples)});
}
export function sample201(timestamp:string,energyWh:number,context:Ocpp201MeterSample['context']):Ocpp201MeterSample{
 return Object.freeze({timestamp,energyWh:wholeRegisterWh(energyWh),context});
}
/** Reconstruct private wire fields for one attempt; only offline is delivery-dependent. */
export function transactionPayload201(core:Ocpp201EventCore,identities:Ocpp201IdentityPort,unit:'Wh'|'kWh',offline:boolean):Ocpp201Object{
 const transactionInfo:Ocpp201Object={transactionId:identities.wireTransactionId(core.transactionAlias),chargingState:core.chargingState};
 if(core.stoppedReason!==null)transactionInfo.stoppedReason=core.stoppedReason;
 const payload:Ocpp201Object={eventType:core.eventType,timestamp:core.timestamp,triggerReason:core.triggerReason,seqNo:core.seqNo,transactionInfo};
 if(offline)payload.offline=true;
 if(core.eventType==='Started')payload.evse={id:1,connectorId:1};
 if(core.identityAlias!==null)payload.idToken=identities.wireToken(core.identityAlias);
 if(core.samples.length)payload.meterValue=core.samples.map(sample=>({timestamp:sample.timestamp,sampledValue:[{value:encodeRegister201(sample.energyWh,unit),context:sample.context,measurand:'Energy.Active.Import.Register',unitOfMeasure:{unit,multiplier:0}}]}));
 return payload;
}
