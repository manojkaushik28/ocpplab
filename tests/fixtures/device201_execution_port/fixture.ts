/** Actual claim/identity/actor/execution classes; explicitly controlled SQL/auth only. Stop before socket. */
import {BootstrapFixture} from '../device201_bootstrap/fixture';
import {clone} from '../device201_source/fixture';
import {authFixture} from '../device201_session_source/auth_fixture';
import {Ocpp201Validation} from '../../../apps/api/ocpp201_validation';
import {Device201Validation} from '../../../apps/api/device201/profile';
import {PgRuntimeExecution,type RuntimeExecutionEvidence} from '../../../apps/api/device201/runtime-execution';
import {PgOwnedDeviceIdentityLoader} from '../../../apps/api/device201/identity-owned';
import {createOwnedRuntimeBinding} from '../../../apps/api/device201/owned-runtime';
import {LiveClock} from '../../../apps/api/device201/runtime-primitives';
import {AsyncDeviceRuntime} from '../../../apps/api/device201/runtime';
import {hash,canonical} from '../../../apps/api/device201/source/policy';
import {anchorOf} from '../../../apps/api/device201/authority/authority';
import {SourceFault,type StoredRow} from '../../../apps/api/device201/source/types';
import type {RuntimeTicket} from '../../../apps/api/device201/runtime-ports';
export class Fixture extends BootstrapFixture{
 readonly validation:Device201Validation;readonly clock:LiveClock;readonly owned=createOwnedRuntimeBinding();readonly identity:PgOwnedDeviceIdentityLoader;readonly port:PgRuntimeExecution;readonly actor:AsyncDeviceRuntime;
 entries=new Map<string,StoredRow>();reserved:string|null=null;connected:string|null=null;released:string|null=null;quality='Observed';occupied=0;peak=0;reservations=0;capacityReads=0;depth=0;nested=0;boundReads=0;socketPortCalls=0;helperAllowed=true;enteredOpening=false;atSlotFence:(()=>void)|null=null;
 constructor(){super();const root=process.env.EVLAB_ROOT??process.cwd(),base=new Ocpp201Validation(root+'/.local/ocpp201-runtime/artifacts');this.validation=new Device201Validation(base,root,root+'/docs/standards/ocpp201-device-action-selection.json');const rows=this.repository.rows,payload=rows.payload as any;
  payload.validator={buildId:base.provenance.buildId,manifestSha256:base.provenance.manifestSha256,schemas:this.validation.schemaSources};const fp=hash(payload);rows.admissionFingerprint=rows.metadataFingerprint=rows.payloadFingerprint=fp;(this as any).ticket={...this.ticket,sourceFingerprint:fp};const s={...this.original.snapshot,sourceFingerprint:fp};(this as any).original={...this.original,snapshot:s,anchor:anchorOf(s),fingerprint:hash(s)};
  this.clock=new LiveClock(payload.sourceFixture.logicalEpoch);
  const query=this.client.query;let saved:any=null,fences=0;
  this.client.query=async(sql:string,args:any[]=[])=>{
   if(sql==='BEGIN'){if(this.depth){this.nested++;throw new SourceFault('NESTED_TRANSACTION');}this.depth=1;fences=0;saved=clone({reserved:this.reserved,connected:this.connected,released:this.released,occupied:this.occupied,peak:this.peak,entries:[...this.entries]});}
   if(sql.includes('active_run_fence')){this.queries.push(sql);fences++;if(fences===2&&this.enteredOpening)this.atSlotFence?.();return {rows:[{active:true}]};}
   if(sql==='COMMIT'||sql==='ROLLBACK'){this.depth=0;if(sql==='ROLLBACK'&&saved){this.reserved=saved.reserved;this.connected=saved.connected;this.released=saved.released;this.occupied=saved.occupied;this.peak=saved.peak;this.entries=new Map(saved.entries);}}
   if(sql.startsWith('SELECT s.fence,s.state,s.quality')){this.queries.push(sql);return {rows:[{fence:'fence-1',state:'Executing',quality:this.quality,station_id:this.ticket.context.stationId,reserved:this.reserved,connected:this.connected,online_released_at:this.released}]};}
   if(sql.startsWith('SELECT count(*)::int AS n FROM evlab.run_reservations')){this.queries.push(sql);this.capacityReads++;return {rows:[{n:this.occupied}]};}
   if(sql.startsWith('UPDATE evlab.run_reservations SET online_reserved_at')){this.queries.push(sql);if(this.reserved||this.released)return {rows:[],rowCount:0};this.reserved=new Date(this.now).toISOString();this.occupied++;this.reservations++;return {rows:[],rowCount:1};}
   if(sql.startsWith('UPDATE evlab.run_reservations SET online_connected_at')){this.queries.push(sql);this.connected??=new Date(this.now).toISOString();return {rows:[],rowCount:1};}
   if(sql.startsWith('INSERT INTO evlab.capacity_peaks')){this.queries.push(sql);this.peak=Math.max(this.peak,args[1]);return {rows:[],rowCount:1};}
   if(sql.startsWith('SELECT m.kind,m.id,m.epoch,m.fingerprint')){const selected=sql.includes('jsonb_to_recordset')?new Set((JSON.parse(args[3]) as {kind:string;id:string}[]).map(r=>r.kind+':'+r.id)):null;const records=[...this.entries.values()].filter(x=>selected?selected.has(x.kind+':'+x.id):!args[3]||x.kind===args[3]).filter(x=>selected||!args[4]||x.id===args[4]);return {rows:clone(records.map(r=>({...r,bytes:r.byteLength})))};}
   if(sql.startsWith('INSERT INTO evlab.device201_entry_metadata')){this.queries.push(sql);const [, , ,kind,id,epoch,fingerprint,semantics,byteLength]=args;this.entries.set(kind+':'+id,{kind,id,epoch,fingerprint,semantics,byteLength,payload:null});return {rows:[],rowCount:1};}
   if(sql.startsWith('INSERT INTO evlab.device201_entry_payloads')){this.entries.get(args[3]+':'+args[4])!.payload=JSON.parse(args[5]);return {rows:[],rowCount:1};}
   if(sql.startsWith('INSERT INTO evlab.device201_source_faults')){this.queries.push(sql);return {rows:[{execution_fence:'fence-1'}],rowCount:1};}
   const value=await query(sql,args);if(sql.startsWith('SELECT r.created_by')){value.rows[0].online_reserved_at=this.reserved;value.rows[0].online_released_at=this.released;value.rows[0].online_count=this.occupied;value.rows[0].quality=this.quality;}return value;
  };
  this.identity=new PgOwnedDeviceIdentityLoader(this.database,this.owned,this.clock,this.catalog);
  const evidence:RuntimeExecutionEvidence={assertOfflineMeter:async()=>{throw new SourceFault('OFFLINE_EVIDENCE_NOT_QUALIFIED');},assertOpenPredecessor:async(scope,ticket,opening)=>{this.enteredOpening=true;if(!this.helperAllowed)throw new SourceFault('OPEN_PREDECESSOR_UNQUALIFIED');if(opening.purpose.kind!=='Initial'||!opening.connection.identityBindingSource)throw new SourceFault('CONTROLLED_SUCCESSOR_UNAVAILABLE');await this.identity.requireOriginal(scope,ticket,opening.connection.identityBindingSource);opening.assertLive();return {predecessor:null,checkFresh:()=>opening.assertLive()};},assertReady:async()=>{throw new SourceFault('READY_EVIDENCE_NOT_QUALIFIED');},assertTransition:async()=>{throw new SourceFault('TRANSITION_EVIDENCE_NOT_QUALIFIED');}};
  this.port=new PgRuntimeExecution({database:this.database,input:this.ticket,validation:this.validation,clock:this.clock,owned:this.owned,evidence,catalog:this.catalog});
  const no=async()=>{this.socketPortCalls++;throw new SourceFault('UNQUALIFIED_WIRE_TEST_PORT');};
  const ports:any={execution:this.port,identity:{bind:(t:RuntimeTicket)=>this.identity.bind(t),assertBound:async(t:RuntimeTicket,binding:any)=>{await this.identity.assertBound(t,binding);if(++this.boundReads>=2)throw new SourceFault('STOP_BEFORE_SOCKET');}},boundCurrent:{assertCurrent:async(t:RuntimeTicket,binding:any,subject:any)=>{await this.port.assertCurrent(t,subject);await ports.identity.assertBound(t,binding);}},clock:this.clock,source:{observe:no},effects:{reserve:no},cleanup:{begin:no},commands:{reserve:no},steps:{claim:no,enter:no},stepAuthority:{assert:no,assertRequests:no},authority:{assert:no},diagnostics:{record:no},connection:{}};
  this.actor=new AsyncDeviceRuntime(ports,this.validation);this.port.bindRuntime(this.actor);
 }
 async start(){return this.actor.start();}
 setupRegistry(){authFixture.alive.clear();authFixture.expires.clear();authFixture.alive.set('creator',true);authFixture.expires.set('creator',this.now+600000);authFixture.afterAwait=null;}
}
