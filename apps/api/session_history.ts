import {legacyRunSql} from './protocol_scope';
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {transactionStates} from '../../packages/contracts/session_states';
import {verifyScope,type Scope} from './store';
import {assertCurrentOperation} from './operation_authority';
import {mayExport} from './reports';
import {audit} from './run_store';
import {projectSessions} from './session_evidence';
import {measurementHistory,sessionIdentity,SESSION_HISTORY_REVISION} from './session_measurements';
const cursors=new Map<string,{context:string;query:string;time:string;sequence:string;expiresAt:number}>();
const fail=(field:string,message:string):never=>{throw new ControlError(400,'VALIDATION_FAILED',message,{[field]:message});};
function dateField(value:string,name:string):string{
 if(!value)return '';
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,19)!==value.slice(0,19))fail(name,'Use a valid UTC ISO timestamp.');return new Date(value).toISOString();
}
export function historyQuery(params:URLSearchParams,detail=false):any{
 const allowed=detail?['from','to']:['stationId','runId','runState','transactionState','from','to','limit','cursor'];for(const name of params.keys())if(!allowed.includes(name) || params.getAll(name).length!==1)fail(name,'Use each supported session query field once.');
 const value=(name:string,max:number)=>{const text=params.get(name) || '';if(text.length>max || /[\u0000-\u001f\u007f]/.test(text))fail(name,'Use bounded query text without control characters.');return text;};
 const from=dateField(value('from',30),'from'),to=dateField(value('to',30),'to');if(from && to && Date.parse(from)>Date.parse(to))fail('to','Range end must be on or after its start.');
 if(detail)return {from,to};const stationId=value('stationId',64),runId=value('runId',64),runState=value('runState',32),transactionState=value('transactionState',32),limit=params.get('limit')??'25',cursor=value('cursor',64);
 for(const [name,text] of [['stationId',stationId],['runId',runId]])if(text && !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(text))fail(name,'Use an exact scoped resource identity.');
 if(params.has('runState') && !['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'].includes(runState))fail('runState','Choose an exact owning run state; this is not a transaction acknowledgment filter.');
 if(params.has('transactionState') && !transactionStates.includes(transactionState))fail('transactionState','Choose an exact observed transaction state.');
 if(!/^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|200)$/.test(limit))fail('limit','Choose a page size from 1 to 200 without leading zeros.');return {stationId,runId,...(runState?{runState}:{}),...(transactionState?{transactionState}:{}),from,to,limit:Number(limit),cursor};
}
function attemptIdentity(id:string):{runId:string;sequence:string}{
 const match=/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.([1-9][0-9]{0,18})$/.exec(id);if(!match || match[2].length===19 && match[2]>'9223372036854775807')fail('id','Use an original session-attempt identity.');return {runId:match![1],sequence:match![2]};
}
// A filtered count needs all eligible original attempts and their run-local
// exchanges. Bound the complete input before aggregation or projection.
const projectionLimit=4096;
const projectionBytes=16*1024*1024;
const attemptsSql=`WITH attempts AS MATERIALIZED(
   SELECT r.id AS "runId",r.station_id AS "stationId",s.identity AS "stationIdentity",r.state AS "runState",r.cleanup,(SELECT i.status FROM evlab.run_evidence_integrity i WHERE i.workspace_id=r.workspace_id AND i.environment_id=r.environment_id AND i.id=r.id) AS "captureIntegrity",r.created_at AS "createdAt",r.finished_at AS "finishedAt",f.sequence::text AS "startSequence",f.captured_at::text AS "_cursorTime",f.captured_at AS "startCapturedAt"
   FROM evlab.frames f JOIN evlab.runs r ON r.workspace_id=f.workspace_id AND r.environment_id=f.environment_id AND r.id=f.run_id JOIN evlab.stations s ON s.workspace_id=r.workspace_id AND s.environment_id=r.environment_id AND s.id=r.station_id
   WHERE r.workspace_id=$1 AND r.environment_id=$2 AND ${legacyRunSql('r')} AND r.evidence_expired_at IS NULL AND coalesce(r.finished_at,statement_timestamp())>statement_timestamp()-INTERVAL '7 days'
    AND f.direction='out' AND f.action='StartTransaction' AND f.schema_valid AND f.wire->>0='2' AND f.wire->>2='StartTransaction' AND jsonb_typeof(f.wire->1)='string' AND jsonb_typeof(f.wire->3)='object'
    AND($12::text IS NULL OR r.state=$12) AND($3='' OR r.station_id=$3) AND($4='' OR r.id=$4) AND($5::text IS NULL OR f.captured_at>=$5::timestamptz) AND($6::text IS NULL OR f.captured_at<=$6::timestamptz) AND($7::text IS NULL OR r.id=$7 AND f.sequence=$8::bigint)), `;
