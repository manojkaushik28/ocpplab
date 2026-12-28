import {openSync,closeSync,fstatSync,constants} from 'node:fs';
import {readBounded} from '../../assistant-js/config';
import {historyPolicy,type HistoryPolicy} from '../../../packages/contracts/assistant_history';
import {ControlError} from '../../../packages/contracts/local';
const unavailable=()=>new ControlError(503,'AI_HISTORY_NOT_CONFIGURED','Configure an explicit private history retention and admitted-job policy. Your draft has not been stored.');
/** Legacy absence is compatible; invalid/unsafe configured policy never opts out. */
function readPolicy(optional:boolean):Readonly<HistoryPolicy>|null{
 let fd:number|undefined;
 try{
  const path=process.env.LAB_ASSISTANT_HISTORY_POLICY||'.local/assistant/history-policy.json';
  try{fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);}catch(error){
   const descriptor=error&&typeof error==='object'?Object.getOwnPropertyDescriptor(error,'code'):undefined;
   if(optional&&descriptor&&'value'in descriptor&&descriptor.value==='ENOENT')return null;
   throw unavailable();
  }
  const stat=fstatSync(fd);
  if(!stat.isFile()||(stat.mode&0o777)!==0o600||stat.size>16384||stat.uid!==process.getuid?.())throw unavailable();
  return historyPolicy(JSON.parse(readBounded(fd,16384)));
 }catch{throw unavailable();}finally{if(fd!==undefined)closeSync(fd);}
}
/** No default allowance, period, retention or provider activation. */
export function loadHistoryPolicy():Readonly<HistoryPolicy>{return readPolicy(false)!;}
export function optionalHistoryPolicy():Readonly<HistoryPolicy>|null{return readPolicy(true);}
