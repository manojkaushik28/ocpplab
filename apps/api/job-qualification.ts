// Private native fixture, never imported by the product API or public assets.
import {withDatabase} from './store';
import {fencedTransaction} from './run_fence';
import {ControlError} from '../../packages/contracts/local';
if(process.env.LAB_MODE!=='local' || process.env.LAB_AUTH_MODE!=='development' || process.env.LAB_DB_NAME!=='ev_charging_lab_test' || process.env.LAB_DB_PORT==='55439')throw new Error('Owned disposable fixture required.');
const directory=process.env.LAB_TEST_DATA_DIRECTORY || '';
if(!directory.startsWith(process.cwd()+'/.local/qualification/dev007-') || !directory.endsWith('/workspace/.local/postgres'))throw new Error('Unexpected fixture directory.');
const args=[process.env.LAB_JOB_WORKSPACE || '',process.env.LAB_JOB_ENVIRONMENT || '',process.env.LAB_JOB_ID || '',process.env.LAB_JOB_FENCE || ''];
if(args.some(v=>!v || v.length>128 || !/^[A-Za-z0-9_.-]+$/.test(v)))throw new Error('Invalid owned fixture context.');
async function main(){
 try{
  await withDatabase(async client=>{
   if((await client.query("SELECT current_setting('data_directory') AS directory")).rows[0].directory!==directory)throw new Error('Foreign database.');
   await fencedTransaction(client,args,async()=>{
    if(process.env.LAB_JOB_PROBE==='frame')await client.query(`INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at)
      VALUES($1,$2,$3,'owned-fence-fixture','out','Heartbeat','[2,"not-sent-fixture","Heartbeat",{}]',true,clock_timestamp())`,args.slice(0,3));
   },process.env.LAB_JOB_ALLOW_CANCEL==='on');
  });
  console.log(JSON.stringify({code:'ACCEPTED'}));
 }catch(error){console.log(JSON.stringify({code:error instanceof ControlError?error.code:'FIXTURE_FAILURE'}));}
}
main().catch(()=>{process.exitCode=1;});
