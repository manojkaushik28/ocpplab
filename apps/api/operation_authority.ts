import type {Client} from 'pg';
import {ControlError,mayWrite} from '../../packages/contracts/local';
import {verifyScope,type Scope} from './store';
import {checkAuthority,assertServiceOwner} from './auth';
export type Operation='runs.create'|'authorizationcatalog.list'|'authorizationcatalog.get'|'authorizationcatalog.validate'|'authorizationcatalog.create'|'authorizationcatalog.revise'|'authorizationstate.get'|'stationinvestigation.get'|'fleet.stations'|'sites.list'|'sites.get'|'sites.create'|'sites.update'|'stations.assignsite'|'sites.favorite'|'sessionhistory.list'|'sessionhistory.get'|'sessionhistory.export'|'modelcatalog.list'|'modelcatalog.get'|'modelcatalog.create'|'testtariffs.list'|'testtariffs.get'|'testtariffs.validate'|'testtariffs.preview'|'testtariffs.create'|'testtariffs.revise'|'testtariffs.retire'|'testtariffassociations.list'|'testtariffassociations.get'|'testtariffassociations.create'|'testtariffassociations.revise'|'testtariffassociations.retire'|'sessioncost.preview'|'sessioncost.create'|'sessioncost.list'|'sessioncost.get'|'sessioncost.export';
// Compiled caller IDs only. Call inside an explicit READ COMMITTED transaction
// after a bounded lock/read wait. Grant share locks linearize concurrent revoke.
export async function assertCurrentOperation(client:Client,scope:Scope,operation:Operation):Promise<void>{
 const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority),personal=operation==='sites.favorite',read=['testtariffs.list','testtariffs.get','testtariffs.validate','testtariffs.preview','testtariffassociations.list','testtariffassociations.get','sessioncost.preview','sessioncost.list','sessioncost.get','sessioncost.export','authorizationcatalog.list','authorizationcatalog.get','authorizationcatalog.validate','authorizationstate.get','stationinvestigation.get','fleet.stations','sites.list','sites.get','sessionhistory.list','sessionhistory.get','sessionhistory.export','modelcatalog.list','modelcatalog.get'].includes(operation);
 if(!read && !personal && !mayWrite(current.role))throw new ControlError(403,'ACCESS_DENIED','Current operational write access is unavailable.');
 if(personal && (!current.authority || current.authority.startsWith('credential:')))throw new ControlError(403,'HUMAN_PREFERENCE_REQUIRED','Use your human account for personal favorites.');
 try{
  if(current.authority?.startsWith('credential:')){
   const parts=current.authority.split(':');const valid=(await client.query(`SELECT 1 FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5 AND revoked_at IS NULL AND expires_at>clock_timestamp() AND scopes ? $6 AND allowed_operations ? $7 FOR SHARE`,[parts[1],Number(parts[2]),current.principal,current.workspaceId,current.environmentId,['sessionhistory.export','sessioncost.export'].includes(operation)?'export':read?'read':'write',operation])).rows.length;
   if(!valid)throw new ControlError(403,'ACCESS_DENIED','Current operation authority is unavailable.');await assertServiceOwner(current.principal);
  }else await checkAuthority(current.authority || '',current.principal,false,current);
 }catch(error){if(error instanceof ControlError && error.status===403 && error.code==='DISPATCH_REVOKED')throw new ControlError(403,'ACCESS_DENIED','Account access is no longer authorized for this operation.');throw error;}
}
