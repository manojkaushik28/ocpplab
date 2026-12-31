/** Candidate command intent; confirmation expresses user intent, NEVER authority.
 * An assessed actor executes only its matching immutable original planned case. */
import {ControlError} from './local';
import {device201CommandInput,type Device201CommandInput} from './ocpp201_device';
export const DEVICE_CONTROL_OPERATIONS={Reset:'deviceControls201.reset',Availability:'deviceControls201.availability',ReadSettings:'deviceControls201.getVariables',WriteSettings:'deviceControls201.setVariables'} as const;
export type DeviceControlOperation=typeof DEVICE_CONTROL_OPERATIONS[keyof typeof DEVICE_CONTROL_OPERATIONS];
export type DeviceCommandIntent=Readonly<{format:'local-device201-planned-command-intent@1';caseKey:string;request:Device201CommandInput;confirmation:'ExecuteOnOwnedLocalVirtualStation'}>;
const INVALID=Symbol('invalid device command');
function copy(value:unknown,depth=0,counter={nodes:0}):any{
 if(++counter.nodes>1024||depth>10)throw INVALID;
 if(value===null||typeof value==='boolean'||typeof value==='string')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))throw INVALID;return value;}
 if(typeof value!=='object'||!value)throw INVALID;
 const array=Array.isArray(value),prototype=Object.getPrototypeOf(value),keys=Reflect.ownKeys(value);
 if(array?prototype!==Array.prototype:prototype!==Object.prototype&&prototype!==null)throw INVALID;
 if(keys.some(k=>typeof k!=='string'))throw INVALID;
 if(array){const length=Object.getOwnPropertyDescriptor(value,'length');if(!length||!Object.hasOwn(length,'value')||length.value>16||keys.length!==length.value+1)throw INVALID;const result=[];for(let i=0;i<length.value;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d||!Object.hasOwn(d,'value')||!d.enumerable)throw INVALID;result.push(copy(d.value,depth+1,counter));}return result;}
 const result=Object.create(null);if(keys.length>8)throw INVALID;for(const key of keys as string[]){const d=Object.getOwnPropertyDescriptor(value,key);if(!d||!Object.hasOwn(d,'value')||!d.enumerable)throw INVALID;Object.defineProperty(result,key,{value:copy(d.value,depth+1,counter),enumerable:true});}return result;
}
export function parseDeviceCommandIntent(operation:DeviceControlOperation,raw:unknown):DeviceCommandIntent{
 try{const v=copy(raw),keys=['format','caseKey','request','confirmation'];if(!v||Array.isArray(v)||Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k))||v.format!=='local-device201-planned-command-intent@1'||v.confirmation!=='ExecuteOnOwnedLocalVirtualStation'||typeof v.caseKey!=='string'||/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.exec(v.caseKey)?.[0]!==v.caseKey)throw INVALID;
  const request=device201CommandInput(v.request);if(DEVICE_CONTROL_OPERATIONS[request.command.kind]!==operation||new TextEncoder().encode(JSON.stringify(v)).byteLength>16384)throw INVALID;
  return Object.freeze({format:v.format,caseKey:v.caseKey,request,confirmation:v.confirmation});
 }catch{throw new ControlError(400,'VALIDATION_FAILED','Review and confirm the exact selected local command.');}
}
export type DeviceCommandAdmission=Readonly<{format:'local-device201-command-admission@1';id:string;runId:string;operation:DeviceControlOperation;admission:'OriginalResourceRecorded';delivery:'NotReportedByAdmission';effect:'NotReportedByAdmission'}>;
