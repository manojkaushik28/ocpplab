/** Installed private-source schema contract, never a source proof or grant. */
import type {Client} from 'pg';
import {ControlError} from '../../../packages/contracts/local';
import {requireQueuedResultNamespace} from './results/queued-namespace';
export const DEVICE_JOURNAL_SCHEMA_REVISION='local-device201-journal-schema@1';
export const DEVICE_JOURNAL_SCHEMA_SHA256='bd245ecf55d876b638434bdcaff0d5cd2d81646fbb599a0e381a33df5ce65bf0';
export async function requireDeviceJournalSchema(client:Client,check:()=>void):Promise<void>{
 try{
  check();const rows=(await client.query('SELECT revision,proposal_set_sha256 FROM evlab.device201_journal_schema_installation FOR SHARE')).rows;
  if(rows.length!==1||rows[0].revision!==DEVICE_JOURNAL_SCHEMA_REVISION||rows[0].proposal_set_sha256!==DEVICE_JOURNAL_SCHEMA_SHA256)throw new Error('unavailable');
  await requireQueuedResultNamespace(client,check);check();
 }catch(error){if(error instanceof ControlError&&[401,403,404].includes(error.status))throw error;throw new ControlError(503,'DEVICE_JOURNAL_SCHEMA_UNAVAILABLE','The installed device journal schema is unavailable.');}
}
