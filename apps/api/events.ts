import {legacyRunSql} from './protocol_scope';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { ControlError } from '../../packages/contracts/local';
import type { Scope } from './store';
import { getRun } from './run_store';

function greater(a:string,b:string):boolean { return a.length!==b.length?a.length>b.length:a>b; }

// The cursor carries one position per run. A global bigserial high-water mark
// can skip a lower-ID event committed later by a different run/transaction.
export async function eventPage(client:Client,scope:Scope,url:URL,runId=''):Promise<any>{
 for(const key of url.searchParams.keys())if(!['after','cursor','limit','runId'].includes(key) || url.searchParams.getAll(key).length!==1)
  throw new ControlError(400,'VALIDATION_FAILED','Unknown or repeated event query.');
 const filter=url.searchParams.get('runId') || runId;
 if(runId && filter!==runId || filter && !/^[A-Za-z0-9-]{1,64}$/.test(filter))throw new ControlError(400,'VALIDATION_FAILED','Invalid event run filter.');
 if(filter)await getRun(client,scope,filter);
 const raw=url.searchParams.get('limit') || '100';
 if(!/^\d{1,3}$/.test(raw) || Number(raw)<1 || Number(raw)>200)throw new ControlError(400,'VALIDATION_FAILED','Event limit is 1–200.');
 const after=url.searchParams.get('after');const explicit=url.searchParams.get('cursor');
 if(explicit && after && after!=='0')throw new ControlError(400,'VALIDATION_FAILED','Use one event resume cursor.');
 const bootstrap=after==='now';
 const token=explicit || (after && !['0','now'].includes(after)?after:'');
 if(token && !/^[a-f0-9-]{36}$/.test(token))throw new ControlError(410,'EVENT_CURSOR_REQUIRED','Refresh the scoped snapshot and resume with the returned opaque event cursor.',{after:'Numeric high-water marks are not safe across concurrent run commits.'});
 const args=[scope.workspaceId,scope.environmentId,scope.principal,scope.authority || '',filter];
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try{
  let positions:Record<string,string>={};
  if(token){
   const found=(await client.query(`SELECT positions FROM evlab.event_cursors WHERE id=$6 AND workspace_id=$1 AND environment_id=$2
    AND principal=$3 AND authority=$4 AND run_id=$5 AND expires_at>now()`,[...args,token])).rows[0];
   if(!found)throw new ControlError(400,'INVALID_CURSOR','Event cursor expired or belongs to another principal, scope or query.');
   positions=found.positions;
   if(!positions||typeof positions!=='object'||Array.isArray(positions)||Object.keys(positions).length>4096||Object.entries(positions).some(([id,value])=>!/^[A-Za-z0-9-]{1,64}$/.test(id)||typeof value!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(value)))throw new ControlError(400,'INVALID_CURSOR','Event cursor inventory is unavailable; refresh the scoped snapshot.');
   const permitted=(await client.query(`SELECT r.id FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=ANY($3::text[]) AND ${legacyRunSql('r')}`,[scope.workspaceId,scope.environmentId,Object.keys(positions)])).rows;
   const legacy=new Set(permitted.map(row=>row.id));positions=Object.fromEntries(Object.entries(positions).filter(([id])=>legacy.has(id)));
  }
  const heads=(await client.query(`SELECT run_id AS "runId",pruned_through::text AS pruned,last_sequence::text AS last FROM evlab.event_heads
   WHERE workspace_id=$1 AND environment_id=$2 AND ($3::text='' OR run_id=$3)
   AND EXISTS(SELECT 1 FROM evlab.runs r WHERE r.workspace_id=event_heads.workspace_id AND r.environment_id=event_heads.environment_id AND r.id=event_heads.run_id AND ${legacyRunSql('r')})
   AND ($5::boolean OR last_event_at>now()-INTERVAL '7 days' OR $4::jsonb ? run_id) LIMIT 4097`,[scope.workspaceId,scope.environmentId,filter,JSON.stringify(positions),bootstrap])).rows;
  if(heads.length>4096)throw new ControlError(400,'QUERY_LIMIT','Narrow the event feed to one run before resuming.');
  let gap=false;
  if(bootstrap)for(const head of heads)positions[head.runId]=head.last;
  for(const head of heads)if(greater(head.pruned,positions[head.runId] || '0'))gap=true;
  const rows=(await client.query(`SELECT id::text AS "eventId",kind AS type,1 AS version,workspace_id AS "workspaceId",environment_id AS "environmentId",
   resource_id AS "runId",run_sequence::text AS "runSequence",id::text AS sequence,captured_at AS "capturedAt",data AS payload
   FROM evlab.events WHERE workspace_id=$1 AND environment_id=$2 AND ($3::text='' OR resource_id=$3)
   AND EXISTS(SELECT 1 FROM evlab.runs r WHERE r.workspace_id=events.workspace_id AND r.environment_id=events.environment_id AND r.id=events.resource_id AND ${legacyRunSql('r')})
   AND run_sequence>coalesce(($4::jsonb->>resource_id)::bigint,0)
   AND captured_at>now()-INTERVAL '7 days' ORDER BY id LIMIT $5`,[scope.workspaceId,scope.environmentId,filter,JSON.stringify(positions),Number(raw)])).rows;
  // Expired records may not have been swept yet. Detect those gaps directly as
  // well; do not confuse normal gaps in global database identities with loss.
  const missing=(await client.query(`SELECT EXISTS(SELECT 1 FROM evlab.events WHERE workspace_id=$1 AND environment_id=$2
   AND ($3::text='' OR resource_id=$3) AND captured_at<=now()-INTERVAL '7 days'
   AND EXISTS(SELECT 1 FROM evlab.runs r WHERE r.workspace_id=events.workspace_id AND r.environment_id=events.environment_id AND r.id=events.resource_id AND ${legacyRunSql('r')})
   AND run_sequence>coalesce(($4::jsonb->>resource_id)::bigint,0)) AS gap`,[scope.workspaceId,scope.environmentId,filter,JSON.stringify(positions)])).rows[0].gap;
  gap=gap || missing;
  for(const row of rows)positions[row.runId]=row.runSequence;
  const next=randomUUID();
  // Persisted opaque cursors survive API restarts. Scope/grant checks above are
  // repeated on every request; a token itself never grants evidence access.
  await client.query(`DELETE FROM evlab.event_cursors WHERE expires_at<=now() OR id IN
   (SELECT id FROM evlab.event_cursors WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 ORDER BY created_at DESC OFFSET 999)`,args.slice(0,3));
  await client.query(`INSERT INTO evlab.event_cursors(id,workspace_id,environment_id,principal,authority,run_id,positions)
   VALUES($6,$1,$2,$3,$4,$5,$7::jsonb)`,[...args,next,JSON.stringify(positions)]);
  await client.query('COMMIT');
  return {items:rows.map(row=>({...row,kind:row.type==='run.queued'?'run.created':row.type.startsWith('run.')?'run.changed':row.type,resourceId:row.runId,data:row.payload})),nextCursor:next,nextAfter:next,
   retentionDays:7,delivery:'poll or bounded SSE batch',ordering:'Per-run sequence; no cross-run commit order promised',gap,snapshotRequired:gap || bootstrap,
   snapshotUrl:filter?`/v1/workspaces/${scope.workspaceId}/environments/${scope.environmentId}/runs/${filter}`:`/v1/workspaces/${scope.workspaceId}/environments/${scope.environmentId}/runs`,
   historical:true,notice:'Events describe recorded transitions. Read the current run to obtain its current evidence gate.'};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
