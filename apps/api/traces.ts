import {legacyRunSql} from './protocol_scope';
import {displayCapture} from './evidence_read';
import {createHash,randomUUID} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {verifyScope,type Scope} from './store';
export const TRACE_QUERY_REVISION='local-trace-query@1';
const bound=4096;
const unavailable=()=>{throw new ControlError(400,'TRACE_CURSOR_UNAVAILABLE','This trace continuation is unavailable for the current access and filters. Start a new search with the same filters.');};

function queryInput(url:URL):{values:string[];limit:number;fingerprint:string;priorFingerprint:string;cursor:string|null}{
 const allowed=['runId','stationId','action','direction','messageId','epoch','from','to','schemaValid','limit','cursor'];
 for(const key of url.searchParams.keys())if(!allowed.includes(key) || url.searchParams.getAll(key).length!==1)
  throw new ControlError(400,'VALIDATION_FAILED','Unknown or duplicate trace filter.');
 const p=url.searchParams,values=['runId','stationId','action','direction','messageId','epoch','from','to','schemaValid'].map(key=>p.get(key) || '');
 const [run,station,action,direction,messageId,epoch,from,to,valid]=values;
 const bad=()=>{throw new ControlError(400,'VALIDATION_FAILED','Invalid trace filter.');};
 for(const id of [run,station])if(id && !/^[A-Za-z0-9-]{1,64}$/.test(id))bad();
 if(action && !/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(action))bad();
 if(!['','in','out'].includes(direction) || messageId.length>36 || epoch.length>36 || /[\u0000-\u001f\u007f]/.test(messageId+epoch) || !['','true','false'].includes(valid))bad();
 for(const date of [from,to])if(date && (date.length>30 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,19)!==date.slice(0,19)))bad();
 if(from && to && Date.parse(from)>Date.parse(to))bad();
 const raw=p.get('limit') || '50',limit=Number(raw);if(!/^\d{1,3}$/.test(raw) || limit<1 || limit>200)bad();
 const cursor=p.get('cursor');if(cursor && !/^[a-f0-9-]{36}$/.test(cursor))unavailable();
 // New searches select only OCPP 1.6J runs. Keep the previous binding for
 // existing cursors, which may predate that selection boundary.
 const fingerprint=createHash('sha256').update(JSON.stringify(['OCPP 1.6J',values,limit])).digest('hex');
 const priorFingerprint=createHash('sha256').update(JSON.stringify([values,limit])).digest('hex');
 return {values,limit,cursor,fingerprint,priorFingerprint};
}
async function position(client:Client,queryId:string,offset:number):Promise<string>{
 return (await client.query(`INSERT INTO evlab.trace_cursors(id,query_id,page_offset) VALUES($1,$2,$3)
  ON CONFLICT(query_id,page_offset) DO UPDATE SET id=trace_cursors.id RETURNING id`,[randomUUID(),queryId,offset])).rows[0].id;
}
const binding=(scope:Scope,fingerprint:string,limit:number)=>[scope.workspaceId,scope.environmentId,scope.principal,scope.authority || '',scope.membershipRevision || 0,scope.role,fingerprint,limit];

