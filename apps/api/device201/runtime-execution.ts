/** Ignored retained execution composition. Required private evidence, no default database/actor/wire permission. */
import {AsyncDeviceRuntime,type OwnedOfflineMeterScope} from './runtime';
import {RetainedRuntimeClaim} from './runtime-claim';
import {Device201Validation} from './profile';
import type {OwnedRuntimeBinding} from './owned-runtime';
import type {OwnedRuntimeTransition} from './runtime-transition-owned';
import type {OwnedOpeningIntent} from './runtime-opening-owned';
import type {OwnedConnectionObservation} from './runtime-connection-owned';
import type {ExecutionPort,RuntimeTicket,RuntimeSubject} from './runtime-ports';
import type {SourceRef} from './types';
import type {Ocpp201Clock} from '../../../packages/contracts/ocpp201_runtime';
import type {DatabaseFactory} from './source/postgres';
import type {CatalogPort,Ticket} from './authority/ports';
import type {ExecutionScope} from './authority/execution';

export type RuntimeOpeningEvidence=Readonly<{predecessor:SourceRef|null;checkFresh:()=>void}>;
export type RuntimeTransitionEvidence=Readonly<{sources:readonly SourceRef[];checkFresh:()=>void}>;
export type RuntimeOfflineEvidence=Readonly<{sources:readonly SourceRef[];checkFresh:()=>void}>;
export type RuntimeReadyEvidence=Readonly<{acceptedBoot:SourceRef;statusRequest:SourceRef;statusResponse:SourceRef;checkFresh:()=>void}>;
/** No nested transaction, current-authority substitution, caller boolean or optional fallback. */
export interface RuntimeExecutionEvidence{
 /** Historical source integrity only; current Session/acting Meter remain Execution-owned. */
 assertOfflineMeter(scope:ExecutionScope,ticket:RuntimeTicket,offline:OwnedOfflineMeterScope):Promise<RuntimeOfflineEvidence>;
 assertOpenPredecessor(scope:ExecutionScope,ticket:RuntimeTicket,opening:OwnedOpeningIntent):Promise<RuntimeOpeningEvidence>;
 /** Source integrity only: original binding/seed/alias/frame payloads and actual original pointers.
  * No DBcursor==actorcursor requirement across CAS; Execution owner guards the exact intent. */
 assertReady(scope:ExecutionScope,ticket:RuntimeTicket,connection:OwnedConnectionObservation):Promise<RuntimeReadyEvidence>;
 /** Same-scope source integrity for an ACTUAL closed/open transition intent; no fabricated OpeningScope. */
 assertTransition(scope:ExecutionScope,ticket:RuntimeTicket,intent:OwnedRuntimeTransition):Promise<RuntimeTransitionEvidence>;
}
export type PgRuntimeExecutionOptions=Readonly<{
 database:DatabaseFactory;input:Ticket;validation:Device201Validation;clock:Ocpp201Clock;
 owned:OwnedRuntimeBinding;evidence:RuntimeExecutionEvidence;catalog?:CatalogPort;
 /** Factory-owned mode, checked against the actual original Session at bootstrap. */
 sessionOperation?:'deviceRuns201.create'|'deviceTests201.create';
}>;

