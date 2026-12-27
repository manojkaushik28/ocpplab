/** Separate receipt-bound profile. Does not activate a product capability. */
import {readFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Ocpp201Validation,type Ocpp201ValidationResult} from '../ocpp201_validation';
export const DEVICE_PROFILE='local-ocpp201-device-controls@1';
export const DEVICE_BASELINE='ocpp201-ed4-errata-2026-11-app15';
export const DEVICE_PROTOCOL='OCPP 2.0.1';
export const STATION_ACTIONS=['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'] as const;
export const CONTROL_ACTIONS=['Reset','ChangeAvailability','GetVariables','SetVariables'] as const;
export type DeviceAction=typeof STATION_ACTIONS[number]|typeof CONTROL_ACTIONS[number];
export type Role='Station'|'CSMS';
export const DEVICE_RECEIPT_SHA='f5741287efb9a833710740b9c6f28fea863b4599c964d97d6137f7605d78a978';
const SOURCES={
 'docs/standards/ocpp201-local-selection.json':'e43d44cd564500c2725073318a499183ccd3dfea04d9a31358a3fb923b4f4d6d',
 'docs/standards/ocpp201-internal-action-selection.json':'53bcf00416dddc47675c1351929503cec36731645471c66a3bd975eee0d85311',
 'docs/standards/ocpp201-baseline-candidate.json':'d990a144dfc340b3cea0426b9a71d416afd2aa39d0e1abe585286fbf0afd9c94'
} as const;
export class DeviceProfileFault extends Error{constructor(readonly code:string){super('Local device profile is unavailable.');}}
function fail(code:string):never{throw new DeviceProfileFault(code);}
function bytes(path:string,max=65536):Buffer{try{const s=lstatSync(path);if(s.isSymbolicLink()||!s.isFile()||s.size<1||s.size>max)fail('RECEIPT_UNAVAILABLE');return readFileSync(path);}catch(e){if(e instanceof DeviceProfileFault)throw e;return fail('RECEIPT_UNAVAILABLE');}}
const sha=(v:Buffer)=>createHash('sha256').update(v).digest('hex');
export function allowedForRole(role:Role,action:string):action is DeviceAction{return ((role==='Station'?STATION_ACTIONS:role==='CSMS'?CONTROL_ACTIONS:[]) as readonly string[]).includes(action);}
export class Device201Validation{
 private verified=false;
 constructor(private original:Ocpp201Validation,private sourceRoot:string,private receiptPath:string){this.recheck();}
 recheck():void{
  this.verified=false;
  if(!this.sourceRoot||!this.receiptPath)fail('RECEIPT_UNAVAILABLE');
  const raw=bytes(this.receiptPath);if(sha(raw)!==DEVICE_RECEIPT_SHA)fail('DEVICE_RECEIPT_MISMATCH');
  let receipt:any;try{receipt=JSON.parse(raw.toString('utf8'));}catch{return fail('DEVICE_RECEIPT_MISMATCH');}
  if(receipt.revision!=='local-ocpp201-device-action-selection@1'||receipt.baselineId!==DEVICE_BASELINE||JSON.stringify(receipt.actions)!==JSON.stringify(CONTROL_ACTIONS)||receipt.physicalExternalEnrollmentApproved!==false||receipt.publicNormativeRedistributionApproved!==false||receipt.existingFiveActionProfileExpanded!==false||receipt.runtimeEnabledByThisReceipt!==false)fail('DEVICE_RECEIPT_MISMATCH');
  for(const [path,expected] of Object.entries(SOURCES))if(sha(bytes(this.sourceRoot+'/'+path,256000))!==expected||receipt.sourceSelectionHashes?.[path]!==expected)fail('DEVICE_SOURCE_MISMATCH');
  this.original.recheck();const p=this.original.provenance;
  if(p.baselineId!==DEVICE_BASELINE||p.protocol!==DEVICE_PROTOCOL||p.schemaCount!==128||!p.sourceVerified||JSON.stringify(p.approvedActions)!==JSON.stringify(STATION_ACTIONS))fail('PRIVATE_ENGINE_MISMATCH');
  this.verified=true;
 }
 get provenance(){return {profile:DEVICE_PROFILE,baselineId:DEVICE_BASELINE,deviceReceiptSha256:DEVICE_RECEIPT_SHA,original:this.original.provenance,sourceVerified:this.verified,runtimeEnabled:false as const};}
 get schemaSources():Readonly<Record<string,Readonly<{schemaId:string;schemaPath:string;schemaSha256:string}>>>{
  if(!this.verified)fail('DEVICE_PROFILE_UNAVAILABLE');const result:Record<string,Readonly<{schemaId:string;schemaPath:string;schemaSha256:string}>>={};
  for(const action of [...STATION_ACTIONS,...CONTROL_ACTIONS])for(const direction of ['Request','Response']){const name=action+direction+'.json',s=this.original.schemaIdentity(name);result[name]=Object.freeze({schemaId:s.id,schemaPath:'schemas/'+name,schemaSha256:s.sha256});}
  return Object.freeze(result);
 }
 validateAction(context:{protocol:string;baselineId:string;profile:string;action:string;direction:'Request'|'Response'},payload:unknown):Ocpp201ValidationResult{
  if(!this.verified)fail('DEVICE_PROFILE_UNAVAILABLE');
  if(!context||Object.keys(context).sort().join(',')!=='action,baselineId,direction,profile,protocol'||context.protocol!==DEVICE_PROTOCOL||context.baselineId!==DEVICE_BASELINE||context.profile!==DEVICE_PROFILE||![...STATION_ACTIONS,...CONTROL_ACTIONS].includes(context.action as DeviceAction)||!['Request','Response'].includes(context.direction))fail('DEVICE_CONTEXT_MISMATCH');
  return this.original.validateSchema({protocol:DEVICE_PROTOCOL,baselineId:DEVICE_BASELINE,schemaName:context.action+context.direction+'.json'},payload);
 }
 assert(action:typeof CONTROL_ACTIONS[number],direction:'Request'|'Response',payload:unknown):void{const v=this.validateAction({protocol:DEVICE_PROTOCOL,baselineId:DEVICE_BASELINE,profile:DEVICE_PROFILE,action,direction},payload);if(!v.valid)fail(v.code||'SCHEMA_REJECTED');}
 readonly classification='QualifiedPort' as const;
}
