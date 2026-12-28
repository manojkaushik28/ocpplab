import {operationRequestBytes} from '../../packages/contracts/operation_limits';
// Native, bounded JSON input. Inputs are never echoed in diagnostics.
import {openSync,closeSync,fstatSync,readSync,constants} from 'node:fs';
import {spawn} from 'node:child_process';
export class InputError extends Error{constructor(public code:string,message:string){super(message);}}
export const REQUEST_BYTES=16384;
export const OFFLINE_REQUEST_BYTES=66560;
export function requestBytes(operation?:string):number{return operationRequestBytes(operation||'',operation?.startsWith('protocol201.')||/^(models|suites|targets|stations|runs)201\./.test(operation||'')?65536:operation==='protocol.validate'?OFFLINE_REQUEST_BYTES:REQUEST_BYTES);}
function decode(bytes:Buffer,unique=false):unknown{
 const text=bytes.toString('utf8');
 if(!Buffer.from(text,'utf8').equals(bytes))throw new InputError('INPUT_ENCODING','JSON input must use valid UTF-8.');
 try{
  const value=JSON.parse(text);
  if(unique){
   const stack:(Set<string>|null)[]=[];
   for(let index=0;index<text.length;index++){
    const char=text[index];
    if(char==='"'){
     const start=index;for(index++;index<text.length;index++){if(text[index]==='\\'){index++;continue;}if(text[index]==='"')break;}
     let next=index+1;while(/\s/.test(text[next]||'')&&next<text.length)next++;
     if(text[next]===':'&&stack[stack.length-1]){const name=JSON.parse(text.slice(start,index+1)),keys=stack[stack.length-1]!;if(keys.has(name))throw new InputError('INPUT_JSON','Duplicate JSON object names are not accepted.');keys.add(name);}
    }else if(char==='{')stack.push(new Set());else if(char==='[')stack.push(null);else if(char==='}'||char===']')stack.pop();
   }
  }
  return value;
 }catch{throw new InputError('INPUT_JSON','Input must contain exactly one JSON document.');}
}
function fileBytes(path:string,limit:number):Buffer{
 let descriptor:number|undefined;
 try{
  descriptor=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  const info=fstatSync(descriptor);
  if(!info.isFile())throw new InputError('INPUT_FILE','Use a regular JSON file, or --file - for stdin.');
  if(info.size>limit)throw new InputError('INPUT_LIMIT','JSON input exceeds this command’s byte limit.');
  const bytes=Buffer.alloc(limit+1);let count=0;
  while(count<bytes.length){const read=readSync(descriptor,bytes,count,bytes.length-count,count);if(!read)break;count+=read;}
  if(count>limit)throw new InputError('INPUT_LIMIT','JSON input exceeds this command’s byte limit.');
  return bytes.subarray(0,count);
 }catch(error){if(error instanceof InputError)throw error;throw new InputError('INPUT_FILE','Use a readable regular JSON file, or --file - for stdin.');}
 finally{if(descriptor!==undefined)closeSync(descriptor);}
}
function stdinBytes(limit:number):Promise<Buffer>{
 return new Promise((resolve,reject)=>{
  // head bounds the inherited input without a JS/Node product subprocess.
  // The current offered native platform qualifies this exact OS executable.
  const child=spawn('/usr/bin/head',['-c',String(limit+1)],{shell:false,stdio:['inherit','pipe','pipe']});
  const chunks:Buffer[]=[];let bytes=0,diagnosticBytes=0,settled=false,failure='',killTimer:ReturnType<typeof setTimeout>|undefined;
  const stop=(code:string)=>{if(failure||settled)return;failure=code;chunks.length=0;child.kill('SIGTERM');killTimer=setTimeout(()=>child.kill('SIGKILL'),500);};
  const timer=setTimeout(()=>stop('INPUT_TIMEOUT'),5000);
  const finish=(exit:number)=>{
   if(settled)return;settled=true;clearTimeout(timer);if(killTimer)clearTimeout(killTimer);
   if(!failure&&bytes>limit)failure='INPUT_LIMIT';
   if(failure||exit!==0){const code=failure||'INPUT_STDIN';reject(new InputError(code,code==='INPUT_TIMEOUT'?'Stdin must reach EOF within five seconds. No request was sent.':code==='INPUT_LIMIT'?'JSON input exceeds this command’s byte limit.':'Stdin could not be read. No request was sent.'));return;}
   resolve(Buffer.concat(chunks));
  };
  child.stdout!.on('data',chunk=>{bytes+=chunk.length;if(bytes>limit+1){stop('INPUT_LIMIT');return;}if(!failure)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));});
  child.stderr!.on('data',chunk=>{diagnosticBytes+=chunk.length;if(diagnosticBytes>1024)stop('INPUT_STDIN');});
  child.on('error',()=>{failure='INPUT_STDIN';finish(-1);});child.on('close',code=>finish(typeof code==='number'?code:-1));
 });
}
export async function jsonInput(path:string,limit=REQUEST_BYTES,unique=false,operationId=''):Promise<unknown>{
 if(!path || !Number.isInteger(limit)||limit<1||limit>((operationId==='traceImports.create'||operationId==='traceImports.validateCreate')?operationRequestBytes(operationId,0)+2048:OFFLINE_REQUEST_BYTES+2048))throw new InputError('INPUT_CONFIG','Use a valid JSON input source.');
 return decode(path==='-'?await stdinBytes(limit):fileBytes(path,limit),unique);
}