import {PgExecutionTransactions,type ExecutionEpochGuard} from './authority/execution';
import {PgDeviceRepository} from './source/postgres';
import {compiledCatalog} from './authority/authority';
import {SourceFault,type RuntimePhase,type StoredRow} from './source/types';
import {canonical,closed,hash,iso,sealRows,source,requireSourceRef,nextRuntime} from './source/policy';
import {contextCopy,sameContext,freeze,commandAuthorityBinding} from './types';
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
const keys=(t:RuntimeTicket)=>[t.context.workspaceId,t.context.environmentId,t.context.runId];
const phaseForActor=(phase:string):RuntimePhase=>['Ready','Resetting','Disconnecting'].includes(phase)?'Ready':'Connecting';
type Slot=Readonly<{reference:SourceRef;reservedAt:string;connectedAt:string|null}>;
type Invocation=Readonly<{connection:OwnedConnectionObservation;opening:OwnedOpeningIntent|null;offline:OwnedOfflineMeterScope|null;wire:number|null}>;
/** The only actor binding happens AFTER actual one-use retained claim, before start receives the ticket. */
export class PgRuntimeExecution implements ExecutionPort{
 readonly classification='RetainedPort' as const;
 private actor:AsyncDeviceRuntime|null=null;private ticket:RuntimeTicket|null=null;private attempted=false;private blocked=false;
 private transitionBusy=false;private firstSlot:SourceRef|null=null;private execution:PgExecutionTransactions;private repository:PgDeviceRepository;private claim:RetainedRuntimeClaim;
 constructor(private readonly options:PgRuntimeExecutionOptions){
  if(typeof options?.database!=='function'||!(options.validation instanceof Device201Validation)||options.owned?.classification!=='OwnedRuntime'||typeof options.owned.bind!=='function'||typeof options.owned.connection!=='function'||typeof options.owned.opening!=='function'||typeof options.evidence?.assertOpenPredecessor!=='function'||typeof options.evidence.assertReady!=='function'||typeof options.evidence.assertTransition!=='function'||typeof options.evidence.assertOfflineMeter!=='function'||typeof options.owned.transition!=='function'||typeof options.clock?.monotonicNowMs!=='function')fail('MANDATORY_RUNTIME_EXECUTION_PORT');
  this.execution=new PgExecutionTransactions(options.database,options.catalog??compiledCatalog);this.repository=new PgDeviceRepository(options.database);
  this.claim=new RetainedRuntimeClaim(options.database,options.input,options.validation,options.clock,options.catalog??compiledCatalog,options.sessionOperation??'deviceRuns201.create');
 }
 bindRuntime(actor:AsyncDeviceRuntime){
  if(this.actor||this.attempted||!(actor instanceof AsyncDeviceRuntime))fail('ORIGINAL_ACTOR_BIND_ONCE');
  try{this.options.owned.original();fail('RUNTIME_ALREADY_BOUND');}catch(error){if((error as any)?.code!=='RUNTIME_NOT_BOUND')throw error;}
  this.actor=actor;
 }
 async claimFirstExecution():Promise<RuntimeTicket>{
  if(this.attempted)fail('EXECUTION_ALREADY_SEALED');if(!this.actor)fail('ORIGINAL_ACTOR_REQUIRED');this.attempted=true;
  const ticket=await this.claim.claimFirstExecution();this.options.owned.bind(this.actor,ticket);this.ticket=ticket;return ticket;
 }
 private original(ticket:RuntimeTicket){if(this.blocked||!this.ticket||ticket!==this.ticket||ticket.classification!=='RetainedPort')fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');noReturn(this.options.owned.assertOriginal(ticket));return ticket;}
 private clock(ticket:RuntimeTicket){const now=this.options.clock.monotonicNowMs();if(!Number.isFinite(now)||now<0||now>=ticket.runDeadlineMonotonicMs)fail('RUNTIME_DEADLINE_EXPIRED');}
 private invocation(ticket:RuntimeTicket,subject:RuntimeSubject):Invocation{
  this.original(ticket);closed(subject,['stage','wireEpoch','origin']);if(!['BeforeConnect','BeforeAllocation','BeforeCall','BeforeEffect','BeforeOfflineEffect','AfterAwait','BeforeReboot','BeforeNextEpoch'].includes(subject.stage)||!Number.isSafeInteger(subject.wireEpoch)||subject.wireEpoch<0||subject.wireEpoch>999999)fail('RUNTIME_SUBJECT_INVALID');if(subject.origin!==null)commandAuthorityBinding(subject.origin);
  const connection=this.options.owned.connection(ticket);this.checkConnection(ticket,connection);let opening:OwnedOpeningIntent|null=null,offline:OwnedOfflineMeterScope|null=null;
  if(subject.stage==='BeforeOfflineEffect'){
   if(subject.origin!==null||subject.wireEpoch!==connection.status.wireEpoch||connection.status.state!=='Disconnected'||!this.actor)fail('ORIGINAL_OFFLINE_METER_REQUIRED');offline=this.actor.ownedOfflineMeter(ticket);noReturn(offline.assertLive());if(offline.classification!=='OwnedOfflineMeterScope'||offline.wireEpoch!==subject.wireEpoch||offline.runtimeRevision!==connection.runtimeRevision||offline.executionFence!==ticket.executionFence||offline.sourceFingerprint!==ticket.sourceFingerprint||!sameContext(offline.context,ticket.context)||offline.original.step.kind!=='Meter'||offline.energyWh!==offline.original.step.energyWh||offline.connection.pair!==null||offline.deadlineMonotonicMs>ticket.runDeadlineMonotonicMs||this.options.clock.monotonicNowMs()>=offline.deadlineMonotonicMs)fail('ORIGINAL_OFFLINE_METER_REQUIRED');
  }else if(subject.stage==='BeforeConnect'){
   opening=this.options.owned.opening(ticket);noReturn(opening.assertLive());
   if(opening.classification!=='OwnedOpeningScope'||!sameContext(opening.context,ticket.context)||opening.executionFence!==ticket.executionFence||opening.sourceFingerprint!==ticket.sourceFingerprint||opening.previousWireEpoch!==subject.wireEpoch||opening.nextWireEpoch!==subject.wireEpoch+1||opening.runtimeRevision!==connection.runtimeRevision||connection.pair!==null||opening.connection.status.wireEpoch!==connection.status.wireEpoch)fail('ORIGINAL_OPENING_SCOPE_REQUIRED');
   if(opening.purpose.kind==='Initial'&&(opening.previousWireEpoch!==0||opening.runtimeRevision!==1||connection.status.state!=='Connecting'||connection.disposal!==null||!connection.identityBindingSource||subject.origin!==null))fail('ORIGINAL_INITIAL_OPEN_REQUIRED');
   if(opening.purpose.kind==='Reset'){const origin=opening.purpose.effect.origin;if(!subject.origin||subject.origin.coreId!==origin.controlId||subject.origin.epoch!==origin.originEpoch)fail('ORIGINAL_RESET_ORIGIN_REQUIRED');}
  }else{
   if(subject.wireEpoch!==connection.status.wireEpoch)fail('CURRENT_WIRE_EPOCH_REQUIRED');
   if(connection.status.state==='Disconnected'&&subject.stage==='AfterAwait'&&subject.origin===null){const d=connection.disposal;if(!d||d.witness.reason!=='Disconnect'||d.witness.wireEpoch===0||d.stationOpen||d.csmsOpen||!d.closeSettled||d.closeFailed!==false||!d.capturesDrained)fail('CLOSED_RUNTIME_METADATA_UNAVAILABLE');}
   else this.openPair(connection,subject.wireEpoch);
  }
  return {connection,opening,offline,wire:offline?subject.wireEpoch:opening?.purpose.kind==='Initial'||connection.status.state==='Disconnected'?null:subject.wireEpoch};
 }
 private checkConnection(ticket:RuntimeTicket,connection:OwnedConnectionObservation){
  noReturn(connection.assertLive());this.clock(ticket);
  if(connection.classification!=='OwnedConnectionObservation'||!sameContext(connection.context,ticket.context)||connection.executionFence!==ticket.executionFence||connection.sourceFingerprint!==ticket.sourceFingerprint||!Number.isSafeInteger(connection.runtimeRevision)||connection.runtimeRevision<1||!['Connecting','Ready','Resetting','Disconnecting','Disconnected'].includes(connection.status.state))fail('ORIGINAL_RUNTIME_OBSERVATION_REQUIRED');
 }
 private openPair(connection:OwnedConnectionObservation,wire:number){const p=connection.pair;if(!p||wire<1||p.wireEpoch!==wire||connection.status.wireEpoch!==wire||!p.pairIdentity||p.station.role!=='Station'||p.csms.role!=='CSMS'||!p.station.isOpen||!p.csms.isOpen||p.station.epoch!==wire||p.csms.epoch!==wire||p.station.protocol!=='ocpp2.0.1'||p.csms.protocol!=='ocpp2.0.1'||!sameContext(p.station.context,connection.context)||!sameContext(p.csms.context,connection.context))fail('ACTUAL_OWNED_PAIR_REQUIRED');}
 private async cursor(scope:ExecutionScope,ticket:RuntimeTicket,invocation:Invocation){const rows=await scope.source.loadAdmission();if(hash(sealRows(rows,ticket.context,ticket.executionFence))!==ticket.sourceFingerprint||rows.runtime?.revision!==invocation.connection.runtimeRevision||rows.runtime.phase!==phaseForActor(invocation.connection.status.state))fail('ORIGINAL_RUNTIME_CURSOR_MISMATCH');this.checkConnection(ticket,invocation.connection);}
 private epochs(ticket:RuntimeTicket,invocation:Invocation):ExecutionEpochGuard{
  const fresh=(t:Ticket,wire:number|null)=>{if(!sameContext(t.context,ticket.context)||t.executionFence!==ticket.executionFence||t.sourceFingerprint!==ticket.sourceFingerprint||wire!==invocation.wire)fail('RUNTIME_EXECUTION_CONTEXT_MISMATCH');this.original(ticket);this.checkConnection(ticket,invocation.connection);if(invocation.offline)noReturn(invocation.offline.assertLive());else if(invocation.opening)noReturn(invocation.opening.assertLive());else if(wire!==null)this.openPair(invocation.connection,wire);};
  return {classification:'OwnedRuntime',assertCurrent:async(_client,t,wire)=>{fresh(t,wire);},checkFresh:(t,wire)=>fresh(t,wire)};
 }
 private async slot(scope:ExecutionScope,ticket:RuntimeTicket,mayReserve:boolean,mayConnect:boolean):Promise<Slot>{
  // Same global policy as capacity.reserveOnline, without its transaction wrapper.
  // PgExecutionTransactions already holds the global workspace row FOR UPDATE.
  const load=async()=>{const row=(await scope.client.query(`SELECT s.fence,s.state,s.quality,s.station_id,
   to_char(s.online_reserved_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS reserved,
   to_char(s.online_connected_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS connected,s.online_released_at
   FROM evlab.run_reservations s JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(s.workspace_id,s.environment_id,s.run_id)
   WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) AND r.fence=$4 AND s.fence=$4 AND r.state='Running' AND r.lease_until>clock_timestamp() FOR ${mayReserve||mayConnect?'UPDATE':'SHARE'} OF s`,[...keys(ticket),ticket.executionFence])).rows[0];
   if(!row||row.fence!==ticket.executionFence||row.station_id!==ticket.context.stationId||row.state!=='Executing'||row.quality!=='Observed'||row.online_released_at!==null)fail('ORIGINAL_ONLINE_SLOT_UNAVAILABLE');return row;};
  let row=await load();if(row.reserved===null){
   if(!mayReserve||this.firstSlot)fail('ORIGINAL_ONLINE_SLOT_MISSING');const occupied=Number((await scope.client.query(`SELECT count(*)::int AS n FROM evlab.run_reservations WHERE workspace_id=$1 AND online_reserved_at IS NOT NULL AND online_released_at IS NULL`,[ticket.context.workspaceId])).rows[0]?.n);
   if(!Number.isSafeInteger(occupied)||occupied<0)fail('ONLINE_CAPACITY_UNAVAILABLE');if(occupied>=10)fail('LIMIT_EXCEEDED');
   const changed=await scope.client.query('UPDATE evlab.run_reservations SET online_reserved_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND fence=$4 AND online_reserved_at IS NULL AND online_released_at IS NULL',[...keys(ticket),ticket.executionFence]);if(changed.rowCount!==1)fail('ONLINE_RESERVATION_UNCONFIRMED');
   await scope.client.query(`INSERT INTO evlab.capacity_peaks(workspace_id,online) VALUES($1,$2) ON CONFLICT(workspace_id) DO UPDATE SET online=greatest(evlab.capacity_peaks.online,EXCLUDED.online)`,[ticket.context.workspaceId,occupied+1]);row=await load();
  }
  if(!iso(row.reserved)||row.connected!==null&&!iso(row.connected))fail('ORIGINAL_ONLINE_SLOT_INVALID');
  const reference=freeze({kind:'OnlineReservation',id:'online',fingerprint:hash({fence:ticket.executionFence,reservedAt:row.reserved,quality:row.quality}),classification:'RetainedPort' as const});if(this.firstSlot&&canonical(reference)!==canonical(this.firstSlot))fail('ORIGINAL_ONLINE_SLOT_CHANGED');
  if(mayConnect&&row.connected===null){const changed=await scope.client.query('UPDATE evlab.run_reservations SET online_connected_at=coalesce(online_connected_at,clock_timestamp()) WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND fence=$4 AND state=\'Executing\' AND online_reserved_at IS NOT NULL AND online_released_at IS NULL',[...keys(ticket),ticket.executionFence]);if(changed.rowCount!==1)fail('ONLINE_CONNECTION_UNCONFIRMED');row=await load();if(!iso(row.connected))fail('ONLINE_CONNECTION_UNCONFIRMED');}
  return {reference,reservedAt:row.reserved,connectedAt:row.connected};
 }
 /** Private server composition adapter; no public DTO/SQL endpoint or standalone permission receipt. */
 async withCurrentScope<T>(ticket:RuntimeTicket,subject:RuntimeSubject,body:(scope:ExecutionScope)=>Promise<T>):Promise<T>{
  if(typeof body!=='function')fail('MANDATORY_RUNTIME_SCOPE_BODY');const selected=freeze(JSON.parse(canonical(subject))) as RuntimeSubject,invocation=this.invocation(ticket,selected),first=invocation.opening?.purpose.kind==='Initial';if(!first&&!this.firstSlot)fail('ORIGINAL_FIRST_SOCKET_RESERVATION_REQUIRED');let slot:Slot|null=null,evidence:RuntimeOpeningEvidence|null=null,offlineEvidence:RuntimeOfflineEvidence|null=null;
  try{const result=await this.execution.active(ticket,this.epochs(ticket,invocation),selected.origin?{kind:'Command',binding:selected.origin,wireEpoch:invocation.wire!}:{kind:'Session',wireEpoch:invocation.wire},async scope=>{
   await this.cursor(scope,ticket,invocation);
   if(invocation.offline){await scope.require({kind:'ManualStep',reference:invocation.offline.original.original,wireEpoch:invocation.offline.wireEpoch},'Effect');noReturn(invocation.offline.assertLive());const prior=await scope.source.get('TransactionCore',invocation.offline.previousCore.id);if(!prior||canonical(source(prior,'RetainedPort'))!==canonical(invocation.offline.previousCore))fail('ORIGINAL_OFFLINE_CORE_SOURCE_MISSING');noReturn(invocation.offline.assertLive());offlineEvidence=await this.options.evidence.assertOfflineMeter(scope,ticket,invocation.offline);if(!offlineEvidence||typeof offlineEvidence.checkFresh!=='function'||!Array.isArray(offlineEvidence.sources)||!offlineEvidence.sources.length)fail('OFFLINE_EVIDENCE_REQUIRED');for(const r of offlineEvidence.sources)requireSourceRef(r,'RetainedPort');noReturn(offlineEvidence.checkFresh());}
   if(invocation.opening){
    if(invocation.opening.purpose.kind==='Reconnect')await scope.require({kind:'ManualStep',reference:invocation.opening.purpose.step.original,wireEpoch:invocation.opening.previousWireEpoch},'BeforeCommit');
    const actualEvidence=await this.options.evidence.assertOpenPredecessor(scope,ticket,invocation.opening);if(!actualEvidence||typeof actualEvidence.checkFresh!=='function'||(first?actualEvidence.predecessor!==null:!actualEvidence.predecessor))fail('OPENING_EVIDENCE_REQUIRED');if(actualEvidence.predecessor)requireSourceRef(actualEvidence.predecessor,'RetainedPort');evidence=Object.freeze({predecessor:actualEvidence.predecessor?freeze({...actualEvidence.predecessor}):null,checkFresh:actualEvidence.checkFresh});noReturn(evidence.checkFresh());
   }
   slot=await this.slot(scope,ticket,!!first,!!invocation.connection.pair);await scope.recheck();await this.cursor(scope,ticket,invocation);const expected=slot;
   scope.beforeCommit({afterFenceWait:async()=>{if(invocation.offline){const finalOffline=await this.options.evidence.assertOfflineMeter(scope,ticket,invocation.offline);if(!finalOffline||typeof finalOffline.checkFresh!=='function'||!offlineEvidence||canonical(finalOffline.sources)!==canonical(offlineEvidence.sources))fail('ORIGINAL_OFFLINE_EVIDENCE_CHANGED');offlineEvidence=finalOffline;noReturn(offlineEvidence.checkFresh());}if(invocation.opening){const finalEvidence=await this.options.evidence.assertOpenPredecessor(scope,ticket,invocation.opening);if(!finalEvidence||typeof finalEvidence.checkFresh!=='function'||!evidence||canonical(finalEvidence.predecessor)!==canonical(evidence.predecessor))fail('ORIGINAL_OPENING_EVIDENCE_CHANGED');evidence=Object.freeze({predecessor:finalEvidence.predecessor?freeze({...finalEvidence.predecessor}):null,checkFresh:finalEvidence.checkFresh});noReturn(evidence.checkFresh());}await this.cursor(scope,ticket,invocation);const latest=await this.slot(scope,ticket,false,false);if(canonical(latest.reference)!==canonical(expected.reference))fail('ORIGINAL_ONLINE_SLOT_CHANGED');slot=latest;},checkFresh:()=>{this.checkConnection(ticket,invocation.connection);if(invocation.offline)noReturn(invocation.offline.assertLive());if(invocation.opening)noReturn(invocation.opening.assertLive());if(evidence)noReturn(evidence.checkFresh());if(offlineEvidence)noReturn(offlineEvidence.checkFresh());if(!slot)fail('ORIGINAL_ONLINE_SLOT_MISSING');}});
   return body(scope);
  });this.checkConnection(ticket,invocation.connection);if(invocation.offline)noReturn(invocation.offline.assertLive());if(invocation.opening)noReturn(invocation.opening.assertLive());if(!slot)fail('ORIGINAL_ONLINE_SLOT_MISSING');this.firstSlot??=(slot as Slot).reference;return result;
  }catch(error){this.blocked=true;throw error;}
 }
 async assertCurrent(ticket:RuntimeTicket,subject:RuntimeSubject){await this.withCurrentScope(ticket,subject,async()=>{});}
 async transition(ticket:RuntimeTicket,expectedRevision:number,change:Readonly<{phase:string;wireEpoch:number;reason:string}>):Promise<Readonly<{revision:number;source:SourceRef}>>{
  this.original(ticket);if(this.transitionBusy)fail('RUNTIME_TRANSITION_BUSY');closed(change,['phase','wireEpoch','reason']);
  if(!['Connecting','Ready','Disconnected'].includes(change.phase))fail('COMMON_CLEANUP_GATE_UNAVAILABLE');if(change.reason!=='OWNED_RUNTIME_TRANSITION'||!Number.isSafeInteger(expectedRevision)||expectedRevision<1)fail('RUNTIME_TRANSITION_INVALID');
  const intent=this.options.owned.transition(ticket);noReturn(intent.assertLive());const connection=intent.connection;this.checkConnection(ticket,connection);
  if(intent.classification!=='OwnedRuntimeTransitionScope'||!sameContext(intent.context,ticket.context)||intent.executionFence!==ticket.executionFence||intent.sourceFingerprint!==ticket.sourceFingerprint||intent.expectedRevision!==expectedRevision||connection.runtimeRevision!==expectedRevision||intent.target!==change.phase||intent.wireEpoch!==change.wireEpoch||intent.wireEpoch!==connection.status.wireEpoch)fail('ORIGINAL_TRANSITION_SCOPE_REQUIRED');
  if(!this.firstSlot)fail('ORIGINAL_FIRST_SOCKET_RESERVATION_REQUIRED');this.transitionBusy=true;
  const originalPhase=phaseForActor(connection.status.state),targetPhase:RuntimePhase=intent.target==='Ready'?'Ready':'Connecting';
  const origin=intent.cause.kind==='Reset'?commandAuthorityBinding({coreId:intent.cause.effect.origin.controlId,epoch:intent.cause.effect.origin.originEpoch}):null;
  let updated=false,targetRevision=expectedRevision,transitionSource:SourceRef|null=null,proof:RuntimeTransitionEvidence|null=null,ready:RuntimeReadyEvidence|null=null,slot:Slot|null=null;
  const own=()=>{this.original(ticket);this.checkConnection(ticket,connection);noReturn(intent.assertLive());if(connection.runtimeRevision!==expectedRevision)fail('ORIGINAL_TRANSITION_ACTOR_CHANGED');};
  const epochs:ExecutionEpochGuard={classification:'OwnedRuntime',assertCurrent:async(_client,t,wire)=>{if(!sameContext(t.context,ticket.context)||t.executionFence!==ticket.executionFence||t.sourceFingerprint!==ticket.sourceFingerprint||wire!==intent.wireEpoch)fail('RUNTIME_EXECUTION_CONTEXT_MISMATCH');own();},checkFresh:(t,wire)=>{if(!sameContext(t.context,ticket.context)||t.executionFence!==ticket.executionFence||t.sourceFingerprint!==ticket.sourceFingerprint||wire!==intent.wireEpoch)fail('RUNTIME_EXECUTION_CONTEXT_MISMATCH');own();}};
  const cursor=async(scope:ExecutionScope)=>{const rows=await scope.source.loadAdmission();if(hash(sealRows(rows,ticket.context,ticket.executionFence))!==ticket.sourceFingerprint||rows.runtime?.revision!==(updated?targetRevision:expectedRevision)||rows.runtime.phase!==(updated?targetPhase:originalPhase))fail('RUNTIME_TRANSITION_CURSOR_MISMATCH');own();return rows;};
  const evidence=async(scope:ExecutionScope)=>{
   const actual=await this.options.evidence.assertTransition(scope,ticket,intent);if(!actual||!Array.isArray(actual.sources)||actual.sources.length<1||actual.sources.length>32||typeof actual.checkFresh!=='function')fail('TRANSITION_EVIDENCE_REQUIRED');for(const ref of actual.sources)requireSourceRef(ref,'RetainedPort');
   if(proof&&canonical(actual.sources)!==canonical(proof.sources))fail('ORIGINAL_TRANSITION_SOURCE_CHANGED');proof=Object.freeze({sources:freeze(actual.sources.map(ref=>({...ref}))),checkFresh:actual.checkFresh});noReturn(proof.checkFresh());
   if(intent.target==='Ready'){
    this.openPair(connection,intent.wireEpoch);if(connection.status.registration!=='Accepted'||connection.status.statusEpoch!==intent.wireEpoch||connection.status.interval<=0||!connection.acceptedBootSource||!connection.statusResponseSource)fail('ORIGINAL_READY_POINTERS_REQUIRED');
    const actualReady=await this.options.evidence.assertReady(scope,ticket,connection);if(!actualReady||typeof actualReady.checkFresh!=='function')fail('READY_SOURCE_EVIDENCE_REQUIRED');for(const ref of [actualReady.acceptedBoot,actualReady.statusRequest,actualReady.statusResponse])requireSourceRef(ref,'RetainedPort');
    if(canonical(actualReady.acceptedBoot)!==canonical(connection.acceptedBootSource)||canonical(actualReady.statusResponse)!==canonical(connection.statusResponseSource)||ready&&canonical([actualReady.acceptedBoot,actualReady.statusRequest,actualReady.statusResponse])!==canonical([ready.acceptedBoot,ready.statusRequest,ready.statusResponse]))fail('ORIGINAL_READY_POINTERS_CHANGED');ready=Object.freeze({acceptedBoot:freeze({...actualReady.acceptedBoot}),statusRequest:freeze({...actualReady.statusRequest}),statusResponse:freeze({...actualReady.statusResponse}),checkFresh:actualReady.checkFresh});noReturn(ready.checkFresh());
   }
  };
  try{return await this.execution.active(ticket,epochs,origin?{kind:'Command',binding:origin,wireEpoch:intent.wireEpoch}:{kind:'Session',wireEpoch:intent.wireEpoch},async scope=>{
   if(intent.cause.kind==='Reconnect'||intent.cause.kind==='Disconnect')await scope.require({kind:'ManualStep',reference:intent.cause.step.original,wireEpoch:intent.wireEpoch},'BeforeCommit');
   const before=await cursor(scope);await evidence(scope);slot=await this.slot(scope,ticket,false,!!connection.pair);const planned=nextRuntime(before,ticket.executionFence,expectedRevision,targetPhase);targetRevision=planned.revision;
   if(planned.revision!==expectedRevision){const changed=await scope.client.query(`UPDATE evlab.device201_runtime_state SET phase=$5,revision=revision+1 WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND execution_fence=$4 AND revision=$6 AND phase=$7`,[...keys(ticket),ticket.executionFence,targetPhase,expectedRevision,originalPhase]);if(changed.rowCount!==1)fail('RUNTIME_REVISION_CONFLICT');}
   updated=true;await cursor(scope);
   const refs=proof!.sources.map(ref=>({...ref}));if(ready)refs.push({...ready.acceptedBoot},{...ready.statusRequest},{...ready.statusResponse});const byId=new Map<string,SourceRef>();for(const ref of refs){const key=ref.kind+':'+ref.id,old=byId.get(key);if(old&&old.fingerprint!==ref.fingerprint)fail('ORIGINAL_TRANSITION_SOURCE_CHANGED');byId.set(key,ref);}const unique=[...byId.values()].sort((a,b)=>{const left=a.kind+':'+a.id,right=b.kind+':'+b.id;return left<right?-1:left>right?1:0;});
   const cause=intent.cause.kind==='Initial'?{kind:'Initial'}:intent.cause.kind==='Reset'?{kind:'Reset',effect:{id:intent.cause.effect.id,fingerprint:intent.cause.effect.fingerprint},origin}: {kind:intent.cause.kind,step:intent.cause.step.original};
   const payload=freeze({format:'local-device201-runtime-transition@1',context:{...ticket.context},executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint,expectedActorRevision:expectedRevision,originalActorPhase:connection.status.state,logicalTarget:intent.target,wireEpoch:intent.wireEpoch,before:{phase:originalPhase,revision:expectedRevision},after:{phase:targetPhase,revision:targetRevision},cause,onlineReservation:slot.reference,sources:unique});
   const id='runtime-'+expectedRevision+'-'+intent.target+'-'+intent.wireEpoch,body=canonical(payload),existing=await scope.source.get('RuntimeTransition',id);
   if(existing){if(existing.fingerprint!==hash(payload)||existing.epoch!==intent.wireEpoch||existing.semantics!=='Intent'||canonical(existing.payload)!==body)fail('RUNTIME_TRANSITION_CONFLICT');transitionSource=source(existing,'RetainedPort');}
   else{const entries=await scope.source.list();if(entries.length>=8192||entries.reduce((n,x)=>n+x.byteLength,0)+Buffer.byteLength(body)>16777216)fail('RUNTIME_TRANSITION_SOURCE_LIMIT');const row:StoredRow={kind:'RuntimeTransition',id,epoch:intent.wireEpoch,fingerprint:hash(payload),semantics:'Intent',payload,byteLength:Buffer.byteLength(body)};await scope.source.insert(row);transitionSource=source(row,'RetainedPort');}
   scope.beforeCommit({afterFenceWait:async()=>{await evidence(scope);await cursor(scope);const finalSlot=await this.slot(scope,ticket,false,false);if(canonical(finalSlot.reference)!==canonical(slot!.reference))fail('ORIGINAL_ONLINE_SLOT_CHANGED');slot=finalSlot;},checkFresh:()=>{own();if(!updated||!transitionSource||!proof)fail('RUNTIME_TRANSITION_UNCONFIRMED');noReturn(proof.checkFresh());if(ready)noReturn(ready.checkFresh());}});
   return freeze({revision:targetRevision,source:transitionSource!});
  });}catch(error){this.blocked=true;throw error;}finally{this.transitionBusy=false;}
 }
 async markBlocked(ticket:RuntimeTicket,code:string){if(!this.ticket||ticket!==this.ticket)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');noReturn(this.options.owned.assertOriginal(ticket));const snapshot=this.options.owned.snapshot(ticket);if(!sameContext(snapshot.context,ticket.context)||snapshot.executionFence!==ticket.executionFence||snapshot.sourceFingerprint!==ticket.sourceFingerprint)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');this.blocked=true;await this.repository.markSourceFailed(ticket.context,ticket.executionFence,/^[A-Z_]{1,64}$/.test(code)?code:'RUNTIME_UNCERTAIN');}
}
