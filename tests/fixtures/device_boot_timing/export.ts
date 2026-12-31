/** Failure-only closed export. Produces text; no clock, timer, I/O or error reads. */
import {bootTiming,BOOT_PHASES,type FailureLocation} from './observer';
export const BOOT_EXPORT_PREFIX='EVLAB_BOOT_COHORT ';
const KEYS=['format','selection','validity','terminal','failureLocation','peerCompleted','events','ignoredCalls','ignoredBootCalls','maximumEvents','maximumCohorts','elapsed'];
const locations:readonly FailureLocation[]=['BeforePeerCompletion','AfterPeerCompletionAwaitingReplyGuard','AfterPeerCompletionOther','NotEstablished'];
function data(value:object,key:string,enumerable=true){const d=Object.getOwnPropertyDescriptor(value,key);if(!d||!Object.hasOwn(d,'value')||enumerable&&!d.enumerable)throw 0;return d.value as unknown;}
function keys(value:object,expected:readonly string[]){const actual=Reflect.ownKeys(value);return actual.length===expected.length&&actual.every(k=>typeof k==='string'&&expected.includes(k));}
function count(value:unknown):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=65535;}
/** Rebuild a closed object before JSON serialization; never stringify an unknown report. */
export function closedBootSnapshot(input:unknown){try{
 if(!input||typeof input!=='object'||!keys(input,KEYS))return null;
 const format=data(input,'format'),selection=data(input,'selection'),validity=data(input,'validity'),terminal=data(input,'terminal'),location=data(input,'failureLocation'),peer=data(input,'peerCompleted'),eventsRaw=data(input,'events'),ignored=data(input,'ignoredCalls'),ignoredBoot=data(input,'ignoredBootCalls'),maximumEvents=data(input,'maximumEvents'),maximumCohorts=data(input,'maximumCohorts'),elapsed=data(input,'elapsed');
 if(format!=='local-device-boot-peer-guard-observation@1'||!['NeverSelected','FirstBootPeerAwait'].includes(selection as string)||!['Valid','Unavailable'].includes(validity as string)||!['NotRun','Incomplete','UnwindObserved','Completed'].includes(terminal as string)||!locations.includes(location as FailureLocation)||typeof peer!=='boolean'||!count(ignored)||!count(ignoredBoot)||ignoredBoot>ignored||maximumEvents!==16||maximumCohorts!==1)return null;
 if(!Array.isArray(eventsRaw))return null;const length=data(eventsRaw,'length',false);if(typeof length!=='number'||!Number.isInteger(length)||length<0||length>16||Reflect.ownKeys(eventsRaw).length!==length+1)return null;for(let i=0;i<length;i++){const value=data(eventsRaw,String(i));if(typeof value!=='string'||BOOT_PHASES[i]!==value)return null;}const events=BOOT_PHASES.slice(0,length);
 if(!elapsed||typeof elapsed!=='object'||!keys(elapsed,['kind','reason'])||data(elapsed,'kind')!=='Unavailable'||data(elapsed,'reason')!=='NoPairedExistingClockSamples')return null;
 if(peer!==events.includes('PeerCompleted'))return null;
 if(selection==='NeverSelected'?(terminal!=='NotRun'||events.length!==0||location!=='NotEstablished'):events.length===0||terminal==='NotRun')return null;
 if(terminal==='Completed'&&(events.length!==BOOT_PHASES.length||location!=='NotEstablished'))return null;
 if((terminal==='Incomplete'||validity==='Unavailable')&&location!=='NotEstablished')return null;
 if(terminal==='UnwindObserved'&&validity==='Valid'){const last=events.at(-1),expected=last==='PeerAwait'?'BeforePeerCompletion':last==='ReplyGuardWait1'||last==='ReplyGuardWait2'?'AfterPeerCompletionAwaitingReplyGuard':'AfterPeerCompletionOther';if(last==='Completed'||location!==expected)return null;}
 return Object.freeze({format,selection,validity,terminal,failureLocation:location,peerCompleted:peer,events:Object.freeze(events),ignoredCalls:ignored,ignoredBootCalls:ignoredBoot,maximumEvents:16,maximumCohorts:1,elapsed:Object.freeze({kind:'Unavailable',reason:'NoPairedExistingClockSamples'})});
}catch{return null;}}
function originalBootTimeout(line:unknown){try{if(typeof line!=='string'||line.length>256||!line.startsWith('EVLAB_LOCAL_START_DENIED '))return false;const v:unknown=JSON.parse(line.slice('EVLAB_LOCAL_START_DENIED '.length));return !!v&&typeof v==='object'&&keys(v,['phase','fault'])&&data(v,'phase')==='RuntimeBoot'&&data(v,'fault')==='RuntimeMessageTimeout';}catch{return false;}}
export class BootFailureExport{
 private emitted=false;
 constructor(private read:()=>unknown){}
 take(originalMarker:unknown):string|null{try{if(this.emitted||!originalBootTimeout(originalMarker))return null;this.emitted=true;const observation=closedBootSnapshot(this.read());if(!observation||observation.selection!=='FirstBootPeerAwait'||observation.terminal==='Completed')return null;const line=BOOT_EXPORT_PREFIX+JSON.stringify({format:'local-device-boot-failure-export@1',trigger:'OriginalRuntimeBootTimeout',correlation:'OneOwnedWorkflowRequired',observation});return line.length<=4096?line:null;}catch{return null;}}
}
const failureExport=new BootFailureExport(()=>bootTiming.snapshot());
export function takeBootFailureLine(originalMarker:unknown){return failureExport.take(originalMarker);}
