import {legacyRunSql,legacyStationSql} from './protocol_scope';
import {projectSessions} from './session_evidence';
import type { Client } from 'pg';
import type { Scope } from './store';
export async function analytics(client:Client,scope:Scope):Promise<any>{
 const args=[scope.workspaceId,scope.environmentId];
 const summary=(await client.query(`SELECT count(*)::int AS total,
 count(*) FILTER(WHERE state='Passed')::int AS passed,count(*) FILTER(WHERE state='Failed')::int AS failed,
 (SELECT count(*)::int FROM evlab.runs all_runs WHERE all_runs.workspace_id=$1 AND all_runs.environment_id=$2 AND all_runs.state IN ('Queued','Running')) AS active,
 count(*) FILTER(WHERE state IN ('InfrastructureError','TimedOut'))::int AS infrastructure,
 count(*) FILTER(WHERE state='Cancelled')::int AS cancelled,
 count(*) FILTER(WHERE gate='Passed' AND state='Passed' AND cleanup='Complete' AND i.status='Complete')::int AS "currentPassedGates",
 (SELECT coalesce(sum(greatest(0,extract(epoch FROM coalesce(all_runs.finished_at,now())-all_runs.started_at))),0)::double precision FROM evlab.runs all_runs WHERE all_runs.workspace_id=$1 AND all_runs.environment_id=$2) AS "observedRunSeconds"
 FROM evlab.runs JOIN evlab.run_evidence_integrity i USING(workspace_id,environment_id,id)
 WHERE workspace_id=$1 AND environment_id=$2 AND ${legacyRunSql('runs')}`,args)).rows[0];
 const days=(await client.query(`SELECT to_char(day,'YYYY-MM-DD') AS day,
 (SELECT count(*)::int FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND ${legacyRunSql('r')} AND r.created_at>=day AT TIME ZONE 'UTC' AND r.created_at<(day+INTERVAL '1 day') AT TIME ZONE 'UTC') AS runs,
 (SELECT count(*)::int FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND ${legacyRunSql('r')} AND r.state='Failed' AND r.created_at>=day AT TIME ZONE 'UTC' AND r.created_at<(day+INTERVAL '1 day') AT TIME ZONE 'UTC') AS failed
 FROM generate_series(date_trunc('day',now() AT TIME ZONE 'UTC')-INTERVAL '6 days',date_trunc('day',now() AT TIME ZONE 'UTC'),INTERVAL '1 day') day ORDER BY day`,args)).rows;
 const fleet=(await client.query(`SELECT count(*) FILTER(WHERE archived_at IS NULL)::int AS stations,
 count(*) FILTER(WHERE archived_at IS NOT NULL)::int AS archived,
 count(*) FILTER(WHERE ${legacyStationSql('stations')} AND evlab.station_current_connection(stations)='Ready' AND archived_at IS NULL)::int AS "observedConnected"
 FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2`,args)).rows[0];
 return {asOf:new Date().toISOString(),summary,days,fleet,source:'OCPP 1.6J recorded outcomes/readiness; generic workspace activity and station counts span all versions',period:'Outcome totals and seven-day UTC charts include OCPP 1.6J only. Active runs, observed run seconds and station/archive counts span all versions.',billing:false};
}
export async function sessions(client:Client,scope:Scope):Promise<any>{
 const rows=(await client.query(`SELECT r.id AS "runId",r.station_id AS "stationId",s.identity AS "stationIdentity",r.state AS "runState",
 r.cleanup,r.created_at AS "createdAt",r.finished_at AS "finishedAt",
 (SELECT coalesce(jsonb_agg(jsonb_build_object('sequence',f.sequence::text,'epoch',f.epoch,'direction',f.direction,'action',f.action,'wire',f.wire,'schemaValid',f.schema_valid,'redactionRevision',f.redaction_revision,'captureOrdinal',f.capture_ordinal::text,'capturedAt',f.captured_at) ORDER BY f.sequence),'[]'::jsonb)
  FROM evlab.frames f WHERE (f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id) AND f.action IN ('StartTransaction','MeterValues','StopTransaction')) AS frames
 FROM evlab.runs r JOIN evlab.stations s ON (s.workspace_id,s.environment_id,s.id)=(r.workspace_id,r.environment_id,r.station_id)
 WHERE r.workspace_id=$1 AND r.environment_id=$2 AND ${legacyRunSql('r')} AND r.evidence_expired_at IS NULL AND coalesce(r.finished_at,now())>now()-INTERVAL '7 days'
 AND EXISTS(SELECT 1 FROM evlab.frames f WHERE (f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id) AND f.action='StartTransaction' AND f.direction='out' AND f.wire->>0='2')
 ORDER BY r.created_at DESC,r.id LIMIT 200`,[scope.workspaceId,scope.environmentId])).rows;
 const items=rows.flatMap(row=>projectSessions(row,row.frames)).slice(0,200);
 return {items,nextCursor:null,limit:200,scope:'Retained original OCPP 1.6J internal session attempts and acknowledged simulated registers',physicalSessions:false};
}
