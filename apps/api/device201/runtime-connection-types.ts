import type {ConnectionProofPort,AttachedProof,DetachedProof,UnplugProof} from './connection-types';
import type {RuntimeTicket,AdmittedStep} from './runtime-ports';
import type {SourceRef} from './types';
export interface RuntimeConnectionPort extends ConnectionProofPort{
 observeClosed(ticket:RuntimeTicket,step:AdmittedStep,wireEpoch:number):Promise<DetachedProof>;
 observeAttached(ticket:RuntimeTicket,step:AdmittedStep,previousEpoch:number,wireEpoch:number,sources:{acceptedBoot:SourceRef;statusResponse:SourceRef}):Promise<AttachedProof>;
 observeUnplug(ticket:RuntimeTicket,step:AdmittedStep,wireEpoch:number):Promise<UnplugProof>;
}
