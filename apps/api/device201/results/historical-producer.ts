import type {HistoricalTicket as RuntimeTicket} from './historical-ports';
/** Private retained producer composition. No DDL, connection, route or authority defaults. */

import {SourceFault,PROFILE,BASELINE,RECEIPT,type Transaction,type SourceSeal,type StoredRow,type WireIdentity,type SafeFrame} from '../source/types';
import {hash,canonical,source,safeEntry} from '../source/policy';
import {freeze,sameContext,type SourceRef,type TxCore} from '../types';
import type {RuntimeBirthQuery,RuntimeOwnedBirth} from '../runtime-ports';
import type {SourceExecutionContext} from '../source/execution';
import type {ExecutionSubject} from '../authority/execution';
import {record,resourceFingerprint} from '../authority/authority';
import {device201CommandInput,device201StepInput} from '../../../../packages/contracts/ocpp201_device';
import {ProducerProvenance,checkedBinding,fingerprint,type Ports,type Ticket,type ResourceSelector,type ResolvedOrigin,type Origin,type Binding,type Draft,type Intent,type Subject,type Birth,type Transaction as ProvenanceTransaction} from '../provenance';
import type {HistoricalContext,HistoricalContextPort} from './historical-ports';
const fail=(code:string):never=>{throw new SourceFault(code);};
const need=<T>(v:T|null|undefined,code:string):T=>v===null||v===undefined?fail(code):v;
const equal=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const ticket=(t:RuntimeTicket):Ticket=>({context:t.context,executionFence:t.executionFence,sourceFingerprint:t.sourceFingerprint});
const keys=(t:Ticket)=>[t.context.workspaceId,t.context.environmentId,t.context.runId];
const projection=(r:ResolvedOrigin):Origin=>{const body={kind:r.kind,resourceId:r.reference.id,resourceFingerprint:r.reference.fingerprint,authorityFingerprint:r.authorityFingerprint,requestFingerprint:r.requestFingerprint,operation:r.operation,resourceKind:r.resourceKind,resetMode:r.resetMode,claimAlias:r.claim.alias,claimFingerprint:fingerprint(r.claim),originEpoch:r.claim.originEpoch};return {...body,fingerprint:fingerprint(body)};};
const selector=(o:Origin):ResourceSelector=>({kind:o.kind,reference:{id:o.resourceId,fingerprint:o.resourceFingerprint}});
const birthFingerprint=(t:Ticket,epoch:number,cause:Intent,draft:Draft)=>fingerprint({format:'local-device201-producer-birth@1',context:t.context,sourceFingerprint:t.sourceFingerprint,executionFence:t.executionFence,epoch,cause,draft});

/** Structural original reads only. No OwnedRuntime label, birth, write or new grant. */
export class HistoricalProducerOriginals{constructor(private registry:HistoricalContextPort){}
 private context(tx:Transaction,expected?:HistoricalContext):HistoricalContext{const c=this.registry.context(tx);if(c.scope.source!==tx||tx.authority.kind!=='PostgreSQL'||tx.authority.client!==c.scope.client||expected&&(c.scope!==expected.scope||c.ticket!==expected.ticket))fail('SAME_RESULT_ORIGINAL_TRANSACTION_REQUIRED');if(c.check()!==undefined)fail('RESULT_ORIGINAL_TAIL_ASYNC');return c;}
 private async wait<T>(tx:Transaction,c:HistoricalContext,p:Promise<T>):Promise<T>{const result=await p;this.context(tx,c);return result;}

 private async original(tx:Transaction,kind:string,id:string,c=this.context(tx)):Promise<StoredRow>{const row=need(await this.wait(tx,c,tx.get(kind,id)),'ORIGINAL_PRODUCER_SUBJECT_MISSING');source(row,'RetainedPort');if(row.kind!==kind||row.id!==id)fail('ORIGINAL_PRODUCER_SUBJECT_MISMATCH');return row;}

