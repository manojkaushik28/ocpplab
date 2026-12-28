import {operationResponseBytes} from '../../packages/contracts/operation_limits';
import {Validator} from 'jsonschema';
import {OPERATIONS,type Operation} from '../../packages/contracts/catalog';
import {idempotencyKey} from '../../packages/contracts/local';
import {jsonInput,InputError,requestBytes} from './input';
export type PreparedCall={operation:Operation;path:string;body:unknown;key?:string;xml:boolean;maxBodyBytes:number;headers:Record<string,string>;maxResponseBytes:number};
export async function prepareCall(operationId:string,file?:string):Promise<PreparedCall>{
 const operation=OPERATIONS.find(op=>op.id===operationId);
 if(!operation)throw new InputError('INPUT_OPERATION','Choose an operation from --schema.');
 const params=file?await jsonInput(file,operation.path.startsWith('ocpp201/')?66560:requestBytes(operation.id)+2048,operation.path.startsWith('ocpp201/'),operation.id):{};
 if(!params||typeof params!=='object'||Array.isArray(params))throw new InputError('INPUT_CONTRACT','Use an object containing id, query, body and idempotencyKey.');
 const input=params as Record<string,unknown>;
 if(Object.keys(input).some(key=>!['id','query','body','idempotencyKey','headers'].includes(key)))throw new InputError('INPUT_CONTRACT','Unknown operation input fields.');
 if(operation.path.includes('{id}')){
  if(typeof input.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(input.id))throw new InputError('INPUT_ID','Use a valid resource id.');
 }else if(input.id!==undefined)throw new InputError('INPUT_CONTRACT','This operation does not accept a resource id.');
 let key:string|undefined;
 if(operation.idempotency)key=idempotencyKey(typeof input.idempotencyKey==='string'?input.idempotencyKey:undefined);
 else if(input.idempotencyKey!==undefined)throw new InputError('INPUT_CONTRACT','This operation does not accept an idempotency key.');
 const headers:Record<string,string>={};
 if(input.headers!==undefined){
  if(!operation.headers||!input.headers||typeof input.headers!=='object'||Array.isArray(input.headers))throw new InputError('INPUT_HEADERS','Headers must match the declared operation schema.');
  for(const [name,value] of Object.entries(input.headers)){
   if(name!=='If-Match'||!operation.headers?.properties?.[name]||typeof value!=='string'||!/^"[1-9][0-9]{0,9}"$/.test(value)||Number(value.slice(1,-1))>2147483646)throw new InputError('INPUT_HEADERS','Use only a declared quoted If-Match revision.');
   headers[name]=value;
  }
 }
 if(operation.headers&&!new Validator().validate(headers,operation.headers).valid)throw new InputError('INPUT_HEADERS','Required declared operation headers are missing or invalid.');
 const query=new URLSearchParams();
 if(input.query!==undefined){
  if(!input.query||typeof input.query!=='object'||Array.isArray(input.query))throw new InputError('INPUT_QUERY','Query must be an object.');
  for(const [name,value]of Object.entries(input.query)){
   if(!(operation.query||[]).includes(name)||typeof value!=='string')throw new InputError('INPUT_QUERY','Use supported query names with string values.');
   if(value.length>4096||/[\u0000-\u001f\u007f]/.test(value))throw new InputError('INPUT_QUERY','Query values exceed the supported bound.');
   query.set(name,value);
  }
 }
 if(operation.body){
  if(input.body===undefined||!new Validator().validate(input.body,operation.body).valid)throw new InputError('INPUT_BODY','Body does not match the released operation schema. Inspect --schema.');
 }else if(input.body!==undefined)throw new InputError('INPUT_BODY','This operation does not accept a body.');
 const maxBodyBytes=requestBytes(operation.id);
 if(input.body!==undefined&&Buffer.byteLength(JSON.stringify(input.body),'utf8')>maxBodyBytes)throw new InputError('INPUT_LIMIT','Request JSON exceeds this operation’s byte limit.');
 const path=operation.path.replace('{id}',typeof input.id==='string'?input.id:'');
 return {operation,path:(path?'/'+path:'')+(query.size?'?'+query.toString():''),body:input.body,key,xml:operation.id==='runs.report'&&query.get('format')==='junit',maxBodyBytes,headers,maxResponseBytes:operationResponseBytes(operation.id,operation.path.startsWith('ocpp201/')?16777216:5242880)};
}
