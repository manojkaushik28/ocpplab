import {parseDevice201Journal} from '../../packages/contracts/ocpp201_device_journal';
import {operationResponseBytes} from '../../packages/contracts/operation_limits';
import {schemaField} from './evidence';
import { Validator } from 'jsonschema';
import { ControlError, idempotencyKey } from '../../packages/contracts/local';
import { SUPPORTED_CLIENT_REVISIONS, type Operation } from '../../packages/contracts/catalog';
const validator=new Validator();
export function clientRevision(headers:Record<string,any>):void{
 const revision=headers['x-evlab-api-revision'];
 if(revision && !SUPPORTED_CLIENT_REVISIONS.includes(revision))throw new ControlError(406,'API_REVISION_UNSUPPORTED','This client API revision is not supported.');
}
export function requestContract(op:Operation,url:URL,headers:Record<string,any>,rawHeaders?:string[]):void{
 clientRevision(headers);
 for(const name of url.searchParams.keys())if(!(op.query || []).includes(name) || url.searchParams.getAll(name).length!==1)
  throw new ControlError(400,'VALIDATION_FAILED','Unknown or repeated query parameter.',{[(op.query || []).includes(name)?name:'$']:'Use a declared query parameter once.'});
 if(op.idempotency)idempotencyKey(headers['idempotency-key']);
 if(op.headers){
  const supplied={'If-Match':headers['if-match']};
  if((rawHeaders&&rawHeaders.filter((name,index)=>index%2===0&&name.toLowerCase()==='if-match').length!==1)||!validator.validate(supplied,op.headers).valid)
   throw new ControlError(400,'VALIDATION_FAILED','Use one quoted positive If-Match revision.',{'If-Match':'A single current revision is required.'});
 }
}
export function bodyContract(op:Operation,input:unknown):void{
 if(!op.body)return;
 const errors=validator.validate(input,op.body).errors;
 if(!errors.length)return;
 const fields:Record<string,string>={};
 for(const error of errors.slice(0,32)){
  const field=schemaField(error.property,op.body);
  fields[field]=error.name==='required'?'Required field is missing.':'Field does not match the operation schema ('+error.name+').';
 }
 throw new ControlError(400,'VALIDATION_FAILED','Request does not match the released operation schema.',fields);
}
export function responseContract(op:Operation,status:number,input:unknown):void{
 if(status>=400)return;
 if(op.id==='deviceResults201.journal'){
  if(new TextEncoder().encode(JSON.stringify(input)).byteLength>operationResponseBytes(op.id,0))throw new ControlError(503,'DEVICE_JOURNAL_LIMIT','The complete journal is unavailable.');
  try{parseDevice201Journal(input);}catch{throw new ControlError(503,'DEVICE_JOURNAL_UNAVAILABLE','The complete journal is unavailable.');}
 }
 const failures=validator.validate(input,op.response).errors;
 if(status!==op.successStatus || failures.length){
  console.error('Response contract failure',op.id,failures.map(e=>/^[A-Za-z0-9]{1,40}$/.test(e.name)?e.name:'validation').slice(0,10).join(','));
  throw new Error('Operation response failed its published contract: '+op.id);
 }
}
