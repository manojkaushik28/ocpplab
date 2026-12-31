import type {Scope} from '../../store';
import {ControlError} from '../../../../packages/contracts/local';
import {parseDeviceCommandIntent,type DeviceControlOperation,type DeviceCommandAdmission} from '../../../../packages/contracts/ocpp201_device_command_http';
/** Ignored B+C composition: one private original factory registry, ownership and cleanup-only SQL. */
import{randomUUID}from'node:crypto';import type{Client}from'pg';
import{createAssessedRetainedDeviceSession,type AssessedRetainedDeviceRuntimeOptions}from'../results/assessed-factory';
import type{DatabaseFactory}from'../source/postgres';import{SourceFault}from'../source/types';
import{freeze}from'../types';import{hash,admissionSealRows,iso}from'../source/policy';
import{queueHeader,queuedShape,queueOriginal,noExecutionRows}from'./maintenance-source';
import{queueKey,queueReleased,queueCompiledCatalog}from'./maintenance-types';import{readOwnership,type LeaseSource}from'./lease-source';
import{PgHistoricalSource}from'../results/historical-source';import{PgHistoricalAuthority}from'../results/historical-authority';import{preparedSourcePresence}from'../prepared_select';
import{HOST_LEASE_CLOCK,HOST_SUPERVISOR_TIMERS,OWNERSHIP_LIMITS,type LeaseClock,type OwnershipHandle,type OriginalLeaseIdentity,type StopIntent,type LeaseOptions,type LeaseObservation,type LeaseBounds,type LeaseRunKey,type SupervisorTimers,type SupervisorView}from'./lease-types';
export type OriginalOwnershipStop=Readonly<Record<never,never>>;
type OwnershipState='Live'|'Stopping'|'Uncertain'|'Expired';
type RecordState={mode:OwnershipState;factory:OriginalFactoryLifetime|null;stopProof:OriginalOwnershipStop|null;key:LeaseRunKey;identity:OriginalLeaseIdentity;active:boolean;busy:boolean;uncertain:boolean;executionObserved:boolean;clock:LeaseClock;issuedMono:number;deadlineMono:number;lastMono:number;lastWall:number;leaseUntilMs:number};
function fail(code:string,uncertain=false):never{throw new SourceFault(code,uncertain);}
export const RENEW_OWNERSHIP_SQL=`UPDATE evlab.runs SET lease_until=clock_timestamp()+INTERVAL '30 seconds'
 WHERE(workspace_id,environment_id,id,fence)=($1,$2,$3,$4) AND state='Running' AND execution_phase='Executing' AND NOT cancel_requested AND termination_state IS NULL
 AND lease_until>clock_timestamp() AND started_at=$5::timestamptz AND snapshot#>>'{device,sourceFingerprint}'=$6 AND started_at+INTERVAL '300 seconds'>clock_timestamp()
 RETURNING to_char(lease_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS lease`;
export const CLAIM_OWNERSHIP_SQL=`UPDATE evlab.runs SET state='Running',execution_phase='Executing',fence=$4,started_at=clock_timestamp(),lease_until=clock_timestamp()+INTERVAL '30 seconds'
 WHERE(workspace_id,environment_id,id)=($1,$2,$3) AND state='Queued' AND fence IS NULL AND started_at IS NULL AND lease_until IS NULL AND execution_phase IS NULL
 AND NOT cancel_requested AND termination_state IS NULL AND created_at+INTERVAL '120 seconds'>clock_timestamp() RETURNING fence`;
export class PgOriginalWorkerLeases{
 private stops=new WeakMap<object,{record:RecordState;handle:OwnershipHandle}>();private factoryConsumed=new WeakSet<object>();private handles=new WeakMap<object,RecordState>();private issues=new Map<string,Promise<OwnershipHandle>>();private clock:LeaseClock;private catalog;
 constructor(private options:LeaseOptions){if(!options||typeof options.database!=='function'||Object.keys(options).some(k=>!['database','catalog','clock'].includes(k)))fail('WORKER_LEASE_DATABASE_REQUIRED');this.clock=options.clock??HOST_LEASE_CLOCK;if(!['HostClock','ControlledFixture'].includes(this.clock.classification)||this.clock.classification==='HostClock'&&this.clock!==HOST_LEASE_CLOCK||typeof this.clock.wallNowMs!=='function'||typeof this.clock.monotonicNowMs!=='function')fail('WORKER_LEASE_CLOCK_REQUIRED');this.catalog=options.catalog??queueCompiledCatalog;}
 private values(){const mono=this.clock.monotonicNowMs(),wall=this.clock.wallNowMs();if(!Number.isFinite(mono)||mono<0||!Number.isFinite(wall)||wall<0)fail('WORKER_CLOCK_UNAVAILABLE');return{mono,wall};}
 private require(handle:OwnershipHandle):RecordState{const r=handle&&typeof handle==='object'?this.handles.get(handle):null;if(!r)fail('ORIGINAL_OWNERSHIP_HANDLE_REQUIRED');return r;}
 private fresh(r:RecordState,requireActive=true){const c=this.values();if(c.mono<r.lastMono||c.wall<r.lastWall)fail('WORKER_CLOCK_REGRESSED');r.lastMono=c.mono;r.lastWall=c.wall;if(requireActive&&(!r.active||r.uncertain))fail(r.uncertain?'WORKER_LEASE_UNCERTAIN':'WORKER_LEASE_STOPPED');if(requireActive&&r.factory)factoryRenewalTail(r.factory,this);return c;}
 identity(handle:OwnershipHandle):OriginalLeaseIdentity{return this.require(handle).identity;}
 /** Private composition consumption only. Ownership never substitutes for startup authority. */
 consumeForFactory(handle:OwnershipHandle,database:LeaseOptions['database']):OriginalLeaseIdentity{
  if(database!==this.options.database)fail('ORIGINAL_FACTORY_DATABASE_REQUIRED');const r=this.require(handle),c=this.fresh(r);
  if(this.factoryConsumed.has(handle))fail('ORIGINAL_FACTORY_CLAIM_CONSUMED');
  if(r.busy||c.wall>=r.leaseUntilMs||c.wall>=Date.parse(r.identity.startedAt)+OWNERSHIP_LIMITS.runMs||c.mono>=r.deadlineMono)fail('WORKER_LEASE_EXPIRED');
  this.factoryConsumed.add(handle);return r.identity;
 }

