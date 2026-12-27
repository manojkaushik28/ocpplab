import {openSync,closeSync,fstatSync,readSync,constants} from 'node:fs';
import {AssistantError,configContract} from './contracts';
export function readBounded(fd:number,limit:number):string{
 const buffer=Buffer.alloc(limit+1);let position=0;
 while(position<=limit){const n=readSync(fd,buffer,position,buffer.length-position,null);if(!n)break;position+=n;if(position>limit)throw new AssistantError('REQUEST_TOO_LARGE');}
 return buffer.subarray(0,position).toString('utf8');
}
export function loadAssistantConfig(){
 let fd:number|undefined;
 try{
  fd=openSync(process.env.LAB_ASSISTANT_CONFIG || '.local/assistant/config.json',constants.O_RDONLY|constants.O_NOFOLLOW);
  const stat=fstatSync(fd);
  if(!stat.isFile() || stat.uid!==process.getuid?.() || stat.mode & 0o077 || stat.size>16384)throw new AssistantError('CONFIG_PERMISSIONS');
  return configContract(JSON.parse(readBounded(fd,16384)));
 }catch(error){if(error instanceof AssistantError)throw error;throw new AssistantError('CONFIG_UNAVAILABLE');}
 finally{if(fd!==undefined)closeSync(fd);}
}