 private async origin(tx:Transaction,s:ResourceSelector,c=this.context(tx)):Promise<ResolvedOrigin>{
  const t=ticket(c.ticket),a=record(await this.wait(tx,c,c.scope.authority.authority(t.context,s.kind,s.reference.id)),s.kind,t,s.reference.id),r=need(await this.wait(tx,c,c.scope.authority.resource(t.context,s.kind,s.reference)),'ORIGINAL_PRODUCER_RESOURCE_MISSING');
  const parsed=s.kind==='Command'?device201CommandInput(r.request):device201StepInput(r.request);
  if(r.kind!==s.kind||!sameContext(r.context,t.context)||!equal(r.reference,s.reference)||r.sourceFingerprint!==t.sourceFingerprint||r.authorityFingerprint!==a.fingerprint||r.requestFingerprint!==a.snapshot.requestFingerprint||hash(parsed)!==r.requestFingerprint||!equal(parsed,r.request)||resourceFingerprint({...r,id:s.reference.id})!==s.reference.fingerprint)fail('ORIGINAL_PRODUCER_RESOURCE_CORRUPT');
  let claim;if(s.kind==='Command'){
   const rows=(await this.wait(tx,c,c.scope.client.query(`SELECT control_alias,origin_epoch FROM evlab.device201_command_aliases WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND command_id::text=$4 FOR SHARE`,[...keys(t),s.reference.id]))).rows;
   if(rows.length!==1)fail('ORIGINAL_PRODUCER_CLAIM_MISSING');claim=await this.wait(tx,c,c.scope.authority.commandOrigin(t,{coreId:rows[0].control_alias,epoch:rows[0].origin_epoch}));
  }else claim=await this.wait(tx,c,c.scope.authority.stepOrigin(t,s.reference));
  const q=need(claim,'ORIGINAL_PRODUCER_CLAIM_MISSING');if(q.kind!==s.kind||!sameContext(q.context,t.context)||q.resourceId!==s.reference.id||q.resourceFingerprint!==s.reference.fingerprint||q.authorityFingerprint!==a.fingerprint||q.executionFence!==t.executionFence||!Number.isSafeInteger(q.originEpoch)||q.originEpoch<1||q.originEpoch>999999)fail('ORIGINAL_PRODUCER_CLAIM_CORRUPT');
  const value=s.kind==='Command'?(parsed as ReturnType<typeof device201CommandInput>).command:(parsed as ReturnType<typeof device201StepInput>).step;
  const expectedOperation=s.kind==='ManualStep'?'deviceRuns201.step':({Reset:'deviceControls201.reset',Availability:'deviceControls201.availability',ReadSettings:'deviceControls201.getVariables',WriteSettings:'deviceControls201.setVariables'} as Record<string,string>)[value.kind];
  if(a.snapshot.operation!==expectedOperation||s.kind==='ManualStep'&&(!Number.isSafeInteger(r.admissionOrdinal)||r.admissionOrdinal!<1||r.admissionOrdinal!>32||q.alias!=='step-'+r.admissionOrdinal)||s.kind==='Command'&&(r.admissionOrdinal!==null||!/^control-([1-9]|[12][0-9]|3[0-2])$/.test(q.alias)))fail('ORIGINAL_PRODUCER_RESOURCE_CORRUPT');
  return {kind:s.kind,context:t.context,sourceFingerprint:t.sourceFingerprint,reference:r.reference,requestFingerprint:r.requestFingerprint,authorityFingerprint:a.fingerprint,admissionOrdinal:r.admissionOrdinal,operation:a.snapshot.operation,resourceKind:value.kind,resetMode:s.kind==='Command'&&value.kind==='Reset'?(value as any).mode:null,claim:q};
 }

 private async session(tx:Transaction,c=this.context(tx)){const t=ticket(c.ticket),a=record(await this.wait(tx,c,c.scope.authority.session(t.context)),'Session',t,t.context.runId);return {context:t.context,sourceFingerprint:t.sourceFingerprint,executionFence:t.executionFence,authorityFingerprint:a.fingerprint};}

