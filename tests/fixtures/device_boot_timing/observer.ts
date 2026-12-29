/** Diagnostic-copy singleton only. No clocks, timers, I/O or error inspection. */
export const BOOT_PHASES=['PeerAwait','PeerCompleted','ReplyGuardWait1','ReplyGuardResumed1','ResponseSourceProof','ResponseSourceProven','ReplyGuardWait2','ReplyGuardResumed2','Completed'] as const;
export type BootPhase=typeof BOOT_PHASES[number];
export type FailureLocation='BeforePeerCompletion'|'AfterPeerCompletionAwaitingReplyGuard'|'AfterPeerCompletionOther'|'NotEstablished';
type Token=Readonly<object>;
export class BootTimingObserver{
 private token:Token|null=null;private selected=false;private closed=false;private unavailable=false;
 private phase:BootPhase='PeerAwait';private events:BootPhase[]=[];private unwound=false;
 private location:FailureLocation='NotEstablished';private ignored=0;private ignoredBoot=0;
 /** First BootNotification reaching the actual callStation peer await only. */
 begin(action:unknown):Token|null{try{if(action!=='BootNotification'||this.selected){if(this.ignored<65535)this.ignored++;else this.unavailable=true;if(action==='BootNotification'){if(this.ignoredBoot<65535)this.ignoredBoot++;else this.unavailable=true;}return null;}this.selected=true;this.token=Object.freeze({});this.events.push('PeerAwait');return this.token;}catch{this.unavailable=true;return null;}}
 private owns(token:Token|null){return token!==null&&token===this.token&&!this.closed;}
 point(token:Token|null,phase:BootPhase):void{try{if(!this.owns(token))return;const next=BOOT_PHASES.indexOf(this.phase)+1;if(this.unwound||this.events.length>=16||BOOT_PHASES[next]!==phase){this.unavailable=true;return;}this.phase=phase;this.events.push(phase);}catch{this.unavailable=true;}}
 /** No thrown object, code, message, source, identity or payload is accepted. */
 unwind(token:Token|null):void{try{if(!this.owns(token))return;this.unwound=true;this.location=this.phase==='PeerAwait'?'BeforePeerCompletion':this.phase==='ReplyGuardWait1'||this.phase==='ReplyGuardWait2'?'AfterPeerCompletionAwaitingReplyGuard':'AfterPeerCompletionOther';}catch{this.unavailable=true;}}
 end(token:Token|null):void{try{if(!this.owns(token))return;this.closed=true;if(!this.unwound&&this.phase!=='Completed')this.unavailable=true;}catch{this.unavailable=true;}}
 snapshot(){return Object.freeze({format:'local-device-boot-peer-guard-observation@1' as const,selection:this.selected?'FirstBootPeerAwait' as const:'NeverSelected' as const,validity:this.unavailable?'Unavailable' as const:'Valid' as const,terminal:!this.selected?'NotRun' as const:!this.closed?'Incomplete' as const:this.unwound?'UnwindObserved' as const:this.phase==='Completed'?'Completed' as const:'Incomplete' as const,failureLocation:this.closed&&this.unwound&&!this.unavailable?this.location:'NotEstablished' as FailureLocation,peerCompleted:this.events.includes('PeerCompleted'),events:Object.freeze([...this.events]),ignoredCalls:this.ignored,ignoredBootCalls:this.ignoredBoot,maximumEvents:16,maximumCohorts:1,elapsed:Object.freeze({kind:'Unavailable' as const,reason:'NoPairedExistingClockSamples' as const})});}
}
export const bootTiming=new BootTimingObserver();