 bounds(handle:OwnershipHandle):LeaseBounds{const r=this.require(handle);return freeze({runDeadlineWallMs:Date.parse(r.identity.startedAt)+OWNERSHIP_LIMITS.runMs,deadlineMonotonicMs:r.deadlineMono,issuedMonotonicMs:r.issuedMono});}
 assertClock(handle:OwnershipHandle,clock:LeaseClock){if(this.require(handle).clock!==clock)fail('WORKER_LEASE_CLOCK_MISMATCH');}
 invalidate(handle:OwnershipHandle){const r=this.require(handle);r.active=false;if(r.mode==='Live')r.mode='Stopping';}
 state(handle:OwnershipHandle):OwnershipState{return this.require(handle).mode;}
 markStopUncertain(handle:OwnershipHandle){const r=this.require(handle);r.active=false;r.uncertain=true;r.mode='Uncertain';}
 assertDatabase(handle:OwnershipHandle,database:DatabaseFactory){this.require(handle);if(database!==this.options.database)fail('ORIGINAL_FACTORY_DATABASE_REQUIRED');}
 attachFactory(handle:OwnershipHandle,cap:OriginalFactoryLifetime){const r=this.require(handle),f=original(cap);if(f.store!==this||f.handle!==handle||f.identity!==r.identity||r.factory)fail('ORIGINAL_FACTORY_BINDING_MISMATCH');r.factory=cap;}
 beginOriginalStop(handle:OwnershipHandle):OriginalOwnershipStop{const r=this.require(handle),c=this.fresh(r,false);r.active=false;if(r.uncertain||r.mode==='Uncertain')fail('WORKER_LEASE_UNCERTAIN');if(r.mode==='Expired'||c.wall>=r.leaseUntilMs){r.mode='Expired';fail('WORKER_LEASE_EXPIRED');}r.mode='Stopping';if(r.stopProof)return r.stopProof;const proof=Object.freeze({});r.stopProof=proof;this.stops.set(proof,{record:r,handle});return proof;}
 assertOriginalStop(proof:OriginalOwnershipStop,handle:OwnershipHandle){const s=proof&&typeof proof==='object'?this.stops.get(proof):null,r=this.require(handle);if(!s||s.record!==r||s.handle!==handle||r.stopProof!==proof||r.mode!=='Stopping'||r.uncertain)fail('ORIGINAL_OWNERSHIP_STOP_REQUIRED');const c=this.fresh(r,false);if(c.wall>=r.leaseUntilMs){r.mode='Expired';fail('WORKER_LEASE_EXPIRED');}return {identity:r.identity,clock:r.clock,leaseUntilMs:r.leaseUntilMs};}
 claimQueued(raw:LeaseRunKey):Promise<OwnershipHandle>{try{queueReleased(this.catalog);const key=queueKey(raw),text=JSON.stringify([key.workspaceId,key.environmentId,key.runId]),prior=this.issues.get(text);if(prior)return prior;if(this.issues.size>=64)fail('WORKER_LEASE_CAPACITY');const attempt=this.claimOriginal(key);this.issues.set(text,attempt);return attempt;}catch(error){return Promise.reject(error);}}
 /** Running lookup can never reconstruct this process's claim capability. */
 issue(_raw:LeaseRunKey):Promise<never>{return Promise.reject(new SourceFault('ORIGINAL_ATOMIC_CLAIM_REQUIRED'));}
 private async claimOriginal(key:LeaseRunKey):Promise<OwnershipHandle>{let record:RecordState|null=null;const committedRecord=():RecordState=>{if(!record)throw new SourceFault('ORIGINAL_OWNERSHIP_HANDLE_REQUIRED');return record;};await this.transaction(key,null,async(client,check)=>{const queued=await queueHeader(client,key);queuedShape(queued);if(queued.cancel||queued.termination_state!==null)fail('WORKER_QUEUE_STOP_REQUESTED');const source=await queueOriginal(client,key,queued,check);await noExecutionRows(client,key);check();const op=this.catalog.find(source.operation as any);if(!op||op.id!==source.operation||op.method!=='POST'||op.capability!=='write'||!op.path.startsWith('ocpp201-device/'))fail('DEVICE_OPERATION_NOT_RELEASED');const fence=randomUUID(),claimed=(await client.query(CLAIM_OWNERSHIP_SQL,[key.workspaceId,key.environmentId,key.runId,fence])).rows;check();if(claimed.length!==1||claimed[0].fence!==fence)fail('WORKER_QUEUE_CLAIM_NOT_CURRENT');await client.query("INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id) VALUES($1,$2,'system:device-worker','device201.worker.claimed',$3,$4)",[key.workspaceId,key.environmentId,key.runId,randomUUID()]);const original=await readOwnership(client,key,check),c=this.values();if(original.stop||original.leaseUntilMs<=Math.max(c.wall,original.observedMs)||original.runDeadlineMs<=Math.max(c.wall,original.observedMs))fail('WORKER_CLAIM_ALREADY_STOPPED');const remaining=original.runDeadlineMs-Math.max(c.wall,original.observedMs);record={mode:'Live',factory:null,stopProof:null,key,identity:original.identity,active:true,busy:false,uncertain:false,executionObserved:original.executionObserved,clock:this.clock,issuedMono:c.mono,deadlineMono:c.mono+remaining,lastMono:c.mono,lastWall:c.wall,leaseUntilMs:original.leaseUntilMs};const final=await readOwnership(client,key,check);this.same(record,final);if(final.stop)fail('WORKER_CLAIM_ALREADY_STOPPED');});const r=committedRecord(),c=this.fresh(r);if(c.mono>=r.deadlineMono||c.wall>=Date.parse(r.identity.startedAt)+300000||c.wall>=r.leaseUntilMs)fail('WORKER_LEASE_EXPIRED_AFTER_COMMIT');const handle=Object.freeze({});this.handles.set(handle,r);return handle;}
 private same(r:RecordState,s:LeaseSource){if(hash(r.identity)!==hash(s.identity)||r.executionObserved&&!s.executionObserved)fail('WORKER_ORIGINAL_CLAIM_CHANGED');r.executionObserved ||=s.executionObserved;r.leaseUntilMs=s.leaseUntilMs;}
 async poll(handle:OwnershipHandle):Promise<LeaseObservation>{queueReleased(this.catalog);const r=this.require(handle);this.fresh(r);if(r.busy)fail('WORKER_RENEWAL_BUSY');r.busy=true;try{const result=await this.transaction<LeaseObservation>(r.key,r,async(client,check)=>{const original=await readOwnership(client,r.key,check);this.same(r,original);const c=this.fresh(r);if(!original.stop&&original.leaseUntilMs<=Math.max(c.wall,original.observedMs))fail('WORKER_LEASE_EXPIRED');if(original.stop||c.mono>=r.deadlineMono||c.wall>=original.runDeadlineMs){return freeze({kind:'Stop',leaseUntilMs:original.leaseUntilMs,runDeadlineWallMs:original.runDeadlineMs,observedWallMs:original.observedMs,executionObserved:r.executionObserved,stop:original.stop??{cause:'TimedOut',reason:'RUN_TIMEOUT'}}) as LeaseObservation;}
  const updated=(await client.query(RENEW_OWNERSHIP_SQL,[r.key.workspaceId,r.key.environmentId,r.key.runId,r.identity.executionFence,r.identity.startedAtExact,r.identity.sourceFingerprint])).rows;check();if(updated.length!==1)fail('WORKER_LEASE_NOT_RENEWED');const final=await readOwnership(client,r.key,check);this.same(r,final);if(final.stop||final.leaseUntilMs<=Math.max(this.values().wall,final.observedMs))fail('WORKER_RENEWAL_NO_LONGER_CURRENT');return freeze({kind:'Renewed',leaseUntilMs:final.leaseUntilMs,runDeadlineWallMs:final.runDeadlineMs,observedWallMs:final.observedMs,executionObserved:r.executionObserved,stop:null});});const returned=this.fresh(r);if(result.kind!=='Stop'&&returned.wall>=r.leaseUntilMs)fail('WORKER_LEASE_EXPIRED_AFTER_COMMIT');if(result.kind==='Stop'){r.active=false;r.mode='Stopping';}else if(returned.mono>=r.deadlineMono||returned.wall>=Date.parse(r.identity.startedAt)+300000){r.active=false;r.mode='Stopping';return freeze({...result,kind:'Stop',stop:{cause:'TimedOut',reason:'RUN_TIMEOUT'}}) as LeaseObservation;}return result;}catch(error){r.active=false;if(r.uncertain||error instanceof SourceFault&&error.uncertain){r.uncertain=true;r.mode='Uncertain';}else r.mode=r.mode==='Expired'||error instanceof SourceFault&&error.code.includes('LEASE_EXPIRED')?'Expired':'Stopping';throw error;}finally{r.busy=false;}}
 private async transaction<T>(key:LeaseRunKey,record:RecordState|null,body:(client:Client,check:()=>void)=>Promise<T>):Promise<T>{return this.options.database(async client=>{let committing=false,open=true;const check=()=>{if(!open)fail('WORKER_LEASE_TRANSACTION_EXPIRED');if(record)this.fresh(record);else this.values();};check();await client.query('BEGIN');try{await client.query("SET LOCAL lock_timeout='750ms'");await client.query("SET LOCAL statement_timeout='1500ms'");await client.query("SET LOCAL transaction_timeout='3000ms'");await client.query('SET LOCAL join_collapse_limit=1');await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[key.workspaceId]);check();const result=await body(client,check);check();committing=true;await client.query('COMMIT');return result;}catch(error){if(!committing)await client.query('ROLLBACK').catch(()=>{});if(committing)fail('WORKER_LEASE_COMMIT_UNCONFIRMED',true);if(error instanceof SourceFault)throw error;fail('WORKER_LEASE_STORAGE_UNAVAILABLE');}finally{open=false;}});}
}

