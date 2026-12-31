/** Optional separately released no-service native export calibration. */
import {BootTimingObserver} from './observer';import {BootFailureExport,BOOT_EXPORT_PREFIX} from './export';
if(process.env.EVLAB_BOOT_EXPORT_CALIBRATION!=='root-slot-approved'||process.argv.length!==3||process.argv[2]!=='--run'){console.log(JSON.stringify({format:'boot-export-calibration@1',status:'Refused',cases:0}));process.exit(64);}
function need(v:unknown,code:string){if(!v)throw Error(code);}
const marker='EVLAB_LOCAL_START_DENIED {"phase":"RuntimeBoot","fault":"RuntimeMessageTimeout"}';
function selectedCase(guard:boolean){const o=new BootTimingObserver(),t=o.begin('BootNotification');if(guard){o.point(t,'PeerCompleted');o.point(t,'ReplyGuardWait1');}o.unwind(t);o.end(t);const e=new BootFailureExport(()=>o.snapshot()),line=e.take(marker);need(line&&line.startsWith(BOOT_EXPORT_PREFIX)&&line.length<=4096,'ACTUAL_BOUNDED_EXPORT_REQUIRED');const v=JSON.parse(line!.slice(BOOT_EXPORT_PREFIX.length));need(v.observation.failureLocation===(guard?'AfterPeerCompletionAwaitingReplyGuard':'BeforePeerCompletion'),'ACTUAL_FAILURE_PHASE_REQUIRED');need(e.take(marker)===null,'ONE_EXPORT_REQUIRED');return v.observation.failureLocation as string;}
const actual=[selectedCase(false),selectedCase(true)];
const bad=new BootFailureExport(()=>({privateValue:'controlled-private-sentinel'}));need(bad.take(marker)===null,'CLOSED_PRIVATE_REJECTION_REQUIRED');const unknown=new BootFailureExport(()=>{throw Error('controlled-private-sentinel');});need(unknown.take(marker)===null,'UNKNOWN_READ_FAILURE_REQUIRED');
console.log(JSON.stringify({format:'boot-export-calibration@1',status:'Passed',cases:4,actualFailureLocations:actual,clock:'Unavailable_NoClockAdded',Main_SQL_Transport:'NotRun'}));
