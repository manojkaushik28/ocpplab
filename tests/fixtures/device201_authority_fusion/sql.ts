export const CURRENT_AUTHORITY_SQL=`SELECT m.*,p.payload,r.station_id,r.snapshot AS run_snapshot,
   to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS run_created,
   to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded
   FROM evlab.device201_authority_metadata m JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(m.workspace_id,m.environment_id,m.run_id)
   JOIN evlab.device201_authority_payloads p ON(p.workspace_id,p.environment_id,p.run_id,p.kind,p.resource_id)=(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)
   WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND m.kind=$4 AND m.resource_id=$5 FOR SHARE OF m,p,r`;
export const FUSED_AUTHORITY_SQL=`SELECT m.*,p.payload,(SELECT rq.payload FROM evlab.device201_resource_request_payloads rq WHERE(rq.workspace_id,rq.environment_id,rq.run_id,rq.kind,rq.resource_id)=(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id) FOR SHARE) AS original_request,r.station_id,r.snapshot AS run_snapshot,
   to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS run_created,
   to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded
   FROM evlab.device201_authority_metadata m JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(m.workspace_id,m.environment_id,m.run_id)
   JOIN evlab.device201_authority_payloads p ON(p.workspace_id,p.environment_id,p.run_id,p.kind,p.resource_id)=(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)
   WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND m.kind=$4 AND m.resource_id=$5 FOR SHARE OF m,p,r`;
