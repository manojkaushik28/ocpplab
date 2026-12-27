// Native qualification driver. Never shipped as an application endpoint or public asset.
import {readFileSync} from 'node:fs';
import {withDatabase} from '../apps/api/store';
import {enqueueWebhookEvents,claimWebhookEvent,dispatchWebhookEvent} from '../apps/api/webhook_worker';
import {webhookConfiguration} from '../apps/api/webhook_config';
async function main(){
 const directory=process.env.LAB_OWNED_DB_DIRECTORY||'';
 if(process.env.LAB_MODE!=='local'||process.env.LAB_AUTH_MODE!=='keycloak'||process.env.LAB_DB_NAME!=='ev_charging_lab_test'||process.env.LAB_DB_PORT==='55439'||!directory.includes('/.local/qualification/dev007-'))throw new Error('Owned fixture required.');
 await withDatabase(async client=>{if((await client.query("SELECT current_setting('data_directory') AS directory")).rows[0].directory!==directory)throw new Error('Foreign cluster.');});
 const mode=process.argv[2];
 if(mode==='enqueue')console.log(JSON.stringify({created:await enqueueWebhookEvents()}));
 else if(mode==='claim'||mode==='claim-wait'){console.log(JSON.stringify({row:await claimWebhookEvent()}));if(mode==='claim-wait')await new Promise<void>(resolve=>setTimeout(resolve,30000));}
 else if(mode==='dispatch'){
  const path=process.argv[3]||'';if(!path.includes('/.local/qualification/dev007-')||!path.endsWith('/claimed-webhook.json'))throw new Error('Owned event required.');await dispatchWebhookEvent(JSON.parse(readFileSync(path,'utf8')));console.log(JSON.stringify({attemptFinished:true}));
 }else if(mode==='config')console.log(JSON.stringify({configured:webhookConfiguration()!==null}));
 else throw new Error('Unknown probe mode.');
}
main().catch(()=>{console.error('Owned webhook probe failed.');process.exitCode=2;});
