/** Dedicated actual native/Pg/socket worker fixture, never a product route. */
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {randomUUID} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {withDatabase,type Scope} from './store';
import {saveModel201,saveSuite201,type Resource201Gate} from './ocpp201_resources';
import {createStation201,stations201} from './ocpp201_stations';
import {createRun201} from './ocpp201_admission';
import {Ocpp201Validation} from './ocpp201_validation';
import {executeRun201,type RunJob201} from './worker201';
import {selectedRunExecutor} from './run_dispatch';
import {terminalInput201} from './ocpp201_result_store';
import {evaluateOcpp201Terminal} from './ocpp201_result_gate';
import {getRun201,frames201} from './ocpp201_runs';
const port=Number(process.env.LAB_DB_PORT),directory=process.env.LAB_QUALIFICATION_DATA_DIR??'';
if(process.env.LAB_MODE!=='local'||process.env.LAB_AUTH_MODE!=='development'||process.env.LAB_DB_NAME!=='ev_charging_lab_test'||!Number.isInteger(port)||port<1024||port>65535||port===55439||!resolve(directory).startsWith(resolve('.local/qualification')+sep)||!directory.endsWith('/workspace/.local/postgres'))throw new Error('Explicit owned worker qualification database required.');
function check(value:unknown):asserts value{if(!value)throw new ControlError(400,'WORKER_FIXTURE_INPUT','Use the bounded original owned worker fixture.');}
const object=(value:any)=>value!==null&&typeof value==='object'&&!Array.isArray(value);
async function main(){
 let phase='Input',admission:any=null,checkpoint=false,runId:string|null=null,workspace='';
 try{
  const path=resolve(process.argv[2]);check(path.startsWith(resolve('.local/dev045-worker')+sep));const bytes=readFileSync(path);check(bytes.length<=262144);
  const input=JSON.parse(bytes.toString('utf8'));check(object(input)&&Object.keys(input).every(k=>['workspaceId','model','suite','fault','pauseAfterFrames','selectorCases'].includes(k)));
  if(input.selectorCases!==undefined){check(Array.isArray(input.selectorCases)&&input.selectorCases.length<=100);console.log(JSON.stringify({ok:true,selectors:input.selectorCases.map((value:any)=>selectedRunExecutor(value)),native:true,protocolExecution:false}));return;}
  check(typeof input.workspaceId==='string'&&/^[A-Za-z0-9-]{1,64}$/.test(input.workspaceId)&&object(input.model)&&object(input.suite));workspace=input.workspaceId;
  const fault=input.fault??'none';check(['none','role','grant','source','fence','cleanup','fallback','pause'].includes(fault));check(input.pauseAfterFrames===undefined||Number.isSafeInteger(input.pauseAfterFrames)&&input.pauseAfterFrames>=1&&input.pauseAfterFrames<=4096);
  await withDatabase(async client=>{check((await client.query('SHOW data_directory')).rows[0].data_directory===directory);});
  const validation=new Ocpp201Validation('.local/ocpp201-runtime/artifacts');
  const scope:Scope={workspaceId:workspace,environmentId:'local',principal:'engineer',role:'Operator'};
  const reader:Scope={workspaceId:workspace,environmentId:'local',principal:'inspector',role:'Viewer'};
  const gate:Resource201Gate=async(client,current,operation)=>{
   const row=(await client.query('SELECT allowed FROM evlab.worker201_fixture_gates WHERE workspace_id=$1 AND identity=$2 AND operation=$3 FOR SHARE',[workspace,current.principal,operation])).rows[0];
   if(!row||!row.allowed||current.workspaceId!==workspace||current.environmentId!=='local'||!['engineer','inspector'].includes(current.principal))throw new ControlError(403,'WORKER_FIXTURE_GRANT_REVOKED','The current original worker fixture operation is unavailable.');
   if(fault==='pause'&&runId!==null&&!checkpoint&&current.principal==='engineer'&&operation==='runs201.create'){
    const n=(await client.query('SELECT count(*)::integer AS n FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',[workspace,'local',runId])).rows[0].n;
    if(n>=(input.pauseAfterFrames??2)){checkpoint=true;console.log(JSON.stringify({checkpointReady:true,runId,committedFrames:n}));await new Promise<void>(done=>setTimeout(done,1000));}
   }
  };
  phase='Definitions';let job:RunJob201|undefined,station:any=null;
  await withDatabase(async client=>{
   const model=await saveModel201(client,scope,input.model,randomUUID(),'owned-worker-model',gate);
   const suite=await saveSuite201(client,scope,input.suite,randomUUID(),'owned-worker-suite',gate);
   station=await createStation201(client,scope,{identity:'WORKER-'+randomUUID().slice(0,12),modelRevisionId:model.revisionId,targetRevisionId:'ocpp201-internal@1'},randomUUID(),'owned-worker-station',gate);
   admission=await createRun201(client,scope,{stationId:station.id,suiteRevisionId:suite.revisionId,seed:17},randomUUID(),'owned-worker-run',validation,gate);runId=admission.id;
   phase='Claim';const fence=randomUUID();
   await client.query('BEGIN');try{
    await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[workspace]);
    const row=(await client.query("UPDATE evlab.runs SET state='Running',execution_phase='Executing',started_at=clock_timestamp(),fence=$4,lease_until=clock_timestamp()+INTERVAL '30 seconds' WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND state='Queued' RETURNING *",[workspace,'local',runId,fence])).rows[0];check(row);job=row;await client.query('COMMIT');
   }catch(error){await client.query('ROLLBACK');throw error;}
   if(fault==='role')await client.query("UPDATE evlab.members SET role='Viewer',revision=revision+1 WHERE workspace_id=$1 AND identity='engineer'",[workspace]);
   if(fault==='grant')await client.query("UPDATE evlab.worker201_fixture_gates SET allowed=false WHERE workspace_id=$1 AND identity='engineer' AND operation='runs201.create'",[workspace]);
   if(fault==='source')await client.query("UPDATE evlab.stations SET identity='CHANGED-OWNED-STATION',revision=revision+1 WHERE workspace_id=$1 AND environment_id='local' AND id=$2",[workspace,station.id]);
   if(fault==='fence')await client.query("UPDATE evlab.runs SET fence='replacement-owned-fence' WHERE workspace_id=$1 AND environment_id='local' AND id=$2",[workspace,runId]);
   if(fault==='cleanup'||fault==='fallback'){
    // The disposable schema alone receives this original fault trigger.
    await client.query(`CREATE FUNCTION evlab.worker201_owned_cleanup_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id='${workspace}' AND ${fault==='cleanup'?"NEW.execution_phase='Cleanup' AND OLD.execution_phase='Executing'":"NEW.execution_phase='Finished'"} THEN RAISE EXCEPTION 'Original owned worker storage fixture failure'; END IF;RETURN NEW;END $$`);
    await client.query('CREATE TRIGGER worker201_owned_cleanup_failure BEFORE UPDATE ON evlab.runs FOR EACH ROW EXECUTE FUNCTION evlab.worker201_owned_cleanup_failure()');
   }
  });
  check(job);phase='Execute';await executeRun201(job,validation,gate);
  phase='Read';const summary=await withDatabase(async client=>{
   const args=[workspace,'local',runId];const run=(await client.query('SELECT id,state,cleanup,gate,reason,termination_state AS "terminationState",termination_reason AS "terminationReason",execution_phase AS "executionPhase",cancel_requested AS "cancelRequested",expected_frame_count AS "expectedFrameCount",expected_check_count AS "expectedCheckCount" FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args)).rows[0];
   const counts=(await client.query(`SELECT
    (SELECT count(*)::integer FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS frames,
    (SELECT count(*)::integer FROM evlab.ocpp201_event_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS cores,
    (SELECT count(*)::integer FROM evlab.ocpp201_check_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS checks,
    (SELECT count(*)::integer FROM evlab.ocpp201_terminal_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS seals,
    EXISTS(SELECT 1 FROM evlab.ocpp201_run_secrets WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS "privateSeedPresent",
    EXISTS(SELECT 1 FROM evlab.ocpp201_execution_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS "executionClaimed"`,args)).rows[0];
   const eventTypes=(await client.query('SELECT event_type AS type,seq_no AS sequence FROM evlab.ocpp201_event_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY seq_no',args)).rows;
   const actions=(await client.query('SELECT action,direction,wire->>0 AS kind FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY sequence',args)).rows;
   const reservation=(await client.query('SELECT state,quality,online_reserved_at IS NOT NULL AS reserved,online_released_at IS NOT NULL AS released FROM evlab.run_reservations WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args)).rows[0];
   const historicalScope:Scope={...scope,acr:undefined,authority:undefined,membershipRevision:1};
   const loaded=await terminalInput201(client,historicalScope,runId!);check(Object.keys(loaded.input.scope).sort().join(',')==='environmentId,runId,workspaceId');const result=evaluateOcpp201Terminal(loaded.input);
   return {run,counts,eventTypes,actions,reservation,result,scopeClosed:true};
  });
  const publicStation=await withDatabase(client=>stations201(client,reader,gate,station.id));
  const publicDetail=await withDatabase(client=>getRun201(client,reader,runId!,gate));
  const publicFrames=await withDatabase(client=>frames201(client,reader,runId!,gate));
  const published={admission,...summary,station:publicStation,detail:publicDetail,frameSummary:{returnedCount:publicFrames.returnedCount,expectedCount:publicFrames.expectedCount,availability:publicFrames.availability}};
  const publicText=JSON.stringify(published);check(!publicText.includes('identity_seed')&&!publicText.includes('identitySeed')&&!publicText.includes('credential:')&&!publicText.includes('authority'));
  console.log(JSON.stringify({ok:true,nativePostgres:true,actualWorker:true,actualOwnedSockets:summary.counts.frames>0,apiActivated:false,authority:'original-db-gated-fixture-only',selector:selectedRunExecutor(job.snapshot),...published}));
 }catch(error){const code=error instanceof ControlError?error.code:'WORKER_FIXTURE_DEPENDENCY_FAILED';console.log(JSON.stringify({ok:false,phase,code,runId,checkpointReady:checkpoint,apiActivated:false}));process.exitCode=2;}
}
main().catch(()=>{console.error('Owned worker qualification failed.');process.exitCode=2;});
