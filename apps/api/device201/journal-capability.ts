/** Last-read current access/source observation; no runner/actions/write grant. */
import type {Client} from 'pg';
import {ControlError} from '../../../packages/contracts/local';
import type {DeviceJournalCapability} from '../../../packages/contracts/ocpp201_device_journal_capability';
import type {Scope} from '../store';
import type {Device201Validation} from './profile';
import {requireCurrentDeviceResourceAccess} from './results/resource-access';
import {requireDeviceJournalSchema} from './journal-schema';
export async function deviceJournalCapability(client:Client,scope:Scope,validation:Device201Validation|undefined):Promise<DeviceJournalCapability>{
 await client.query('BEGIN');let committing=false;
 try{
  let availability:DeviceJournalCapability['availability']='Available',reasonCode:DeviceJournalCapability['reasonCode']=null;
  let first:Awaited<ReturnType<typeof requireCurrentDeviceResourceAccess>>|null=null;
  try{first=await requireCurrentDeviceResourceAccess(client,scope,'deviceResults201.journal');}
  catch(error){if(!(error instanceof ControlError)||error.status!==403)throw error;availability='Unavailable';reasonCode='EXACT_JOURNAL_ACCESS_UNAVAILABLE';}
  if(first){
   // A savepoint confines missing installation relations to this observation;
   // it never changes schema, catches current-access failures or grants access.
   await client.query('SAVEPOINT device_journal_availability');
   try{if(!validation)throw new Error('unavailable');validation.recheck();await requireDeviceJournalSchema(client,()=>{first!.checkFresh();validation!.recheck();});await client.query('RELEASE SAVEPOINT device_journal_availability');}
   catch(error){await client.query('ROLLBACK TO SAVEPOINT device_journal_availability');await client.query('RELEASE SAVEPOINT device_journal_availability');if(error instanceof ControlError&&[401,403,404].includes(error.status))throw error;availability='Unavailable';reasonCode='DEVICE_JOURNAL_SOURCE_UNAVAILABLE';}
   const last=await requireCurrentDeviceResourceAccess(client,first.scope,'deviceResults201.journal');first.checkFresh();last.checkFresh();
  }
  const result:DeviceJournalCapability={format:'local-device201-journal-capability@1',operation:'deviceResults201.journal',workspaceId:scope.workspaceId,environmentId:scope.environmentId,evaluatedAt:new Date().toISOString(),availability,reasonCode};
  committing=true;await client.query('COMMIT');return result;
 }catch(error){if(!committing)await client.query('ROLLBACK');throw error;}
}
