/** Metadata historical reads only. Not a live Step branch or current execution right. */
import type {HistoricalStepWork} from './historical-ports';
import type {HistoricalIdentityOriginals} from './historical-identity';
import type {EvidencePort} from './historical-policy-types';
import type {Ref} from '../steps/types';
export type StepWork=HistoricalStepWork;
export type HistoricalEffectWork=Pick<StepWork,'scope'|'ticket'|'check'>&Readonly<{branch:Readonly<{after:Readonly<{wireEpoch:number}>}>}>;
export interface HistoricalEffectPort{pending(work:HistoricalEffectWork,origin:Readonly<{coreId:string;epoch:number}>,record?:(ref:Ref)=>void):Promise<void>;read(work:HistoricalEffectWork,ref:Ref,origin:Readonly<{coreId:string;epoch:number}>,record?:(ref:Ref)=>void):Promise<'Applied'|'Unchanged'|'Rejected'|'Unconfirmed'>;}
export type StepEffectOriginals=HistoricalEffectPort;
export type StepReaderDependencies=Readonly<{identity:HistoricalIdentityOriginals;effects:HistoricalEffectPort}>;
export type SameScopeStepReader=EvidencePort&Readonly<{retainedSources:()=>readonly Ref[];reservation:()=>Promise<Ref>;beforeSources:()=>Promise<void>;checkpointSources:(cp:import('../steps/types').Checkpoint)=>Promise<void>;afterSources:()=>Promise<void>}>;
