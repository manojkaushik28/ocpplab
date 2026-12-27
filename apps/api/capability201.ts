/** Current independent source/access observation used by the private console. */
import type {Client} from 'pg';
import {ControlError,mayWrite} from '../../packages/contracts/local';
import {OPERATIONS} from '../../packages/contracts/catalog';
import type {Ocpp201Capability} from '../../packages/contracts/ocpp201_capability';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE,OCPP201_INTERNAL_ACTIONS as ACTIONS} from '../../packages/contracts/ocpp201_runtime';
import {verifyScope,type Scope} from './store';
import {mayExport} from './reports';
import {loadTarget201} from './ocpp201_resources';
import {assertCurrentOperation201} from './operation_authority201';
import type {Ocpp201Validation} from './ocpp201_validation';

export async function capability201(client:Client,scope:Scope,validation:Ocpp201Validation|undefined,runnerEnabled:boolean,journalVersion=false):Promise<Ocpp201Capability>{
 await client.query('BEGIN');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  let current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  let candidates=OPERATIONS.filter(op=>op.path.startsWith('ocpp201/')&&(journalVersion||op.id!=='runs201.journal')&&(op.capability!=='write'||mayWrite(current.role)));
  const canExport=await mayExport(client,current);if(!canExport)candidates=candidates.filter(op=>op.capability!=='export');
  if(current.authority?.startsWith('credential:')){
   const parts=current.authority.split(':');
   const row=(await client.query(`SELECT scopes,allowed_operations FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5 AND revoked_at IS NULL AND expires_at>clock_timestamp() FOR SHARE`,[parts[1],Number(parts[2]),current.principal,current.workspaceId,current.environmentId])).rows[0];
   if(!row)throw new ControlError(403,'ACCESS_DENIED','Current environment authority is unavailable.');
   candidates=candidates.filter(op=>row.scopes.includes(op.capability)&&row.allowed_operations.includes(op.id));
  }
  const allowedOperations=candidates.map(op=>op.id);
  if(allowedOperations.length)await assertCurrentOperation201(client,current,allowedOperations[0]);
  let state:'Available'|'Unavailable'='Available',reasonCode:string|null=null;
  if(!allowedOperations.length){state='Unavailable';reasonCode='NO_SELECTED_PROTOCOL_ACCESS';}
  else try{
   if(!validation)throw new Error('unavailable');validation.recheck();
   await loadTarget201(client,current,'ocpp201-internal@1');
   const migrations=(await client.query("SELECT count(*)::integer AS count FROM evlab.schema_migrations WHERE name IN ('045_ocpp_event_journals.sql','046_ocpp_frame_context.sql','047_ocpp_execution_checkpoints.sql','048_ocpp_assertion_sources.sql','049_ocpp_terminal_inventory.sql')")).rows[0];
   if(migrations?.count!==5)throw new Error('unavailable');
  }catch{state='Unavailable';reasonCode='SELECTED_SOURCE_UNAVAILABLE';}
  current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  // The grant and membership share locks retain the complete filtered ceiling.
  // Recheck its expiry and owner after source reads without repeating external
  // identity requests for every item in that same immutable observation.
  if(allowedOperations.length)await assertCurrentOperation201(client,current,allowedOperations[0]);
  const observedExport=canExport&&allowedOperations.includes('runs201.report')&&await mayExport(client,current);
  const result:Ocpp201Capability={format:journalVersion?'local-ocpp201-capability@2':'local-ocpp201-capability@1',protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE,workspaceId:current.workspaceId,environmentId:current.environmentId,evaluatedAt:new Date().toISOString(),validForMs:30000,source:{state,reasonCode},qualification:'InternalFiveActionSubset',actions:[...ACTIONS],formats:{model:'local-ocpp201-model@1',suite:'local-ocpp201-suite@1'},runnerEnabled,allowedOperations,canExport:observedExport};
  await client.query('COMMIT');return result;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
