/** Private one-use identity loader. Retained metadata never contains raw wire identities or seed. */
import {LocalOcpp201Identities} from '../identity201';
import {sameContext,freeze,type SourceRef} from './types';
import type {OwnedRuntimeBinding} from './owned-runtime';
import type {PrivateIdentityLoader,PrivateIdentityBinding,RuntimeTicket} from './runtime-ports';
import type {Ocpp201Clock} from '../../../packages/contracts/ocpp201_runtime';
import type {DatabaseFactory} from './source/postgres';
import {SourceFault,type StoredRow} from './source/types';
import {admissionSealRows,canonical,hash,source,closed,requireSourceRef} from './source/policy';
import {PgExecutionTransactions,type ExecutionScope,type ExecutionEpochGuard} from './authority/execution';
import {compiledCatalog} from './authority/authority';
import type {CatalogPort,Ticket} from './authority/ports';

export interface PrivateIdentityEvidencePort {
 readonly classification:'RetainedPort';
 /** Check-only original private identity source on the caller's same execution transaction. */
 requireOriginal(scope:ExecutionScope,ticket:RuntimeTicket,reference:SourceRef):Promise<void>;
}
export interface PrivateIdentitySourceEvidencePort {
 readonly classification:'RetainedPort';
 /** Original retained identity-source integrity only. Never a current cursor or wire grant. */
 requireSourceIntegrity(scope:ExecutionScope,ticket:RuntimeTicket,reference:SourceRef):Promise<void>;
}
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
const runtimePhase=(state:string)=>['Ready','Resetting','Disconnecting'].includes(state)?'Ready':'Connecting';
/** Private check-only observer, not a source/authority/permission receipt. */
export type OriginalBoundFinalObserver=Readonly<{assertFinal:()=>void;close:()=>void}>;
type IdentityReadRegistration={ticket:RuntimeTicket;first:boolean;tail:()=>void;phase:'Registered'|'Reading'|'Complete'|'Failed';observerIssued:boolean};
export class PgOwnedDeviceIdentityLoader implements PrivateIdentityLoader,PrivateIdentityEvidencePort,PrivateIdentitySourceEvidencePort {
 readonly classification='RetainedPort' as const;
 private readonly execution:PgExecutionTransactions;
 private attempted=false;private binding:PrivateIdentityBinding|null=null;
 private readers=new WeakMap<ExecutionScope,IdentityReadRegistration>();
 private boundReaders=new WeakMap<ExecutionScope,PrivateIdentityBinding>();
 private integrityReaders=new WeakSet<ExecutionScope>();
 constructor(database:DatabaseFactory,private readonly owned:OwnedRuntimeBinding,private readonly clock:Ocpp201Clock,catalog:CatalogPort=compiledCatalog){
  if(owned?.classification!=='OwnedRuntime'||typeof owned.original!=='function'||typeof owned.assertOriginal!=='function'||typeof owned.snapshot!=='function'||typeof clock?.monotonicNowMs!=='function')fail('MANDATORY_PRIVATE_IDENTITY_PORT');
  this.execution=new PgExecutionTransactions(database,catalog);
 }
 private current(ticket:RuntimeTicket,first=false){
  if(ticket!==this.owned.original()||ticket.classification!=='RetainedPort')fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');noReturn(this.owned.assertOriginal(ticket));
  const s=this.owned.snapshot(ticket),now=this.clock.monotonicNowMs();
  if(!Number.isFinite(now)||now<0||!Number.isFinite(ticket.runDeadlineMonotonicMs)||now>=ticket.runDeadlineMonotonicMs||!sameContext(s.context,ticket.context)||s.executionFence!==ticket.executionFence||s.sourceFingerprint!==ticket.sourceFingerprint||!['Connecting','Ready','Resetting','Disconnecting','Disconnected'].includes(s.status.state))fail('ORIGINAL_PRIVATE_IDENTITY_RUNTIME_UNAVAILABLE');
  if(first&&(s.status.state!=='Connecting'||s.status.wireEpoch!==0||s.runtimeRevision!==1||s.transport!==null))fail('PRIVATE_IDENTITY_BEFORE_FIRST_SOCKET_REQUIRED');
  return s;
 }
 private epochs(ticket:RuntimeTicket,first=false):ExecutionEpochGuard{
  const check=(t:Ticket,wire:number|null)=>{
   if(wire!==null||!sameContext(t.context,ticket.context)||t.executionFence!==ticket.executionFence||t.sourceFingerprint!==ticket.sourceFingerprint)fail('PRIVATE_IDENTITY_METADATA_ONLY');this.current(ticket,first);
  };
  return {classification:'OwnedRuntime',assertCurrent:async()=>{fail('PRIVATE_IDENTITY_METADATA_ONLY');},checkFresh:(t,wire)=>{check(t,wire);}};
 }
 private body(ticket:RuntimeTicket){return freeze({format:'local-device201-private-identity-binding@1',context:{...ticket.context},executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint,identitySeedFingerprint:(ticket.source as any)?.identitySeedFingerprint,aliasesFingerprint:hash(ticket.identityAliases)});}
 private async sourceSeed(scope:ExecutionScope,ticket:RuntimeTicket,first=false){
  if(scope.source.authority.kind!=='PostgreSQL'||scope.source.authority.client!==scope.client)fail('SAME_IDENTITY_EXECUTION_TRANSACTION_REQUIRED');
  this.current(ticket,first);const rows=await scope.source.loadAdmission();this.current(ticket,first);const seal=admissionSealRows(rows,ticket.context);
  if(hash(seal)!==ticket.sourceFingerprint||hash(seal.identityAliases)!==hash(ticket.identityAliases)||seal.identitySeedFingerprint!==(ticket.source as any)?.identitySeedFingerprint||typeof rows.identitySeed!=='string')fail('ORIGINAL_PRIVATE_IDENTITY_SOURCE_CHANGED');
  return {rows,seed:rows.identitySeed};
 }
 private async originalSeed(scope:ExecutionScope,ticket:RuntimeTicket,first=false){
  const {rows,seed}=await this.sourceSeed(scope,ticket,first),actor=this.current(ticket,first);
  const phase=runtimePhase(actor.status.state);
  if(!rows.runtime||rows.runtime.executionFence!==ticket.executionFence||rows.runtime.revision!==actor.runtimeRevision||rows.runtime.phase!==phase)fail('ORIGINAL_PRIVATE_IDENTITY_CURSOR_MISMATCH');
  const revision=rows.runtime.revision,retainedPhase=rows.runtime.phase;
  const tail=()=>{const fresh=this.current(ticket,first);if(fresh.runtimeRevision!==revision||runtimePhase(fresh.status.state)!==retainedPhase)fail('ORIGINAL_PRIVATE_IDENTITY_CURSOR_MISMATCH');};tail();return {seed,tail};
 }
 private async bindingRow(scope:ExecutionScope,ticket:RuntimeTicket,reference:SourceRef){
  requireSourceRef(reference,'RetainedPort');const expected=this.body(ticket);
  if(reference.kind!=='PrivateIdentityBinding'||reference.id!=='identity'||reference.fingerprint!==hash(expected))fail('ORIGINAL_PRIVATE_IDENTITY_REFERENCE_REQUIRED');
  const row=await scope.source.get('PrivateIdentityBinding','identity');
  if(!row)fail('ORIGINAL_PRIVATE_IDENTITY_BINDING_MISSING');source(row,'RetainedPort');closed(row.payload,['format','context','executionFence','sourceFingerprint','identitySeedFingerprint','aliasesFingerprint']);
  if(row.epoch!==null||row.semantics!=='PrivateBinding'||row.fingerprint!==reference.fingerprint||canonical(row.payload)!==canonical(expected))fail('ORIGINAL_PRIVATE_IDENTITY_BINDING_CHANGED');
 }
 private async read(scope:ExecutionScope,ticket:RuntimeTicket,reference:SourceRef,first=false){
  const original=await this.originalSeed(scope,ticket,first);await this.bindingRow(scope,ticket,reference);original.tail();
  return original.tail;
 }
 private register(scope:ExecutionScope,ticket:RuntimeTicket,reference:SourceRef,initial:()=>void,first=false){
  if(this.readers.has(scope))return;const registration:IdentityReadRegistration={ticket,first,tail:initial,phase:'Registered',observerIssued:false};this.readers.set(scope,registration);
  scope.beforeCommit({afterFenceWait:async()=>{
   if(registration.phase==='Failed'||registration.phase==='Reading'){registration.phase='Failed';fail('ORIGINAL_IDENTITY_FINAL_READ_FAILED');}registration.phase='Reading';
   try{const tail=await this.read(scope,ticket,reference,first);if(registration.phase!=='Reading')fail('ORIGINAL_IDENTITY_FINAL_READ_FAILED');noReturn(tail());if(registration.phase!=='Reading')fail('ORIGINAL_IDENTITY_FINAL_READ_FAILED');registration.tail=tail;registration.phase='Complete';}catch(error){registration.phase='Failed';throw error;}
  },checkFresh:()=>{if(registration.phase==='Failed')fail('ORIGINAL_IDENTITY_FINAL_READ_FAILED');noReturn(registration.tail());}});
 }
 /** Observe ONLY the original registered full-reader hook in this exact bound scope. */
 observeBoundFinal(scope:ExecutionScope,ticket:RuntimeTicket,binding:PrivateIdentityBinding):OriginalBoundFinalObserver{
  const check=()=>{if(!this.binding||binding!==this.binding||binding.identities!==this.binding.identities||this.boundReaders.get(scope)!==binding)fail('ORIGINAL_PRIVATE_IDENTITY_BINDING_REQUIRED');this.current(ticket);};check();
  const registration=this.readers.get(scope);if(!registration||registration.ticket!==ticket||registration.first)fail('ORIGINAL_IDENTITY_FINAL_REGISTRATION_REQUIRED');if(registration.observerIssued)fail('ORIGINAL_IDENTITY_FINAL_OBSERVER_ALREADY_ISSUED');registration.observerIssued=true;let open=true;
  return Object.freeze({assertFinal:()=>{if(!open)fail('ORIGINAL_IDENTITY_FINAL_OBSERVER_CLOSED');check();if(registration.phase!=='Complete')fail('ORIGINAL_IDENTITY_FINAL_READ_INCOMPLETE');noReturn(registration.tail());},close:()=>{open=false;}});
 }
 async bind(ticket:RuntimeTicket):Promise<PrivateIdentityBinding>{
  if(this.attempted)fail('PRIVATE_IDENTITY_BIND_ALREADY_ATTEMPTED');this.attempted=true;this.current(ticket,true);
  const value=await this.execution.active(ticket,this.epochs(ticket,true),{kind:'Session',wireEpoch:null},async scope=>{
   const original=await this.originalSeed(scope,ticket,true);if(await scope.source.get('PrivateIdentityBinding','identity'))fail('PRIVATE_IDENTITY_BIND_ALREADY_RETAINED');original.tail();
   const payload=this.body(ticket),encoded=canonical(payload),row:StoredRow={kind:'PrivateIdentityBinding',id:'identity',epoch:null,fingerprint:hash(payload),semantics:'PrivateBinding',byteLength:Buffer.byteLength(encoded),payload};
   await scope.source.insert(row);const reference=source(row,'RetainedPort'),tail=await this.read(scope,ticket,reference,true);this.register(scope,ticket,reference,tail,true);
   return Object.freeze({identities:new LocalOcpp201Identities(original.seed,ticket.identityAliases),source:freeze(reference)});
  });
  this.current(ticket,true);this.binding=value;return value;
 }
 async assertBound(ticket:RuntimeTicket,binding:PrivateIdentityBinding){
  if(!this.binding||binding!==this.binding||binding.identities!==this.binding.identities)fail('ORIGINAL_PRIVATE_IDENTITY_BINDING_REQUIRED');this.current(ticket);
  await this.execution.active(ticket,this.epochs(ticket),{kind:'Session',wireEpoch:null},scope=>this.requireBound(scope,ticket,binding));
 }
 /** Exact original in-memory identity binding AND full retained source/cursor on SAME scope. */
 async requireBound(scope:ExecutionScope,ticket:RuntimeTicket,binding:PrivateIdentityBinding){
  const check=()=>{if(!this.binding||binding!==this.binding||binding.identities!==this.binding.identities)fail('ORIGINAL_PRIVATE_IDENTITY_BINDING_REQUIRED');this.current(ticket);};check();
  const previous=this.boundReaders.get(scope);if(previous&&previous!==binding)fail('ORIGINAL_PRIVATE_IDENTITY_BINDING_REQUIRED');
  await this.requireOriginal(scope,ticket,binding.source);check();
  if(!previous){this.boundReaders.set(scope,binding);scope.beforeCommit({afterFenceWait:async()=>{check();},checkFresh:check});}
 }
 async requireOriginal(scope:ExecutionScope,ticket:RuntimeTicket,reference:SourceRef){
  if(!this.binding||canonical(reference)!==canonical(this.binding.source))fail('ORIGINAL_PRIVATE_IDENTITY_BINDING_REQUIRED');
  const tail=await this.read(scope,ticket,reference);this.register(scope,ticket,reference,tail);
 }
 async requireSourceIntegrity(scope:ExecutionScope,ticket:RuntimeTicket,reference:SourceRef){
  if(!this.binding||canonical(reference)!==canonical(this.binding.source))fail('ORIGINAL_PRIVATE_IDENTITY_BINDING_REQUIRED');
  const read=async()=>{await this.sourceSeed(scope,ticket);await this.bindingRow(scope,ticket,reference);this.current(ticket);};await read();
  if(!this.integrityReaders.has(scope)){this.integrityReaders.add(scope);scope.beforeCommit({afterFenceWait:read,checkFresh:()=>{this.current(ticket);}});}
 }
}
