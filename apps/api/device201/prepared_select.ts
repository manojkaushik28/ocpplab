/** Five private fixed SELECT plans only. Every call sends fresh parameters and executes SQL. */
export const ADMISSION_NAME='evlab_d201_admission_v1';
export const SOURCE_PRESENCE_NAME='evlab_d201_source_presence_v1';
export const ADMISSION_SQL=`SELECT r.fence,r.state,r.execution_phase AS shared_phase,r.cancel_requested AS cancel,
   to_char(r.lease_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS lease,
   to_char(r.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS started,
   to_char(r.cleanup_started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS cleanup_started,
   to_char(r.cleanup_deadline AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS cleanup_deadline,
   to_char(r.evidence_expired_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS expired,
   to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS now,
   r.snapshot#>>'{device,sourceFingerprint}' AS admitted,r.snapshot->'seed' AS run_seed,
   jsonb_build_object('modelRevisionId',r.snapshot#>>'{device,modelRevisionId}','targetRevisionId',r.snapshot#>>'{device,targetRevisionId}',
    'extensionRevisionId',r.snapshot#>>'{device,extensionRevisionId}','sourceSuiteRevisionId',r.snapshot#>>'{device,sourceSuiteRevisionId}',
    'sourceSuiteFingerprint',r.snapshot#>>'{device,sourceSuiteFingerprint}','identitySeedFingerprint',r.snapshot#>>'{device,identitySeedFingerprint}',
    'seed',r.snapshot#>'{device,seed}','stationRevision',r.snapshot#>'{device,stationRevision}') AS snapshot_bindings,
   d.source_fingerprint AS fingerprint,d.model_revision_id,d.target_revision_id,d.extension_revision_id,d.source_suite_revision_id,d.source_suite_fingerprint,
   d.station_revision,d.seed,d.identity_seed_fingerprint,p.fingerprint AS payload_fingerprint,p.payload,
   m.configuration AS model_definition,t.definition AS target_definition,x.payload AS extension_definition,u.definition AS suite_definition,k.identity_seed,
   ex.execution_fence AS original_fence,ex.source_fingerprint AS execution_fingerprint,
   to_char(ex.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS execution_started,
   to_char(ex.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS execution_recorded,
   rs.execution_fence AS runtime_fence,rs.phase,rs.revision AS runtime_revision,
   to_char(rs.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS runtime_recorded,
   to_char(rs.updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS runtime_updated,
   sf.code AS source_fault,sf.execution_fence AS fault_fence
   FROM evlab.runs r JOIN evlab.device201_run_metadata d ON(d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id)
   LEFT JOIN evlab.device201_run_payloads p ON(p.workspace_id,p.environment_id,p.run_id)=(r.workspace_id,r.environment_id,r.id)
   LEFT JOIN evlab.device201_execution_metadata ex ON(ex.workspace_id,ex.environment_id,ex.run_id)=(r.workspace_id,r.environment_id,r.id)
   LEFT JOIN evlab.device201_runtime_state rs ON(rs.workspace_id,rs.environment_id,rs.run_id)=(r.workspace_id,r.environment_id,r.id)
   LEFT JOIN evlab.device201_source_faults sf ON(sf.workspace_id,sf.environment_id,sf.run_id)=(r.workspace_id,r.environment_id,r.id)
   LEFT JOIN evlab.device201_run_secrets k ON(k.workspace_id,k.environment_id,k.run_id)=(r.workspace_id,r.environment_id,r.id)
   LEFT JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(r.workspace_id,r.environment_id,d.model_revision_id)
   LEFT JOIN evlab.targets t ON(t.workspace_id,t.environment_id,t.revision_id)=(r.workspace_id,r.environment_id,d.target_revision_id)
   LEFT JOIN evlab.device201_extension_payloads x ON(x.workspace_id,x.environment_id,x.revision_id)=(r.workspace_id,r.environment_id,d.extension_revision_id)
   LEFT JOIN evlab.suites u ON(u.workspace_id,u.environment_id,u.revision_id)=(r.workspace_id,r.environment_id,d.source_suite_revision_id)
   JOIN evlab.stations st ON(st.workspace_id,st.environment_id,st.id)=(r.workspace_id,r.environment_id,r.station_id)
   WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) AND r.station_id=$4
   AND r.snapshot->>'profile'='local-ocpp201-device-controls@1' AND r.snapshot->>'protocol'='OCPP 2.0.1'
   AND r.snapshot->>'baseline'='ocpp201-ed4-errata-2026-11-app15' AND r.suite_revision_id=d.source_suite_revision_id
   AND st.revision=d.station_revision AND st.archived_at IS NULL AND st.model_revision_id=d.model_revision_id AND st.target_revision_id=d.target_revision_id
   AND m.protocol='OCPP 2.0.1' AND m.schema_revision='local-ocpp201-model@1' AND t.kind='internal'`;
