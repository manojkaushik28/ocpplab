/** Actual observation tail for retained connection transactions; never standalone authorization. */
import type {OwnedRuntimeBinding} from '../owned-runtime';
import type {RuntimeTicket} from '../runtime-ports';
import type {ExecutionEpochGuard} from '../authority/execution';
import type {Ticket} from '../authority/ports';
import type {ConnectionOperation} from './postgres';
import {sameContext,commandAuthorityBinding} from '../types';
import {canonical,closed,hash} from '../source/policy';
import {SourceFault} from '../source/types';
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
export function ownedConnectionEpochs(owned:OwnedRuntimeBinding,ticket:RuntimeTicket,operation:ConnectionOperation):ExecutionEpochGuard{
 if(owned?.classification!=='OwnedRuntime'||typeof owned.original!=='function'||typeof owned.assertOriginal!=='function'||typeof owned.connection!=='function'||typeof owned.connectionStep!=='function'||typeof owned.snapshot!=='function')fail('MANDATORY_CONNECTION_EPOCH_OWNER');
 if(ticket!==owned.original()||ticket.classification!=='RetainedPort')fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');noReturn(owned.assertOriginal(ticket));
 closed(operation,['kind','wireEpoch','originalStep','reset']);if(!['Current','DetachIntent','Closed','Attached','Unplug','ResetAttached'].includes(operation.kind)||!Number.isSafeInteger(operation.wireEpoch)||operation.wireEpoch<1||operation.wireEpoch>999999)fail('CONNECTION_EPOCH_SUBJECT_INVALID');
 operation=Object.freeze({kind:operation.kind,wireEpoch:operation.wireEpoch,originalStep:operation.originalStep,reset:operation.reset?commandAuthorityBinding(operation.reset):null});
 const observed=owned.connection(ticket),step=operation.originalStep?owned.connectionStep(ticket,operation.originalStep):null,reset=owned.snapshot(ticket).activeEffect,resetFingerprint=reset?.kind==='Reset'?hash(reset):null;
 const expectedStep=operation.kind==='DetachIntent'||operation.kind==='Closed'?'Disconnect':operation.kind==='Attached'?'Reconnect':operation.kind==='Unplug'?'Unplug':null;
 if(expectedStep===null&&step!==null||expectedStep!==null&&(!step||step.kind!==expectedStep||step.step.original!==operation.originalStep))fail('ORIGINAL_CONNECTION_STEP_REQUIRED');
 const resetOrigin=reset?.kind==='Reset'?{coreId:reset.origin.controlId,epoch:reset.origin.originEpoch}:null;
 if(canonical(resetOrigin)!==canonical(operation.reset)||operation.kind==='ResetAttached'&&resetOrigin===null)fail('ORIGINAL_CONNECTION_RESET_REQUIRED');
 const check=(input:Ticket,wire:number|null)=>{
  noReturn(owned.assertOriginal(ticket));noReturn(observed.assertLive());
  if(!sameContext(input.context,ticket.context)||input.executionFence!==ticket.executionFence||input.sourceFingerprint!==ticket.sourceFingerprint||wire!==operation.wireEpoch||observed.status.wireEpoch!==wire||!sameContext(observed.context,ticket.context)||observed.executionFence!==ticket.executionFence||observed.sourceFingerprint!==ticket.sourceFingerprint)fail('ORIGINAL_CONNECTION_EPOCH_CHANGED');
  const active=owned.snapshot(ticket).activeEffect;if((active?.kind==='Reset'?hash(active):null)!==resetFingerprint)fail('ORIGINAL_CONNECTION_RESET_CHANGED');
  if(step){noReturn(step.assertLive());const current=owned.connectionStep(ticket,step.step.original);noReturn(current.assertLive());if(current.scopeIdentity!==step.scopeIdentity)fail('ORIGINAL_CONNECTION_SCOPE_CHANGED');}
  if(operation.kind==='Closed'){
   const d=observed.disposal;
   if(observed.status.state!=='Disconnecting'||observed.pair||!d||d.witness.reason!=='Disconnect'||d.witness.wireEpoch!==wire||!d.witness.closeStarted||hash(d.witness.originalStep)!==hash(step!.step.original)||d.stationOpen||d.csmsOpen||!d.closeSettled||d.closeFailed!==false||!d.capturesDrained)fail('ACTUAL_CLOSED_CONNECTION_REQUIRED');
  }else{
   const p=observed.pair,states=operation.kind==='Attached'?['Connecting','Ready']:operation.kind==='ResetAttached'?['Resetting']:operation.kind==='Current'&&resetOrigin?['Ready','Resetting']:['Ready'];
   if(!states.includes(observed.status.state)||!p||p.wireEpoch!==wire||observed.status.registration!=='Accepted'||observed.status.interval<1||observed.status.statusEpoch!==wire||!observed.acceptedBootSource||!observed.statusResponseSource||!observed.identityBindingSource)fail('ACTUAL_CURRENT_CONNECTION_REQUIRED');
   for(const [peer,role]of [[p.station,'Station'],[p.csms,'CSMS']] as const)if(peer.role!==role||peer.epoch!==wire||peer.protocol!=='ocpp2.0.1'||!peer.isOpen||!sameContext(peer.context,ticket.context))fail('ACTUAL_CURRENT_CONNECTION_REQUIRED');
   if(operation.kind==='Attached'&&step!.initialWireEpoch+1!==wire)fail('ORIGINAL_RECONNECT_EPOCH_REQUIRED');
  }
 };
 check(ticket,operation.wireEpoch);
 return Object.freeze<ExecutionEpochGuard>({classification:'OwnedRuntime',assertCurrent:async(_client,input,wire)=>{check(input,wire);},checkFresh:(input,wire)=>{check(input,wire);}});
}