export type OriginalFactoryLifetime=Readonly<Record<never,never>>;
type Session=ReturnType<typeof createAssessedRetainedDeviceSession>;
type FactoryRecord={store:PgOriginalWorkerLeases;handle:OwnershipHandle;identity:OriginalLeaseIdentity;session:Session;phase:'Constructed'|'Starting'|'Live'|'Closing'|'Closed'|'Uncertain';start:Promise<void>|null;stop:Promise<void>|null;close:Promise<void>|null;reason:string|null;sealed:boolean;cleanup:CleanupOwnershipStore;intent:CleanupIntent|null;result:'NotAttempted'|'Sealed'|'Unavailable';resultAttempt:Promise<void>|null;finishPrepared:boolean};
const originals=new WeakMap<object,FactoryRecord>();
const safe=(e:unknown)=>typeof(e as any)?.code==='string'&&/^[A-Z][A-Z0-9_]{0,79}$/.test((e as any).code)?(e as any).code:'ORIGINAL_FACTORY_UNCERTAIN';
function original(cap:OriginalFactoryLifetime){const r=cap&&typeof cap==='object'?originals.get(cap):null;if(!r)fail('ORIGINAL_FACTORY_CAPABILITY_REQUIRED');return r;}
export function createOriginalFactoryLifetime(store:PgOriginalWorkerLeases,handle:OwnershipHandle,options:Omit<AssessedRetainedDeviceRuntimeOptions,'input'>):OriginalFactoryLifetime{
 if(!(store instanceof PgOriginalWorkerLeases)||!options||Reflect.ownKeys(options).some(k=>!['database','validation','clock','catalog'].includes(String(k))))fail('ORIGINAL_FACTORY_COMPOSITION_REQUIRED');
 const identity=store.consumeForFactory(handle,options.database),input=freeze({context:identity.context,executionFence:identity.executionFence,sourceFingerprint:identity.sourceFingerprint});
 const cap=Object.freeze({}),cleanup=new CleanupOwnershipStore(store,options.database);
 const session=createAssessedRetainedDeviceSession({...options,input,beginCommonCleanup:async(args,outcome,reason)=>cleanup.metadata(await cleanup.begin(cap,args,outcome,reason))});
 originals.set(cap,{store,handle,identity,session,phase:'Constructed',start:null,stop:null,close:null,reason:null,sealed:false,cleanup,intent:null,result:'NotAttempted',resultAttempt:null,finishPrepared:false});store.attachFactory(handle,cap);return cap;
}
export function assertOriginalFactory(cap:OriginalFactoryLifetime,store:PgOriginalWorkerLeases,handle:OwnershipHandle):void{const r=original(cap);if(r.store!==store||r.handle!==handle||store.identity(handle)!==r.identity)fail('ORIGINAL_FACTORY_BINDING_MISMATCH');}
/** Private API attachment to an EXISTING original actor, never another worker.
 * Every admission/replay invokes original current/source admission again. This
 * map only suppresses duplicate dispatch of the same recorded resource. */
type CommandAttempt={operation:DeviceControlOperation;intentHash:string;authorityHash:string;reference:import('../authority/ports').ResourceRef|null;admission:Promise<import('../authority/ports').ResourceRef>;work:Promise<unknown>|null;completed:boolean};
const originalCommandDispatches=new WeakMap<object,{entries:Map<string,CommandAttempt>;pending:number}>();
export async function admitOriginalFactoryCommand(cap:OriginalFactoryLifetime,store:PgOriginalWorkerLeases,handle:OwnershipHandle,scope:Scope,operation:DeviceControlOperation,raw:unknown,key:string,requestId:string):Promise<DeviceCommandAdmission>{
 assertOriginalFactory(cap,store,handle);const r=original(cap),context=r.identity.context;
 if(scope.workspaceId!==context.workspaceId||scope.environmentId!==context.environmentId)throw new ControlError(404,'NOT_FOUND','Original local session unavailable.');
 if(typeof key!=='string'||/^[A-Za-z0-9_.:-]{1,128}$/.exec(key)?.[0]!==key||typeof scope.principal!=='string'||!scope.principal)throw new ControlError(400,'VALIDATION_FAILED','Use an exact command request key.');
 const intent=parseDeviceCommandIntent(operation,raw),fingerprint=hash(intent),authorityHash=hash(scope.authority??null),requestKey=JSON.stringify([scope.principal,operation,key]);
 await r.session.assertCommandCaller(scope,operation);assertOriginalFactory(cap,store,handle);
 let lane=originalCommandDispatches.get(cap);if(!lane){lane={entries:new Map,pending:0};originalCommandDispatches.set(cap,lane);}const prior=lane.entries.get(requestKey);
 if(prior){
  if(prior.operation!==operation||prior.intentHash!==fingerprint||prior.authorityHash!==authorityHash)throw new ControlError(409,'IDEMPOTENCY_CONFLICT','The original command key has different input or authority.');
  const reference=await prior.admission;
  // Fresh current caller + retained originals on EVERY receipt replay. This does
  // not re-admit, recheck the historical author's live grant or redispatch.
  await r.session.replaySelectedCommand(scope,operation,intent,reference,prior.completed);
  return commandReceipt(reference.id,context.runId,operation);
 }
 if(r.sealed||r.phase!=='Live')throw new ControlError(409,'DEVICE_SESSION_NOT_ACTIVE','The original local device session is not active.');
 if(lane.entries.size>=64)throw new ControlError(409,'DEVICE_COMMAND_ATTEMPT_LIMIT','Original command attempts are exhausted.');
 if(lane.pending>=8)throw new ControlError(409,'DEVICE_COMMAND_PENDING_LIMIT','Original command admission lane is full.');
 lane.pending++;
 const entry:CommandAttempt={operation,intentHash:fingerprint,authorityHash,reference:null,admission:null!,work:null,completed:false};
 // Register before any admission await, retaining failed/uncertain attempts.
 entry.admission=Promise.resolve().then(async()=>{
  if(r.sealed||r.phase!=='Live')throw new SourceFault('RUNTIME_NEW_WORK_SEALED');
  const reference=await r.session.admitSelectedCommand(scope,operation,intent,key,requestId);
  assertOriginalFactory(cap,store,handle);if(r.sealed||r.phase!=='Live')throw new SourceFault('RUNTIME_NEW_WORK_SEALED');
  entry.reference=reference;
  const work=Promise.resolve().then(()=>{if(r.sealed||r.phase!=='Live')throw new SourceFault('RUNTIME_NEW_WORK_SEALED');return r.session.dispatchAdmittedCommand(reference);});entry.work=work;
  void work.then(()=>{entry.completed=true;},()=>{const supervisor=supervisorOwners.get(cap);return supervisor?supervisor.stop({cause:'InfrastructureError',reason:'LOCAL_DEVICE_COMMAND_UNCONFIRMED'}):stopOriginalFactory(cap,{cause:'InfrastructureError',reason:'LOCAL_DEVICE_COMMAND_UNCONFIRMED'});}).catch(()=>{});
  return reference;
 }).finally(()=>{lane!.pending--;});
 lane.entries.set(requestKey,entry);
 const reference=await entry.admission;return commandReceipt(reference.id,context.runId,operation);
}
function commandReceipt(id:string,runId:string,operation:DeviceControlOperation):DeviceCommandAdmission{return freeze({format:'local-device201-command-admission@1',id,runId,operation,admission:'OriginalResourceRecorded',delivery:'NotReportedByAdmission',effect:'NotReportedByAdmission'});}

