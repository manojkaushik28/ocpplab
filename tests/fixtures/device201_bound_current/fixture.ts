/** Controlled SQL/authority/owned facts. Actual execution/identity/source readers; no PG/native/OAuth proof. */
import assert from 'node:assert/strict';
import {GroupFixture,catalog,authFixture} from '../device201_current_pass/fixture';
import {BridgeFixture} from '../device201_runtime_authority/fixture';
import {clone} from '../device201_source/fixture';
import {PgExecutionTransactions} from '../../../apps/api/device201/authority/execution';
import {RetainedRuntimeBoundCurrent} from '../../../apps/api/device201/runtime-bound-current';
import {hash} from '../../../apps/api/device201/source/policy';
import type {RuntimeSubject} from '../../../apps/api/device201/runtime-ports';
export class BoundFixture extends GroupFixture{
 aliases=new Map<string,any>();mixed=false;defaultCatalog=false;slotLost=false;ownerReads:string[]=[];subjectReads:any[]=[];bindingReads=0;command:any;
 bound!:RetainedRuntimeBoundCurrent;boundExecution:any;boundIdentity:any;
 constructor(){super();const query=this.client.query.bind(this.client);this.client.query=async(sql:string,args:any[]=[])=>{
  const kind=args[3],r=this.originals.get('Command:'+args[4]);
  if(sql.startsWith('SELECT m.*,p.payload,')&&sql.includes(' AS original_request,')&&kind==='Command'){this.queries.push(sql);if(r){this.ownerReads.push(r.snapshot.principal);this.onOwnerRead?.(r.snapshot.principal);}return {rows:r?[{...r.authorityRow,original_request:r.request?clone(r.request):null}]:[]};}
  if(sql.includes('SELECT a.command_id::text')){this.queries.push(sql);const a=this.aliases.get(args[3]),row=a?this.originals.get('Command:'+a.id):null;return {rows:a&&a.epoch===args[4]&&row?[{id:a.id,control_alias:args[3],origin_epoch:a.epoch,authority_fingerprint:row.authorityRow.authority_fingerprint,request_fingerprint:row.snapshot.requestFingerprint,source_fingerprint:this.ticket.sourceFingerprint,execution_fence:this.ticket.executionFence,recorded:this.repository.rows.now}]:[]};}
  if(sql.includes('SELECT c.owner_principal')){this.queries.push(sql);const row=this.originals.get('Command:'+args[3]);return {rows:row?[{owner_principal:row.snapshot.principal,operation:row.snapshot.operation,source_fingerprint:this.ticket.sourceFingerprint,command_fingerprint:row.request?hash(row.request.command):null,command:row.request?clone(row.request.command):null,authority_reference:row.snapshot.authorityRef}]:[]};}
  return query(sql,args);
 };}
 async prepare(){await super.setup();this.command=BridgeFixture.prototype.add.call(this,'Command',{kind:'ReadSettings',items:[{setting:'OutputLimit'}]},'command-owner',1);this.aliases.set('control-1',{id:this.command.id,epoch:1});
  const fresh=()=>{this.owned.assertOriginal(this.runtimeTicket);if(this.closed||!this.pairOpen||this.slotLost||this.repository.rows.runtime?.revision!==this.actorRevision||this.repository.rows.runtime?.phase!=='Ready')throw Object.assign(Error('controlled current facts'),{code:'CONTROLLED_BOUND_CURSOR_OR_SLOT_LOST'});};
  this.boundExecution={withCurrentScope:async(t:any,subject:RuntimeSubject,body:any)=>{this.scopeCalls++;this.subjectReads.push(clone(subject));if(this.mode==='SkipBody')return;
   const version=this.version,wire=this.wire,rev=this.actorRevision,check=()=>{fresh();assert.equal(this.version,version);assert.equal(this.wire,wire);assert.equal(this.actorRevision,rev);};
   const epochs:any={classification:'OwnedRuntime',assertCurrent:async(_client:any,ticket:any,epoch:any)=>{assert.equal(ticket.sourceFingerprint,t.sourceFingerprint);assert.equal(epoch,wire);check();},checkFresh:()=>{check();}};
   const initial:any=subject.origin?{kind:'Command',binding:subject.origin,wireEpoch:wire}:{kind:'Session',wireEpoch:wire};
   const engine=new PgExecutionTransactions(this.database,this.defaultCatalog?undefined:catalog);
   return engine.active(t,epochs,initial,async scope=>{this.escaped=scope;this.scopedClients.push(scope.client);if(this.mixed)for(const resource of this.resources)await scope.require({kind:'ManualStep',reference:resource.original,wireEpoch:wire},'AfterAwait');
    const selected=this.mode==='ForeignClient'?{...scope,client:{}}:this.mode==='SkipHooks'?{...scope,beforeCommit:()=>{}}:scope;const value=await body(selected);if(this.mode==='Twice')await body(selected);return this.mode==='ReturnPermission'?true:value;
   });
  }};
  this.boundIdentity={requireBound:async(...args:any[])=>{this.bindingReads++;return this.identity.requireBound(...args);},observeBoundFinal:(...args:any[])=>this.identity.observeBoundFinal(...args)};
  this.bound=new RetainedRuntimeBoundCurrent(this.boundExecution,this.boundIdentity);this.resetObservation();this.scopeCalls=0;return this;
 }
 async boundRun(origin:any=null,binding=this.binding,stage:RuntimeSubject['stage']='AfterAwait'){return this.bound.assertCurrent(this.runtimeTicket,binding,{stage,wireEpoch:this.wire,origin});}
}
export {authFixture,catalog};
