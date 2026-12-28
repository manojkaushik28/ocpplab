/** Separate read-only HTTP composition; no writer/admission/actor import. */
import type {Client} from 'pg';
import type {Operation} from '../../../packages/contracts/catalog';
import {ControlError} from '../../../packages/contracts/local';
import type {Scope} from '../store';
import type {Device201Validation} from './profile';
import {getDeviceJournalHttpRead} from './results/service';
import {requireDeviceJournalSchema} from './journal-schema';
export async function dispatchDeviceJournal(client:Client,scope:Scope,operation:Operation,suffix:string,validation:Device201Validation|undefined){
 if(operation.id!=='deviceResults201.journal'||operation.method!=='GET'||operation.path!=='ocpp201-device/runs/{id}/journal')throw new ControlError(404,'NOT_FOUND','Device journal not found.');
 const route=/^ocpp201-device\/runs\/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127})\/journal$/.exec(suffix);
 if(!route)throw new ControlError(404,'NOT_FOUND','Device journal not found.');
 if(!validation)throw new ControlError(503,'DEVICE_JOURNAL_SOURCE_UNAVAILABLE','Selected device journal validation is unavailable.');
 validation.recheck();await requireDeviceJournalSchema(client,()=>validation.recheck());
 // The service owns its same-client transaction and both current/source tails.
 const read=await getDeviceJournalHttpRead(client,scope,route[1],validation);
 return {status:200,value:read.document,lifecycle:read.lifecycle};
}