export function originalFactoryView(cap:OriginalFactoryLifetime){const r=original(cap);return freeze({phase:r.phase,reason:r.reason,startupSealed:r.sealed,cleanup:'NotEvaluated' as const,cleanupOwnership:r.intent?.state??'NotStarted',result:r.result,proof:'ActualFactoryConstructionControlledLifetime' as const});}
/** Immutable cleanup dates only; never a grant or retained Complete proof. */
export function originalCleanupMetadata(cap:OriginalFactoryLifetime){const r=original(cap);if(r.intent?.state!=='Acknowledged'||!r.intent.handle)fail('ORIGINAL_CLEANUP_HANDLE_REQUIRED');return r.cleanup.metadata(r.intent.handle);}
function launchOriginalFactory(cap:OriginalFactoryLifetime):Promise<void>{const r=original(cap);if(r.sealed)return Promise.reject(new SourceFault('ORIGINAL_FACTORY_STARTUP_SEALED'));if(r.start)return r.start;if(r.phase!=='Constructed')return Promise.reject(new SourceFault('ORIGINAL_FACTORY_STARTUP_SEALED'));r.phase='Starting';
 r.start=(async()=>{try{await r.session.runtime.start();if(r.sealed)fail('ORIGINAL_FACTORY_STARTUP_SEALED');r.phase='Live';}catch(error){r.reason??=safe(error);if(!r.sealed)r.phase='Uncertain';throw error;}})();return r.start;
}
/** Normal requested finish is NOT a Passed result. The retained writer derives
 * the assessment independently after actual terminal closure/cut. */
/** Synchronous actual idle seal BEFORE supervisor phase/timer mutation. No
 * snapshot, caller boolean, new cleanup deadline or authority is accepted. */
function prepareOriginalFactoryFinish(cap:OriginalFactoryLifetime,store:PgOriginalWorkerLeases,handle:OwnershipHandle):void{
 assertOriginalFactory(cap,store,handle);const r=original(cap);if(r.finishPrepared)return;
 if(r.stop||r.sealed||r.phase!=='Live')throw new SourceFault('ORIGINAL_FACTORY_NOT_LIVE');
 r.session.sealIdleForFinish();r.finishPrepared=true;
}
export async function assertOriginalFactoryFinishCaller(cap:OriginalFactoryLifetime,store:PgOriginalWorkerLeases,handle:OwnershipHandle,scope:Scope):Promise<()=>void>{assertOriginalFactory(cap,store,handle);const r=original(cap);if(scope.workspaceId!==r.identity.context.workspaceId||scope.environmentId!==r.identity.context.environmentId)throw new ControlError(404,'NOT_FOUND','Original local session unavailable.');const check=await r.session.assertFinishCaller(scope);assertOriginalFactory(cap,store,handle);check();return check;}
export function finishOriginalFactory(cap:OriginalFactoryLifetime,store:PgOriginalWorkerLeases,handle:OwnershipHandle,requestId:string):Promise<void>{
 assertOriginalFactory(cap,store,handle);const r=original(cap);if(r.stop){if(!r.finishPrepared)throw new SourceFault('ORIGINAL_FINISH_ATTEMPT_UNAVAILABLE');return r.stop;}
 prepareOriginalFactoryFinish(cap,store,handle);
 r.sealed=true;r.session.sealNewWork();r.phase='Closing';
 try{r.intent=makeCleanupIntent(r,{cause:'Passed',reason:null});}catch(error){r.phase='Uncertain';return Promise.reject(error);}
 r.stop=(async()=>{try{const closed=await r.session.terminate({outcome:'Passed',reason:null});await sealOriginalResult(cap,requestId);r.phase=closed.cleanup==='Complete'?'Closed':'Uncertain';}
 catch(error){r.phase='Uncertain';r.reason='LOCAL_DEVICE_FINISH_UNCONFIRMED';throw error;}
 finally{if(r.intent&&r.intent.state==='Open')r.intent.state='Expired';}})();return r.stop;
}

/** Same actor's idempotent actual close; never allocates another deadline or claims Complete. */
export function emergencyCloseOriginalFactory(cap:OriginalFactoryLifetime):Promise<void>{const r=original(cap);r.sealed=true;r.session.sealNewWork();r.store.invalidate(r.handle);if(r.close)return r.close;r.phase='Closing';r.close=(async()=>{try{await r.session.runtime.close();if(r.reason===null)r.phase='Closed';else r.phase='Uncertain';}catch(error){r.reason??=safe(error);r.phase='Uncertain';throw error;}})();return r.close;}
/** Same original cleanup window only. A missing/currently unusable cut or creator
 * authority remains Unavailable; there is no blocked-only synthetic finalizer. */
function sealOriginalResult(cap:OriginalFactoryLifetime,requestId:string):Promise<void>{const r=original(cap);if(r.resultAttempt)return r.resultAttempt;
 r.resultAttempt=(async()=>{try{originalCleanupMetadata(cap);await r.session.sealAndFinish(requestId);r.result='Sealed';}catch(error){r.result='Unavailable';throw error;}})();return r.resultAttempt;
}
export function stopOriginalFactory(cap:OriginalFactoryLifetime,request:StopIntent):Promise<void>{const r=original(cap);if(r.stop)return r.stop;if(!request||Reflect.ownKeys(request).length!==2||!['Failed','Cancelled','TimedOut','InfrastructureError'].includes(request.cause)||!/^[A-Z][A-Z0-9_]{0,79}$/.test(request.reason))fail('WORKER_STOP_INTENT_INVALID');r.sealed=true;r.session.sealNewWork();r.store.invalidate(r.handle);r.phase='Closing';r.reason=request.reason;
 try{r.intent=makeCleanupIntent(r,request);}catch(error){r.reason=safe(error);r.intent=null;}
 r.stop=(async()=>{let closeFailure:unknown=null;try{await r.session.terminate({outcome:request.cause,reason:request.reason});}catch(error){r.reason=safe(error);}finally{
  try{await emergencyCloseOriginalFactory(cap);}catch(error){closeFailure=error;}
  try{await sealOriginalResult(cap,randomUUID());}catch(error){r.reason??=safe(error);}
  finally{if(r.intent&&r.intent.state==='Open')r.intent.state='Expired';r.phase='Uncertain';}
 }if(closeFailure)throw closeFailure;})();return r.stop;
}

