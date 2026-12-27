/** CONTROLLED private-owned intent/SQL/transaction boundaries; actual execution transition algorithm,
 * actual evidence readers and actual selected validator. No actor/socket/PG/IAM proof. */
import assert from 'node:assert/strict';
import {EvidenceLab} from '../device201_runtime_evidence/fixture';
import {selected} from '../device201_connection_sql/producer_fixture';
import {PgRuntimeExecution} from '../../../apps/api/device201/runtime-execution';
import {SourceFault} from '../../../apps/api/device201/source/types';
import {canonical,hash} from '../../../apps/api/device201/source/policy';
import type {OwnedRuntimeTransition} from '../../../apps/api/device201/runtime-transition-owned';
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
export class CasLab extends EvidenceLab{
 readonly classification='ControlledFixture';port:PgRuntimeExecution;intent:OwnedRuntimeTransition|null=null;calls=0;updates=0;commits=0;rollbacks=0;uncertain=false;afterUpdate:(()=>void)|null=null;beforeFence:(()=>void)|null=null;beforeFresh:(()=>void)|null=null;reserved='2026-12-26T00:00:00.000Z';connected:string|null=null;sourceDeleted=false;finalViews:{actor:number;db:number;phase:string}[]=[];
 constructor(){super();const owned=(this.helper as any).ports.owned;owned.bind=()=>{throw Error('controlled CAS must not claim actor bootstrap');};owned.assertOriginal=(t:any)=>assert.equal(t,this.f.t);
  this.port=new PgRuntimeExecution({database:async()=>{throw Error('controlled transaction fixture only');},input:this.f.t,validation:selected,clock:{monotonicNowMs:()=>this.mono,wallNowMs:()=>Date.parse(this.f.now)+this.mono,logicalNowIso:()=>this.f.t.logicalEpoch} as any,owned,evidence:this.helper});
  // Private test installation is explicitly a double. Initial20 separately qualifies actual claim/actor binding.
  (this.port as any).ticket=this.f.t;(this.port as any).firstSlot=this.f.reservation();
  (this.port as any).execution={active:async(t:any,epochs:any,initial:any,body:any)=>this.transaction(t,epochs,initial,body)};
 }
 async initial(){await this.ready();this.f.actorRevision=1;this.dbRevision=1;this.dbPhase='Connecting';this.intent=this.transitionIntent('Ready',{kind:'Initial'});return this;}
 private async transaction(t:any,epochs:any,initial:any,body:any){this.calls++;assert.equal(t,this.f.t);const saved={revision:this.dbRevision,phase:this.dbPhase,rows:clone([...this.f.l.rows]),connected:this.connected};const scope=this.scope(),client=scope.client,query=client.query,source=scope.source;let checking=false;
  const originalRequire=scope.require;scope.recheck=async()=>{await scope.require({kind:'Session',wireEpoch:initial.wireEpoch},'AfterAwait');};
  source.insert=async(row:any)=>{assert(!checking,'no writes during final checking');assert(!this.f.l.rows.has(row.kind+':'+row.id));this.f.l.rows.set(row.kind+':'+row.id,clone(row));};
  const load=source.loadAdmission;source.loadAdmission=async()=>{const rows=await load();if(this.sourceDeleted)rows.payload=null;return rows;};
  client.query=async(sql:string,args:any[]=[])=>{
   if(sql.startsWith('SELECT s.fence,s.state,s.quality'))return {rows:[{fence:t.executionFence,state:'Executing',quality:'Observed',station_id:t.context.stationId,reserved:this.reserved,connected:this.connected,online_released_at:null}]};
   if(sql.startsWith('UPDATE evlab.run_reservations SET online_connected_at')){assert(!checking);this.connected??='2026-12-26T00:00:12.000Z';return {rows:[],rowCount:1};}
   if(sql.startsWith('UPDATE evlab.device201_runtime_state')){assert(!checking);assert.equal(args[5],this.dbRevision);assert.equal(args[6],this.dbPhase);this.dbPhase=args[4];this.dbRevision++;this.updates++;this.afterUpdate?.();return {rows:[],rowCount:1};}
   return query(sql,args);
  };
  const tails:(()=>void)[]=[];scope.require=async(s:any,stage:any)=>{const tail=await originalRequire(s,stage);tails.push(tail);return tail;};
  try{await epochs.assertCurrent(client,t,initial.wireEpoch,'AfterAwait');await scope.require({kind:'Session',wireEpoch:initial.wireEpoch},'AfterAwait');await scope.require(initial,'AfterAwait');const value=await body(scope);checking=true;this.beforeFence?.();await scope.recheck();for(const hook of this.f.l.hooks){await hook.afterFenceWait();this.finalViews.push({actor:this.f.actorRevision,db:this.dbRevision,phase:this.dbPhase});}this.beforeFresh?.();for(const tail of tails)tail();for(const hook of this.f.l.hooks)hook.checkFresh();epochs.checkFresh(t,initial.wireEpoch,'BeforeCommit');this.commits++;if(this.uncertain)throw new SourceFault('COMMIT_UNCONFIRMED',true);return value;}
  catch(error){if(!(error as any).uncertain){this.dbRevision=saved.revision;this.dbPhase=saved.phase;this.f.l.rows=new Map(saved.rows);this.connected=saved.connected;this.rollbacks++;}throw error;}
  finally{client.query=query;this.f.l.active=false;}
 }
 async run(){if(!this.intent)throw Error('no controlled original intent');return this.port.transition(this.f.t,this.intent.expectedRevision,{phase:this.intent.target,wireEpoch:this.intent.wireEpoch,reason:'OWNED_RUNTIME_TRANSITION'});}
 stored(){return [...this.f.l.rows.values()].filter(r=>r.kind==='RuntimeTransition');}
}
