/** Isolated native PostgreSQL journal fixture, never a product route. */
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_ACTIONS} from '../../packages/contracts/ocpp201_runtime';
import {withDatabase} from './store';
import {canonicalJournal201,DurableOcpp201Journal} from './ocpp201_journal';

const port=Number(process.env.LAB_DB_PORT),directory=process.env.LAB_QUALIFICATION_DATA_DIR??'';
if(process.env.LAB_MODE!=='local'||process.env.LAB_AUTH_MODE!=='development'||process.env.LAB_DB_NAME!=='ev_charging_lab_test'||!Number.isInteger(port)||port<1024||port>65535||port===55439||!resolve(directory).startsWith(resolve('.local/qualification')+sep)||!directory.endsWith('/workspace/.local/postgres'))throw new Error('Explicit owned journal qualification database required.');
function check(condition:unknown):asserts condition{if(!condition)throw new ControlError(400,'JOURNAL_FIXTURE_INPUT','Invalid owned journal fixture.');}
function closed(value:any,keys:string[]):boolean{return value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===keys.slice().sort().join(',');}
async function main(){
 let committed=0;
 try{
  const file=resolve(process.argv[2]);check(file.startsWith(resolve('.local/dev045-journal')+sep));
  const bytes=readFileSync(file);check(bytes.length<=1048576);const input=JSON.parse(bytes.toString('utf8'));
  check(closed(input,['args','operations'])&&Array.isArray(input.args)&&input.args.length===4&&Array.isArray(input.operations)&&input.operations.length>0&&input.operations.length<=1024);
  for(const operation of input.operations)check(closed(operation,['kind','value'])&&['Core','Attempt'].includes(operation.kind));
  await withDatabase(async client=>{check((await client.query('SHOW data_directory')).rows[0].data_directory===directory);});
  // Read only original metadata from the independently qualified private build.
  // This helper does not compile/execute a validator or claim protocol coverage.
  const manifestBytes=readFileSync('.local/ocpp201-runtime/artifacts/build-manifest.json'),manifest=JSON.parse(manifestBytes.toString('utf8')),schemas:Record<string,unknown>={};
  for(const action of OCPP201_INTERNAL_ACTIONS)for(const direction of ['Request','Response']){
   const name=action+direction+'.json',row=manifest.schemaInventory.find((s:any)=>s.name===name);check(row);
   schemas[name]={schemaId:row.id,schemaPath:'schemas/'+name,schemaSha256:row.sha256};
  }
  const expectedValidator={buildId:manifest.buildId,manifestSha256:createHash('sha256').update(manifestBytes).digest('hex'),schemas};
  const journal=new DurableOcpp201Journal({args:input.args,guard:async client=>{
   const row=(await client.query(`SELECT m.active,m.role,m.revision,r.snapshot FROM evlab.runs r JOIN evlab.members m ON m.workspace_id=r.workspace_id AND m.identity='engineer'
    WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 FOR SHARE OF m`,input.args.slice(0,3))).rows[0];
   if(!row||row.active!==true||!['Operator','Administrator'].includes(row.role)||row.revision!==row.snapshot.membershipRevision)throw new ControlError(403,'JOURNAL_AUTHORITY_REVOKED','Owned journal fixture authority unavailable.');
   if(row.snapshot.journalFixture!=='native-pg-journal@1'||canonicalJournal201(row.snapshot.validator)!==canonicalJournal201(expectedValidator))throw new ControlError(403,'JOURNAL_FIXTURE_SOURCE_CHANGED','Owned journal fixture source changed.');
  }});
  for(const operation of input.operations){if(operation.kind==='Core')await journal.appendCore(operation.value);else await journal.appendAttempt(operation.value);committed++;}
  if(process.env.LAB_JOURNAL_HOLD_AFTER_COMMIT==='on'){console.log(JSON.stringify({committedReady:true}));await new Promise<void>(resolve=>setTimeout(resolve,10000));}
  const counts=await withDatabase(async client=>(await client.query(`SELECT
   (SELECT count(*)::integer FROM evlab.ocpp201_event_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS cores,
   (SELECT count(*)::integer FROM evlab.ocpp201_event_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS core_payloads,
   (SELECT count(*)::integer FROM evlab.ocpp201_attempt_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS attempts,
   (SELECT count(*)::integer FROM evlab.ocpp201_attempt_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS attempt_payloads`,input.args.slice(0,3))).rows[0]);
  console.log(JSON.stringify({ok:true,committed,counts,nativePostgres:true,guard:'explicit-current-fixture-membership-and-qualified-build-metadata',protocolExecution:false,retentionWorkerPurgeQualified:false}));
 }catch(error){console.log(JSON.stringify({ok:false,code:error instanceof ControlError?error.code:'JOURNAL_FIXTURE_FAILED',committed,nativePostgres:true,protocolExecution:false,retentionWorkerPurgeQualified:false}));process.exitCode=2;}
}
main();
