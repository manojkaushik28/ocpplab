// Bounded native child pipes for OS integrations. Never log input or OS output.
import {spawn,type ChildProcessWithoutNullStreams} from 'node:child_process';
export class PrivateProcessError extends Error {
 constructor(public code:string){super(code==='PRIVATE_PROCESS_TIMEOUT'?'The local OS integration timed out.':code==='PRIVATE_PROCESS_LIMIT'?'The local OS integration exceeded its output bound.':'The local OS integration is unavailable.');}
}
export function privateProcess(executable:string,args:string[],input:string,options:{timeoutMs:number;maxBytes:number}):Promise<{exitCode:number;stdout:string}>{
 if(!executable.startsWith('/') || !Number.isInteger(options.timeoutMs) || options.timeoutMs<50 || options.timeoutMs>30000 || !Number.isInteger(options.maxBytes) || options.maxBytes<1 || options.maxBytes>65536 || Buffer.byteLength(input)>65536)throw new PrivateProcessError('PRIVATE_PROCESS_CONFIG');
 return new Promise((resolve,reject)=>{
  let child:ChildProcessWithoutNullStreams;
  try{child=spawn(executable,args,{shell:false,stdio:['pipe','pipe','pipe']});}
  catch{reject(new PrivateProcessError('PRIVATE_PROCESS_UNAVAILABLE'));return;}
  const chunks:Buffer[]=[];
  let bytes=0,settled=false,failure='',killTimer:ReturnType<typeof setTimeout>|undefined;
  const finish=(code:number)=>{
   if(settled)return;settled=true;clearTimeout(timer);if(killTimer)clearTimeout(killTimer);
   if(failure)reject(new PrivateProcessError(failure));else resolve({exitCode:code,stdout:Buffer.concat(chunks).toString('utf8')});
  };
  const stop=(code:string)=>{
   if(failure || settled)return;failure=code;chunks.length=0;child.kill('SIGTERM');
   killTimer=setTimeout(()=>{child.kill('SIGKILL');},500);
  };
  const timer=setTimeout(()=>stop('PRIVATE_PROCESS_TIMEOUT'),options.timeoutMs);
  child.stdout.on('data',chunk=>{bytes+=chunk.length;if(bytes>options.maxBytes){stop('PRIVATE_PROCESS_LIMIT');return;}if(!failure)chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));});
  child.stderr.on('data',chunk=>{bytes+=chunk.length;if(bytes>options.maxBytes)stop('PRIVATE_PROCESS_LIMIT');});
  child.on('error',()=>{if(!failure)failure='PRIVATE_PROCESS_UNAVAILABLE';finish(-1);});
  child.stdin.on('error',()=>stop('PRIVATE_PROCESS_UNAVAILABLE'));
  child.on('close',code=>finish(typeof code==='number'?code:-1));
  try{child.stdin.end(input);}catch{stop('PRIVATE_PROCESS_UNAVAILABLE');}
 });
}