export const SOURCE_PRESENCE_SQL=`SELECT 1 FROM evlab.runs r
    JOIN evlab.device201_run_metadata d ON(d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id)
    JOIN evlab.device201_run_payloads p ON(p.workspace_id,p.environment_id,p.run_id)=(d.workspace_id,d.environment_id,d.run_id)
    JOIN evlab.device201_run_secrets k ON(k.workspace_id,k.environment_id,k.run_id)=(d.workspace_id,d.environment_id,d.run_id)
    JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(d.workspace_id,d.environment_id,d.model_revision_id)
    JOIN evlab.targets t ON(t.workspace_id,t.environment_id,t.revision_id)=(d.workspace_id,d.environment_id,d.target_revision_id)
    JOIN evlab.suites u ON(u.workspace_id,u.environment_id,u.revision_id)=(d.workspace_id,d.environment_id,d.source_suite_revision_id)
    JOIN evlab.device201_extension_payloads x ON(x.workspace_id,x.environment_id,x.revision_id)=(d.workspace_id,d.environment_id,d.extension_revision_id)
    JOIN evlab.stations st ON(st.workspace_id,st.environment_id,st.id)=(r.workspace_id,r.environment_id,r.station_id)
    WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) FOR SHARE OF d,p,k,m,t,u,x,st`;
export const RUN_CREATOR_RESERVATION_NAME='evlab_d201_run_creator_v1';
export const RUN_CREATOR_RESERVATION_SQL=`SELECT r.created_by,r.snapshot->>'authority' AS authority,r.snapshot->>'admittedAcr' AS acr,r.snapshot->>'membershipRevision' AS membership_revision,
    m.revision,m.role,m.active,q.state,q.fence,q.station_id,q.quality,q.online_reserved_at,q.online_released_at,
    (SELECT count(*)::int FROM evlab.run_reservations x WHERE x.workspace_id=r.workspace_id AND x.state='Executing') AS executing_count,
    (SELECT count(*)::int FROM evlab.run_reservations x WHERE x.workspace_id=r.workspace_id AND x.online_reserved_at IS NOT NULL AND x.online_released_at IS NULL) AS online_count
    FROM evlab.runs r JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id)=(r.workspace_id,r.environment_id,r.id)
    JOIN evlab.members m ON(m.workspace_id,m.identity)=(r.workspace_id,r.created_by)
    WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) FOR SHARE OF m,q`;
/** Fresh original run facts for ONE existing assertRun.check pass. Source locks
 * precede admission; admission precedes creator locks by materialized dependency.
 * No permission decision, cached source, or cross-pass reuse is returned. */