const ordinarySql=`selected AS MATERIALIZED(
   SELECT * FROM attempts WHERE($9::text IS NULL OR("_cursorTime"::timestamptz,"startSequence"::bigint)<($9::timestamptz,$10::bigint)) ORDER BY "_cursorTime"::timestamptz DESC,"startSequence"::bigint DESC LIMIT $11)
   SELECT to_char(statement_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "evaluatedAt",(SELECT count(*)::int FROM attempts) AS total,
    EXISTS(SELECT 1 FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$7 AND ${legacyRunSql('r')} AND(r.evidence_expired_at IS NOT NULL OR r.finished_at<=statement_timestamp()-INTERVAL '7 days')) AS expired,
    (SELECT coalesce(jsonb_agg(to_jsonb(observed)),'[]'::jsonb) FROM(SELECT p.*,
     (SELECT count(*)::int FROM evlab.frames f WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.run_id=p."runId" AND f.action IN ('StartTransaction','MeterValues','StopTransaction')) AS "retainedFrameCount",
     (SELECT coalesce(jsonb_agg(to_jsonb(capture) ORDER BY capture.sequence::bigint),'[]'::jsonb) FROM(SELECT f.sequence::text,f.epoch,f.direction,f.action,f.wire,f.schema_valid AS "schemaValid",f.redaction_revision AS "redactionRevision",f.capture_ordinal::text AS "captureOrdinal",f.captured_at AS "capturedAt" FROM evlab.frames f WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.run_id=p."runId" AND f.action IN ('StartTransaction','MeterValues','StopTransaction') ORDER BY f.sequence LIMIT 4097)capture) AS frames FROM selected p ORDER BY p."_cursorTime"::timestamptz DESC,p."startSequence"::bigint DESC)observed) AS rows`;
const filteredSql=`
 candidates AS MATERIALIZED(
  SELECT a.*,($9::text IS NULL OR ("_cursorTime"::timestamptz,"startSequence"::bigint)<($9::timestamptz,$10::bigint)) AS "afterCursor"
  FROM attempts a ORDER BY "_cursorTime"::timestamptz DESC,"startSequence"::bigint DESC LIMIT $11
 ), originals AS MATERIALIZED(
  SELECT f.run_id AS "runId",f.sequence::text,f.epoch,f.direction,f.action,f.wire,f.schema_valid AS "schemaValid",
   f.redaction_revision AS "redactionRevision",f.capture_ordinal::text AS "captureOrdinal",f.captured_at AS "capturedAt"
  FROM evlab.frames f
  WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.run_id IN (SELECT "runId" FROM candidates)
   AND f.action IN ('StartTransaction','MeterValues','StopTransaction') LIMIT $11
 ), bounds AS (
  SELECT (SELECT count(*)::int FROM candidates) AS "attemptCount",count(*)::int AS "frameCount",
   coalesce(sum(octet_length(wire::text)),0)::bigint AS "frameBytes" FROM originals
 )
 SELECT to_char(statement_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "evaluatedAt",b.*,
  CASE WHEN b."attemptCount"<$11 AND b."frameCount"<$11 AND b."frameBytes"<=$13::bigint
   THEN (SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c."_cursorTime"::timestamptz DESC,c."startSequence"::bigint DESC),'[]'::jsonb) FROM candidates c)
   ELSE '[]'::jsonb END AS rows,
  CASE WHEN b."attemptCount"<$11 AND b."frameCount"<$11 AND b."frameBytes"<=$13::bigint
   THEN (SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY f.sequence::bigint),'[]'::jsonb) FROM originals f)
   ELSE '[]'::jsonb END AS frames FROM bounds b`;

