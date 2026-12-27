/** Check-only original negative metadata. Never capture, delivery or actuation proof. */
import {canonical,closed,hash,digest} from '../source/policy';
import {sameContext} from '../types';
import type {OriginalRow,TerminalHeader} from './types';
import {ResultFault} from './types';
function fail():never{throw new ResultFault('RESULT_DIAGNOSTIC_ORIGINAL_INVALID');}
export function inspectOriginalDiagnostics(header:TerminalHeader,entries:readonly OriginalRow[],payloads:readonly OriginalRow[]):Readonly<{informational:number;blocking:number}>{
 const diagnostics=entries.filter(r=>r.metadata.kind==='DeviceDiagnostic'),bodies=payloads.filter(r=>r.metadata.kind==='DeviceDiagnostic');
 if(diagnostics.length>64||diagnostics.length!==bodies.length)fail();
 const ordinals=new Set<number>();let informational=0,blocking=0;
 const scoped=(r:OriginalRow)=>sameContext(r.context,header.context)&&r.metadata.workspace_id===header.context.workspaceId&&r.metadata.environment_id===header.context.environmentId&&r.metadata.run_id===header.context.runId;
 for(const row of diagnostics){
  const m=row.metadata,id=m.id;if(typeof id!=='string'||/^diagnostic-([1-9]|[1-5][0-9]|6[0-4])$/.exec(id)?.[0]!==id||row.table!=='device201_entry_metadata'||row.key!=='DeviceDiagnostic:'+id||!scoped(row)||m.semantics!=='Observation'||!Number.isSafeInteger(m.epoch)||Number(m.epoch)<1||Number(m.epoch)>999999||!digest(m.fingerprint)||!Number.isSafeInteger(m.byte_length)||Number(m.byte_length)<1||Number(m.byte_length)>65536)fail();
  const ordinal=Number(id.slice(11));if(ordinals.has(ordinal))fail();ordinals.add(ordinal);
  const originals=bodies.filter(p=>p.key===row.key&&p.metadata.id===id);if(originals.length!==1)fail();const original=originals[0];if(original.table!=='device201_entry_payloads'||!scoped(original)||original.payload===null)fail();
  const p=original.payload;closed(p,['format','context','executionFence','sourceFingerprint','code','severity','wireEpoch','action','captureStage']);
  if(p.format!=='local-device201-diagnostic@1'||!sameContext(p.context,header.context)||p.executionFence!==header.executionFence||p.sourceFingerprint!==header.sourceFingerprint||p.wireEpoch!==m.epoch||p.action!==null||hash(p)!==m.fingerprint||Buffer.byteLength(canonical(p))!==m.byte_length||original.payloadFingerprint!==null&&original.payloadFingerprint!==m.fingerprint)fail();
  if(p.code==='TRANSPORT_IGNORED'&&p.severity==='Info'&&p.captureStage==='Ignored')informational++;
  else if(p.code==='TRANSPORT_REJECTED'&&p.severity==='Blocking'&&p.captureStage==='Rejected')blocking++;
  else fail();
 }
 for(let n=1;n<=diagnostics.length;n++)if(!ordinals.has(n))fail();
 return Object.freeze({informational,blocking});
}