export const RUN_GUARD_NAME='evlab_d201_run_guard_v2';
export const RUN_GUARD_SQL=`SELECT guard_read.* FROM (WITH locked_source AS MATERIALIZED (${SOURCE_PRESENCE_SQL}),
 admission AS MATERIALIZED (
  SELECT a.*,true AS admission_present FROM (${ADMISSION_SQL}) a
  WHERE (SELECT count(*) FROM locked_source)=1
 ), creator AS MATERIALIZED (
  SELECT c.*,true AS creator_present FROM (${RUN_CREATOR_RESERVATION_SQL}) c
  WHERE EXISTS(SELECT 1 FROM admission)
 )
 SELECT (SELECT count(*)::integer FROM locked_source) AS source_presence_count,a.*,
  c.creator_present AS guard_creator_present,
  c.created_by AS guard_created_by,
  c.authority AS guard_authority,
  c.acr AS guard_acr,
  c.membership_revision AS guard_membership_revision,
  c.revision AS guard_revision,
  c.role AS guard_role,
  c.active AS guard_active,
  c.state AS guard_state,
  c.fence AS guard_fence,
  c.station_id AS guard_station_id,
  c.quality AS guard_quality,
  c.online_reserved_at AS guard_online_reserved_at,
  c.online_released_at AS guard_online_released_at,
  c.executing_count AS guard_executing_count,
  c.online_count AS guard_online_count
 FROM (SELECT 1) singleton LEFT JOIN admission a ON true LEFT JOIN creator c ON true) guard_read`;
export const MEMBERSHIP_SCOPE_NAME='evlab_d201_membership_v1';
export const MEMBERSHIP_SCOPE_SQL=`SELECT m.role,m.revision FROM evlab.environments e JOIN evlab.members m ON m.workspace_id=e.workspace_id
     JOIN evlab.projects p ON p.workspace_id=e.workspace_id AND p.id=e.project_id
     WHERE e.workspace_id=$1 AND e.id=$2 AND m.identity=$3 AND m.active=true
     AND e.archived_at IS NULL AND p.archived_at IS NULL FOR SHARE OF m,e,p`;
export const AUTHORITY_REQUEST_NAME='evlab_d201_authority_request_v1';
export const CURRENT_ACCOUNT_NAME='evlab_d201_current_account_v1';
export const CURRENT_ACCOUNT_SQL='SELECT security_revision,mfa_required FROM evlab.users WHERE id=$1 FOR SHARE';
export const AUTHORITY_REQUEST_SQL=`SELECT m.*,p.payload,(SELECT rq.payload FROM evlab.device201_resource_request_payloads rq WHERE(rq.workspace_id,rq.environment_id,rq.run_id,rq.kind,rq.resource_id)=(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id) FOR SHARE) AS original_request,r.station_id,r.snapshot AS run_snapshot,
   to_char(r.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS run_created,
   to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded
   FROM evlab.device201_authority_metadata m JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(m.workspace_id,m.environment_id,m.run_id)
   JOIN evlab.device201_authority_payloads p ON(p.workspace_id,p.environment_id,p.run_id,p.kind,p.resource_id)=(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)
   WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND m.kind=$4 AND m.resource_id=$5 FOR SHARE OF m,p,r`;
export type FixedPreparedSelect={name:typeof RUN_GUARD_NAME|typeof ADMISSION_NAME|typeof SOURCE_PRESENCE_NAME|typeof RUN_CREATOR_RESERVATION_NAME|typeof MEMBERSHIP_SCOPE_NAME|typeof AUTHORITY_REQUEST_NAME|typeof CURRENT_ACCOUNT_NAME;text:string;values:string[]};
/** Closed configuration reader for the actual same-client lifetime facade.
 * No dynamic SQL/name, source/result cache, authority or fallback is accepted. */