 private async wire(tx:Transaction,id:string,c=this.context(tx)):Promise<WireIdentity>{
  const rows=(await this.wait(tx,c,c.scope.client.query(`SELECT m.rpc_alias,m.action,m.epoch,m.sender,m.request_fingerprint,m.control_alias,m.wire_hash,p.raw_rpc_id FROM evlab.device201_wire_metadata m JOIN evlab.device201_wire_private p USING(workspace_id,environment_id,run_id,wire_hash) WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND m.rpc_alias=$4 FOR SHARE OF m,p`,[...keys(c.ticket),id]))).rows;
  if(rows.length!==1)fail('ORIGINAL_PRODUCER_WIRE_MISSING');const r=rows[0];if(typeof r.raw_rpc_id!=='string'||hash(r.raw_rpc_id)!==r.wire_hash)fail('ORIGINAL_PRODUCER_WIRE_CORRUPT');const w=need(await this.wait(tx,c,tx.wireIdentity(r.raw_rpc_id,r.epoch)),'ORIGINAL_PRODUCER_WIRE_MISSING'),actual={rpcAlias:r.rpc_alias,action:r.action,epoch:r.epoch,sender:r.sender,requestFingerprint:r.request_fingerprint,controlAlias:r.control_alias};if(!equal(w,actual))fail('ORIGINAL_PRODUCER_WIRE_CORRUPT');return w;
 }

 private draft(subject:Subject,core:TxCore|null,origins:readonly Origin[],roles:Binding['roles'],automatic:Binding['automaticReason']):Readonly<{draft:Draft;intent:Intent}>{
  const producer=roles.producer===null?null:need(origins.find(o=>o.fingerprint===roles.producer),'ORIGINAL_PRODUCER_ROLE_MISSING'),coordinator=roles.coordinator===null?null:need(origins.find(o=>o.fingerprint===roles.coordinator),'ORIGINAL_PRODUCER_ROLE_MISSING');
  const intent:Intent=automatic?{kind:'Automatic',reason:automatic}:subject.kind==='WireIdentity'&&subject.event?{kind:'EventDelivery',core:subject.event.core,coordinator:coordinator?selector(coordinator):null}:{kind:'Resource',resource:selector(need(producer,'ORIGINAL_PRODUCER_ROLE_MISSING'))};
  if(subject.kind==='TransactionCore')return {draft:{kind:'TransactionCore',payload:need(core,'ORIGINAL_PRODUCER_SUBJECT_MISSING')},intent};
  const purpose=subject.event?'Event':subject.sender==='CSMS'?'Control':subject.action==='BootNotification'?(automatic==='PowerUpBoot'?'PowerUpBoot':'ResetBoot'):subject.action==='Heartbeat'?'Heartbeat':subject.action==='Authorize'?'Authorize':'Status';
  return {draft:{kind:'WireIdentity',action:subject.action,sender:subject.sender,requestFingerprint:subject.requestFingerprint,purpose,event:subject.event?{core:subject.event.core,attemptOrdinal:subject.event.attemptOrdinal,offline:subject.event.offline}:null},intent};
 }

