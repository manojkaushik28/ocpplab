/** Inactive retained-effect adapter. Mandatory same-client original authority owns each transaction. */
import {randomUUID} from 'node:crypto';
import type {Client} from 'pg';
import {freeze,sameContext,commandAuthorityBinding,type CommandAuthorityBinding,type SourceRef} from '../types';
import {SourceFault,PROFILE,BASELINE,RECEIPT,type Transaction,type SafeFrame,type StoredRow,type BindingPayload} from '../source/types';
import {canonical,closed,digest,hash,requireSourceRef,sealRows,source,validation} from '../source/policy';
import type {EffectPort,RuntimeTicket,EffectReservation,LocalStateObservation,AppliedObservation,EffectDispositionProof} from '../runtime-ports';
import type {OwnedEffectProducer} from './owned';
import {localObservation,appliedObservation,modelState,availabilityState,rebootState,assertAppliedTransition,assertUnchanged,nextDisposition,type Disposition} from './state';
export type EffectSubject=Readonly<{stage:'Reserve'|'Resolve'|'ObserveState'|'ObserveApplied'|'Finish'|Parameters<EffectPort['assertCurrent']>[2];wireEpoch:number;kind:EffectReservation['kind']|null;effect:EffectReservation|null}>;
export interface EffectTransaction{
 readonly client:Client;readonly source:Transaction;
 /** Must repeat original Session+Command, source/fence and trusted lifecycle epoch after waits. */
 recheck():Promise<void>;
 /** Register a synchronous observation check after final fence/source/authority waits, before COMMIT. */
 beforeCommit(check:()=>void):void;
}
export interface EffectTransactions{
 readonly classification:'RetainedPort';
 /** Read immutable original alias binding; subsequent active() independently verifies it. */
 resolveOrigin(ticket:RuntimeTicket,controlId:string):Promise<CommandAuthorityBinding>;
 /** Holds one canonical source transaction/client and actual original-authority checks until commit. */
 active<T>(ticket:RuntimeTicket,origin:CommandAuthorityBinding,subject:EffectSubject,body:(transaction:EffectTransaction)=>Promise<T>):Promise<T>;
}
export type OwnedEffectEpoch=OwnedEffectProducer;
type RecordRow={id:string;effect_id:string;control_alias:string;origin_epoch:number;execution_fence:string;source_fingerprint:string;record_kind:string;ordinal:number;fingerprint:string;state_fingerprint:string|null;disposition:Disposition|null;payload:unknown};
const scope=(t:RuntimeTicket)=>[t.context.workspaceId,t.context.environmentId,t.context.runId];
function bad(code:string):never{throw new SourceFault(code);}
const suffix={ModelApplied:':settings',RuntimeApplied:':runtime',AvailabilityApplied:':availability-commit',RebootObserved:':reset-start'} as const;
type ReservationBody={format:'local-device201-effect@1';context:RuntimeTicket['context'];executionFence:string;sourceFingerprint:string;origin:CommandAuthorityBinding;kind:EffectReservation['kind'];received:SourceRef;replyWritten:SourceRef|null};
function effectInput(value:EffectReservation):EffectReservation{
 const p=JSON.parse(canonical(value));closed(p,['id','fingerprint','origin','kind']);closed(p.origin,['controlId','originEpoch']);
 if(typeof p.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(p.id)||!digest(p.fingerprint)||!['Reset','Availability','Settings'].includes(p.kind))bad('EFFECT_REFERENCE_INVALID');commandAuthorityBinding({coreId:p.origin.controlId,epoch:p.origin.originEpoch});return freeze(p) as EffectReservation;
}
export class SqlEffectPort implements EffectPort{
 constructor(private repository:EffectTransactions,private epochs:OwnedEffectEpoch){if(repository?.classification!=='RetainedPort'||typeof repository.active!=='function'||typeof repository.resolveOrigin!=='function'||epochs?.classification!=='OwnedRuntime'||typeof epochs.current!=='function'||typeof epochs.actualState!=='function')bad('MANDATORY_RETAINED_EFFECT_PORT_MISSING');}
 private async active<T>(ticket:RuntimeTicket,origin:CommandAuthorityBinding,subject:EffectSubject,body:(tx:EffectTransaction)=>Promise<T>){
  if(ticket.classification!=='RetainedPort')bad('RETAINED_EFFECT_TICKET_REQUIRED');const original=commandAuthorityBinding(origin);
  return this.repository.active(ticket,original,freeze(subject),async tx=>{
   if(tx.source.classification!=='RetainedPort'||tx.source.authority.kind!=='PostgreSQL'||tx.source.authority.client!==tx.client||typeof tx.recheck!=='function'||typeof tx.beforeCommit!=='function')bad('SAME_EFFECT_TRANSACTION_REQUIRED');
   const seal=sealRows(await tx.source.loadAdmission(),ticket.context,ticket.executionFence);if(hash(seal)!==ticket.sourceFingerprint)bad('ORIGINAL_EFFECT_SOURCE_MISMATCH');
   const command=await tx.source.command(original.coreId);if(!command||command.epoch!==original.epoch||command.sourceFingerprint!==ticket.sourceFingerprint||hash(command.command)!==command.fingerprint)bad('ORIGINAL_EFFECT_COMMAND_MISSING');
   await tx.recheck();const result=await body(tx);await tx.recheck();return result;
  });
 }
 private witness(t:RuntimeTicket,kind:'Model'|'Availability'|'Reboot',actual:unknown){
  const current=JSON.parse(canonical(this.epochs.actualState(t,kind)));closed(current,['context','executionFence','sourceFingerprint','wireEpoch','phase','kind','actualState']);
  if(!sameContext(current.context,t.context)||current.executionFence!==t.executionFence||current.sourceFingerprint!==t.sourceFingerprint||current.wireEpoch!==this.epochs.current(t)||current.kind!==kind||!['Connecting','Ready','Resetting'].includes(current.phase))bad('OWNED_ACTUAL_STATE_UNAVAILABLE');
  const observed=kind==='Model'?modelState(current.actualState):kind==='Availability'?availabilityState(current.actualState):rebootState(current.actualState);
  if(hash(observed)!==hash(actual))bad('OWNED_ACTUAL_STATE_MISMATCH');
 }
 private ref(row:RecordRow):SourceRef{return freeze({kind:row.record_kind==='Disposition'?'EffectDisposition':row.record_kind==='Reservation'?'EffectReservation':'EffectState',id:row.id,fingerprint:row.fingerprint,classification:'RetainedPort'});}
 private async rows(tx:EffectTransaction,t:RuntimeTicket,effectId?:string):Promise<RecordRow[]>{
  const rows=(await tx.client.query(`SELECT m.*,p.payload FROM evlab.device201_effect_metadata m LEFT JOIN evlab.device201_effect_payloads p USING(workspace_id,environment_id,run_id,id)
   WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND($4::uuid IS NULL OR m.effect_id=$4::uuid) ORDER BY m.ordinal,m.id`,[...scope(t),effectId??null])).rows as RecordRow[];
  for(const row of rows){if(row.payload===null||row.payload===undefined)bad('ORIGINAL_EFFECT_PAYLOAD_MISSING');if(row.execution_fence!==t.executionFence||row.source_fingerprint!==t.sourceFingerprint||hash(row.payload)!==row.fingerprint)bad('ORIGINAL_EFFECT_PAYLOAD_CORRUPT');}
  await tx.recheck();return rows;
 }
 private async append(tx:EffectTransaction,t:RuntimeTicket,base:{effectId:string;origin:CommandAuthorityBinding},kind:string,payload:unknown,stateFingerprint:string|null=null,disposition:Disposition|null=null):Promise<RecordRow>{
  const rows=await this.rows(tx,t,base.effectId),ordinal=rows.length?Math.max(...rows.map(r=>r.ordinal))+1:0,id=kind==='Reservation'?base.effectId:randomUUID();
  if(ordinal>16||rows.length&&kind==='Reservation'||!rows.length&&kind!=='Reservation')bad('EFFECT_RECORD_ORDER_INVALID');const fp=hash(payload);
  await tx.recheck();await tx.client.query(`INSERT INTO evlab.device201_effect_metadata(workspace_id,environment_id,run_id,id,effect_id,control_alias,origin_epoch,execution_fence,source_fingerprint,record_kind,ordinal,fingerprint,state_fingerprint,disposition)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,[...scope(t),id,base.effectId,base.origin.coreId,base.origin.epoch,t.executionFence,t.sourceFingerprint,kind,ordinal,fp,stateFingerprint,disposition]);
  await tx.client.query(`INSERT INTO evlab.device201_effect_payloads(workspace_id,environment_id,run_id,id,payload) VALUES($1,$2,$3,$4,$5::jsonb)`,[...scope(t),id,canonical(payload)]);
  const inserted=(await this.rows(tx,t,base.effectId)).find(r=>r.id===id);if(!inserted||inserted.fingerprint!==fp)bad('EFFECT_INSERT_UNCONFIRMED');return inserted;
 }
 private async entry(tx:EffectTransaction,ref:SourceRef):Promise<StoredRow>{requireSourceRef(ref,'RetainedPort');const row=await tx.source.get(ref.kind,ref.id);if(!row||source(row,'RetainedPort').fingerprint!==ref.fingerprint)bad('ORIGINAL_EFFECT_SOURCE_UNAVAILABLE');await tx.recheck();return row;}
 private async frame(tx:EffectTransaction,t:RuntimeTicket,ref:SourceRef):Promise<SafeFrame>{
  if(ref.kind!=='DeviceFrame')bad('EFFECT_FRAME_REQUIRED');const row=await this.entry(tx,ref),f=row.payload as SafeFrame;
  closed(f,['format','context','profile','baseline','receiptSha256','role','direction','stage','epoch','action','wallTimestamp','logicalTimestamp','type','rpcAlias','projection','omissions','payload','validation']);
  const seal=sealRows(await tx.source.loadAdmission(),t.context,t.executionFence);validation(f.validation,seal,f.action,f.type);
  if(row.semantics!=='Observation'||row.epoch!==f.epoch||f.format!=='local-device201-safe-frame@1'||!sameContext(f.context,t.context)||f.profile!==PROFILE||f.baseline!==BASELINE||f.receiptSha256!==RECEIPT||f.projection!=='Supported'||!f.validation.valid||!['Written','Received'].includes(f.stage)||f.stage!==(f.direction==='Outbound'?'Written':'Received'))bad('EFFECT_FRAME_INVALID');
  await tx.recheck();return f;
 }
 private async request(tx:EffectTransaction,t:RuntimeTicket,origin:CommandAuthorityBinding,received:SourceRef){
  const request=await this.frame(tx,t,received);if(request.role!=='Station'||request.direction!=='Inbound'||request.stage!=='Received'||request.type!==2||request.epoch!==origin.epoch)bad('ORIGINAL_EFFECT_RECEIVED_REQUIRED');
  const binding=await tx.source.get('PrivateBinding',request.rpcAlias);if(!binding)bad('ORIGINAL_EFFECT_BINDING_MISSING');source(binding,'RetainedPort');const b=binding.payload as BindingPayload,core=await tx.source.get('ControlCore',origin.coreId);if(!core)bad('ORIGINAL_EFFECT_CORE_MISSING');source(core,'RetainedPort');
  if(b.controlAlias!==origin.coreId||b.epoch!==origin.epoch||b.rpcAlias!==request.rpcAlias||b.action!==request.action||b.requestFingerprint!==hash(request.payload)||b.coreFingerprint!==core.fingerprint||(core.payload as any)?.epoch!==origin.epoch)bad('ORIGINAL_EFFECT_BINDING_MISMATCH');
  await tx.recheck();return request;
 }
 private async reply(tx:EffectTransaction,t:RuntimeTicket,original:ReservationBody,ref:SourceRef){
  const request=await this.request(tx,t,original.origin,original.received),reply=await this.frame(tx,t,ref),plan=await tx.source.get('ReplyPlan',request.rpcAlias);
  if(!plan)bad('ORIGINAL_REPLY_PLAN_MISSING');source(plan,'RetainedPort');
  if(reply.role!=='Station'||reply.direction!=='Outbound'||reply.stage!=='Written'||reply.type!==3||reply.epoch!==original.origin.epoch||reply.rpcAlias!==request.rpcAlias||reply.action!==request.action||hash(reply.payload)!==hash((plan.payload as any).payload))bad('ORIGINAL_EFFECT_REPLY_REQUIRED');return reply;
 }
 private async loaded(tx:EffectTransaction,t:RuntimeTicket,effect:EffectReservation){
  const rows=await this.rows(tx,t,effect.id),row=rows.find(r=>r.record_kind==='Reservation');if(!row||row.id!==effect.id||row.fingerprint!==effect.fingerprint||row.control_alias!==effect.origin.controlId||row.origin_epoch!==effect.origin.originEpoch)bad('ORIGINAL_EFFECT_REFERENCE_MISMATCH');
  const p=row.payload as ReservationBody;closed(p,['format','context','executionFence','sourceFingerprint','origin','kind','received','replyWritten']);
  if(p.format!=='local-device201-effect@1'||!sameContext(p.context,t.context)||p.executionFence!==t.executionFence||p.sourceFingerprint!==t.sourceFingerprint||p.kind!==effect.kind||p.origin.coreId!==row.control_alias||p.origin.epoch!==row.origin_epoch)bad('ORIGINAL_EFFECT_PAYLOAD_CORRUPT');
  await this.request(tx,t,p.origin,p.received);if(p.kind!=='Settings'){if(!p.replyWritten)bad('ORIGINAL_EFFECT_REPLY_REQUIRED');const reply=await this.reply(tx,t,p,p.replyWritten);if(!['Accepted','Scheduled'].includes(String(reply.payload.status)))bad('REJECTED_REPLY_CANNOT_APPLY');}
  return {row,body:p,rows};
 }
 private effect(row:RecordRow):EffectReservation{const p=row.payload as ReservationBody;return freeze({id:row.id,fingerprint:row.fingerprint,origin:{controlId:row.control_alias,originEpoch:row.origin_epoch},kind:p.kind});}
 private live(original:{rows:RecordRow[]}){const last=original.rows.filter(r=>r.record_kind==='Disposition').at(-1);if(last&&last.disposition!=='Scheduled')bad('EFFECT_ALREADY_TERMINAL');}
 async reserve(t:RuntimeTicket,origin:CommandAuthorityBinding,kind:EffectReservation['kind'],proof:{received:SourceRef;replyWritten:SourceRef|null}):Promise<EffectReservation>{
  origin=commandAuthorityBinding(origin);proof=freeze(JSON.parse(canonical(proof)));closed(proof,['received','replyWritten']);requireSourceRef(proof.received,'RetainedPort');if(proof.replyWritten!==null)requireSourceRef(proof.replyWritten,'RetainedPort');if(!['Reset','Availability','Settings'].includes(kind))bad('EFFECT_KIND_INVALID');
  return this.active(t,origin,{stage:'Reserve',wireEpoch:this.epochs.current(t),kind,effect:null},async tx=>{
   const request=await this.request(tx,t,origin,proof.received);if(({Reset:'Reset',Availability:'ChangeAvailability',Settings:'SetVariables'} as const)[kind]!==request.action)bad('EFFECT_ACTION_MISMATCH');
   const payload:ReservationBody={format:'local-device201-effect@1',context:t.context,executionFence:t.executionFence,sourceFingerprint:t.sourceFingerprint,origin,kind,received:proof.received,replyWritten:proof.replyWritten};
   if(kind==='Settings'){if(proof.replyWritten!==null)bad('SETTINGS_EFFECT_PRE_REPLY_REQUIRED');}else{if(!proof.replyWritten)bad('ORIGINAL_EFFECT_REPLY_REQUIRED');const reply=await this.reply(tx,t,payload,proof.replyWritten);if(!['Accepted','Scheduled'].includes(String(reply.payload.status)))bad('REJECTED_REPLY_CANNOT_APPLY');}
   const old=(await this.rows(tx,t)).find(r=>r.record_kind==='Reservation'&&r.control_alias===origin.coreId);
   if(old){if(old.fingerprint!==hash(payload))bad('ORIGINAL_EFFECT_RESERVATION_CONFLICT');return this.effect(old);}
   return this.effect(await this.append(tx,t,{effectId:randomUUID(),origin},'Reservation',payload));
  });
 }
 async assertCurrent(t:RuntimeTicket,effect:EffectReservation,stage:Parameters<EffectPort['assertCurrent']>[2],wireEpoch:number){effect=effectInput(effect);if(!['BeforeApplication','BeforeResetEnded','BeforeClose','BeforeOpen','BeforeReplay','BeforeStatus'].includes(stage)||['BeforeResetEnded','BeforeClose','BeforeOpen','BeforeReplay'].includes(stage)&&effect.kind!=='Reset'||stage==='BeforeStatus'&&effect.kind==='Settings')bad('EFFECT_STAGE_KIND_INVALID');await this.active(t,{coreId:effect.origin.controlId,epoch:effect.origin.originEpoch},{stage,wireEpoch,kind:effect.kind,effect},async tx=>{this.live(await this.loaded(tx,t,effect));});}
 async resolveOriginal(t:RuntimeTicket,controlId:string):Promise<EffectReservation>{
  // No caller origin substitution: resolve the independently retained command alias first.
  const wireEpoch=this.epochs.current(t),origin=commandAuthorityBinding(await this.repository.resolveOrigin(t,controlId));if(origin.coreId!==controlId)bad('ORIGINAL_EFFECT_ORIGIN_LOOKUP_REQUIRED');
  return this.active(t,origin,{stage:'Resolve',wireEpoch,kind:null,effect:null},async tx=>{
   const row=(await this.rows(tx,t)).find(r=>r.record_kind==='Reservation'&&r.control_alias===controlId);if(!row)bad('ORIGINAL_EFFECT_RESERVATION_MISSING');const effect=this.effect(row);await this.loaded(tx,t,effect);return effect;
  });
 }
 async observeState(t:RuntimeTicket,effect:EffectReservation,value:LocalStateObservation):Promise<SourceRef>{effect=effectInput(effect);value=localObservation(value,'RetainedPort');return this.active(t,{coreId:effect.origin.controlId,epoch:effect.origin.originEpoch},{stage:'ObserveState',wireEpoch:this.epochs.current(t),kind:effect.kind,effect},async tx=>{
  const original=await this.loaded(tx,t,effect),observation=localObservation(value,'RetainedPort');if(observation.kind!==(effect.kind==='Availability'?'Availability':'Model'))bad('EFFECT_STATE_KIND_MISMATCH');
  this.live(original);
  for(const ref of observation.sources){if(hash(ref)!==hash(original.body.received)&&hash(ref)!==hash(original.body.replyWritten))bad('EFFECT_STATE_ORIGINAL_SOURCE_MISMATCH');await this.frame(tx,t,ref);}
  const verify=()=>this.witness(t,observation.kind,observation.actualState);verify();tx.beforeCommit(verify);
  const recorded=this.ref(await this.append(tx,t,{effectId:effect.id,origin:original.body.origin},observation.kind==='Model'?'LocalModel':'LocalAvailability',observation,observation.actualStateFingerprint));verify();return recorded;
 });}
 async observeApplied(t:RuntimeTicket,effect:EffectReservation,value:AppliedObservation):Promise<SourceRef>{effect=effectInput(effect);value=appliedObservation(value,'RetainedPort');return this.active(t,{coreId:effect.origin.controlId,epoch:effect.origin.originEpoch},{stage:'ObserveApplied',wireEpoch:value.wireEpoch,kind:effect.kind,effect},async tx=>{
  const original=await this.loaded(tx,t,effect),observation=appliedObservation(value,'RetainedPort');
  if(!({Settings:['ModelApplied'],Availability:['AvailabilityApplied'],Reset:['RebootObserved','RuntimeApplied']} as const)[effect.kind].some(k=>k===observation.kind))bad('EFFECT_APPLIED_KIND_MISMATCH');
  if(observation.intent.id!==original.body.origin.coreId+suffix[observation.kind])bad('EFFECT_INTENT_ORIGIN_MISMATCH');const intent=await this.entry(tx,observation.intent);
  if(intent.semantics!=='Intent')bad('ORIGINAL_EFFECT_INTENT_REQUIRED');
  const existing=original.rows.find(r=>r.record_kind===observation.kind);if(existing){if(existing.fingerprint!==hash(observation)||existing.state_fingerprint!==observation.actualStateFingerprint)bad('ORIGINAL_APPLIED_OBSERVATION_CONFLICT');return this.ref(existing);}
  this.live(original);
  const prior=original.rows.filter(r=>r.record_kind===(observation.kind==='AvailabilityApplied'?'LocalAvailability':'LocalModel')).at(-1),before=prior?localObservation(prior.payload,'RetainedPort'):null;
  assertAppliedTransition(observation,intent.payload,before);
  if(observation.kind==='RebootObserved')await this.rebootProof(tx,t,observation);
  else for(const ref of observation.sources){if(hash(ref)!==hash(original.body.received))bad('EFFECT_APPLIED_ORIGINAL_SOURCE_MISMATCH');await this.frame(tx,t,ref);}
  const verify=()=>this.witness(t,observation.kind==='RebootObserved'?'Reboot':observation.kind==='AvailabilityApplied'?'Availability':'Model',observation.actualState);verify();tx.beforeCommit(verify);
  const recorded=this.ref(await this.append(tx,t,{effectId:effect.id,origin:original.body.origin},observation.kind,observation,observation.actualStateFingerprint));verify();return recorded;
 });}
 private async rebootProof(tx:EffectTransaction,t:RuntimeTicket,o:AppliedObservation){
  if(o.kind!=='RebootObserved'||o.sources.length!==2)bad('REBOOT_ORIGINAL_SOURCES_REQUIRED');const boot=await this.frame(tx,t,o.sources[0]),status=await this.frame(tx,t,o.sources[1]);
  for(const [frame,action] of [[boot,'BootNotification'],[status,'StatusNotification']] as const)if(frame.role!=='Station'||frame.stage!=='Received'||frame.direction!=='Inbound'||frame.type!==3||frame.epoch!==o.wireEpoch||frame.action!==action)bad('REBOOT_ORIGINAL_SOURCES_REQUIRED');
  if(boot.payload.status!=='Accepted'||typeof boot.payload.interval!=='number'||boot.payload.interval<=0)bad('REBOOT_ACCEPTANCE_REQUIRED');
  const all=await tx.source.list('DeviceFrame'),written:StoredRow[]=[],seal=sealRows(await tx.source.loadAdmission(),t.context,t.executionFence);for(const [reply,action] of [[boot,'BootNotification'],[status,'StatusNotification']] as const){
   const candidates=all.filter(row=>{const f=row.payload as SafeFrame;return f?.rpcAlias===reply.rpcAlias&&f.epoch===reply.epoch&&f.action===action&&f.role==='Station'&&f.stage==='Written'&&f.type===2;});if(candidates.length!==1)bad('REBOOT_WRITTEN_REQUEST_REQUIRED');const request=await this.frame(tx,t,source(candidates[0],'RetainedPort'));
   if(action==='BootNotification'&&(request.payload.reason!=='RemoteReset'||hash(request.payload.chargingStation)!==hash(seal.chargingStation))||action==='StatusNotification'&&(request.payload.connectorStatus!==o.actualState.status||request.payload.evseId!==1||request.payload.connectorId!==1))bad('REBOOT_OBSERVED_STATUS_MISMATCH');written.push(candidates[0]);
  }
  const sequence=(id:string)=>{if(!/^frame-[1-9][0-9]{0,3}$/.test(id))bad('REBOOT_FRAME_SEQUENCE_INVALID');return Number(id.slice(6));};
  const order=[written[0].id,o.sources[0].id,written[1].id,o.sources[1].id].map(sequence);if(order.some((n,i)=>i>0&&n<=order[i-1]))bad('REBOOT_SOURCE_CAUSAL_ORDER_INVALID');
 }
 async finish(t:RuntimeTicket,effect:EffectReservation,outcome:Disposition,proof?:EffectDispositionProof):Promise<SourceRef>{effect=effectInput(effect);if(proof){proof=freeze(JSON.parse(canonical(proof)));closed(proof,['before','after','response']);for(const ref of [proof.before,proof.after,proof.response])requireSourceRef(ref,'RetainedPort');}return this.active(t,{coreId:effect.origin.controlId,epoch:effect.origin.originEpoch},{stage:'Finish',wireEpoch:this.epochs.current(t),kind:effect.kind,effect},async tx=>{
  const original=await this.loaded(tx,t,effect),last=original.rows.filter(r=>r.record_kind==='Disposition').at(-1),transition=nextDisposition(last?.disposition??null,outcome),payload={outcome,proof:proof??null};
  if(transition==='Idempotent'){if(!last||hash(last.payload)!==hash(payload))bad('ORIGINAL_DISPOSITION_PROOF_CONFLICT');return this.ref(last);}
  if(outcome==='Scheduled'){if(!original.body.replyWritten||!['Reset','Availability'].includes(effect.kind)||(await this.reply(tx,t,original.body,original.body.replyWritten)).payload.status!=='Scheduled')bad('SCHEDULED_ORIGINAL_REPLY_REQUIRED');}
  if(outcome==='Applied'){
   const required=effect.kind==='Reset'?['RuntimeApplied','RebootObserved']:effect.kind==='Availability'?['AvailabilityApplied']:['ModelApplied'];if(required.some(kind=>!original.rows.some(r=>r.record_kind===kind)))bad('ORIGINAL_APPLIED_OBSERVATION_MISSING');
  }
  if(outcome==='Rejected'&&effect.kind!=='Settings')bad('ACCEPTED_EFFECT_CANNOT_BECOME_PROTOCOL_REJECTED');
  if(outcome==='Unchanged'&&effect.kind==='Reset')bad('RESET_CANNOT_BE_UNCHANGED');
  if(effect.kind==='Settings'&&['Applied','Rejected','Unchanged'].includes(outcome)||outcome==='Unchanged'){
   if(!proof)bad('ORIGINAL_DISPOSITION_PROOF_REQUIRED');const before=original.rows.find(r=>r.id===proof.before.id),after=original.rows.find(r=>r.id===proof.after.id);
   if(!before||!after||this.ref(before).fingerprint!==proof.before.fingerprint||this.ref(after).fingerprint!==proof.after.fingerprint||proof.before.kind!=='EffectState'||proof.after.kind!=='EffectState'||before.ordinal>=after.ordinal)bad('ORIGINAL_DISPOSITION_STATE_MISSING');
   const a=localObservation(before.payload,'RetainedPort'),b=localObservation(after.payload,'RetainedPort'),reply=await this.reply(tx,t,original.body,proof.response);
   const snapshots=original.rows.filter(r=>r.record_kind===(effect.kind==='Availability'?'LocalAvailability':'LocalModel'));
   if(snapshots.length!==2||snapshots[0].id!==before.id||snapshots[1].id!==after.id)bad('ORIGINAL_BEFORE_AFTER_ANCHORS_REQUIRED');
   if(before.state_fingerprint!==a.actualStateFingerprint||after.state_fingerprint!==b.actualStateFingerprint)bad('ORIGINAL_DISPOSITION_STATE_CORRUPT');
   if(outcome==='Unchanged'){
    assertUnchanged(a,b);if(original.rows.some(r=>['ModelApplied','RuntimeApplied','AvailabilityApplied','RebootObserved'].includes(r.record_kind)))bad('UNCHANGED_CONTRADICTS_OBSERVED_APPLICATION');
    if(effect.kind==='Settings'&&await tx.source.get('ModelCommit',original.body.origin.coreId+':settings'))bad('UNCHANGED_CONTRADICTS_MODEL_INTENT');
   }
   if(effect.kind==='Settings'){const results=(reply.payload as any).setVariableResult;if(!Array.isArray(results)||!results.length)bad('ORIGINAL_SETTING_REPLY_REQUIRED');const accepted=results.some((r:any)=>['Accepted','RebootRequired'].includes(r.attributeStatus));if((outcome==='Rejected')===accepted)bad('SETTING_DISPOSITION_REPLY_MISMATCH');if(outcome==='Rejected')assertUnchanged(a,b);if(outcome==='Applied'&&!original.rows.some(r=>r.record_kind==='ModelApplied'&&r.state_fingerprint===b.actualStateFingerprint))bad('SETTING_APPLIED_STATE_MISMATCH');}
   else if(outcome==='Unchanged'&&reply.payload.status!=='Accepted')bad('UNCHANGED_ORIGINAL_REPLY_REQUIRED');
  }
  return this.ref(await this.append(tx,t,{effectId:effect.id,origin:original.body.origin},'Disposition',payload,null,outcome));
 });}
}
