/** Private candidate seams. No public DTO, released operation or positive default. */
import type {OwnedRuntimeBinding} from '../owned-runtime';
import type {ExecutionScope} from '../authority/execution';
import type {PrivateIdentityEvidencePort} from '../identity-owned';
import type {RuntimeTicket,AdmittedStep} from '../runtime-ports';
import type {BranchObservation,EvidencePort,Ref} from './types';
export type StepWork=Readonly<{scope:ExecutionScope;ticket:RuntimeTicket;step:AdmittedStep;branch:BranchObservation;check:()=>void}>;
export interface StepEffectOriginals{
 /** Read exact immutable original effect/ref/request/reply/state sources on the SAME scope.
  * Applied/Unchanged additionally require independent current original command.
  * Uncertain/missing facts never permit command state writes. */
 pending(work:StepWork,origin:Readonly<{coreId:string;epoch:number}>,record?:(reference:Ref)=>void):Promise<void>;
 read(work:StepWork,reference:Ref,origin:Readonly<{coreId:string;epoch:number}>,record?:(reference:Ref)=>void):Promise<'Applied'|'Unchanged'|'Rejected'|'Unconfirmed'>;
}
export type StepReaderDependencies=Readonly<{owned:OwnedRuntimeBinding;identity:PrivateIdentityEvidencePort;effects:StepEffectOriginals}>;
export type SameScopeStepReader=EvidencePort&Readonly<{retainedSources:()=>readonly Ref[];reservation:()=>Promise<Ref>;beforeSources:()=>Promise<void>;checkpointSources:(checkpoint:import('./types').Checkpoint)=>Promise<void>;afterSources:()=>Promise<void>}>;
