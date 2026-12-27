/** Inactive same-client effect transaction factory. No default actor, database or release. */
import type {Client} from 'pg';
import {freeze,sameContext,commandAuthorityBinding,type CommandAuthorityBinding} from '../types';
import {SourceFault,type StoredRow} from '../source/types';
import {hash,canonical,source,closed} from '../source/policy';
import type {DatabaseFactory} from '../source/postgres';
import type {RuntimeTicket} from '../runtime-ports';
import type {CatalogPort,Stage,Ticket} from '../authority/ports';
import {compiledCatalog} from '../authority/authority';
import {PgExecutionTransactions,type ExecutionEpochGuard} from '../authority/execution';
import type {OwnedCleanupProducer,OwnedCleanupSnapshot} from './cleanup-ports';
import type {EffectTransactions,EffectSubject,EffectTransaction} from './postgres';
import {drainSeal} from './drain-policy';
const keys=(t:Ticket)=>[t.context.workspaceId,t.context.environmentId,t.context.runId];
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(v:unknown){if(v!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
/** Caller cannot promote a future numeric epoch. The one allowed successor uses
 * original ResetStarted + Complete retained drain + the same actual closed pair. */
class EffectEpoch implements ExecutionEpochGuard {
 readonly classification='OwnedRuntime' as const;
 private successorDeadline:number|null=null;
 constructor(private original:RuntimeTicket,private origin:CommandAuthorityBinding,private subject:EffectSubject,private owner:OwnedCleanupProducer){}
 private snapshot(ticket:Ticket):OwnedCleanupSnapshot{
  if(!sameContext(ticket.context,this.original.context)||ticket.executionFence!==this.original.executionFence||ticket.sourceFingerprint!==this.original.sourceFingerprint)fail('ORIGINAL_EFFECT_TICKET_MISMATCH');
  const s=this.owner.snapshot(this.original);
  if(!sameContext(s.context,ticket.context)||s.executionFence!==ticket.executionFence||s.sourceFingerprint!==ticket.sourceFingerprint)fail('ORIGINAL_EFFECT_TICKET_MISMATCH');return s;
 }
 checkFresh(ticket:Ticket,wireEpoch:number|null,_stage:Stage){
  const s=this.snapshot(ticket),status=s.status,active=s.activeEffect;
  if(wireEpoch!==this.subject.wireEpoch||!s.station||!Number.isSafeInteger(status.statusEpoch)||!Number.isFinite(status.interval)||status.interval<=0||status.registration!=='Accepted'||!['Ready','Resetting','Connecting'].includes(status.state))fail('OWNED_EFFECT_EPOCH_UNAVAILABLE');
  if(this.subject.stage==='BeforeOpen'){
   if(this.subject.kind!=='Reset'||!this.subject.effect||status.state!=='Resetting'||wireEpoch!==status.wireEpoch+1||!active||hash(active)!==hash(this.subject.effect)||s.transport?.wireEpoch!==status.wireEpoch||s.transport.stationOpen||s.transport.csmsOpen||s.transport.closeSettled!==true||s.transport.closeFailed!==false||s.transport.capturesDrained!==true||this.successorDeadline===null||Date.now()>=this.successorDeadline)fail('ORIGINAL_RESET_SUCCESSOR_UNAVAILABLE');return;
  }
  if(status.wireEpoch!==wireEpoch||s.transport?.wireEpoch!==wireEpoch||!s.transport.stationOpen||!s.transport.csmsOpen)fail('OWNED_EFFECT_EPOCH_UNAVAILABLE');
  if(status.state!=='Ready'&&(!active||active.kind!=='Reset'||active.origin.controlId!==this.origin.coreId||active.origin.originEpoch!==this.origin.epoch))fail('ORIGINAL_RESET_SUCCESSOR_UNAVAILABLE');
  if(this.subject.stage!=='BeforeStatus'&&status.statusEpoch!==wireEpoch)fail('CURRENT_STATUS_OBSERVATION_REQUIRED');
 }
 async assertCurrent(client:Client,ticket:Ticket,wireEpoch:number,_stage:Stage){
  if(this.subject.stage==='BeforeOpen')await this.successor(client,ticket);
  this.checkFresh(ticket,wireEpoch,_stage);
 }
 private async successor(client:Client,ticket:Ticket){
  this.successorDeadline=null;const effect=this.subject.effect,s=this.snapshot(ticket),before=s.status.wireEpoch;
  if(!effect||effect.kind!=='Reset'||effect.origin.controlId!==this.origin.coreId||effect.origin.originEpoch!==this.origin.epoch||this.subject.wireEpoch!==before+1)fail('ORIGINAL_RESET_SUCCESSOR_UNAVAILABLE');
  const rows=(await client.query(`SELECT m.kind,m.id,m.epoch,m.fingerprint,m.semantics,m.byte_length AS bytes,p.payload
   FROM evlab.device201_entry_metadata m JOIN evlab.device201_entry_payloads p USING(workspace_id,environment_id,run_id,kind,id)
   WHERE(m.workspace_id,m.environment_id,m.run_id,m.kind,m.id)=($1,$2,$3,'ResetStarted',$4) FOR SHARE OF m,p`,[...keys(ticket),this.origin.coreId+':reset-start'])).rows;
  if(rows.length!==1)fail('ORIGINAL_RESET_STARTED_REQUIRED');const r=rows[0],entry:StoredRow={kind:r.kind,id:r.id,epoch:r.epoch,fingerprint:r.fingerprint,semantics:r.semantics,byteLength:Number(r.bytes),payload:r.payload};source(entry,'RetainedPort');closed(entry.payload,['beforeEpoch','nextEpoch']);
  if(entry.semantics!=='Intent'||entry.epoch!==before||(entry.payload as any).beforeEpoch!==before||(entry.payload as any).nextEpoch!==this.subject.wireEpoch)fail('ORIGINAL_RESET_STARTED_REQUIRED');
  const drains=(await client.query(`SELECT d.id,d.fingerprint,d.execution_fence,d.source_fingerprint,p.payload,f.fingerprint AS finish_fingerprint,f.socket_closed,f.captures_drained,f.reason
   FROM evlab.device201_drain_metadata d JOIN evlab.device201_drain_payloads p USING(workspace_id,environment_id,run_id,id)
   JOIN evlab.device201_drain_finishes f ON(f.workspace_id,f.environment_id,f.run_id,f.drain_id)=(d.workspace_id,d.environment_id,d.run_id,d.id)
   WHERE(d.workspace_id,d.environment_id,d.run_id)=($1,$2,$3) AND d.wire_epoch=$4 AND d.reason='Reboot' FOR SHARE OF d,p,f`,[...keys(ticket),before])).rows;
  if(drains.length!==1)fail('ORIGINAL_RESET_DRAIN_REQUIRED');const d=drains[0],cap=drainSeal(d.payload),ref={id:d.id,fingerprint:d.fingerprint};
  if(d.execution_fence!==ticket.executionFence||d.source_fingerprint!==ticket.sourceFingerprint||!sameContext(cap.context,ticket.context)||cap.executionFence!==ticket.executionFence||cap.sourceFingerprint!==ticket.sourceFingerprint||hash(cap)!==d.fingerprint||cap.wireEpoch!==before||cap.origin.kind!=='Reboot'||hash(cap.origin.effect)!==hash({id:effect.id,fingerprint:effect.fingerprint})||cap.origin.controlId!==this.origin.coreId||cap.origin.originEpoch!==this.origin.epoch||d.socket_closed!==true||d.captures_drained!==true||d.reason!==null||d.finish_fingerprint!==hash({format:'local-device201-drain-finish@1',drain:ref,socketClosed:true,capturesDrained:true,reason:null}))fail('ORIGINAL_RESET_DRAIN_REQUIRED');
  const reservation=(await client.query(`SELECT fence,quality,to_char(online_reserved_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS reserved_at,online_released_at
   FROM evlab.run_reservations WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) FOR SHARE`,keys(ticket))).rows[0];
  if(!reservation||reservation.fence!==ticket.executionFence||reservation.quality!=='Observed'||reservation.online_released_at!==null||hash({fence:reservation.fence,reservedAt:reservation.reserved_at,quality:reservation.quality})!==cap.onlineReservation.fingerprint)fail('ORIGINAL_ONLINE_RESERVATION_REQUIRED');
  this.successorDeadline=Date.parse(cap.deadline);
 }
}
export class PgEffectTransactions implements EffectTransactions {
 readonly classification='RetainedPort' as const;private execution:PgExecutionTransactions;
 constructor(database:DatabaseFactory,private owner:OwnedCleanupProducer,catalog:CatalogPort=compiledCatalog){if(owner?.classification!=='OwnedRuntime'||typeof owner.snapshot!=='function')fail('MANDATORY_OWNED_EFFECT_PRODUCER');this.execution=new PgExecutionTransactions(database,catalog);}
 private current(t:RuntimeTicket){if(t.classification!=='RetainedPort')fail('RETAINED_EFFECT_TICKET_REQUIRED');return this.owner.snapshot(t).status.wireEpoch;}
 async resolveOrigin(t:RuntimeTicket,controlId:string):Promise<CommandAuthorityBinding>{
  if(!/^control-([1-9]|[12][0-9]|3[0-2])$/.test(controlId))fail('ORIGINAL_EFFECT_ORIGIN_LOOKUP_REQUIRED');const wireEpoch=this.current(t),subject:EffectSubject={stage:'Resolve',wireEpoch,kind:null,effect:null};let resolved:CommandAuthorityBinding|null=null;
  // resolveOrigin is check-only, so the trusted owner can be bound to the
  // independently stored alias inside this same transaction before it returns.
  const epochs:ExecutionEpochGuard={classification:'OwnedRuntime',assertCurrent:async(client,ticket,wire,stage)=>{if(!resolved)fail('ORIGINAL_EFFECT_ORIGIN_LOOKUP_REQUIRED');await new EffectEpoch(t,resolved,subject,this.owner).assertCurrent(client,ticket,wire,stage);},checkFresh:(ticket,wire,stage)=>{if(!resolved)fail('ORIGINAL_EFFECT_ORIGIN_LOOKUP_REQUIRED');new EffectEpoch(t,resolved,subject,this.owner).checkFresh(ticket,wire,stage);}};
  // Session/null-wire initialization cannot imply a wire grant. The actual
  // alias is loaded before a separate command origin is registered and checked.
  const initialEpochs:ExecutionEpochGuard={classification:'OwnedRuntime',assertCurrent:epochs.assertCurrent,checkFresh:(ticket,wire,stage)=>{if(wire===null){this.owner.snapshot(t);return;}epochs.checkFresh(ticket,wire,stage);}};
  return this.execution.active(t,initialEpochs,{kind:'Session',wireEpoch:null},async scope=>{
   const command=await scope.source.command(controlId);if(!command||command.sourceFingerprint!==t.sourceFingerprint)fail('ORIGINAL_EFFECT_COMMAND_MISSING');resolved=commandAuthorityBinding({coreId:controlId,epoch:command.epoch});await scope.require({kind:'Command',binding:resolved,wireEpoch},'Effect');return resolved;
  });
 }
 async active<T>(t:RuntimeTicket,original:CommandAuthorityBinding,subject:EffectSubject,body:(tx:EffectTransaction)=>Promise<T>):Promise<T>{
  original=commandAuthorityBinding(original);subject=freeze(JSON.parse(canonical(subject))) as EffectSubject;this.current(t);const epochs=new EffectEpoch(t,original,subject,this.owner);
  return this.execution.active(t,epochs,{kind:'Command',binding:original,wireEpoch:subject.wireEpoch},async scope=>{
   const command=await scope.source.command(original.coreId);if(!command||command.epoch!==original.epoch||command.sourceFingerprint!==t.sourceFingerprint||subject.kind!==null&&({Reset:'Reset',Availability:'ChangeAvailability',Settings:'SetVariables'} as const)[subject.kind]!==command.action)fail('ORIGINAL_EFFECT_COMMAND_MISMATCH');
   const check=async()=>{await scope.recheck();};
   // Every private effect payload read by the adapter is retained until COMMIT.
   const lockEffects=async()=>{const rows=(await scope.client.query(`SELECT m.id,m.fingerprint,p.payload FROM evlab.device201_effect_metadata m LEFT JOIN evlab.device201_effect_payloads p USING(workspace_id,environment_id,run_id,id) WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3)`,keys(t))).rows;
    if(rows.length>544)fail('EFFECT_RECORD_LIMIT');for(const row of rows){if(!row.payload||hash(row.payload)!==row.fingerprint)fail('ORIGINAL_EFFECT_PAYLOAD_MISSING');const locked=(await scope.client.query(`SELECT p.payload FROM evlab.device201_effect_payloads p WHERE(p.workspace_id,p.environment_id,p.run_id,p.id)=($1,$2,$3,$4) FOR SHARE`,[...keys(t),row.id])).rows;if(locked.length!==1||hash(locked[0].payload)!==row.fingerprint)fail('ORIGINAL_EFFECT_PAYLOAD_MISSING');}};
   await lockEffects();scope.beforeCommit({afterFenceWait:lockEffects,checkFresh:()=>epochs.checkFresh(t,subject.wireEpoch,'BeforeCommit')});
   return body(Object.freeze({client:scope.client,source:scope.source,recheck:check,beforeCommit:(tail:()=>void)=>{if(typeof tail!=='function')fail('EFFECT_COMMIT_CHECK_INVALID');scope.beforeCommit({afterFenceWait:async()=>{},checkFresh:()=>noReturn(tail())});}}));
  });
 }
}
