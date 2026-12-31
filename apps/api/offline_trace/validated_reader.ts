/** Dedicated transient reader; never feed its result to generic body snapshots. */
import type {IncomingMessage} from 'node:http';
import {ControlError} from '../../../packages/contracts/local';
import {TRACE_IMPORT_LIMITS} from '../../../packages/contracts/imported_trace';
export const TRACE_VALIDATED_REQUEST_BYTES=2*TRACE_IMPORT_LIMITS.inputBytes+512;
const denied=()=>new ControlError(403,'TRACE_LOCAL_ONLY','Transient trace validation is available only on the local server.');
const interrupted=()=>new ControlError(400,'VALIDATION_FAILED','The local trace request was interrupted.');

/** Call after current scoped authentication, on the loopback-only local server.
 * Forwarded/Host headers are deliberately not proof of a local connection.
 * Ownership of returned raw JSON is transient and ends at validation completion.
 */
export function readValidatedTraceBody(request:IncomingMessage,localDeployment:boolean):Promise<unknown>{
 const peer=request.socket?.remoteAddress;
 if(localDeployment!==true||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer||''))return Promise.reject(denied());
 const media=request.headers['content-type'];
 if(typeof media!=='string'||media.split(';')[0].trim().toLowerCase()!=='application/json')return Promise.reject(new ControlError(415,'VALIDATION_FAILED','Use application/json for explicit transient local processing.'));
 const declared=request.headers['content-length'];let expected:number|null=null;
 if(declared!==undefined){
  const digits=typeof declared==='string'?/^[0-9]+$/.exec(declared):null;
  if(!digits||digits[0]!==declared||!Number.isSafeInteger(Number(declared))||Number(declared)>TRACE_VALIDATED_REQUEST_BYTES)return Promise.reject(new ControlError(413,'TRACE_SIZE_LIMIT','The local trace request exceeds its technical bound.'));
  expected=Number(declared);
 }
 if(request.aborted===true||request.destroyed===true||request.readableEnded===true)return Promise.reject(interrupted());
 return new Promise((resolve,reject)=>{
  const chunks:Buffer[]=[];let count=0,settled=false;
  const fail=(status:number,code:string,message:string)=>{if(settled)return;settled=true;chunks.length=0;reject(new ControlError(status,code,message));};
  request.on('data',chunk=>{
   if(settled)return;
   try{
    // IncomingMessage supplies Buffer chunks, or strings after setEncoding.
    // Never invoke arbitrary chunk.toString or replacement-decode UTF16 input.
    if(!Buffer.isBuffer(chunk)&&typeof chunk!=='string'){fail(400,'VALIDATION_FAILED','The local trace request could not be read.');return;}
    const data=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk,'utf8');
    if(typeof chunk==='string'&&data.toString('utf8')!==chunk){fail(400,'VALIDATION_FAILED','The local trace request must contain valid UTF8 JSON.');return;}
    count+=data.length;
    if(count>TRACE_VALIDATED_REQUEST_BYTES)fail(413,'TRACE_SIZE_LIMIT','The local trace request exceeds its technical bound.');
    else if(expected!==null&&count>expected)fail(400,'VALIDATION_FAILED','The local trace request length is inconsistent.');
    else chunks.push(data);
   }catch{fail(400,'VALIDATION_FAILED','The local trace request could not be read.');}
  });
  request.on('end',()=>{
   if(settled)return;
   if(expected!==null&&count!==expected){fail(400,'VALIDATION_FAILED','The local trace request length is inconsistent.');return;}
   try{
    const bytes=Buffer.concat(chunks);chunks.length=0;const text=bytes.toString('utf8');
    if(!Buffer.from(text,'utf8').equals(bytes)){fail(400,'VALIDATION_FAILED','The local trace request must contain valid UTF8 JSON.');return;}
    const value=JSON.parse(text);settled=true;resolve(value);
   }catch{fail(400,'VALIDATION_FAILED','The local trace request must contain valid UTF8 JSON.');}
  });
  request.on('aborted',()=>fail(400,'VALIDATION_FAILED','The local trace request was interrupted.'));
  request.on('close',()=>fail(400,'VALIDATION_FAILED','The local trace request was interrupted.'));
  request.on('error',()=>fail(400,'VALIDATION_FAILED','The local trace request could not be read.'));
 });
}
