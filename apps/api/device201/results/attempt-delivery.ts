/** Pure original metadata ordering only. Not a frame/producer/current-authority proof. */
import type{Context,TxAttempt,TxCore}from'../types';import{freeze}from'../types';
import{safeEntry,hash,requireSourceRef}from'../source/policy';import{ResultFault}from'./types';
export type AttemptSourceRow=Readonly<{key:string;metadata:Readonly<Record<string,unknown>>;payload:unknown}>;
export type OriginalDelivery=Readonly<{coreId:string;delivery:'Acknowledged'|'Pending'}>;
function fail(code:string):never{throw new ResultFault(code);}
/** No coercion, missing-sequence fallback, ID/phase sorting, timestamp inference or cached approval. */
export function originalAttemptDeliveries(context:Context,coreRows:readonly AttemptSourceRow[],attemptRows:readonly AttemptSourceRow[]):readonly OriginalDelivery[]{
 if(coreRows.length>256||attemptRows.length>8192)fail('RESULT_SOURCE_LIMIT');
 const used=new Set<number>(),cores=new Map<string,{sequence:number;attempts:{sequence:number;body:TxAttempt}[]}>();
 const sequence=(row:AttemptSourceRow,kind:string)=>{if(!row||typeof row!=='object'||!row.metadata||typeof row.metadata!=='object'||Array.isArray(row.metadata))fail('RESULT_ATTEMPT_METADATA_INVALID');const m=row.metadata,d=Object.getOwnPropertyDescriptor(m,'sequence');if(!d||!Object.hasOwn(d,'value')||!d.enumerable||!Number.isSafeInteger(d.value)||d.value<1||used.has(d.value))fail('RESULT_ATTEMPT_SEQUENCE_INVALID');used.add(d.value);if(m.kind!==kind||typeof m.id!=='string'||row.key!==kind+':'+m.id)fail('RESULT_ATTEMPT_METADATA_INVALID');if(m.workspace_id!==context.workspaceId||m.environment_id!==context.environmentId||m.run_id!==context.runId)fail('RESULT_ROW_SCOPE_MISMATCH');return d.value as number;};
 for(const row of coreRows){const seq=sequence(row,'TransactionCore'),m=row.metadata;safeEntry('TransactionCore',String(m.id),row.payload,context);const c=row.payload as TxCore;if(/^device-event-[1-9][0-9]{0,2}$/.exec(c.id)?.[0]!==c.id||m.id!==c.id||m.epoch!==null)fail('RESULT_ATTEMPT_METADATA_INVALID');if(m.fingerprint!==hash(c))fail('RESULT_ENTRY_FINGERPRINT');if(cores.has(c.id))fail('RESULT_ATTEMPT_METADATA_INVALID');cores.set(c.id,{sequence:seq,attempts:[]});}
 for(const row of attemptRows){const seq=sequence(row,'TransactionAttempt'),m=row.metadata;safeEntry('TransactionAttempt',String(m.id),row.payload,context);const a=row.payload as TxAttempt;if(m.epoch!==a.epoch||m.id!==a.coreId+':'+a.ordinal+':'+a.outcome)fail('RESULT_ATTEMPT_METADATA_INVALID');if(m.fingerprint!==hash(a))fail('RESULT_ENTRY_FINGERPRINT');const core=cores.get(a.coreId);if(!core)fail('RESULT_ATTEMPT_ORPHAN');if(seq<=core.sequence)fail('RESULT_ATTEMPT_SEQUENCE_INVALID');core.attempts.push({sequence:seq,body:a});}
 const out:OriginalDelivery[]=[];
 for(const[coreId,core]of cores){const rows=core.attempts.slice().sort((a,b)=>a.sequence-b.sequence);let ordinal=0,phase:TxAttempt['outcome']|null=null,binding:Pick<TxAttempt,'attemptAlias'|'epoch'|'offline'>|null=null;
  for(const{body:a}of rows){if(a.ordinal!==ordinal){if(a.ordinal!==ordinal+1||ordinal>0&&phase!=='TimedOut'&&phase!=='Unconfirmed')fail('RESULT_ATTEMPT_PHASE_INVALID');ordinal=a.ordinal;phase=null;binding={attemptAlias:a.attemptAlias,epoch:a.epoch,offline:a.offline};}
   if(!binding||binding.attemptAlias!==a.attemptAlias||binding.epoch!==a.epoch||binding.offline!==a.offline)fail('RESULT_ATTEMPT_BINDING_MISMATCH');
   if(a.outcome==='Prepared'?phase!==null:a.outcome==='Written'?phase!=='Prepared':a.outcome==='Acknowledged'?phase!=='Written':a.outcome==='TimedOut'||a.outcome==='Unconfirmed'?phase!=='Prepared'&&phase!=='Written':true)fail('RESULT_ATTEMPT_PHASE_INVALID');
   if(a.outcome==='Written'||a.outcome==='Acknowledged'){if(a.source===null)fail('RESULT_ATTEMPT_SOURCE_MISSING');requireSourceRef(a.source,'RetainedPort');if(a.source.kind!=='DeviceFrame')fail('RESULT_ATTEMPT_SOURCE_INVALID');}else if(a.source!==null)fail('RESULT_ATTEMPT_SOURCE_INVALID');
   phase=a.outcome;
  }
  // Source chronology forces ordinal monotonicity; the last observation of the highest ordinal wins.
  out.push({coreId,delivery:phase==='Acknowledged'?'Acknowledged':'Pending'});
 }
 return freeze(out);
}
