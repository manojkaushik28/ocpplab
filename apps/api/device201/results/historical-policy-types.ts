/** Original source facts; explicitly NOT a current OwnedStepBranch. */
export type {Checkpoint,Outcome,Ref,State,EventRecord,FrameRecord} from '../steps/types';
import type {BranchObservation as LiveBranch} from '../steps/types';
export type BranchObservation=Omit<LiveBranch,'classification'|'phase'|'deadlineMonotonicMs'>&Readonly<{classification:'RecordedStepSources';phase:'Recorded'}>;

import type {HistoricalTicket} from './historical-ports';import type {CommandAuthorityBinding} from '../types';import type {Ref,FrameRecord,EventRecord,ConnectionRecord} from '../steps/types';
export interface EvidencePort{readonly classification:'RetainedPort'|'ControlledFixture';frame(ticket:HistoricalTicket,ref:Ref):Promise<FrameRecord>;event(ticket:HistoricalTicket,ref:Ref):Promise<EventRecord>;connection(ticket:HistoricalTicket,ref:Ref):Promise<ConnectionRecord>;effect(ticket:HistoricalTicket,ref:Ref,origin:CommandAuthorityBinding):Promise<'Applied'|'Unchanged'|'Rejected'|'Unconfirmed'>;}
