import type {RuntimeTicket,CommandResourceRef} from '../runtime-ports';
import type {ControlOutcome} from '../reference';
import type {SourceRef} from '../types';
/** Factory-owned retained writer; no caller-provided source/actual values. */
export interface CommandCaseBoundaryPort{beforeCommand(ticket:RuntimeTicket,original:CommandResourceRef):Promise<void>;afterCommand(ticket:RuntimeTicket,original:CommandResourceRef,outcome:ControlOutcome):Promise<SourceRef>;}