export async function searchTraces(client:Client,scope:Scope,url:URL):Promise<any>{
 const input=queryInput(url);
 // Identity membership is frozen by one SELECT; later reads intentionally apply
 // current retention. READ COMMITTED also rechecks capacity after the mutex.
 await client.query('BEGIN');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  scope=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const args=binding(scope,input.fingerprint,input.limit);
  let snapshot:any,offset=0;
  if(input.cursor){
   snapshot=(await client.query(`SELECT q.*,c.page_offset FROM evlab.trace_cursors c JOIN evlab.trace_queries q ON q.id=c.query_id
    WHERE q.workspace_id=$1 AND q.environment_id=$2 AND q.principal=$3 AND q.authority=$4 AND q.membership_revision=$5 AND q.role=$6
     AND q.query_fingerprint IN ($7,$10) AND q.page_size=$8 AND c.id=$9 AND q.expires_at>clock_timestamp() FOR SHARE OF q`,[...args,input.cursor,input.priorFingerprint])).rows[0];
   if(!snapshot)unavailable();offset=snapshot.page_offset;
  }else{
   // Serialize only new checkpoint allocation, retaining the existing local 1,000-query bound.
   await client.query('SELECT pg_advisory_xact_lock(1163287618,24)');
   await client.query('DELETE FROM evlab.trace_queries WHERE expires_at<=clock_timestamp()');
   const [run,station,action,direction,messageId,epoch,from,to,valid]=input.values;
   const rows=(await client.query(`SELECT f.sequence::text AS sequence FROM evlab.frames f JOIN evlab.runs r
    ON (r.workspace_id,r.environment_id,r.id)=(f.workspace_id,f.environment_id,f.run_id)
    WHERE f.workspace_id=$1 AND f.environment_id=$2 AND ${legacyRunSql('r')} AND r.evidence_expired_at IS NULL
     AND (r.finished_at IS NULL OR r.finished_at>clock_timestamp()-INTERVAL '7 days')
     AND ($3::text='' OR f.run_id=$3) AND ($4::text='' OR r.station_id=$4) AND ($5::text='' OR f.action=$5)
     AND ($6::text='' OR f.direction=$6) AND ($7::text='' OR f.wire->>1=$7) AND ($8::text='' OR f.epoch=$8)
     AND ($9::timestamptz IS NULL OR f.captured_at>=$9::timestamptz) AND ($10::timestamptz IS NULL OR f.captured_at<=$10::timestamptz)
     AND ($11::text='' OR f.schema_valid=($11::text='true')) ORDER BY f.sequence DESC LIMIT 4097`,
    [scope.workspaceId,scope.environmentId,run,station,action,direction,messageId,epoch,from || null,to || null,valid])).rows;
   const ids=rows.slice(0,bound).map(row=>row.sequence),truncated=rows.length>bound;
   snapshot=(await client.query(`SELECT * FROM evlab.trace_queries WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3
    AND authority=$4 AND membership_revision=$5 AND role=$6 AND query_fingerprint=$7 AND page_size=$8
    AND sequence_ids=$9::jsonb AND truncated=$10 AND expires_at>clock_timestamp()+INTERVAL '5 minutes'
    ORDER BY created_at DESC LIMIT 1 FOR SHARE`,[...args,JSON.stringify(ids),truncated])).rows[0];
   if(!snapshot){
    if((await client.query('SELECT count(*)::integer AS count FROM evlab.trace_queries')).rows[0].count>=1000)
     throw new ControlError(429,'TRACE_QUERY_CAPACITY','The bounded local trace continuation capacity is full. Retry after older searches expire.');
    snapshot=(await client.query(`INSERT INTO evlab.trace_queries(id,workspace_id,environment_id,principal,authority,membership_revision,role,query_fingerprint,page_size,sequence_ids,truncated)
     VALUES($9,$1,$2,$3,$4,$5,$6,$7,$8,$10::jsonb,$11) RETURNING *`,[...args,randomUUID(),JSON.stringify(ids),truncated])).rows[0];
   }
  }
  const ids=snapshot.sequence_ids;
  if(!Array.isArray(ids) || ids.length>bound || ids.some((id:any)=>typeof id!=='string' || !/^[1-9][0-9]{0,18}$/.test(id)) || !Number.isInteger(offset) || offset<0 || offset>ids.length || new Set(ids).size!==ids.length)unavailable();
  // Older searches must still prove every original member belongs to OCPP 1.6J.
  // For a protocol-bound search, a removed frame is a gap. A surviving frame
  // from a different protocol or without a matching run invalidates the cursor.
  const namespace=(await client.query(`SELECT count(*)::integer AS count,
   count(*) FILTER (WHERE r.id IS NOT NULL AND ${legacyRunSql('r')})::integer AS compatible
   FROM evlab.frames f LEFT JOIN evlab.runs r
   ON(r.workspace_id,r.environment_id,r.id)=(f.workspace_id,f.environment_id,f.run_id)
   WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.sequence=ANY($3::bigint[])`,[scope.workspaceId,scope.environmentId,ids])).rows[0];
  if(!namespace || !Number.isInteger(namespace.count) || namespace.count<0 ||
    namespace.count>ids.length || namespace.count!==namespace.compatible ||
    (snapshot.query_fingerprint!==input.fingerprint && namespace.count!==ids.length))unavailable();
  const selected=ids.slice(offset,offset+input.limit);
  const rows=(await client.query(`SELECT f.sequence::text AS sequence,f.run_id AS "runId",r.station_id AS "stationId",
   f.epoch,f.direction,f.action,f.wire,f.schema_valid AS "schemaValid",f.redaction_revision AS "redactionRevision",f.authored_step AS "authoredStep",
   f.capture_ordinal::text AS "captureOrdinal",f.validation_reference AS "validationReference",f.schema_fault_code AS "schemaFaultCode",f.captured_at AS "capturedAt",
   f.wire->>1 AS "messageId",COALESCE(f.wire->3->>'timestamp',f.wire->3->'meterValue'->0->>'timestamp',f.wire->2->>'currentTime') AS "sourceTimestamp",
   CASE WHEN exchange.matches=1 AND exchange.original AND f.capture_ordinal>exchange.ordinal AND f.validation_reference IS NOT NULL THEN exchange.sequence END AS "requestSequence",
   CASE WHEN exchange.matches=1 AND exchange.original AND f.capture_ordinal>exchange.ordinal AND f.validation_reference IS NOT NULL AND f.captured_at>=exchange.captured_at
    THEN EXTRACT(EPOCH FROM(f.captured_at-exchange.captured_at))*1000 END AS "latencyMs",
   CASE WHEN f.wire->>0='2' THEN 'Request' WHEN exchange.matches>1 THEN 'Ambiguous request'
    WHEN exchange.matches=1 AND exchange.original AND f.capture_ordinal>exchange.ordinal AND f.validation_reference IS NOT NULL THEN 'Unique original request'
    WHEN exchange.matches=1 THEN 'Unverified correlation' ELSE 'No retained request' END AS "correlationState"
   FROM evlab.frames f JOIN evlab.runs r ON (r.workspace_id,r.environment_id,r.id)=(f.workspace_id,f.environment_id,f.run_id)
   LEFT JOIN LATERAL (SELECT count(*)::integer AS matches,min(c.sequence)::text AS sequence,min(c.captured_at) AS captured_at,
    min(c.capture_ordinal) AS ordinal,bool_and(c.capture_ordinal IS NOT NULL AND c.validation_reference IS NOT NULL) AS original
    FROM evlab.frames c WHERE (c.workspace_id,c.environment_id,c.run_id)=(f.workspace_id,f.environment_id,f.run_id)
     AND c.epoch=f.epoch AND c.action=f.action AND c.wire->>1=f.wire->>1 AND c.wire->>0='2' AND c.direction<>f.direction
     AND c.sequence<f.sequence AND f.wire->>0 IN ('3','4')) exchange ON true
   WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.sequence IN(SELECT value::bigint FROM jsonb_array_elements_text($3::jsonb))
    AND ${legacyRunSql('r')} AND r.evidence_expired_at IS NULL AND (r.finished_at IS NULL OR r.finished_at>clock_timestamp()-INTERVAL '7 days')
   ORDER BY f.sequence DESC`,[scope.workspaceId,scope.environmentId,JSON.stringify(selected)])).rows;
  const pageCursor=await position(client,snapshot.id,offset),firstCursor=offset===0?pageCursor:await position(client,snapshot.id,0);
  const previousCursor=offset>0?await position(client,snapshot.id,Math.max(0,offset-input.limit)):null;
  const nextCursor=offset+input.limit<ids.length?await position(client,snapshot.id,offset+input.limit):null;
  if(!(await client.query('SELECT expires_at>clock_timestamp() AS valid FROM evlab.trace_queries WHERE id=$1',[snapshot.id])).rows[0]?.valid)unavailable();
  await client.query('COMMIT');
  const missing=selected.length-rows.length;
  return {items:rows.map(row=>displayCapture(row,JSON.stringify([scope.workspaceId,scope.environmentId,row.runId]))),pageCursor,firstCursor,previousCursor,nextCursor,redacted:true,
   order:'Newest original capture identity first within a committed search snapshot',querySnapshot:{revision:TRACE_QUERY_REVISION,createdAt:snapshot.created_at,expiresAt:snapshot.expires_at,selectedCount:ids.length,truncated:snapshot.truncated,pageOffset:offset,missingOnPage:missing,gap:missing>0},
   retentionNote:'Current seven-day retention applies to every page. Missing frozen entries are reported as gaps; later commits require a new search.'};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
