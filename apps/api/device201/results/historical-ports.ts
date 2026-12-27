/** Trusted result transaction descriptor; not an actor and not permission for traffic. */
import type {RuntimeTicket,AdmittedStep} from '../runtime-ports';
import type {ExecutionScope} from '../authority/execution';
import type {Transaction} from '../source/types';
import type {BranchObservation} from '../steps/types';
export type HistoricalTicket=Readonly<Pick<RuntimeTicket,'context'|'executionFence'|'sourceFingerprint'|'classification'|'identityAliases'>>;
export type HistoricalReadScope=Pick<ExecutionScope,'source'|'client'>&Readonly<{authority:Pick<ExecutionScope['authority'],'session'|'authority'|'resource'|'commandOrigin'|'stepOrigin'>}>;
export type HistoricalContext=Readonly<{scope:HistoricalReadScope;ticket:HistoricalTicket;check:()=>void}>;
export interface HistoricalContextPort{context(transaction:Transaction):HistoricalContext;}
/** Values come from original checkpoint/outcome and explicit actual ActiveAttempt
 * case-checkpoint members. No OwnedStepBranch label or synthetic assertLive. */
export type HistoricalStepWork=Readonly<{scope:HistoricalReadScope;ticket:HistoricalTicket;step:AdmittedStep;branch:Pick<BranchObservation,'before'|'after'|'attempts'|'events'>;check:()=>void}>;