export function copyFixedPreparedSelect(value:unknown):FixedPreparedSelect|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const proto=Object.getPrototypeOf(value);if(proto!==null&&proto!==Object.prototype)return null;
 const keys=Reflect.ownKeys(value);if(keys.length!==3||keys.some(k=>typeof k!=='string'||!['name','text','values'].includes(k)))return null;
 const n=Object.getOwnPropertyDescriptor(value,'name'),t=Object.getOwnPropertyDescriptor(value,'text'),v=Object.getOwnPropertyDescriptor(value,'values');
 if(!n||!t||!v||!('value'in n)||!('value'in t)||!('value'in v))return null;
 const name=n.value,text=t.value,values=v.value,arity=name===RUN_GUARD_NAME&&text===RUN_GUARD_SQL?4:name===ADMISSION_NAME&&text===ADMISSION_SQL?4:name===SOURCE_PRESENCE_NAME&&text===SOURCE_PRESENCE_SQL?3:name===RUN_CREATOR_RESERVATION_NAME&&text===RUN_CREATOR_RESERVATION_SQL?3:name===MEMBERSHIP_SCOPE_NAME&&text===MEMBERSHIP_SCOPE_SQL?3:name===AUTHORITY_REQUEST_NAME&&text===AUTHORITY_REQUEST_SQL?5:name===CURRENT_ACCOUNT_NAME&&text===CURRENT_ACCOUNT_SQL?1:0;
 if(!arity||!Array.isArray(values))return null;
 const arrayProto=Object.getPrototypeOf(values);if(arrayProto!==null&&arrayProto!==Array.prototype)return null;
 const length=Object.getOwnPropertyDescriptor(values,'length'),arrayKeys=Reflect.ownKeys(values);
 if(!length||!('value'in length)||length.value!==arity||arrayKeys.length!==arity+1||arrayKeys.some(k=>typeof k!=='string'||k!=='length'&&!Array.from({length:arity},(_,i)=>String(i)).includes(k)))return null;
 const copied:string[]=[];for(let i=0;i<arity;i++){const d=Object.getOwnPropertyDescriptor(values,String(i));if(!d||!('value'in d)||typeof d.value!=='string'||!parameter(name,i,d.value))return null;copied.push(d.value);}
 return {name,text,values:copied};
}
export function preparedAdmission(values:string[]):FixedPreparedSelect{return {name:ADMISSION_NAME,text:ADMISSION_SQL,values:[...values]};}
export function preparedSourcePresence(values:string[]):FixedPreparedSelect{return {name:SOURCE_PRESENCE_NAME,text:SOURCE_PRESENCE_SQL,values:[...values]};}

export function preparedRunCreatorReservation(values:string[]):FixedPreparedSelect{return {name:RUN_CREATOR_RESERVATION_NAME,text:RUN_CREATOR_RESERVATION_SQL,values:[...values]};}

function parameter(name:FixedPreparedSelect['name'],index:number,value:string):boolean{
 if(name===MEMBERSHIP_SCOPE_NAME&&index===2||name===AUTHORITY_REQUEST_NAME&&index===4||name===CURRENT_ACCOUNT_NAME&&index===0)return /^[A-Za-z0-9_.:@-]{1,128}$/.test(value);
 if(name===AUTHORITY_REQUEST_NAME&&index===3)return ['Session','Command','ManualStep'].includes(value);
 return /^[A-Za-z0-9_.-]{1,128}$/.test(value);
}
export function preparedAuthorityRequest(values:string[]):FixedPreparedSelect{return {name:AUTHORITY_REQUEST_NAME,text:AUTHORITY_REQUEST_SQL,values:[...values]};}
export function preparedMembershipScope(values:string[]):FixedPreparedSelect{return {name:MEMBERSHIP_SCOPE_NAME,text:MEMBERSHIP_SCOPE_SQL,values:[...values]};}

export function preparedRunGuard(values:string[]):FixedPreparedSelect{return {name:RUN_GUARD_NAME,text:RUN_GUARD_SQL,values:[...values]};}

export function preparedCurrentAccount(values:string[]):FixedPreparedSelect{return {name:CURRENT_ACCOUNT_NAME,text:CURRENT_ACCOUNT_SQL,values:[...values]};}
