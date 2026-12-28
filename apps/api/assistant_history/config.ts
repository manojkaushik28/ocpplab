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

/** A recurring approved budget window is not a new retention policy. */
export function conversationPolicyCompatible(original:unknown,current:Readonly<HistoryPolicy>):boolean{
 if(original===current.revision)return true;
 const duration=30*86400000;
 if(typeof original!=='string'||current.retentionSeconds!==30*86400||current.callLimit!==50||current.unit!=='admittedAssistantJobs')return false;
 const revision=(iso:string)=>'history-30d-'+iso.replace(/[-:]/g,'').replace('.','');
 const match=/^history-30d-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z$/.exec(original);
 if(!match)return false;
 const oldIso=`${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}.${match[7]}Z`,old=Date.parse(oldIso),start=Date.parse(current.periodStart),end=Date.parse(current.periodEnd);
 if(!Number.isFinite(old)||new Date(old).toISOString()!==oldIso||revision(oldIso)!==original||revision(current.periodStart)!==current.revision)return false;
 return end-start===duration&&start>=old&&(start-old)%duration===0;
}
