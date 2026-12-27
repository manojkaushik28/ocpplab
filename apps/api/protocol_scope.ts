/** Original SQL selection boundaries for compiled legacy operation families. */
export const LEGACY_LOCAL_PROTOCOL='OCPP 1.6J';
function alias(value:string):string{if(typeof value!=='string'||!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(value))throw new Error('Compiled SQL alias required.');return value;}
export function legacyModelSql(model:string):string{return `${alias(model)}.protocol='OCPP 1.6J'`;}
export function legacyTargetSql(target:string):string{
 const t=alias(target);
 return `(coalesce(${t}.definition->>'protocol','') !~ '^ocpp2' AND coalesce(${t}.definition->>'baselineId','') !~ '^ocpp2' AND coalesce(${t}.definition->>'profile','') !~ '^local-ocpp2')`;
}
export function legacyStationSql(station:string):string{
 const s=alias(station);
 return `EXISTS(SELECT 1 FROM evlab.models legacy_bound_model WHERE(legacy_bound_model.workspace_id,legacy_bound_model.environment_id,legacy_bound_model.revision_id)=(${s}.workspace_id,${s}.environment_id,${s}.model_revision_id) AND legacy_bound_model.protocol='OCPP 1.6J')`;
}
export function legacySuiteSql(suite:string):string{
 const s=alias(suite);
 return `(coalesce(${s}.definition->>'protocol','OCPP 1.6J')='OCPP 1.6J' AND coalesce(${s}.definition->>'format','') !~ '^local-ocpp2')`;
}
export function legacyRunSql(run:string):string{
 const r=alias(run);
 // Original snapshots did not all carry top-level version labels. Explicit
 // admitted model/version markers take precedence over that historical default.
 return `(coalesce(${r}.snapshot->>'protocol',${r}.snapshot#>>'{model,protocol}','OCPP 1.6J')='OCPP 1.6J'
  AND coalesce(${r}.snapshot#>>'{model,protocol}','OCPP 1.6J')='OCPP 1.6J'
  AND coalesce(${r}.snapshot->>'baseline','') !~ '^ocpp2'
  AND coalesce(${r}.snapshot->>'profile','') !~ '^local-ocpp2'
  AND coalesce(${r}.snapshot->>'engineRevision','') !~ '^local-native-runner2[0-9]'
  AND coalesce(${r}.snapshot#>>'{suite,definition,format}','') !~ '^local-ocpp2')`;
}