 private async binding(tx:Transaction,kind:Subject['kind'],id:string,c=this.context(tx)):Promise<Binding>{
  const t=ticket(c.ticket),rows=(await this.wait(tx,c,c.scope.client.query(`SELECT * FROM evlab.device201_producer_bindings WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND subject_kind=$4 AND subject_id=$5 FOR SHARE`,[...keys(t),kind,id]))).rows;
  if(rows.length!==1)fail('ORIGINAL_PRODUCER_BINDING_MISSING');const b=rows[0],entry=await this.original(tx,kind,id,c);if(b.subject_fingerprint!==entry.fingerprint||b.source_fingerprint!==t.sourceFingerprint||b.execution_fence!==t.executionFence)fail('ORIGINAL_PRODUCER_BINDING_CORRUPT');
  const records=(await this.wait(tx,c,c.scope.client.query(`SELECT * FROM evlab.device201_producer_origins WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND subject_kind=$4 AND subject_id=$5 ORDER BY ordinal FOR SHARE`,[...keys(t),kind,id]))).rows;
  if(!Number.isSafeInteger(b.origin_count)||b.origin_count<0||b.origin_count>3||records.length!==b.origin_count)fail('ORIGINAL_PRODUCER_ORIGIN_COUNT');
  const origins:Origin[]=[];for(let i=0;i<records.length;i++){
   const o=records[i];if(o.ordinal!==i+1||!['Command','ManualStep'].includes(o.origin_kind))fail('ORIGINAL_PRODUCER_ORIGIN_ORDER');const current=projection(await this.origin(tx,{kind:o.origin_kind,reference:{id:o.resource_id,fingerprint:o.resource_fingerprint}},c));
   if(o.authority_fingerprint!==current.authorityFingerprint||o.request_fingerprint!==current.requestFingerprint||o.claim_fingerprint!==current.claimFingerprint||o.origin_fingerprint!==current.fingerprint||o.origin_epoch!==current.originEpoch||(current.kind==='ManualStep'?o.step_id!==current.resourceId||o.control_alias!==null:o.step_id!==null||o.control_alias!==current.claimAlias))fail('ORIGINAL_PRODUCER_ORIGIN_CORRUPT');origins.push(current);
  }
  let subject:Subject;if(kind==='TransactionCore'){
   if(entry.epoch!==null&&entry.epoch!==b.subject_epoch||entry.semantics!=='Intent'||[b.event_core_id,b.event_core_fingerprint,b.event_creation_epoch,b.attempt_ordinal,b.offline].some(v=>v!==null))fail('ORIGINAL_PRODUCER_SUBJECT_MISMATCH');subject={kind,id,fingerprint:entry.fingerprint,creationEpoch:b.subject_epoch};
  }else{
   const w=await this.wire(tx,id,c),body={action:w.action,epoch:w.epoch,sender:w.sender,requestFingerprint:w.requestFingerprint,controlAlias:w.controlAlias};if(entry.epoch!==w.epoch||b.subject_epoch!==w.epoch||entry.semantics!=='PrivateBinding'||!equal(entry.payload,body)||entry.fingerprint!==fingerprint(body))fail('ORIGINAL_PRODUCER_SUBJECT_MISMATCH');
   const event=b.event_core_id===null?null:{core:{id:b.event_core_id,fingerprint:b.event_core_fingerprint},creationEpoch:b.event_creation_epoch,attemptOrdinal:b.attempt_ordinal,offline:b.offline};if((w.action==='TransactionEvent')!==(event!==null)||event===null&&[b.event_core_fingerprint,b.event_creation_epoch,b.attempt_ordinal,b.offline].some(v=>v!==null))fail('ORIGINAL_PRODUCER_SUBJECT_MISMATCH');subject={kind,id,fingerprint:entry.fingerprint,wireEpoch:w.epoch,action:w.action,sender:w.sender,requestFingerprint:w.requestFingerprint,controlAlias:w.controlAlias,event};
  }
  const session=await this.session(tx,c);if(session.authorityFingerprint!==b.session_authority_fingerprint)fail('ORIGINAL_PRODUCER_SESSION_CHANGED');
  const value=checkedBinding({format:'local-device201-producer-binding@1',context:t.context,sourceFingerprint:t.sourceFingerprint,executionFence:t.executionFence,birthFingerprint:b.birth_fingerprint,subject,sessionAuthorityFingerprint:b.session_authority_fingerprint,origins,roles:{producer:b.producer_fingerprint,coordinator:b.coordinator_fingerprint},automaticReason:b.automatic_reason,fingerprint:b.binding_fingerprint},t);
  this.meaning(value,kind==='TransactionCore'?entry.payload as TxCore:null);const d=this.draft(subject,kind==='TransactionCore'?entry.payload as TxCore:null,origins,value.roles,value.automaticReason);if(birthFingerprint(t,b.subject_epoch,d.intent,d.draft)!==value.birthFingerprint)fail('ORIGINAL_PRODUCER_BIRTH_CORRUPT');
  if(subject.kind==='WireIdentity'&&subject.event){const original=await this.binding(tx,'TransactionCore',subject.event.core.id,c);if(original.subject.kind!=='TransactionCore'||original.subject.fingerprint!==subject.event.core.fingerprint||original.subject.creationEpoch!==subject.event.creationEpoch||original.roles.producer!==value.roles.producer||original.sessionAuthorityFingerprint!==value.sessionAuthorityFingerprint)fail('ORIGINAL_EVENT_BINDING_CHANGED');const coordinator=value.origins.find(o=>o.fingerprint===value.roles.coordinator);if(subject.event.offline?subject.wireEpoch<=subject.event.creationEpoch||!coordinator||(coordinator.kind==='ManualStep'?coordinator.resourceKind!=='Reconnect':coordinator.resourceKind!=='Reset'):subject.wireEpoch!==subject.event.creationEpoch||subject.event.attemptOrdinal!==1||coordinator!==undefined)fail('ORIGINAL_EVENT_BINDING_CHANGED');}
  return value;
 }

