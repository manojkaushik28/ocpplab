// Owned native qualification entry, not an application endpoint or shipped asset.
import {readFileSync} from 'node:fs';
import {withDatabase} from '../apps/api/store';
import {claimTick,dispatchTick} from '../apps/api/schedules';
import {Schemas} from '../apps/api/ocpp16';
async function main(){
 const directory=process.env.LAB_OWNED_DB_DIRECTORY||'';
 if(process.env.LAB_MODE!=='local'||process.env.LAB_AUTH_MODE!=='keycloak'||process.env.LAB_DB_NAME!=='ev_charging_lab_test'||process.env.LAB_DB_PORT==='55439'||!directory.includes('/.local/qualification/dev007-'))throw new Error('Owned fixture required.');
 await withDatabase(async client=>{if((await client.query("SELECT current_setting('data_directory') AS directory")).rows[0].directory!==directory)throw new Error('Foreign cluster.');});
 const mode=process.argv[2];
 if(mode==='claim'||mode==='claim-wait'){const row=await claimTick();console.log(JSON.stringify({row}));if(mode==='claim-wait')await new Promise<void>(resolve=>setTimeout(resolve,30000));}
 else if(mode==='dispatch'){
  const path=process.argv[3]||'';if(!path.includes('/.local/qualification/dev007-')||!path.endsWith('/claimed-tick.json'))throw new Error('Owned tick required.');
  const row=JSON.parse(readFileSync(path,'utf8'));await dispatchTick(row,new Schemas());console.log(JSON.stringify({attemptFinished:true}));
 }else throw new Error('Unknown probe mode.');
}
main().catch(()=>{console.error('Owned schedule probe failed.');process.exitCode=2;});