/** Actual registered factory binding; controlled timers/SQL remain separate proof. */

const supervised=new WeakSet<object>();const supervisorOwners=new WeakMap<object,OriginalFactorySupervisor>();
export class OriginalFactorySupervisor{
 private phase:SupervisorView['phase']='Idle';private pollTimer:unknown=null;private deadlineTimer:unknown=null;private emergencyTimer:unknown=null;private polling=false;private polls=0;private generation=0;private requested:StopIntent|null=null;private reason:string|null=null;private cleanup:SupervisorView['cleanup']='NotEvaluated';private stopAttempt:Promise<void>|null=null;private emergencyAttempt:Promise<void>|null=null;private lastMono=0;private lastWall=0;
 constructor(private leases:PgOriginalWorkerLeases,private handle:OwnershipHandle,private original:OriginalFactoryLifetime,private clock:LeaseClock=HOST_LEASE_CLOCK,private timers:SupervisorTimers=HOST_SUPERVISOR_TIMERS){if(!(leases instanceof PgOriginalWorkerLeases))fail('ORIGINAL_LEASE_STORE_REQUIRED');if(!['HostTimers','ControlledFixture'].includes(timers.classification)||timers.classification==='HostTimers'&&timers!==HOST_SUPERVISOR_TIMERS)fail('WORKER_TIMERS_REQUIRED');leases.assertClock(handle,clock);assertOriginalFactory(original,leases,handle);if(supervised.has(original))fail('ORIGINAL_FACTORY_ALREADY_SUPERVISED');supervised.add(original);supervisorOwners.set(original,this);}
 snapshot():SupervisorView{return freeze({format:'local-device201-ownership-supervisor@1',phase:this.phase,reason:this.reason,pollInFlight:this.polling,polls:this.polls,requested:this.requested,cleanup:this.cleanup,proof:'ControlledLifetimePolicy'});}
 private now(){const mono=this.clock.monotonicNowMs(),wall=this.clock.wallNowMs();if(!Number.isFinite(mono)||mono<0||!Number.isFinite(wall)||wall<0||mono<this.lastMono||wall<this.lastWall)fail('WORKER_CLOCK_UNAVAILABLE');this.lastMono=mono;this.lastWall=wall;return{mono,wall};}
 private due(){const c=this.now(),b=this.leases.bounds(this.handle);return c.mono>=b.deadlineMonotonicMs||c.wall>=b.runDeadlineWallMs;}
 start():Promise<void>{if(this.phase!=='Idle')fail('WORKER_SUPERVISOR_ALREADY_STARTED');assertOriginalFactory(this.original,this.leases,this.handle);this.phase='Watching';this.generation++;
  try{if(this.due()){void this.stop({cause:'TimedOut',reason:'RUN_TIMEOUT'});return Promise.reject(new SourceFault('WORKER_RUN_EXPIRED'));}this.armDeadline();this.armPoll();}catch(error){void this.stop({cause:'InfrastructureError',reason:safe(error)});return Promise.reject(error);}
  // Both independent timer lanes exist before the actual factory starts/awaits bootstrap.
  return launchOriginalFactory(this.original).catch(error=>{void this.stop({cause:'InfrastructureError',reason:safe(error)});throw error;});
 }
 private armDeadline(){if(this.phase!=='Watching')return;const c=this.now(),b=this.leases.bounds(this.handle);this.deadlineTimer=this.timers.set(()=>{this.deadlineTimer=null;if(this.phase!=='Watching')return;try{factoryRenewalTail(this.original,this.leases);if(this.due())void this.stop({cause:'TimedOut',reason:'RUN_TIMEOUT'});else this.armDeadline();}catch(error){void this.stop({cause:'InfrastructureError',reason:safe(error)});}},Math.max(0,Math.min(1000,b.deadlineMonotonicMs-c.mono,b.runDeadlineWallMs-c.wall)));}
 private armPoll(){if(this.phase!=='Watching'||this.polling)return;const generation=this.generation;this.pollTimer=this.timers.set(()=>{this.pollTimer=null;void this.poll(generation);},OWNERSHIP_LIMITS.pollMs);}
 private async poll(generation:number){if(this.phase!=='Watching'||generation!==this.generation||this.polling)return;this.polling=true;this.polls++;try{factoryRenewalTail(this.original,this.leases);if(this.due()){void this.stop({cause:'TimedOut',reason:'RUN_TIMEOUT'});return;}const observed=await this.leases.poll(this.handle);if(this.phase!=='Watching'||generation!==this.generation)return;assertOriginalFactory(this.original,this.leases,this.handle);factoryRenewalTail(this.original,this.leases);if(this.due()){void this.stop({cause:'TimedOut',reason:'RUN_TIMEOUT'});return;}if(observed.kind==='Stop')void this.stop(observed.stop!);}catch(error){if(this.phase==='Watching'&&generation===this.generation)void this.stop({cause:'InfrastructureError',reason:safe(error)});}finally{this.polling=false;if(this.phase==='Watching'&&generation===this.generation)this.armPoll();}}
 /** No DTO entry point. Caller can only request owner shutdown, never a protocol action or Complete. */
 finish(requestId:string):Promise<void>{if(this.stopAttempt){prepareOriginalFactoryFinish(this.original,this.leases,this.handle);return this.stopAttempt;}prepareOriginalFactoryFinish(this.original,this.leases,this.handle);this.phase='Stopping';this.reason=null;this.generation++;if(this.pollTimer!==null)this.timers.clear(this.pollTimer);if(this.deadlineTimer!==null)this.timers.clear(this.deadlineTimer);this.pollTimer=this.deadlineTimer=null;
  this.stopAttempt=finishOriginalFactory(this.original,this.leases,this.handle,requestId).then(()=>{this.phase='Stopped';},async(error)=>{this.reason='LOCAL_DEVICE_FINISH_UNCONFIRMED';await this.emergency();this.phase='Stopped';throw error;});return this.stopAttempt;}
 stop(request:StopIntent):Promise<void>{if(this.stopAttempt)return this.stopAttempt;if(!request||!['Failed','Cancelled','TimedOut','InfrastructureError'].includes(request.cause)||!/^[A-Z][A-Z0-9_]{0,79}$/.test(request.reason))fail('WORKER_STOP_INTENT_INVALID');assertOriginalFactory(this.original,this.leases,this.handle);this.phase='Stopping';this.requested=freeze({...request});this.reason=request.reason;this.generation++;if(this.pollTimer!==null)this.timers.clear(this.pollTimer);if(this.deadlineTimer!==null)this.timers.clear(this.deadlineTimer);this.pollTimer=this.deadlineTimer=null;this.leases.invalidate(this.handle);
  // 250 ms is watch cadence; physical close retains one nonrenewable 2500 ms budget.
  let resolveStop!:()=>void;this.stopAttempt=new Promise<void>(resolve=>{resolveStop=resolve;});
  const finished=()=>{if(this.phase==='Stopped')return;if(this.emergencyTimer!==null)this.timers.clear(this.emergencyTimer);this.emergencyTimer=null;this.phase='Stopped';resolveStop();};
  const emergency=()=>{void this.emergency().then(finished,finished);};
  this.emergencyTimer=this.timers.set(()=>{this.emergencyTimer=null;emergency();},OWNERSHIP_LIMITS.emergencyWatchMs);
  let originalStop:Promise<void>;try{originalStop=stopOriginalFactory(this.original,this.requested!);}catch(error){originalStop=Promise.reject(error);}
  void originalStop.then(()=>{if(this.phase==='Stopped')return;if(this.emergencyAttempt)void this.emergencyAttempt.then(finished,finished);else finished();},error=>{if(this.phase==='Stopped')return;this.cleanup='Uncertain';this.reason=safe(error);emergency();});
  return this.stopAttempt;}
 private emergency():Promise<void>{if(this.emergencyAttempt)return this.emergencyAttempt;this.cleanup='Uncertain';this.emergencyAttempt=new Promise<void>(resolve=>{let settled=false;const done=()=>{if(settled)return;settled=true;this.timers.clear(timer);resolve();};const timer=this.timers.set(()=>{if(settled)return;this.reason='WORKER_EMERGENCY_CLOSE_UNCONFIRMED';done();},OWNERSHIP_LIMITS.emergencyCloseMs);void Promise.resolve().then(()=>{assertOriginalFactory(this.original,this.leases,this.handle);return emergencyCloseOriginalFactory(this.original);}).then(done,error=>{if(settled)return;this.reason=safe(error);done();});});return this.emergencyAttempt;}
}

