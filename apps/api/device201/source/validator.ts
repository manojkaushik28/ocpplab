/** Actual receipt-bound validator adapter. It exposes verdict metadata, never official schema bodies. */
import {Device201Validation,DEVICE_PROFILE,DEVICE_BASELINE,DEVICE_PROTOCOL,DEVICE_RECEIPT_SHA,STATION_ACTIONS,CONTROL_ACTIONS} from '../profile';
import {parseOcpp201Frame} from '../../ocpp201_transport';
import {SourceFault,type ValidatorPort,type SourceSeal,type ValidationReceipt} from './types';
import {hash} from './policy';
import {freeze} from '../types';
function fail(code:string):never{throw new SourceFault(code);}
export class SelectedDeviceSourceValidator implements ValidatorPort {
 readonly classification='QualifiedPort' as const;
 constructor(private readonly selected:Device201Validation){if(!(selected instanceof Device201Validation))fail('ACTUAL_SELECTED_VALIDATOR_REQUIRED');selected.recheck();}
 private bound(seal:SourceSeal){
  this.selected.recheck();const actual=this.selected.provenance.original;
  if(seal.profile!==DEVICE_PROFILE||seal.baseline!==DEVICE_BASELINE||seal.receiptSha256!==DEVICE_RECEIPT_SHA||seal.validator.buildId!==actual.buildId||seal.validator.manifestSha256!==actual.manifestSha256||hash(seal.validator.schemas)!==hash(this.selected.schemaSources))fail('ORIGINAL_SELECTED_VALIDATOR_MISMATCH');
 }
 async validate(frame:unknown,action:string,seal:SourceSeal):Promise<ValidationReceipt>{
  this.bound(seal);if(![...STATION_ACTIONS,...CONTROL_ACTIONS].includes(action as any))fail('WIRE_ACTION_UNSUPPORTED');
  let parsed:ReturnType<typeof parseOcpp201Frame>;try{parsed=parseOcpp201Frame(JSON.stringify(frame));}catch{fail('FRAME_INVALID');}
  if(!parsed||parsed[0]===2&&parsed[2]!==action)fail('FRAME_CONTEXT_MISMATCH');
  const provenance={buildId:seal.validator.buildId,manifestSha256:seal.validator.manifestSha256,profile:DEVICE_PROFILE,baseline:DEVICE_BASELINE,receiptSha256:DEVICE_RECEIPT_SHA} as const;
  if(parsed[0]===4){this.bound(seal);return freeze({...provenance,valid:true,kind:'RpcErrorEnvelope',faultCode:null,schemaId:null,schemaPath:null,schemaSha256:null});}
  const direction=parsed[0]===2?'Request':'Response',v=this.selected.validateAction({protocol:DEVICE_PROTOCOL,baselineId:DEVICE_BASELINE,profile:DEVICE_PROFILE,action,direction},parsed[parsed[0]===2?3:2]);
  const faultCode=v.valid?null:({TypeConstraintViolation:'TYPE_INVALID',OccurrenceConstraintViolation:'OCCURRENCE_INVALID',PropertyConstraintViolation:'PROPERTY_INVALID'} as const)[v.code as 'TypeConstraintViolation']??'PAYLOAD_SCHEMA_INVALID';
  this.bound(seal);
  return freeze({...provenance,valid:v.valid,kind:'PayloadSchema',faultCode,schemaId:v.schemaId,schemaPath:'schemas/'+action+direction+'.json',schemaSha256:v.schemaSha256});
 }
}