function filterAttempts(result:any,state:string,limit:number){
 if(result.attemptCount>projectionLimit || result.frameCount>projectionLimit || Number(result.frameBytes)>projectionBytes)
  throw new ControlError(503,'EVIDENCE_LIMIT','Choose a narrower station, run or start-capture range to obtain a complete transaction-state count.');
 if(result.rows.length!==result.attemptCount || result.frames.length!==result.frameCount)
  throw new ControlError(503,'EVIDENCE_UNAVAILABLE','The retained attempts could not be projected completely.');
 const originals=new Map<string,any[]>();
 for(const frame of result.frames){
  const frames=originals.get(frame.runId) || [];
  frames.push(frame);
  originals.set(frame.runId,frames);
 }
 const projected=new Map<string,Map<string,any>>();
 const matches=[];
 let total=0;
 for(const row of result.rows){
  let summaries=projected.get(row.runId);
  if(!summaries){
   summaries=new Map(projectSessions(row,originals.get(row.runId) || []).map(item=>[item.startRequestSequence,item]));
   projected.set(row.runId,summaries);
  }
  const summary=summaries.get(row.startSequence);
  if(!summary)throw new ControlError(503,'EVIDENCE_UNAVAILABLE','Original attempt projection is unavailable.');
  if(summary.state!==state)continue;
  total++;
  if(row.afterCursor && matches.length<=limit)matches.push({...row,summary});
 }
 return {total,rows:matches};
}