/** Deny-only operational observation. Never an authority/source/Ready proof. */
function factoryRenewalTail(cap:OriginalFactoryLifetime,store:PgOriginalWorkerLeases):void{
 const r=original(cap);if(r.store!==store||r.sealed||!['Starting','Live'].includes(r.phase))fail('FACTORY_ACTOR_NOT_LIVE');
 const state=r.session.runtime.snapshot().status.state;
 if(!['Connecting','Ready','Resetting','Disconnecting','Disconnected'].includes(state))fail('FACTORY_ACTOR_NOT_LIVE');
}
type NormalFinishIntent=Readonly<{cause:'Passed';reason:null}>;
type CleanupIntent={request:StopIntent|NormalFinishIntent;proof:OriginalOwnershipStop;clock:LeaseClock;startedMono:number;startedWall:number;deadlineMono:number;deadlineWall:number;state:'Open'|'Acknowledged'|'Expired'|'Uncertain';attempt:Promise<CleanupOwnershipHandle>|null;handle:CleanupOwnershipHandle|null};
function makeCleanupIntent(r:FactoryRecord,request:StopIntent|NormalFinishIntent):CleanupIntent{
 const proof=r.store.beginOriginalStop(r.handle),s=r.store.assertOriginalStop(proof,r.handle),mono=s.clock.monotonicNowMs(),wall=s.clock.wallNowMs();
 if(!Number.isFinite(mono)||mono<0||!Number.isFinite(wall)||wall<0)fail('WORKER_CLOCK_UNAVAILABLE');
 return {request:freeze({...request}),proof,clock:s.clock,startedMono:mono,startedWall:wall,deadlineMono:mono+250,deadlineWall:wall+250,state:'Open',attempt:null,handle:null};
}
export type CleanupOwnershipHandle=Readonly<Record<never,never>>;
export type CleanupHeader={state:string;phase:string;fence:string;station_id:string;started_exact:string;lease_exact:string;cleanup_started_exact:string|null;cleanup_deadline_exact:string|null;cancel:boolean;termination_state:string|null;termination_reason:string|null;termination_recorded_exact:string|null;fp:string;metadata_fp:string;execution_fence:string;execution_fp:string;execution_started_exact:string;runtime_fence:string;runtime_phase:string;reservation_fence:string;reservation_station:string;reservation_state:string;quality:string;now_ms:number|string;started_current:boolean};
const plus30=(v:string)=>new Date(Date.parse(v)+30000).toISOString().slice(0,23)+v.slice(23);
const exact=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v.slice(0,23)+'Z';
/** Pure policy only. It cannot issue a process/factory/cleanup capability. */
export function cleanupHeaderPolicy(h:CleanupHeader,id:OriginalLeaseIdentity,dates?:Readonly<{started:string;deadline:string}>){
 const now=Number(h?.now_ms);if(!h||h.state!=='Running'||h.phase!==(dates?'Cleanup':'Executing')||h.fence!==id.executionFence||h.station_id!==id.context.stationId||!exact(h.started_exact)||h.started_exact!==id.startedAtExact||!exact(h.lease_exact)||!Number.isFinite(now)||Date.parse(h.lease_exact)<=now||h.started_current!==true||[h.fp,h.metadata_fp,h.execution_fp].some(v=>v!==id.sourceFingerprint)||[h.execution_fence,h.runtime_fence,h.reservation_fence].some(v=>v!==id.executionFence)||h.execution_started_exact!==id.startedAtExact||!['Connecting','Ready'].includes(h.runtime_phase)||h.reservation_state!=='Executing'||h.reservation_station!==id.context.stationId||h.quality!=='Observed'||typeof h.cancel!=='boolean')fail('ORIGINAL_CLEANUP_HANDOFF_UNAVAILABLE');
 if(h.termination_state===null?(h.termination_reason!==null||h.termination_recorded_exact!==null):(!['Failed','Cancelled','TimedOut','InfrastructureError'].includes(h.termination_state)||typeof h.termination_reason!=='string'||!/^[A-Z][A-Z0-9_]{0,79}$/.test(h.termination_reason)||!exact(h.termination_recorded_exact)))fail('ORIGINAL_CLEANUP_CAUSE_INVALID');
 if(dates?(!exact(h.cleanup_started_exact)||!exact(h.cleanup_deadline_exact)||h.cleanup_started_exact!==dates.started||h.cleanup_deadline_exact!==dates.deadline||dates.deadline!==plus30(dates.started)):(h.cleanup_started_exact!==null||h.cleanup_deadline_exact!==null))fail('ORIGINAL_CLEANUP_DATES_CHANGED');
 return freeze({classification:'PolicyOnly' as const,oldLeaseExact:h.lease_exact,oldLeaseMs:Date.parse(h.lease_exact),observedMs:now});
}
const CLEANUP_HEADER_SQL=`SELECT r.state,r.execution_phase AS phase,r.fence,r.station_id,r.cancel_requested AS cancel,r.termination_state,r.termination_reason,
 to_char(r.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS started_exact,to_char(r.lease_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS lease_exact,
 to_char(r.cleanup_started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cleanup_started_exact,to_char(r.cleanup_deadline AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cleanup_deadline_exact,
 to_char(r.termination_recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS termination_recorded_exact,r.snapshot#>>'{device,sourceFingerprint}' AS fp,d.source_fingerprint AS metadata_fp,
 e.execution_fence,e.source_fingerprint AS execution_fp,to_char(e.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS execution_started_exact,
 s.execution_fence AS runtime_fence,s.phase AS runtime_phase,q.fence AS reservation_fence,q.station_id AS reservation_station,q.state AS reservation_state,q.quality,
 extract(epoch FROM clock_timestamp())*1000 AS now_ms,r.started_at<=clock_timestamp() AS started_current
 FROM evlab.runs r JOIN evlab.device201_run_metadata d ON(d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id)
 JOIN evlab.device201_execution_metadata e ON(e.workspace_id,e.environment_id,e.run_id)=(r.workspace_id,r.environment_id,r.id)
 JOIN evlab.device201_runtime_state s ON(s.workspace_id,s.environment_id,s.run_id)=(r.workspace_id,r.environment_id,r.id)
 JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id)=(r.workspace_id,r.environment_id,r.id)
 WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) FOR UPDATE OF r,q FOR SHARE OF d,e,s`;
