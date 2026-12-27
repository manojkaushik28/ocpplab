/** Actual private branch registry for one actor. No source/authority grant. */
import type {RuntimeTicket,AdmittedStep} from '../runtime-ports';
import type {Ref,State,BranchObservation,StepCheckpointReceipt} from './types';
import {freeze} from '../types';
import {hash,canonical,closed,digest} from '../source/policy';
import {SourceFault} from '../source/types';
import {validateState} from './policy';
type RecordValue={ticket:RuntimeTicket;step:AdmittedStep;identity:object;before:State;phase:'Entering'|'Executing';checkpoint:Ref|null;protocol:Ref[];events:Ref[];attempts:Ref[];connection:Ref|null;effects:Ref[];failure:string|null;active:boolean;version:number;stepFingerprint:string;deadline:number;};
function fail(code:string):never{throw new SourceFault(code);}
/** The actor owns this registry and is the only recorder. The factory receives
 * observe only through the actor's exact-ticket OwnedRuntimeBinding accessor. */
export class RuntimeStepScopes{
 private records=new Map<AdmittedStep,RecordValue>();private used=new Set<string>();
 constructor(private owner:()=>RuntimeTicket|null,private current:(step:AdmittedStep)=>State,private now:()=>number){}
 private alive(r:RecordValue){if(!r.active||hash(r.step)!==r.stepFingerprint||this.records.get(r.step)!==r||this.owner()!==r.ticket)fail('ORIGINAL_STEP_SCOPE_EXPIRED');const now=this.now();if(!Number.isFinite(now)||now<0||now>=r.deadline)fail('STEP_BUDGET_EXHAUSTED');}
 private require(t:RuntimeTicket,a:AdmittedStep){const r=this.records.get(a);if(!r||t!==r.ticket||a!==r.step)fail('ORIGINAL_ACTIVE_STEP_REQUIRED');this.alive(r);return r;}
 private ref(t:RuntimeTicket,v:Ref){closed(v,['kind','id','fingerprint','classification']);if(!/^[A-Za-z0-9_.:@-]{1,128}$/.test(v.id)||!/^[A-Za-z0-9_.:@-]{1,128}$/.test(v.kind)||!digest(v.fingerprint)||v.classification!==t.classification)fail('STEP_RECORDED_SOURCE_INVALID');return freeze({...v});}
 async open<T>(ticket:RuntimeTicket,step:AdmittedStep,body:()=>Promise<T>):Promise<T>{
  if(ticket!==this.owner()||this.records.size||this.used.has(step.original.id)||this.used.size>=32||step.source.classification!==ticket.classification||!Object.isFrozen(step))fail('ORIGINAL_STEP_SCOPE_UNAVAILABLE');
  const started=this.now();if(!Number.isFinite(started)||started<0||!Number.isFinite(ticket.runDeadlineMonotonicMs)||started>=ticket.runDeadlineMonotonicMs)fail('STEP_BUDGET_EXHAUSTED');const deadline=Math.min(ticket.runDeadlineMonotonicMs,started+30000);const before=JSON.parse(canonical(this.current(step)));validateState(before,ticket);const r:RecordValue={ticket,step,identity:Object.freeze({}),before:freeze(before),phase:'Entering',checkpoint:null,protocol:[],events:[],attempts:[],connection:null,effects:[],failure:null,active:true,version:0,stepFingerprint:hash(step),deadline};this.records.set(step,r);this.used.add(step.original.id);
  try{this.alive(r);return await body();}finally{r.active=false;this.records.delete(step);}
 }
 entered(ticket:RuntimeTicket,step:AdmittedStep,receipt:StepCheckpointReceipt){const r=this.require(ticket,step);if(r.phase!=='Entering'||r.checkpoint||hash(this.current(step))!==hash(r.before))fail('STEP_CHECKPOINT_PRECONDITION_CHANGED');if(!receipt||receipt.scopeIdentity!==r.identity||receipt.original!==step.original||receipt.beforeFingerprint!==hash(r.before))fail('ORIGINAL_STEP_CHECKPOINT_REQUIRED');const value=this.ref(ticket,receipt.source);if(value.kind!=='StepCheckpoint'||value.id!==step.original.id)fail('ORIGINAL_STEP_CHECKPOINT_REQUIRED');r.checkpoint=value;r.phase='Executing';r.version++;}
 private executing(t:RuntimeTicket,a:AdmittedStep){const r=this.require(t,a);if(r.phase!=='Executing'||!r.checkpoint)fail('STEP_CHECKPOINT_BEFORE_ACTUATION_REQUIRED');return r;}
 record(t:RuntimeTicket,a:AdmittedStep,kind:'Protocol'|'Event'|'Attempt'|'Effect',source:Ref){const r=this.executing(t,a),v=this.ref(t,source),list=kind==='Protocol'?r.protocol:kind==='Event'?r.events:kind==='Attempt'?r.attempts:r.effects;if(list.some(x=>x.kind===v.kind&&x.id===v.id)){if(!list.some(x=>hash(x)===hash(v)))fail('STEP_RECORDED_SOURCE_CONFLICT');return;}if(list.length>=4096)fail('STEP_RECORDED_SOURCE_LIMIT');list.push(v);r.version++;}
 /** Records only an existing exact live branch; never revives a historical producer. */
 recordAttemptIfActive(t:RuntimeTicket,a:AdmittedStep,source:Ref):boolean{const r=this.records.get(a);if(!r)return false;if(r.ticket!==t)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');this.record(t,a,'Attempt',source);return true;}
 connection(t:RuntimeTicket,a:AdmittedStep,source:Ref){const r=this.executing(t,a),v=this.ref(t,source);if(r.connection&&hash(r.connection)!==hash(v))fail('STEP_CONNECTION_SOURCE_CONFLICT');r.connection=v;r.version++;}
 failed(t:RuntimeTicket,a:AdmittedStep,code:string){const r=this.executing(t,a);if(r.failure===null){r.failure=/^[A-Z_]{1,64}$/.test(code)?code:'STEP_SOURCE_UNCONFIRMED';r.version++;}}
 /** Time check only. Absence never grants historical resource authority. */
 checkCurrent(ticket:RuntimeTicket){for(const r of this.records.values()){if(r.ticket!==ticket)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');this.alive(r);}}
 checkActiveIfPresent(ticket:RuntimeTicket,step:AdmittedStep){const r=this.records.get(step);if(r){if(r.ticket!==ticket)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');this.alive(r);}}
 observe(ticket:RuntimeTicket,step:AdmittedStep):BranchObservation{
  const r=this.require(ticket,step),version=r.version,phase=r.phase,after=JSON.parse(canonical(this.current(step)));validateState(after,ticket);
  return Object.freeze({classification:'OwnedStepBranch' as const,phase:r.phase,deadlineMonotonicMs:r.deadline,context:ticket.context,executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint,original:r.step,before:r.before,after:freeze(after),scopeIdentity:r.identity,protocol:freeze(r.protocol.slice()),events:freeze(r.events.slice()),attempts:freeze(r.attempts.slice()),connection:r.connection,effects:freeze(r.effects.slice()),failure:r.failure,assertLive:()=>{this.alive(r);if(hash(this.current(step))!==hash(after)||r.phase!==phase||r.version!==version)fail('STEP_OBSERVATION_EXPIRED');}});
 }
}
