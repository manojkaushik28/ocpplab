/** Same-client proof of an original queued terminal run. No actor, grant or receipt is manufactured. */
import type {Client} from 'pg';
import {hash,iso,digest} from '../source/policy';
import {freeze} from '../types';
import {SourceFault} from '../source/types';
import {QUEUE_HEADER_SQL,queuedShape,queueOriginal,noExecutionRows,type QueueHeader} from '../worker/maintenance-source';
import type {QueueKey} from '../worker/maintenance-types';
import {requireQueuedResultNamespace} from './queued-namespace';
/** Exact same original run/reservation fields as maintenance, with read-only SHARE locks. */
export const QUEUED_RESULT_HEADER_SQL=QUEUE_HEADER_SQL.replace('r.station_id,r.state,','r.station_id,r.state,r.gate AS recorded_gate,').replace('FOR UPDATE OF r,q','FOR SHARE OF r,q');
export const QUEUED_RESULT_LEDGER_SQL=`SELECT v.workspace_id,v.environment_id,v.run_id,v.source_fingerprint,
 m.source_fingerprint AS original_source_fingerprint,v.budget_limit::text AS budget_limit,
 v.spent_bytes::text AS spent_bytes,v.charged_rows::text AS charged_rows,v.recorded_at=m.recorded_at AS original_birth
 FROM evlab.device201_evidence_volume v JOIN evlab.device201_run_metadata m USING(workspace_id,environment_id,run_id)
 WHERE(v.workspace_id,v.environment_id,v.run_id)=($1,$2,$3) FOR SHARE OF v,m`;
type Header=QueueHeader&{recorded_gate:string};
const fail=():never=>{throw new SourceFault('RESULT_QUEUED_ORIGINAL_UNPROVEN');};
function fresh(check:()=>void){const out:unknown=check();if(out!==undefined)fail();}
function shape(h:Header,row:any){
 const s=h.snapshot;
 if(!s||s.protocol!=='OCPP 2.0.1'||s.baseline!=='ocpp201-ed4-errata-2026-11-app15'||s.profile!=='local-ocpp201-device-controls@1'||s.engineRevision!=='local-native-device201@1'||s.transportRevision!=='local-device201-transport@1'||s.persistenceRevision!=='local-pg-device201@1'||s.sourceSuiteUse!=='FixtureOnlyNotAuthoredSteps'||!digest(s.device?.sourceFingerprint)||!s.deviceAssessment||!iso(h.created)||typeof h.station_id!=='string'||!/^[A-Za-z0-9-]{1,64}$/.test(h.station_id))fail();
 queuedShape(h,true);
 if(!['Failed','InfrastructureError','Cancelled','TimedOut'].includes(h.state)||h.recorded_gate!=='Blocked'||h.termination_state!==h.state||!iso(h.finished)||!iso(h.execution_released)||!iso(h.termination_recorded))fail();
 const created=Date.parse(h.created),terminated=Date.parse(h.termination_recorded!),finished=Date.parse(h.finished!),released=Date.parse(h.execution_released!),observed=Number(row.observed_ms);
 // Reservation release is recorded by the AFTER-state trigger and can be later than finished_at.
 if(!(created<=terminated&&terminated<=finished&&finished<=released&&released<=observed))fail();
 if(row.station_id!==h.station_id||row.state!==h.state||row.cleanup!==h.cleanup||row.gate!==h.recorded_gate||row.execution_phase!==h.phase||row.fence!==h.fence||new Date(row.finished).getTime()!==finished||row.source_fingerprint!==s.device.sourceFingerprint||hash(row.assessment)!==hash(s.deviceAssessment))fail();
}
export async function requireQueuedNotExecuted(client:Client,key:QueueKey,row:any,check:()=>void):Promise<Readonly<{recheck:()=>Promise<void>}>>{
 let original:string|null=null,originalLedger:string|null=null;
 const lockLedger=async()=>{
  const rows=(await client.query(QUEUED_RESULT_LEDGER_SQL,[key.workspaceId,key.environmentId,key.runId])).rows;fresh(check);const r=rows[0];
  const count=(v:unknown)=>typeof v==='string'&&/^(0|[1-9][0-9]{0,7})$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)<=16777216;
  if(rows.length!==1||r.workspace_id!==key.workspaceId||r.environment_id!==key.environmentId||r.run_id!==key.runId||!digest(r.source_fingerprint)||r.source_fingerprint!==row.source_fingerprint||r.original_source_fingerprint!==row.source_fingerprint||r.budget_limit!=='16777216'||!count(r.spent_bytes)||!count(r.charged_rows)||Number(r.spent_bytes)<1||Number(r.charged_rows)<1||Number(r.charged_rows)>Number(r.spent_bytes)||r.original_birth!==true)fail();
  const fingerprint=hash(r);if(originalLedger!==null&&originalLedger!==fingerprint)fail();if(originalLedger===null)originalLedger=fingerprint;
 };
 const read=async()=>{
  fresh(check);const rows=(await client.query(QUEUED_RESULT_HEADER_SQL,[key.workspaceId,key.environmentId,key.runId])).rows;fresh(check);
  if(rows.length!==1)fail();const h=rows[0] as Header;shape(h,row);const fingerprint=hash(h);if(original!==null&&fingerprint!==original)fail();
  await requireQueuedResultNamespace(client,()=>fresh(check));fresh(check);await lockLedger();
  await queueOriginal(client,key,h,()=>fresh(check));fresh(check);await noExecutionRows(client,key);fresh(check);
  const final=(await client.query(QUEUED_RESULT_HEADER_SQL,[key.workspaceId,key.environmentId,key.runId])).rows;fresh(check);
  if(final.length!==1)fail();shape(final[0] as Header,row);if(hash(final[0])!==fingerprint)fail();
  if(original===null)original=fingerprint;
 };
 await read();return freeze({recheck:read});
}