export const CLEANUP_HANDOFF_SQL=`UPDATE evlab.runs SET execution_phase='Cleanup',
 termination_state=coalesce(termination_state,CASE WHEN cancel_requested THEN 'Cancelled' ELSE $7 END),
 termination_reason=coalesce(termination_reason,CASE WHEN cancel_requested THEN 'RUN_CANCELLED' ELSE $8 END),
 termination_recorded_at=coalesce(termination_recorded_at,clock_timestamp()),
 cleanup_started_at=statement_timestamp(),cleanup_deadline=statement_timestamp()+INTERVAL '30 seconds',
 lease_until=greatest(lease_until,statement_timestamp()+INTERVAL '30 seconds')
 WHERE(workspace_id,environment_id,id,fence)=($1,$2,$3,$4) AND state='Running' AND execution_phase='Executing'
 AND started_at=$5::timestamptz AND lease_until=$6::timestamptz AND $6::timestamptz>clock_timestamp()
 AND cleanup_started_at IS NULL AND cleanup_deadline IS NULL
 RETURNING to_char(cleanup_started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS started,
 to_char(cleanup_deadline AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS deadline,termination_state AS state,termination_reason AS reason,
 to_char(termination_recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS recorded`;
/** Additive normal-finish handoff: absent first cause stays absent. Existing
 * failure/cancel wins, original timestamp is never overwritten. Old stop SQL above
 * remains byte-identical. Same original250ms intent and fixed30s cleanup window. */
export const NORMAL_CLEANUP_HANDOFF_SQL=`UPDATE evlab.runs SET execution_phase='Cleanup',
 termination_state=coalesce(termination_state,CASE WHEN cancel_requested THEN 'Cancelled' ELSE NULL END),
 termination_reason=coalesce(termination_reason,CASE WHEN cancel_requested THEN 'RUN_CANCELLED' ELSE NULL END),
 termination_recorded_at=CASE WHEN termination_state IS NOT NULL THEN termination_recorded_at WHEN cancel_requested THEN clock_timestamp() ELSE NULL END,
 cleanup_started_at=statement_timestamp(),cleanup_deadline=statement_timestamp()+INTERVAL '30 seconds',
 lease_until=greatest(lease_until,statement_timestamp()+INTERVAL '30 seconds')
 WHERE(workspace_id,environment_id,id,fence)=($1,$2,$3,$4) AND state='Running' AND execution_phase='Executing'
 AND started_at=$5::timestamptz AND lease_until=$6::timestamptz AND $6::timestamptz>clock_timestamp()
 AND cleanup_started_at IS NULL AND cleanup_deadline IS NULL
 RETURNING to_char(cleanup_started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS started,
 to_char(cleanup_deadline AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS deadline,termination_state AS state,termination_reason AS reason,
 to_char(termination_recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS recorded`;
