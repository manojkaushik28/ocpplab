/** Private source execution binding to the one live actor. No route or default authority. */
import {sameContext,commandAuthorityBinding} from '../types';
import type {OwnedRuntimeBinding} from '../owned-runtime';
import type {RuntimeTicket} from '../runtime-ports';
import type {OwnedConnectionObservation} from '../runtime-connection-owned';
import type {ExecutionScope,ExecutionEpochGuard} from '../authority/execution';
import type {Ticket} from '../authority/ports';
import type {Client} from 'pg';
import type {SourceExecutionBinding} from './execution';
import {SourceFault,type CurrentGuard} from './types';
import {hash} from './policy';

function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
type Subject=Parameters<CurrentGuard>[3];
const offlineSubjects=new Set(['EntryLookup','FrameLookup','TransactionCore','TransactionAttempt']);

export class OwnedSourceExecutionBinding implements SourceExecutionBinding {
 readonly classification='OwnedRuntime' as const;
 private scopes=new WeakMap<ExecutionScope,Readonly<{ticket:RuntimeTicket;observation:OwnedConnectionObservation}>>();
 constructor(private readonly owned:OwnedRuntimeBinding){
  if(owned?.classification!=='OwnedRuntime'||typeof owned.original!=='function'||typeof owned.assertOriginal!=='function'||typeof owned.connection!=='function')fail('MANDATORY_OWNED_SOURCE_BINDING');
 }
 original(){const ticket=this.owned.original();this.originalTicket(ticket);return ticket;}
 private originalTicket(ticket:RuntimeTicket){
  if(ticket!==this.owned.original()||ticket.classification!=='RetainedPort')fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');
  noReturn(this.owned.assertOriginal(ticket));
 }
 private check(ticket:RuntimeTicket,observation:OwnedConnectionObservation){
  this.originalTicket(ticket);noReturn(observation.assertLive());
  const s=observation.status,e=s.wireEpoch,p=observation.pair;
  if(observation.classification!=='OwnedConnectionObservation'||!sameContext(observation.context,ticket.context)||observation.executionFence!==ticket.executionFence||observation.sourceFingerprint!==ticket.sourceFingerprint||!Number.isSafeInteger(e)||e<1||e>999999)fail('ORIGINAL_SOURCE_CONNECTION_REQUIRED');
  if(s.state==='Disconnected'){
   const d=observation.disposal;
   if(p||!d||d.witness.reason!=='Disconnect'||d.witness.wireEpoch!==e||!d.witness.originalStep||d.witness.effect!==null||!d.witness.closeStarted||d.stationOpen||d.csmsOpen||!d.closeSettled||d.closeFailed!==false||!d.capturesDrained||s.coreEpoch!==e||s.registration!=='Accepted'||s.statusEpoch!==0||s.interval<1)fail('ORIGINAL_DISCONNECTED_SOURCE_REQUIRED');
  }else{
   if(!['Connecting','Ready','Resetting'].includes(s.state)||!p||p.wireEpoch!==e)fail('ORIGINAL_SOURCE_CONNECTION_REQUIRED');
   for(const [peer,role] of [[p.station,'Station'],[p.csms,'CSMS']] as const)if(peer.role!==role||peer.epoch!==e||peer.protocol!=='ocpp2.0.1'||!sameContext(peer.context,ticket.context)||!peer.isOpen)fail('ORIGINAL_SOURCE_CONNECTION_REQUIRED');
   if(s.state==='Ready'&&(s.registration!=='Accepted'||s.interval<1||s.coreEpoch!==e||s.statusEpoch!==e||!observation.acceptedBootSource||!observation.statusResponseSource||!observation.identityBindingSource))fail('ORIGINAL_READY_SOURCE_REQUIRED');
  }
 }
 initial(ticket:RuntimeTicket){
  this.originalTicket(ticket);const observation=this.owned.connection(ticket);this.check(ticket,observation);
  const wireEpoch=observation.status.wireEpoch;
  const tail=(input:Ticket,wire:number|null)=>{
   if(!sameContext(input.context,ticket.context)||input.executionFence!==ticket.executionFence||input.sourceFingerprint!==ticket.sourceFingerprint||wire!==wireEpoch)fail('ORIGINAL_SOURCE_EPOCH_CHANGED');
   this.check(ticket,observation);
  };
  const epochs:ExecutionEpochGuard=Object.freeze({classification:'OwnedRuntime',assertCurrent:async(_client:Client,input:Ticket,wire:number|null)=>{tail(input,wire);},checkFresh:(input:Ticket,wire:number|null)=>{tail(input,wire);}});
  return Object.freeze({subject:Object.freeze({kind:'Session' as const,wireEpoch}),epochs});
 }
 private async cursor(scope:ExecutionScope,ticket:RuntimeTicket,observation:OwnedConnectionObservation){
  this.check(ticket,observation);const rows=await scope.source.loadAdmission();this.check(ticket,observation);
  const phase=observation.status.state==='Ready'||observation.status.state==='Resetting'?'Ready':'Connecting';
  if(!rows.runtime||rows.runtime.executionFence!==ticket.executionFence||rows.runtime.revision!==observation.runtimeRevision||rows.runtime.phase!==phase)fail('ORIGINAL_SOURCE_RUNTIME_CURSOR_MISMATCH');
 }
 async assert(scope:ExecutionScope,ticket:RuntimeTicket,seal:Parameters<CurrentGuard>[1],stage:Parameters<CurrentGuard>[2],subject:Subject){
  this.originalTicket(ticket);if(hash(seal)!==ticket.sourceFingerprint||!sameContext(seal.context,ticket.context))fail('ORIGINAL_RUN_SOURCE_MISMATCH');
  if(scope.source.authority.kind!=='PostgreSQL'||scope.source.authority.client!==scope.client||!['Before','AfterAwait','BeforeCommit'].includes(stage))fail('SAME_SOURCE_EXECUTION_TRANSACTION_REQUIRED');
  let bound=this.scopes.get(scope);
  if(!bound){
   const observation=this.owned.connection(ticket);this.check(ticket,observation);bound=Object.freeze({ticket,observation});this.scopes.set(scope,bound);
   const exact=bound;scope.beforeCommit({afterFenceWait:async()=>{await this.cursor(scope,exact.ticket,exact.observation);},checkFresh:()=>{this.check(exact.ticket,exact.observation);}});
  }
  if(bound.ticket!==ticket)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');this.check(ticket,bound.observation);
  if(bound.observation.status.state==='Disconnected'&&!offlineSubjects.has(subject.kind))fail('DISCONNECTED_SOURCE_TRAFFIC_FORBIDDEN');
  if(['Capture','WireAllocation'].includes(subject.kind)&&subject.epoch!==bound.observation.status.wireEpoch)fail('ORIGINAL_SOURCE_EPOCH_CHANGED');
  await this.cursor(scope,ticket,bound.observation);
  if(subject.controlAlias!==null){
   if(subject.epoch===null)fail('ORIGINAL_COMMAND_EPOCH_REQUIRED');
   const binding=commandAuthorityBinding({coreId:subject.controlAlias,epoch:subject.epoch});
   const tail=await scope.require({kind:'Command',binding,wireEpoch:bound.observation.status.wireEpoch},stage==='Before'?'Prewrite':stage);
   this.check(ticket,bound.observation);noReturn(tail());
  }
 }
}
