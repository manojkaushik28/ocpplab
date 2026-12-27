import {legacyStationSql} from './protocol_scope';
import {randomUUID} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {FLEET_REVISION,fleetQuery,fleetSources} from '../../packages/contracts/fleet_inventory';
import {STATION_FIELDS,verifyScope,type Scope} from './store';
import {modelResource} from './model_policy';
import {assertCurrentOperation} from './operation_authority';
type Cursor={scope:string;query:string;key:string;id:string;expiresAt:number};
const cursors=new Map<string,Cursor>();

function rowProjection(row:any):any{
 const original=row._model;delete row._model;delete row._cursorTime;
 let known=false;try{known=original && modelResource(original).runtimeCompatible===true;}catch{}
 row.protocol=known?original.protocol:null;row.modelName=known?original.name:null;row.definitionState=known?'Available':'Unavailable';
 const evses=known && original.schema_revision==='local-single-model@2' && Array.isArray(original.configuration?.evses)?original.configuration.evses:null;
 row.topology={state:evses?'SavedDefinition':'Unavailable',evses,meaning:evses?'Saved virtual model mapping; not an observed physical topology.':'No qualified explicit topology definition is available.'};
 row.lastSeenAt=[row.lastBootAt,row.lastHeartbeatAt].filter(Boolean).sort().at(-1) || null;
 row.faults={state:'Unknown',count:null,observedAt:null,meaning:'Fault telemetry is unavailable. No observed zero is inferred.'};return row;
}
export async function fleetInventory(client:Client,scope:Scope,url:URL):Promise<any>{
 const query=fleetQuery(url.searchParams),{cursor:token,...filters}=query,key=JSON.stringify(filters),context=JSON.stringify([scope.principal,scope.workspaceId,scope.environmentId,scope.authority || '']);
 for(const [id,value] of cursors)if(value.expiresAt<=Date.now())cursors.delete(id);
 const cursor=token?cursors.get(token):undefined;if(token && (!cursor || cursor.scope!==context || cursor.query!==key))throw new ControlError(400,'VALIDATION_FAILED','Inventory cursor expired or does not match this query/context.',{cursor:'Apply the query again from its first page.'});
 const identity=query.sort.startsWith('identity'),descending=query.sort.endsWith('desc'),column=identity?'identity COLLATE "C"':'"_cursorTime"::timestamptz',comparison=descending?'<':'>',direction=descending?'DESC':'ASC',cast=identity?'::text COLLATE "C"':'::timestamptz';
 await client.query('BEGIN');
 try{
  await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const observed=(await client.query(`WITH observed AS MATERIALIZED(SELECT ${STATION_FIELDS},created_at::text AS "_cursorTime" FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND archived_at IS NULL AND ${legacyStationSql('stations')}), filtered AS MATERIALIZED(SELECT * FROM observed WHERE $3 IN ('All','Simulated') AND($4='' OR strpos(lower(identity),lower($4))>0) AND($5='' OR "connectionState"=$5) AND($6='' OR "modelRevisionId"=$6) AND($7='' OR "targetRevisionId"=$7) AND($8='' OR $8='unassigned' AND "siteId" IS NULL OR "siteId"=$8) AND($9='' OR tags ? $9))
   SELECT to_char(statement_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "evaluatedAt",(SELECT count(*)::int FROM filtered) AS total,
   (SELECT coalesce(jsonb_agg(to_jsonb(page)),'[]'::jsonb) FROM(SELECT f.*,to_jsonb(m) AS _model,t.name AS "targetName",s.name AS "siteName" FROM filtered f LEFT JOIN evlab.models m ON m.workspace_id=$1 AND m.environment_id=$2 AND m.revision_id=f."modelRevisionId" LEFT JOIN evlab.targets t ON t.workspace_id=$1 AND t.environment_id=$2 AND t.revision_id=f."targetRevisionId" LEFT JOIN evlab.sites s ON s.workspace_id=$1 AND s.environment_id=$2 AND s.id=f."siteId" WHERE($10::text IS NULL OR(${column},f.id)${comparison}($10${cast},$11::text)) ORDER BY ${column} ${direction},f.id ${direction} LIMIT $12)page) AS rows`,[scope.workspaceId,scope.environmentId,query.source,query.q,query.connection,query.modelRevisionId,query.targetRevisionId,query.siteId,query.tag,cursor?.key || null,cursor?.id || '',query.limit+1])).rows[0];
  await assertCurrentOperation(client,scope,'fleet.stations');await client.query('COMMIT');
  const rows=observed.rows,items=rows.slice(0,query.limit);let nextCursor:string|null=null;
  if(rows.length>query.limit){const last=items[items.length-1];if(cursors.size>=1000)for(const old of cursors.keys()){cursors.delete(old);break;}nextCursor=randomUUID();cursors.set(nextCursor,{scope:context,query:key,key:identity?last.identity:last._cursorTime,id:last.id,expiresAt:Date.now()+3600000});}
  const sources=fleetSources(query.source,observed.total),complete=sources.every(source=>source.status==='Available');
  return {revision:FLEET_REVISION,scope:{workspaceId:scope.workspaceId,environmentId:scope.environmentId},evaluatedAt:observed.evaluatedAt,query:filters,sources,completeness:complete?'Complete':'Partial',matchedCount:complete?observed.total:null,returnedCount:items.length,items:items.map(rowProjection),nextCursor,pagingMeaning:'Each page contains OCPP 1.6J virtual stations only and is a current observation. Changing records/freshness may affect later pages; this is not a multi-page snapshot.'};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
