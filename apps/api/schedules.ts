import {legacyStationSql,legacySuiteSql,legacyRunSql} from './protocol_scope';
import type { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { ControlError, requireObject } from '../../packages/contracts/local';
import { runInput } from '../../packages/contracts/runs';
import { withDatabase, verifyScope, type Scope } from './store';
import { createRun, write, idempotent, audit } from './run_store';
import { checkAuthority } from './auth';
import type { Schemas } from './ocpp16';
function scheduleNamespaceSql(table:string):string{return `EXISTS(SELECT 1 FROM evlab.stations legacy_schedule_station JOIN evlab.suites legacy_schedule_suite ON(legacy_schedule_suite.workspace_id,legacy_schedule_suite.environment_id)=(legacy_schedule_station.workspace_id,legacy_schedule_station.environment_id) WHERE(legacy_schedule_station.workspace_id,legacy_schedule_station.environment_id,legacy_schedule_station.id)=(${table}.workspace_id,${table}.environment_id,${table}.station_id) AND legacy_schedule_suite.revision_id=${table}.suite_revision_id AND ${legacyStationSql('legacy_schedule_station')} AND ${legacySuiteSql('legacy_schedule_suite')})`;}
async function assertScheduleNamespace(client:Client,w:string,e:string,station:string,suite:string):Promise<void>{
 const found=(await client.query(`SELECT 1 FROM evlab.stations s JOIN evlab.suites q ON(q.workspace_id,q.environment_id)=(s.workspace_id,s.environment_id) WHERE s.workspace_id=$1 AND s.environment_id=$2 AND s.id=$3 AND q.revision_id=$4 AND ${legacyStationSql('s')} AND ${legacySuiteSql('q')}`,[w,e,station,suite])).rows.length;
 if(!found)throw new ControlError(404,'NOT_FOUND','Saved station/suite revision not found.');
}
const FIELDS=`id,name,station_id AS "stationId",suite_revision_id AS "suiteRevisionId",credential_id AS "credentialId",
 interval_seconds AS "intervalSeconds",enabled,revision,next_at AS "nextAt",last_state AS "lastState",last_reason AS "lastReason"`;
export async function scheduleList(client:Client,scope:Scope):Promise<unknown>{
 await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 try{
 const items=(await client.query(`SELECT ${FIELDS} FROM evlab.schedules WHERE workspace_id=$1 AND environment_id=$2 AND ${scheduleNamespaceSql('schedules')} ORDER BY created_at DESC LIMIT 100`,[scope.workspaceId,scope.environmentId])).rows;
 const ticks=(await client.query(`SELECT schedule_id AS "scheduleId",tick_at AS "tickAt",state,run_id AS "runId",reason FROM evlab.schedule_ticks WHERE workspace_id=$1 AND environment_id=$2 AND EXISTS(SELECT 1 FROM evlab.schedules s WHERE(s.workspace_id,s.environment_id,s.id)=(schedule_ticks.workspace_id,schedule_ticks.environment_id,schedule_ticks.schedule_id) AND ${scheduleNamespaceSql('s')}) AND(run_id IS NULL OR EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(schedule_ticks.workspace_id,schedule_ticks.environment_id,schedule_ticks.run_id) AND ${legacyRunSql('r')})) ORDER BY tick_at DESC LIMIT 100`,[scope.workspaceId,scope.environmentId])).rows;
 await client.query('COMMIT');
 return {items,ticks,misfirePolicy:'Skip missed intervals; never catch up in a burst.',overlapPolicy:'Skip while an earlier run of this schedule is queued or running.'};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
export async function createSchedule(client:Client,scope:Scope,input:unknown,key:string,requestId:string):Promise<any>{
 const value=requireObject(input);
 if(Object.keys(value).some(k=>!['name','stationId','suiteRevisionId','seed','credentialId','intervalSeconds'].includes(k)) || typeof value.name!=='string' || !value.name.trim() || value.name.length>100 || !Number.isInteger(value.intervalSeconds)||Number(value.intervalSeconds)<60||Number(value.intervalSeconds)>86400 ||typeof value.credentialId!=='string')throw new ControlError(400,'VALIDATION_FAILED','Use name, saved station/suite, seed, your write credential ID and intervalSeconds 60–86400.');
 const run=runInput({stationId:value.stationId,suiteRevisionId:value.suiteRevisionId,seed:value.seed});
 return write(client,scope,async()=>{
  await assertScheduleNamespace(client,scope.workspaceId,scope.environmentId,run.stationId,run.suiteRevisionId);
  return idempotent(client,scope,'schedules.create',key,JSON.stringify({...run,name:value.name,credentialId:value.credentialId,intervalSeconds:value.intervalSeconds}),async()=>{
  if((await client.query('SELECT count(*)::int AS n FROM evlab.schedules WHERE workspace_id=$1 AND environment_id=$2',[scope.workspaceId,scope.environmentId])).rows[0].n>=100)throw new ControlError(409,'LIMIT_EXCEEDED','The local environment supports up to 100 schedule records.');
  const grant=(await client.query(`SELECT generation,scopes,allowed_operations,role_ceiling FROM evlab.developer_credentials WHERE id=$1 AND workspace_id=$2 AND environment_id=$3 AND owner_id=$4 AND expires_at>now() AND revoked_at IS NULL`,[value.credentialId,scope.workspaceId,scope.environmentId,scope.principal])).rows[0];
  if(!grant || !grant.scopes.includes('write') || !grant.allowed_operations.includes('runs.create') || grant.role_ceiling!=='Operator')throw new ControlError(403,'ACCESS_DENIED','Select your own active environment write credential.');
  const station=(await client.query(`SELECT id FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND archived_at IS NULL AND ${legacyStationSql('stations')}`,[scope.workspaceId,scope.environmentId,run.stationId])).rows[0];
  const suite=(await client.query(`SELECT revision_id FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND ${legacySuiteSql('suites')}`,[scope.workspaceId,scope.environmentId,run.suiteRevisionId])).rows[0];
  if(!station || !suite)throw new ControlError(404,'NOT_FOUND','Saved station/suite revision not found.');
  const result=(await client.query(`INSERT INTO evlab.schedules(workspace_id,environment_id,id,name,owner_id,station_id,suite_revision_id,credential_id,credential_generation,interval_seconds,seed,next_at)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now()+$10::int*INTERVAL '1 second') RETURNING ${FIELDS}`,[scope.workspaceId,scope.environmentId,randomUUID(),String(value.name).trim(),scope.principal,run.stationId,run.suiteRevisionId,value.credentialId,grant.generation,value.intervalSeconds,run.seed])).rows[0];
  await audit(client,scope,'schedule.created',result.id,requestId);return result;
 });});
}
export async function toggleSchedule(client:Client,scope:Scope,id:string,input:unknown,requestId:string):Promise<any>{
 const value=requireObject(input);
 if(Object.keys(value).length!==2 || typeof value.enabled!=='boolean' || !Number.isInteger(value.revision))throw new ControlError(400,'VALIDATION_FAILED','Use enabled and current revision.');
 return write(client,scope,async current=>{
  const previous=(await client.query(`SELECT owner_id,revision FROM evlab.schedules WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${scheduleNamespaceSql('schedules')} FOR UPDATE`,[scope.workspaceId,scope.environmentId,id])).rows[0];
  if(!previous)throw new ControlError(404,'NOT_FOUND','Schedule not found.');
  if(current.role!=='Administrator' && previous.owner_id!==scope.principal)throw new ControlError(403,'ACCESS_DENIED','Only the owner or Administrator may change this schedule.');
  if(previous.revision!==value.revision)throw new ControlError(409,'STATE_CONFLICT','Schedule changed. Refresh first.');
  const result=(await client.query(`UPDATE evlab.schedules SET enabled=$4,revision=revision+1,next_at=CASE WHEN $4::boolean THEN greatest(next_at,now()+interval_seconds*INTERVAL '1 second') ELSE next_at END WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 RETURNING ${FIELDS}`,[scope.workspaceId,scope.environmentId,id,value.enabled])).rows[0];
  await audit(client,scope,value.enabled?'schedule.enabled':'schedule.disabled',id,requestId);return result;
 });
}
export async function claimTick():Promise<any>{
 return withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   const row=(await client.query(`SELECT * FROM evlab.schedules WHERE enabled=true AND next_at<=clock_timestamp() AND (lease_until IS NULL OR lease_until<clock_timestamp()) ORDER BY next_at FOR UPDATE SKIP LOCKED LIMIT 1`)).rows[0];
   if(!row){await client.query('COMMIT');return null;}
   row.fence=randomUUID();
   const updated=(await client.query(`UPDATE evlab.schedules SET fence=$4,lease_until=clock_timestamp()+INTERVAL '30 seconds',current_tick_at=date_trunc('milliseconds',coalesce(current_tick_at,next_at)) WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 RETURNING current_tick_at`,[row.workspace_id,row.environment_id,row.id,row.fence])).rows[0];
   row.current_tick_at=updated.current_tick_at;
   await client.query(`INSERT INTO evlab.schedule_ticks(workspace_id,environment_id,schedule_id,tick_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[row.workspace_id,row.environment_id,row.id,row.current_tick_at]);
   await client.query('COMMIT');return row;
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
export async function dispatchTick(row:any,schemas:Schemas):Promise<void>{
 let state='Admitted',reason:string|null=null,runId:string|null=null,disable=false;
 const authority=`credential:${row.credential_id}:${row.credential_generation}`;
 try{
  await withDatabase(client=>assertScheduleNamespace(client,row.workspace_id,row.environment_id,row.station_id,row.suite_revision_id));
  const linked=await withDatabase(async client=>(await client.query(`SELECT run_id,(run_id IS NULL OR EXISTS(SELECT 1 FROM evlab.runs r WHERE(r.workspace_id,r.environment_id,r.id)=(schedule_ticks.workspace_id,schedule_ticks.environment_id,schedule_ticks.run_id) AND ${legacyRunSql('r')})) AS legacy_namespace FROM evlab.schedule_ticks WHERE workspace_id=$1 AND environment_id=$2 AND schedule_id=$3 AND tick_at=$4`,[row.workspace_id,row.environment_id,row.id,row.current_tick_at])).rows[0]);
  if(linked && !linked.legacy_namespace){runId=linked.run_id;throw new ControlError(404,'NOT_FOUND','Original scheduled run not found.');}
  if(linked?.run_id){
   runId=linked.run_id;reason='ADMISSION_RECOVERED';
   try{await checkAuthority(authority,row.owner_id,false,{workspaceId:row.workspace_id,environmentId:row.environment_id});}
   catch(error){if(!(error instanceof ControlError)||error.status>=500)return;reason=error.code;disable=true;}
  }else{
  await checkAuthority(authority,row.owner_id,false,{workspaceId:row.workspace_id,environmentId:row.environment_id});
  await withDatabase(async client=>{
   const scope=await verifyScope(client,row.owner_id,row.workspace_id,row.environment_id,'machine',authority);
   const tick=new Date(row.current_tick_at).toISOString();
   const run=await createRun(client,scope,{stationId:row.station_id,suiteRevisionId:row.suite_revision_id,seed:row.seed},'schedule:'+row.id+':'+tick,row.fence,schemas.bundleSha256,{trigger:{kind:'schedule',scheduleId:row.id,tickAt:tick},guard:async()=>{
    const enabled=(await client.query('SELECT 1 FROM evlab.schedules WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4 AND enabled=true AND lease_until>clock_timestamp() FOR SHARE',[row.workspace_id,row.environment_id,row.id,row.fence])).rows.length;
    if(!enabled)throw new ControlError(409,'SCHEDULE_DISABLED','Schedule was disabled or its lease changed.');
    const overlap=(await client.query(`SELECT 1 FROM evlab.idempotency i JOIN evlab.runs r ON (r.workspace_id,r.environment_id,r.id)=(i.workspace_id,i.environment_id,i.result->>'id')
     WHERE i.workspace_id=$1 AND i.environment_id=$2 AND i.principal=$3 AND i.operation='runs.create' AND i.key LIKE $4 AND i.key<>$5 AND r.state IN ('Queued','Running')`,[row.workspace_id,row.environment_id,row.owner_id,'schedule:'+row.id+':%','schedule:'+row.id+':'+tick])).rows.length;
    if(overlap)throw new ControlError(409,'SCHEDULE_OVERLAP','Previous scheduled run is still admitted.');
   },onAdmitted:async run=>{
    const updated=await client.query(`UPDATE evlab.schedule_ticks SET run_id=$5,state='Admitted' WHERE workspace_id=$1 AND environment_id=$2 AND schedule_id=$3 AND tick_at=$4 AND run_id IS NULL`,[row.workspace_id,row.environment_id,row.id,row.current_tick_at,run.id]);
    if(updated.rowCount!==1)throw new ControlError(409,'SCHEDULE_TICK_CHANGED','The original schedule tick changed before admission.');
   }});
   runId=run.id;
  });
  }
 }catch(error){if(!(error instanceof ControlError)||error.status>=500)return;reason=error.code;state=['SCHEDULE_OVERLAP','LIMIT_EXCEEDED','STATE_CONFLICT','SCHEDULE_DISABLED'].includes(reason)?'Skipped':'Failed';disable=['DISPATCH_REVOKED','ACCESS_DENIED','MFA_REQUIRED','NOT_FOUND'].includes(reason);}
 await withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   const updated=await client.query(`UPDATE evlab.schedules SET last_state=$5,last_reason=$6,enabled=CASE WHEN $7::boolean THEN false ELSE enabled END,revision=CASE WHEN $7::boolean THEN revision+1 ELSE revision END,
    next_at=greatest(next_at+interval_seconds*INTERVAL '1 second',clock_timestamp()+interval_seconds*INTERVAL '1 second'),current_tick_at=NULL,lease_until=NULL,fence=NULL
    WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4 AND lease_until>clock_timestamp()`,[row.workspace_id,row.environment_id,row.id,row.fence,state,reason,disable]);
   if(updated.rowCount)await client.query(`UPDATE evlab.schedule_ticks SET state=$5,run_id=$6,reason=$7,finished_at=now() WHERE workspace_id=$1 AND environment_id=$2 AND schedule_id=$3 AND tick_at=$4`,[row.workspace_id,row.environment_id,row.id,row.current_tick_at,state,runId,reason]);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
export function startScheduler(schemas:Schemas):void{
 let busy=false;
 const tick=async()=>{if(busy)return;busy=true;try{const row=await claimTick();if(row)await dispatchTick(row,schemas);}catch{console.error('Local scheduler dependency unavailable; lease retry will reuse the original tick.');}finally{busy=false;}};
 const timer=setInterval(()=>{void tick();},500);timer.unref();void tick();
}