type CleanupMeta={failure:string|null;lastMono:number;lastWall:number;cap:OriginalFactoryLifetime;clock:LeaseClock;createdMono:number;createdWall:number;deadlineMono:number;deadlineWall:number;startedExact:string;deadlineExact:string;state:string|null;reason:string|null};
export class CleanupOwnershipStore{
 private handles=new WeakMap<object,CleanupMeta>();
 constructor(private store:PgOriginalWorkerLeases,private database:DatabaseFactory){if(!(store instanceof PgOriginalWorkerLeases)||typeof database!=='function')fail('MANDATORY_CLEANUP_OWNERSHIP_STORE');}
 private bound(cap:OriginalFactoryLifetime){const r=original(cap);if(r.cleanup!==this||r.store!==this.store)fail('ORIGINAL_CLEANUP_FACTORY_REQUIRED');this.store.assertDatabase(r.handle,this.database);return r;}
 private intent(cap:OriginalFactoryLifetime){const r=this.bound(cap),i=r.intent;if(!r.sealed||r.phase!=='Closing'||!i||i.state!=='Open')fail('ORIGINAL_CLEANUP_INTENT_REQUIRED');const s=this.store.assertOriginalStop(i.proof,r.handle),mono=i.clock.monotonicNowMs(),wall=i.clock.wallNowMs();if(s.identity!==r.identity||s.clock!==i.clock||!Number.isFinite(mono)||!Number.isFinite(wall)||mono<i.startedMono||wall<i.startedWall)fail('CLEANUP_HANDOFF_CLOCK_UNAVAILABLE');if(mono>=i.deadlineMono||wall>=i.deadlineWall){i.state='Expired';fail('CLEANUP_INTENT_EXPIRED');}return{r,i,mono,wall};}
 begin(cap:OriginalFactoryLifetime,args:string[],outcome:string,reason:string|null):Promise<CleanupOwnershipHandle>{try{const r=this.bound(cap),i=r.intent;if(args.length!==4||args[0]!==r.identity.context.workspaceId||args[1]!==r.identity.context.environmentId||args[2]!==r.identity.context.runId||args[3]!==r.identity.executionFence||!i||outcome!==i.request.cause||reason!==i.request.reason)fail('ORIGINAL_CLEANUP_REQUEST_REQUIRED');if(i.state==='Acknowledged'&&i.handle){this.metadata(i.handle);return Promise.resolve(i.handle);}if(i.attempt)return i.attempt;this.intent(cap);i.attempt=this.run(cap,args);return i.attempt;}catch(error){return Promise.reject(error);}}
 metadata(handle:CleanupOwnershipHandle){const m=handle&&typeof handle==='object'?this.handles.get(handle):null;if(!m)fail('ORIGINAL_CLEANUP_HANDLE_REQUIRED');this.bound(m.cap);if(m.failure)fail(m.failure);const mono=m.clock.monotonicNowMs(),wall=m.clock.wallNowMs();if(!Number.isFinite(mono)||!Number.isFinite(wall)||mono<m.lastMono||wall<m.lastWall){m.failure='CLEANUP_CLOCK_UNAVAILABLE';fail(m.failure);}m.lastMono=mono;m.lastWall=wall;if(mono>=m.deadlineMono||wall>=m.deadlineWall){m.failure='CLEANUP_WINDOW_EXPIRED';fail(m.failure);}return freeze({deadline:m.deadlineWall,state:m.state,reason:m.reason});}
 private async originalSource(client:Client,r:FactoryRecord,check:()=>void){const id=r.identity,k=[id.context.workspaceId,id.context.environmentId,id.context.runId];if((await client.query(preparedSourcePresence(k))).rows.length!==1)fail('ORIGINAL_CLEANUP_SOURCE_MISSING');check();const tx=new PgHistoricalSource(client,id.context,check),rows=await tx.loadAdmission();check();const seal=admissionSealRows(rows,id.context);if((rows.sourceFaultCode===null)!==(rows.sourceFaultFence===null)||rows.sourceFaultCode!==null&&rows.sourceFaultFence!==id.executionFence)fail('ORIGINAL_CLEANUP_SOURCE_FAULT_CHANGED');if(hash(seal)!==id.sourceFingerprint||rows.fence!==id.executionFence||!rows.execution||rows.execution.fence!==id.executionFence||rows.execution.sourceFingerprint!==id.sourceFingerprint||rows.execution.startedAt!==id.startedAt||rows.runtime?.executionFence!==id.executionFence)fail('ORIGINAL_CLEANUP_SOURCE_CHANGED');const ticket=freeze({context:id.context,executionFence:id.executionFence,sourceFingerprint:id.sourceFingerprint});if(!await new PgHistoricalAuthority(client,ticket,tx,check).session(id.context))fail('ORIGINAL_CLEANUP_SESSION_MISSING');check();}
 private async run(cap:OriginalFactoryLifetime,args:string[]):Promise<CleanupOwnershipHandle>{const initial=this.intent(cap),i=initial.i,r=initial.r;let committing=false,oldLeaseExact:string|null=null,oldLeaseMs=0,oldAnchorMono=0,oldRemaining=0,dates:{started:string;deadline:string;state:string|null;reason:string|null;recorded:string|null}|null=null,finalNow=0,finalQueryStarted=0;
  const check=()=>{const c=this.intent(cap);if(oldLeaseExact&&(c.wall>=oldLeaseMs||c.mono-oldAnchorMono>=oldRemaining))fail('CLEANUP_ORIGINAL_LEASE_EXPIRED');};
  try{await this.database(async client=>{check();await client.query('BEGIN');try{
   for(const sql of ["SET LOCAL lock_timeout='750ms'","SET LOCAL statement_timeout='1500ms'","SET LOCAL transaction_timeout='3000ms'",'SET LOCAL join_collapse_limit=1']){await client.query(sql);check();}
   await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[args[0]]);check();const headerRows=(await client.query(CLEANUP_HEADER_SQL,args.slice(0,3))).rows as CleanupHeader[];check();if(headerRows.length!==1)fail('ORIGINAL_CLEANUP_HANDOFF_UNAVAILABLE');const h=headerRows[0],policy=cleanupHeaderPolicy(h,r.identity);oldLeaseExact=policy.oldLeaseExact;oldLeaseMs=policy.oldLeaseMs;oldAnchorMono=i.clock.monotonicNowMs();oldRemaining=oldLeaseMs-Math.max(Number(h.now_ms),i.clock.wallNowMs());check();await this.originalSource(client,r,check);
   const normal=i.request.cause==='Passed',changed=(await client.query(normal?NORMAL_CLEANUP_HANDOFF_SQL:CLEANUP_HANDOFF_SQL,normal?[...args,r.identity.startedAtExact,oldLeaseExact]:[...args,r.identity.startedAtExact,oldLeaseExact,i.request.cause,i.request.reason])).rows;check();if(changed.length!==1)fail('CLEANUP_HANDOFF_NOT_CURRENT');const d=changed[0];if(!exact(d.started)||!exact(d.deadline)||d.deadline!==plus30(d.started)||(d.state===null?d.recorded!==null:!exact(d.recorded)))fail('CLEANUP_HANDOFF_DATES_INVALID');dates={started:d.started,deadline:d.deadline,state:d.state,reason:d.reason,recorded:d.recorded};const expectedState=h.termination_state??(h.cancel?'Cancelled':normal?null:i.request.cause),expectedReason=h.termination_state!==null?h.termination_reason:h.cancel?'RUN_CANCELLED':i.request.reason;if(d.state!==expectedState||d.reason!==expectedReason||h.termination_recorded_exact!==null&&d.recorded!==h.termination_recorded_exact)fail('ORIGINAL_CLEANUP_CAUSE_CHANGED');
   await this.originalSource(client,r,check);const last=(await client.query(CLEANUP_HEADER_SQL,args.slice(0,3))).rows as CleanupHeader[];check();if(last.length!==1)fail('ORIGINAL_CLEANUP_HANDOFF_UNAVAILABLE');cleanupHeaderPolicy(last[0],r.identity,dates);if(last[0].termination_state!==d.state||last[0].termination_reason!==d.reason||last[0].termination_recorded_exact!==d.recorded||last[0].cancel!==h.cancel)fail('ORIGINAL_CLEANUP_CAUSE_CHANGED');
   finalQueryStarted=i.clock.monotonicNowMs();const clock=(await client.query(`SELECT $4::timestamptz>clock_timestamp() AS old_live,extract(epoch FROM clock_timestamp())*1000 AS now_ms FROM evlab.runs WHERE(workspace_id,environment_id,id,fence)=($1,$2,$3,$5) AND state='Running' AND execution_phase='Cleanup' AND cleanup_started_at=$6::timestamptz AND cleanup_deadline=$7::timestamptz AND lease_until>=cleanup_deadline`,[...args.slice(0,3),oldLeaseExact,args[3],dates.started,dates.deadline])).rows;check();if(clock.length!==1||clock[0].old_live!==true||!Number.isFinite(Number(clock[0].now_ms)))fail('CLEANUP_ORIGINAL_LEASE_EXPIRED');finalNow=Number(clock[0].now_ms);const at=i.clock.monotonicNowMs();oldRemaining=Math.min(oldRemaining-(at-oldAnchorMono),oldLeaseMs-finalNow-(at-finalQueryStarted));oldAnchorMono=at;check();committing=true;await client.query('COMMIT');
  }catch(error){if(!committing)await client.query('ROLLBACK').catch(()=>{});throw error;}});
   // An acknowledged late result cannot mint a capability or improve the close outcome.
   check();if(!dates)fail('CLEANUP_HANDOFF_UNAVAILABLE');const d=dates as {started:string;deadline:string;state:string|null;reason:string|null},mono=i.clock.monotonicNowMs(),wall=i.clock.wallNowMs(),deadlineWall=Date.parse(d.deadline),deadlineMono=Math.min(mono+deadlineWall-wall,finalQueryStarted+deadlineWall-finalNow),remaining=deadlineMono-mono;if(remaining<=0)fail('CLEANUP_WINDOW_EXPIRED');const handle=Object.freeze({});this.handles.set(handle,{failure:null,lastMono:mono,lastWall:wall,cap,clock:i.clock,createdMono:mono,createdWall:wall,deadlineMono,deadlineWall,startedExact:d.started,deadlineExact:d.deadline,state:d.state,reason:d.reason});i.state='Acknowledged';i.handle=handle;return handle;
  }catch(error){i.state=committing?'Uncertain':'Expired';if(committing){this.store.markStopUncertain(r.handle);fail('CLEANUP_HANDOFF_COMMIT_UNCONFIRMED',true);}if(error instanceof SourceFault)throw error;fail('CLEANUP_HANDOFF_STORAGE_UNAVAILABLE');}
 }
}