 private meaning(b:Binding,payload:TxCore|null){
  const s=b.subject,p=b.origins.find(o=>o.fingerprint===b.roles.producer),a=b.automaticReason;
  if(s.kind==='TransactionCore'){const c=need(payload,'ORIGINAL_PRODUCER_SUBJECT_MISSING');if(!equal(safeEntry('TransactionCore',s.id,c,b.context).payload,c))fail('ORIGINAL_PRODUCER_SEMANTICS');const required=c.eventType==='Started'&&c.triggerReason==='Authorized'&&c.stoppedReason===null?'BeginCharging':c.eventType==='Updated'&&c.triggerReason==='MeterValuePeriodic'&&c.stoppedReason===null?'Meter':c.eventType==='Ended'&&c.triggerReason==='StopAuthorized'&&c.stoppedReason==='Local'?'Stop':c.eventType==='Ended'&&c.triggerReason==='EVDeparted'&&c.stoppedReason==='EVDisconnected'?'Unplug':c.eventType==='Ended'&&c.triggerReason==='ResetCommand'&&c.stoppedReason==='ImmediateReset'?'Reset':null;if(!required||!p||p.resourceKind!==required||(required==='Reset'?p.kind!=='Command'||p.resetMode!=='Immediate':p.kind!=='ManualStep'))fail('ORIGINAL_PRODUCER_SEMANTICS');return;}
  if(s.sender==='CSMS'){const controls:Record<string,string>={Reset:'Reset',ChangeAvailability:'Availability',GetVariables:'ReadSettings',SetVariables:'WriteSettings'};if(!p||p.kind!=='Command'||controls[s.action]!==p.resourceKind||s.controlAlias!==p.claimAlias||s.wireEpoch!==p.originEpoch||s.event!==null||a!==null)fail('ORIGINAL_PRODUCER_SEMANTICS');return;}
  if(s.controlAlias!==null)fail('ORIGINAL_PRODUCER_SEMANTICS');
  if(s.event){if(s.action!=='TransactionEvent'||!p||a!==null)fail('ORIGINAL_PRODUCER_SEMANTICS');return;}
  const valid=s.action==='BootNotification'?(a==='PowerUpBoot'&&!p||a===null&&p?.kind==='Command'&&p.resourceKind==='Reset'):s.action==='Heartbeat'?a==='Heartbeat'&&!p:s.action==='Authorize'?a===null&&p?.kind==='ManualStep'&&p.resourceKind==='Authorize':s.action==='StatusNotification'?(a==='InitialStatus'&&!p||a===null&&!!p&&(p.kind==='Command'&&['Reset','Availability'].includes(p.resourceKind)||p.kind==='ManualStep'&&['Plug','Unplug','BeginCharging','Reconnect'].includes(p.resourceKind))):false;if(!valid)fail('ORIGINAL_PRODUCER_SEMANTICS');
 }

 /** Trusted historical integrity only. Caller must already authorize current work in this exact execution scope.
  * Does not check former authors live, insert/backfill, register a grant or stage a write. */
 async readOriginalBinding(tx:Transaction,kind:Subject['kind'],id:string):Promise<Binding>{if(!['TransactionCore','WireIdentity'].includes(kind)||typeof id!=='string'||!/^[A-Za-z0-9:_.-]{1,128}$/.test(id))fail('ORIGINAL_PRODUCER_SUBJECT_MISMATCH');const c=this.context(tx);return this.binding(tx,kind,id,c);}
}
