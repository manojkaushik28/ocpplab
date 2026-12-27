import {legacyRunSql,legacyStationSql,legacyModelSql} from './protocol_scope';
import type {Client} from 'pg';
import {ControlError,mayWrite} from '../../packages/contracts/local';
import {STATION_FIELDS,verifyScope,type Scope} from './store';
import {modelResource} from './model_policy';
import {RUN_FIELDS} from './run_store';
import {assertCurrentOperation} from './operation_authority';

export async function stationInvestigation(client:Client,scope:Scope,id:string):Promise<any>{
 await client.query('BEGIN');
 try{
  const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const row=(await client.query(`WITH investigation AS MATERIALIZED(
   SELECT ${STATION_FIELDS},(SELECT to_jsonb(m) FROM evlab.models m WHERE m.workspace_id=stations.workspace_id AND m.environment_id=stations.environment_id AND m.revision_id=stations.model_revision_id AND ${legacyModelSql('m')}) AS model
   FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${legacyStationSql('stations')}), recent AS MATERIALIZED(
   SELECT ${RUN_FIELDS} FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND station_id=$3 AND ${legacyRunSql('runs')} ORDER BY created_at DESC,id DESC LIMIT 10)
   SELECT to_char(statement_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "evaluatedAt",
    (SELECT to_jsonb(s) FROM investigation s) AS station,
    (SELECT count(*)::int FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND station_id=$3 AND ${legacyRunSql('runs')}) AS total,
    (SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC,r.id DESC),'[]'::jsonb) FROM recent r) AS runs`,[scope.workspaceId,scope.environmentId,id])).rows[0];
  await assertCurrentOperation(client,scope,'stationinvestigation.get');
  if(!row.station)throw new ControlError(404,'NOT_FOUND','Station not found.');
  const station=row.station,original=station.model;if(station.source!=='Simulated')throw new ControlError(403,'SOURCE_UNAVAILABLE','Only the implemented virtual station source is available.');let model:any=null;
  if(original){const candidate=modelResource(original);if(candidate.runtimeCompatible)model=candidate;}
  let canAdmit=mayWrite(current.role) && !station.archivedAt && !!model;
  if(canAdmit && current.authority?.startsWith('credential:')){
   const parts=current.authority.split(':');canAdmit=(await client.query("SELECT 1 FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5 AND revoked_at IS NULL AND expires_at>clock_timestamp() AND scopes ? 'write' AND allowed_operations ? 'runs.create'",[parts[1],Number(parts[2]),current.principal,current.workspaceId,current.environmentId])).rows.length>0;
  }
  const base='/w/'+encodeURIComponent(scope.workspaceId)+'/e/'+encodeURIComponent(scope.environmentId);
  const runs=row.runs.map((r:any)=>{const evidenceState=r.evidenceState;return {id:r.id,state:r.state,cleanup:r.cleanup,gate:evidenceState==='Expired'?'Blocked':r.gate,recordedGate:r.recordedGate,captureIntegrity:r.captureIntegrity,evidenceState,createdAt:r.createdAt,finishedAt:r.finishedAt,runHref:base+'/runs/'+encodeURIComponent(r.id),logsHref:evidenceState==='Expired'?null:base+'/traces?runId='+encodeURIComponent(r.id)+'&stationId='+encodeURIComponent(id)};});
  const result={revision:'local-station-investigation@1',scope:{workspaceId:scope.workspaceId,environmentId:scope.environmentId},evaluatedAt:row.evaluatedAt,source:'Simulated',station:{id:station.id,identity:station.identity,archivedAt:station.archivedAt},
   configuration:{state:model?'Available':'Unavailable',modelRevisionId:station.modelRevisionId,normalization:model?.normalization || null,protocol:model?.protocol || null,kind:model?.kind || null,name:model?.name || null,firmwareVersion:model?.runtimeConfiguration?.firmwareVersion || null,evses:model?.runtimeConfiguration?.evses || null,meaning:model?'Saved immutable virtual definition with its explicit normalization label. Connector mapping, maximum power and firmware are configuration or labelled legacy runtime projection, not physical observations.':'The saved model revision is missing or outside the approved local simulator policy. No default definition is substituted.'},
   network:{state:station.connectionState,recordedState:station.recordedConnectionState,registrationStatus:station.registrationStatus,epoch:station.connectionEpoch,runId:station.connectionRunId,lastBootAt:station.lastBootAt,lastHeartbeatAt:station.lastHeartbeatAt,freshUntil:station.connectionFreshUntil,heartbeatIntervalSeconds:station.heartbeatIntervalSeconds,observedAt:station.observedAt,uptimeSeconds:null,meaning:'Current connection state uses the run owner, lease and response freshness. Recorded boot/heartbeat is historical; uptime and physical network addresses are not observed.'},
   history:{matchedCount:row.total,returnedCount:runs.length,limit:10,truncated:row.total>runs.length,items:runs,meaning:'Newest ten OCPP 1.6J station runs at this observation. Total counts retained run metadata, including records whose evidence expired. Current gates are separate from original recorded gates.'},
   sessions:{href:base+'/sessions?stationId='+encodeURIComponent(id),meaning:'Inspect currently retained original simulated attempts; this navigation neither exports evidence nor observes physical sessions.'},
   unavailable:[{id:'connector-observation',title:'Observed connector state',meaning:'The saved connector mapping is available above when qualified. Continuous connector availability and fault telemetry require an implemented observation adapter.'},{id:'diagnostics',title:'Device diagnostics',meaning:'No device diagnostics inventory has been captured.'},{id:'firmware-certificates',title:'Device firmware and certificates',meaning:'Declared model firmware is not observed device firmware. Device certificate inventory is unavailable.'},{id:'configuration-properties',title:'Device configuration properties',meaning:'Read-only/write-only device property metadata and GetConfiguration/ChangeConfiguration controls are not implemented.'},{id:'energy-flow',title:'Energy flow',meaning:'No continuous device energy-flow observation exists. Original per-session measurements have their own evidence view.'}],
   commands:{state:'NotImplemented',actionIds:[],runAdmissionHref:canAdmit?base+'/runs?station='+encodeURIComponent(id):null,meaning:'Additional station commands require selected action/profile qualification under D03. The separate explicit internal test-run workflow retains its own admission and authority checks.'}};
  await assertCurrentOperation(client,scope,'stationinvestigation.get');
  const expired=(await client.query(`SELECT id FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=ANY($3::text[]) AND ${legacyRunSql('runs')} AND(evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days')`,[scope.workspaceId,scope.environmentId,runs.map((r:any)=>r.id)])).rows.map((r:any)=>r.id);
  for(const run of runs)if(expired.includes(run.id)){run.evidenceState='Expired';run.gate='Blocked';run.logsHref=null;}
  await client.query('COMMIT');return result;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
