/** Controlled SQL/auth/actor only; source schemas are synthetic, never selected-validator proof. */
import {SourceFixture} from '../device201_session_source/fixture';
import {clone} from '../device201_source/fixture';
import {freeze} from '../../../apps/api/device201/types';
import type {RuntimeTicket} from '../../../apps/api/device201/runtime-ports';
import type {OwnedRuntimeBinding} from '../../../apps/api/device201/owned-runtime';
import {PgExecutionTransactions,type ExecutionScope} from '../../../apps/api/device201/authority/execution';
import {PgOwnedDeviceIdentityLoader} from '../../../apps/api/device201/identity-owned';
export class IdentityFixture extends SourceFixture{
 readonly classification='ControlledFixture';entries=new Map<string,any>();insertMetadata=0;insertPayload=0;entryReads=0;actorCalls=0;wire=0;actorState='Connecting';actorRevision=1;transport:any=null;monotonic=100;afterEntryRead:((n:number)=>void)|null=null;onCommit:(()=>void)|null=null;
 readonly runtimeTicket:RuntimeTicket;readonly owned:OwnedRuntimeBinding;readonly clock:any;
 constructor(){super();this.repository.rows.runtime={...this.repository.rows.runtime!,phase:'Connecting',revision:1};const p:any=this.repository.rows.payload;
  this.runtimeTicket=freeze({...this.ticket,classification:'RetainedPort',runtimeRevision:1,initialWireEpoch:0,initialControlOrdinal:0,source:clone(p),validator:clone(p.validator),baseFixture:clone(p.sourceFixture),logicalEpoch:p.sourceFixture.logicalEpoch,modelMetadata:clone(p.chargingStation),identityAliases:clone(p.identityAliases),runDeadlineMonotonicMs:299100});
  const exact=(t:any)=>{this.actorCalls++;if(t!==this.runtimeTicket)throw Object.assign(Error('controlled actor'),{code:'ORIGINAL_RUNTIME_REFERENCE_REQUIRED'});};
  this.owned={classification:'OwnedRuntime',original:()=>this.runtimeTicket,assertOriginal:exact,snapshot:(t:any)=>{exact(t);return {context:this.ticket.context,executionFence:this.ticket.executionFence,sourceFingerprint:this.ticket.sourceFingerprint,runtimeRevision:this.actorRevision,transport:this.transport,status:{state:this.actorState,wireEpoch:this.wire}};}} as any;
  this.clock={monotonicNowMs:()=>this.monotonic};const query=this.client.query.bind(this.client);let saved:any[]=[];
  this.client.query=async(sql:string,args:any[]=[])=>{
   if(sql.includes('LEFT JOIN LATERAL')){this.queries.push(sql);this.entryReads++;const selected=sql.includes('jsonb_to_recordset')?JSON.parse(args[3]):null;const rows=[...this.entries.values()].filter(row=>selected?selected.some((ref:any)=>ref.kind===row.kind&&ref.id===row.id):args[3]===null||row.kind===args[3]).map(row=>({...clone(row),bytes:row.byteLength}));this.afterEntryRead?.(this.entryReads);return {rows};}
   if(sql==='BEGIN')saved=clone([...this.entries]);
   if(sql.startsWith('INSERT INTO evlab.device201_entry_metadata')){this.queries.push(sql);this.insertMetadata++;const key=args[3]+':'+args[4];if(this.entries.has(key))throw Error('controlled duplicate');this.entries.set(key,{kind:args[3],id:args[4],epoch:args[5],fingerprint:args[6],semantics:args[7],byteLength:args[8],payload:null});return {rows:[],rowCount:1};}
   if(sql.startsWith('INSERT INTO evlab.device201_entry_payloads')){this.queries.push(sql);this.insertPayload++;const row=this.entries.get(args[3]+':'+args[4]);if(!row)throw Error('controlled missing metadata');row.payload=JSON.parse(args[5]);return {rows:[],rowCount:1};}
   if(sql.includes('SELECT m.kind,m.id,m.epoch,m.fingerprint,m.semantics')){this.queries.push(sql);this.entryReads++;const row=this.entries.get(args[3]+':'+args[4]),join=sql.includes(' JOIN evlab.device201_entry_payloads')&&!sql.includes('LEFT JOIN');const rows=row&&(!join||row.payload!==null)?[{...clone(row),bytes:row.byteLength}]:[];this.afterEntryRead?.(this.entryReads);return {rows};}
   if(sql.startsWith('INSERT INTO evlab.device201_source_faults')){this.queries.push(sql);return {rows:[{execution_fence:this.ticket.executionFence}],rowCount:1};}
   const result=await query(sql,args);if(sql==='ROLLBACK')this.entries=new Map(saved);if(sql==='COMMIT')this.onCommit?.();return result;
  };
 }
 loader(catalog:any=this.catalog){return new PgOwnedDeviceIdentityLoader(this.database,this.owned,this.clock,catalog);}
 async scoped<T>(body:(scope:ExecutionScope)=>Promise<T>){return new PgExecutionTransactions(this.database,this.catalog).active(this.runtimeTicket,{classification:'OwnedRuntime',assertCurrent:async()=>{throw Error('NO_WIRE_CHECK');},checkFresh:()=>{if(this.actorState==='Blocked')throw Object.assign(Error('controlled actor'),{code:'CONTROLLED_ACTOR_STALE'});}},{kind:'Session',wireEpoch:null},body);}
 resetObservation(){this.queries=[];this.final=false;this.sourceReads=0;this.finalSourceReads=0;this.entryReads=0;}
}
