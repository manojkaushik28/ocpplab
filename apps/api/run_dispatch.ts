/** Closed executor selection; no later protocol falls through to 1.6. */
import {OCPP201_INTERNAL_PROTOCOL,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE} from '../../packages/contracts/ocpp201_runtime';
export type SelectedRunExecutor='OCPP16'|'OCPP201'|'Unavailable';
export function selectedRunExecutor(snapshot:any):SelectedRunExecutor{
 if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))return 'Unavailable';
 for(const value of [snapshot.protocol,snapshot.model?.protocol,snapshot.baseline,snapshot.profile,snapshot.engineRevision,snapshot.transportRevision,snapshot.suite?.definition?.format])if(value!==undefined&&typeof value!=='string')return 'Unavailable';
 if(snapshot.protocol===OCPP201_INTERNAL_PROTOCOL&&snapshot.baseline===OCPP201_INTERNAL_BASELINE&&snapshot.profile===OCPP201_INTERNAL_PROFILE&&snapshot.engineRevision==='local-native-runner201@1'&&snapshot.transportRevision==='local-ocpp201-transport@1')return 'OCPP201';
 if(snapshot.protocol!==undefined&&snapshot.protocol!=='OCPP 1.6J'||snapshot.model?.protocol!==undefined&&snapshot.model.protocol!=='OCPP 1.6J')return 'Unavailable';
 if(/^ocpp2/.test(snapshot.baseline??'')||/^local-ocpp2/.test(snapshot.profile??'')||/^local-native-runner2[0-9]/.test(snapshot.engineRevision??'')||/^local-ocpp2/.test(snapshot.suite?.definition?.format??''))return 'Unavailable';
 return 'OCPP16';
}

/** Device-control sessions have their own original process owner and recovery policy.
 * A partial or malformed device marker cannot fall back to the shared legacy worker.
 * This is an exclusion only, never admission or dispatch authority.
 */
export function sharedRunnerRunSql(run:string):string{
 if(typeof run!=='string'||/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.exec(run)?.[0]!==run)throw new Error('Compiled SQL alias required.');
 return `(${run}.snapshot->>'profile' IS DISTINCT FROM 'local-ocpp201-device-controls@1'
  AND ${run}.snapshot->>'engineRevision' IS DISTINCT FROM 'local-native-device201@1'
  AND ${run}.snapshot->>'transportRevision' IS DISTINCT FROM 'local-device201-transport@1'
  AND ${run}.snapshot->>'persistenceRevision' IS DISTINCT FROM 'local-pg-device201@1'
  AND NOT (${run}.snapshot ? 'device') AND NOT (${run}.snapshot ? 'deviceAssessment'))`;
}
