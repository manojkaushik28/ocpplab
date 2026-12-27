/** Same original actor+DB cursor tail for an active Step store transaction. */
import type {Client} from 'pg';
import type {Ticket} from '../authority/ports';
import type {ExecutionEpochGuard} from '../authority/execution';
import type {OwnedRuntimeBinding} from '../owned-runtime';
import type {RuntimeTicket,AdmittedStep} from '../runtime-ports';
import {SourceFault} from '../source/types';
import {sameContext} from '../types';
export class StepStoreEpoch implements ExecutionEpochGuard{
 readonly classification='OwnedRuntime' as const;private retained:Readonly<{revision:number;phase:string}>|null=null;
 constructor(private owned:OwnedRuntimeBinding,private original:RuntimeTicket,private step:AdmittedStep,private branch:ReturnType<OwnedRuntimeBinding['step']>){}
 checkFresh(ticket:Ticket,wire:number|null){if(this.owned.original()!==this.original||!sameContext(ticket.context,this.original.context)||ticket.executionFence!==this.original.executionFence||ticket.sourceFingerprint!==this.original.sourceFingerprint||wire!==this.branch.after.wireEpoch)throw new SourceFault('ORIGINAL_STEP_EXECUTION_REQUIRED');if(this.owned.assertOriginal(this.original)!==undefined||this.branch.assertLive()!==undefined)throw new SourceFault('AUTHORITY_TAIL_NOT_SYNCHRONOUS');const current=this.owned.step(this.original,this.step);if(current.scopeIdentity!==this.branch.scopeIdentity||current.assertLive()!==undefined)throw new SourceFault('ORIGINAL_STEP_SCOPE_CHANGED');const actor=this.owned.snapshot(this.original),phase=['Ready','Resetting','Disconnecting'].includes(actor.status.state)?'Ready':'Connecting';if(actor.status.wireEpoch!==wire||this.retained&&(actor.runtimeRevision!==this.retained.revision||phase!==this.retained.phase))throw new SourceFault('ORIGINAL_STEP_CURSOR_MISMATCH');}
 async assertCurrent(client:Client,ticket:Ticket,wire:number){this.retained=null;this.checkFresh(ticket,wire);const rows=(await client.query('SELECT execution_fence,phase,revision FROM evlab.device201_runtime_state WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) FOR SHARE',[ticket.context.workspaceId,ticket.context.environmentId,ticket.context.runId])).rows;if(rows.length!==1||rows[0].execution_fence!==ticket.executionFence)throw new SourceFault('ORIGINAL_STEP_CURSOR_MISMATCH');this.retained={revision:rows[0].revision,phase:rows[0].phase};this.checkFresh(ticket,wire);}
}
