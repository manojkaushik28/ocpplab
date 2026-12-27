/** Controlled SQL-client double. No PostgreSQL, real authentication or owned transport proof. */
import {Fixture,CONTEXT,clone} from '../device201_source/fixture';
import {SqlEffectPort,type EffectTransactions} from '../../../apps/api/device201/effects/postgres';
import type {RuntimeTicket,EffectReservation,LocalStateObservation} from '../../../apps/api/device201/runtime-ports';
import {SourceFault,type StoredRow} from '../../../apps/api/device201/source/types';
import {hash,canonical} from '../../../apps/api/device201/source/policy';
import {freeze,type Command,type SourceRef} from '../../../apps/api/device201/types';
import {wireCommand} from '../../../apps/api/device201/reference';
import {VariableModel} from '../../../apps/api/device201/model';
const retained=(ref:SourceRef):SourceRef=>({...ref,classification:'RetainedPort'});
export class EffectFixture{
 source=new Fixture();records:any[]=[];denied=new Set<string>();wireEpoch=1;rechecks=0;afterQuery:(()=>void)|null=null;origins:{coreId:string;epoch:number;wireEpoch:number}[]=[];
 client={query:async(sql:string,args:any[])=>{
  let result:any;
  if(sql.startsWith('SELECT m.*,p.payload FROM evlab.device201_effect_metadata'))result={rows:clone(this.records.filter(r=>args[3]===null||r.effect_id===args[3]).sort((a,b)=>a.ordinal-b.ordinal))};
  else if(sql.startsWith('INSERT INTO evlab.device201_effect_metadata')){const [, , ,id,effect_id,control_alias,origin_epoch,execution_fence,source_fingerprint,record_kind,ordinal,fingerprint,state_fingerprint,disposition]=args;this.records.push({id,effect_id,control_alias,origin_epoch,execution_fence,source_fingerprint,record_kind,ordinal,fingerprint,state_fingerprint,disposition,payload:null});result={rowCount:1,rows:[]};}
  else if(sql.startsWith('INSERT INTO evlab.device201_effect_payloads')){const row=this.records.find(r=>r.id===args[3]);if(!row)throw Error('fixture metadata missing');row.payload=JSON.parse(args[4]);result={rowCount:1,rows:[]};}
  else throw Error('unhandled controlled SQL statement');
  this.afterQuery?.();return result;
 }};
 ticket:RuntimeTicket;
 constructor(){const s=this.source.repository.rows.payload as any;this.ticket=freeze({context:CONTEXT,executionFence:'fence-1',sourceFingerprint:hash(s),classification:'RetainedPort',runtimeRevision:2,initialWireEpoch:1,initialControlOrdinal:0,source:s,validator:s.validator,baseFixture:s.sourceFixture,logicalEpoch:s.sourceFixture.logicalEpoch,modelMetadata:s.chargingStation,identityAliases:s.identityAliases,runDeadlineMonotonicMs:300000});}
 repository:EffectTransactions={classification:'RetainedPort',resolveOrigin:async(t,controlId)=>{const c=this.source.repository.commands.get(controlId);if(!c)throw new SourceFault('ORIGINAL_COMMAND_MISSING');return {coreId:controlId,epoch:c.epoch};},active:async(t,origin,subject,body)=>{const wireEpoch=subject.wireEpoch;
  const snapshot=clone(this.records);this.origins.push({...origin,wireEpoch});try{return await this.source.repository.atomic(CONTEXT,'fence-1',async original=>{
   const check=async()=>{this.rechecks++;const c=this.source.repository.commands.get(origin.coreId);if(!c||c.epoch!==origin.epoch||this.denied.has(c.ownerPrincipal)||wireEpoch!==this.wireEpoch)throw new SourceFault('CURRENT_AUTHORITY_UNAVAILABLE');};
   const tx={...original,authority:{kind:'PostgreSQL',client:this.client},classification:'RetainedPort'} as any,tails:(()=>void)[]=[];await check();const result=await body({client:this.client as any,source:tx,recheck:check,beforeCommit:fn=>tails.push(fn)});await check();for(const tail of tails)tail();return result;
  });}catch(error){this.records=snapshot;throw error;}
 }};
 actorModel=this.model();actorAvailability={Station:'Operative',Evse:'Operative',Connector:'Operative'};actorPhase='Ready';
 effects=new SqlEffectPort(this.repository,{classification:'OwnedRuntime',current:()=>this.wireEpoch,actualState:(ticket,kind)=>({context:ticket.context,executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint,wireEpoch:this.wireEpoch,phase:this.actorPhase,kind,actualState:kind==='Model'?clone(this.actorModel):kind==='Availability'?clone(this.actorAvailability):{wireEpoch:this.wireEpoch,registration:'Accepted',status:'Available'}})});
 async prepare(command:Command,alias='control-1',owner='original-owner'){
  const core=await this.source.core(command,alias,owner),wire=wireCommand(command),raw='raw-'+alias;
  await this.source.store.registerAllocatedWire(raw,wire.action,1,'CSMS',wire.payload,{coreId:alias,epoch:1});const binding=await this.source.store.bindAllocatedControl(core,raw,wire.action,wire.payload);
  const received=(await this.source.store.observe(this.source.observation(wire.action,raw,wire.payload,{role:'Station',direction:'Inbound'}))).source;
  return {origin:{coreId:alias,epoch:1},wire,raw,binding,received:retained(received)};
 }
 async reply(prepared:Awaited<ReturnType<EffectFixture['prepare']>>,payload:any){await this.source.store.recordReplyPlan(prepared.binding,payload);const ref=(await this.source.store.observe(this.source.observation(prepared.wire.action,prepared.raw,payload,{role:'Station',direction:'Outbound',type:3}))).source;return retained(ref);}
 async settings(value=true){const p=await this.prepare({kind:'WriteSettings',items:[{setting:'IndicatorEnabled',value}]}),effect=await this.effects.reserve(this.ticket,p.origin,'Settings',{received:p.received,replyWritten:null});return {...p,effect};}
 model(){return new VariableModel({append:async(kind,id,p)=>({kind,id,fingerprint:hash(p),classification:'VolatileFixture'})}).snapshot();}
 observed(state:any,received:SourceRef):LocalStateObservation{return {kind:'Model',actualState:state,actualStateFingerprint:hash(state),sources:[received]};}
 async intent(kind:string,id:string,payload:any){const ref=await this.source.store.append(kind,id,payload);return retained(ref);}
 async appliedSettings(){const p=await this.settings(),before=await this.effects.observeState(this.ticket,p.effect,this.observed(this.model(),p.received)),state=clone(this.model());state.revision++;state.values[0].configuredActual='true';state.values[0].effectiveRuntime='true';const intent=await this.intent('ModelCommit','control-1:settings',{revision:2,changes:[{alias:'IndicatorEnabled',before:'false',after:'true'}]});this.actorModel=clone(state);const observation={kind:'ModelApplied' as const,actualState:state,actualStateFingerprint:hash(state),sources:[p.received],intent,wireEpoch:1};const applied=await this.effects.observeApplied(this.ticket,p.effect,observation),after=await this.effects.observeState(this.ticket,p.effect,this.observed(state,p.received)),response=await this.reply(p,{setVariableResult:[{...p.wire.payload.setVariableData[0],attributeStatus:'Accepted'}].map(({attributeValue,...item})=>item)});return {...p,before,after,response,applied,observation};}
 tamperPrivate(id:string){this.records.find(r=>r.id===id).payload=null;}
 deleteSource(ref:SourceRef){this.source.repository.records.delete(ref.kind+':'+ref.id);}
 row(ref:SourceRef){return this.records.find(r=>r.id===ref.id);}
}
