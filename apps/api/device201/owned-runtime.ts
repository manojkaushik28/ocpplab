/** One private actor binding; no import/recovery/default actor from serialized metadata. */
import {AsyncDeviceRuntime} from './runtime';
import {DeviceFault} from './types';
import {hash} from './source/policy';
import type {RuntimeTicket,RuntimeBirthQuery,OriginalStepRef} from './runtime-ports';
export function createOwnedRuntimeBinding(){
 let actor:AsyncDeviceRuntime|null=null,original:RuntimeTicket|null=null;
 function requireOriginal(ticket:RuntimeTicket){if(!actor||!original||ticket!==original)throw new DeviceFault('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');return actor;}
 return Object.freeze({classification:'OwnedRuntime' as const,
  bind(runtime:AsyncDeviceRuntime,ticket:RuntimeTicket){
   if(actor||original)throw new DeviceFault('RUNTIME_ALREADY_BOUND');
   if(!(runtime instanceof AsyncDeviceRuntime)||!Object.isFrozen(ticket)||ticket.classification!=='RetainedPort'||ticket.initialWireEpoch!==0||ticket.initialControlOrdinal!==0||ticket.runtimeRevision!==1||hash(ticket.source)!==ticket.sourceFingerprint)throw new DeviceFault('ORIGINAL_RETAINED_RUNTIME_REQUIRED');
   actor=runtime;original=ticket;
  },
  original(){if(!original)throw new DeviceFault('RUNTIME_NOT_BOUND');return original;},
  snapshot(ticket:RuntimeTicket){return requireOriginal(ticket).ownedSnapshot(ticket);},
  close(ticket:RuntimeTicket){return requireOriginal(ticket).close();},
  terminal(ticket:RuntimeTicket){return requireOriginal(ticket).ownedTerminal(ticket);},
  birth(ticket:RuntimeTicket,query:RuntimeBirthQuery){return requireOriginal(ticket).ownedBirth(ticket,query);},
  connection(ticket:RuntimeTicket){return requireOriginal(ticket).ownedConnection(ticket);},
  connectionStep(ticket:RuntimeTicket,original:OriginalStepRef){return requireOriginal(ticket).ownedConnectionStep(ticket,original);},
  commandCase(ticket:RuntimeTicket,original:import('./runtime-ports').CommandResourceRef){return requireOriginal(ticket).ownedCommandCase(ticket,original);},
  step(ticket:RuntimeTicket,step:import('./runtime-ports').AdmittedStep){return requireOriginal(ticket).ownedStep(ticket,step);},
  opening(ticket:RuntimeTicket){return requireOriginal(ticket).ownedOpenIntent(ticket);},
  transition(ticket:RuntimeTicket){return requireOriginal(ticket).ownedTransition(ticket);},
  assertOriginal(ticket:RuntimeTicket){requireOriginal(ticket);}
 });
}
export type OwnedRuntimeBinding=ReturnType<typeof createOwnedRuntimeBinding>;