export async function sessionHistory(client:Client,scope:Scope,url:URL,id?:string,exporting=false,requestId=''):Promise<any>{
 const query=historyQuery(url.searchParams,!!id),{cursor:token,...filters}=query,attempt=id?attemptIdentity(id):null,context=JSON.stringify([scope.principal,scope.workspaceId,scope.environmentId,scope.authority || '']),key=JSON.stringify(filters);
 for(const [token,value] of cursors)if(value.expiresAt<=Date.now())cursors.delete(token);const cursor=token?cursors.get(token):undefined;if(token && (!cursor || cursor.context!==context || cursor.query!==key))fail('cursor','Cursor expired or changed context. Apply the first-page query.');
 await client.query('BEGIN');try{
  await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const params:any[]=[scope.workspaceId,scope.environmentId,id?'':query.stationId,id?'':query.runId,!id && query.from?query.from:null,!id && query.to?query.to:null,attempt?.runId || null,attempt?.sequence || '0',cursor?.time || null,cursor?.sequence || '0',id?1:query.transactionState?projectionLimit+1:query.limit+1,id?null:query.runState||null];
  if(query.transactionState)params.push(projectionBytes);
  const result=(await client.query(attemptsSql+(query.transactionState?filteredSql:ordinarySql),params)).rows[0];
  await assertCurrentOperation(client,scope,exporting?'sessionhistory.export':id?'sessionhistory.get':'sessionhistory.list');
  if(exporting && !await mayExport(client,scope))throw new ControlError(403,'ACCESS_DENIED','Explicit evidence export entitlement is required.');
  if(result.expired)throw new ControlError(410,'EVIDENCE_EXPIRED','Session evidence expired under the seven-day retention policy.');
  if(id && !result.rows.length)throw new ControlError(404,'NOT_FOUND','Session attempt unavailable.');
  const observed=query.transactionState?filterAttempts(result,query.transactionState,query.limit):result;
  const selected=observed.rows.slice(0,id?1:query.limit),items=[];
  const required=[...new Set((query.transactionState?result.rows:selected).map((row:any)=>row.runId))];
  if(required.length){
   const parents=(await client.query(`SELECT r.id,(r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired
    FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=ANY($3::text[]) AND ${legacyRunSql('r')} FOR SHARE OF r`,[scope.workspaceId,scope.environmentId,required])).rows;
   if(parents.length!==required.length)throw new ControlError(404,'NOT_FOUND','Session attempt unavailable.');
   if(parents.some(parent=>parent.expired))throw new ControlError(410,'EVIDENCE_EXPIRED','Session evidence expired during preparation.');
  }
  for(const row of selected){if(row.retainedFrameCount>4096)throw new ControlError(503,'EVIDENCE_LIMIT','Session capture exceeds the reviewed local projection bound. No complete projection is returned.');const summary=row.summary || projectSessions(row,row.frames).find(value=>value.startRequestSequence===row.startSequence);if(!summary)throw new ControlError(503,'EVIDENCE_UNAVAILABLE','Original attempt projection is unavailable.');items.push({id:sessionIdentity(row.runId,row.startSequence),startCapturedAt:new Date(row.startCapturedAt).toISOString(),captureIntegrity:row.captureIntegrity,...summary});}
  const ids=query.transactionState?required:selected.map((row:any)=>row.runId);if(ids.length && (await client.query(`SELECT 1 FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=ANY($3::text[]) AND ${legacyRunSql('runs')} AND(evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days') LIMIT 1`,[scope.workspaceId,scope.environmentId,ids])).rows.length)throw new ControlError(410,'EVIDENCE_EXPIRED','Session evidence expired during preparation.');
  const common={revision:SESSION_HISTORY_REVISION,scope:{workspaceId:scope.workspaceId,environmentId:scope.environmentId},evaluatedAt:result.evaluatedAt,source:'Simulated',physicalSessions:false};
  let value:any;
  if(id){
   const row=selected[0],detail=measurementHistory(row,row.frames,row.startSequence),available=detail.measurements.points.length;detail.measurements.points=detail.measurements.points.filter((point:any)=>{const at=point.capturedAt?Date.parse(point.capturedAt):null;return !query.from && !query.to || at!==null && (!query.from || at>=Date.parse(query.from)) && (!query.to || at<=Date.parse(query.to));});
   value={...common,...detail,summary:items[0],range:{from:query.from || null,to:query.to || null,clock:'Original request capture wall time',availablePoints:available,returnedPoints:detail.measurements.points.length,meaning:'Only this attempt and selected capture range. The summary describes the complete retained attempt; it is not a range energy total.'}};
   if(exporting)await audit(client,scope,'session.measurements.exported',id,requestId);
  }else{
   let nextCursor:string|null=null;if(observed.rows.length>query.limit){if(cursors.size>=1000)for(const oldest of cursors.keys()){cursors.delete(oldest);break;}const last=selected[selected.length-1];nextCursor=randomUUID();cursors.set(nextCursor,{context,query:key,time:last._cursorTime,sequence:last.startSequence,expiresAt:Date.now()+3600000});}
   value={...common,query:filters,items,nextCursor,matchedCount:observed.total,returnedCount:items.length,denominator:{scope:'All matching currently retained original internal attempts, including rejected/unconfirmed attempts'+(query.runState?'; owning run state '+query.runState+' does not establish transaction acknowledgment':'')+(query.transactionState?'; observed transaction state '+query.transactionState:''),matched:observed.total,loaded:items.length,clock:'List range filters the original start-request capture wall time',paging:'Each page is current; later pages are fresh observations, not a historical multi-page snapshot.'}};
  }
  await assertCurrentOperation(client,scope,exporting?'sessionhistory.export':id?'sessionhistory.get':'sessionhistory.list');await client.query('COMMIT');return value;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
