/** Disposable native integration fixture. Never mounted in the product API. */
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_ACTIONS,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL} from '../../packages/contracts/ocpp201_runtime';
import {withDatabase} from './store';
import {model201Resource,suite201Resource,target201Resource} from './ocpp201_resources';
import {Ocpp201Validation,Ocpp201ValidationFault} from './ocpp201_validation';
import {Ocpp201TransportFault} from './ocpp201_transport';
import {Ocpp201ProfileFault} from './transaction_events201';
import {OwnedOcpp201Execution} from './ocpp201_execution';
import {persistAssertion201} from './ocpp201_assertion_store';
import {sweepRetention,retentionStatus} from './operations';
import {beginCleanup} from './run_termination';
import {finishRun201,terminalInput201} from './ocpp201_result_store';
import {evaluateOcpp201Terminal} from './ocpp201_result_gate';
const port=Number(process.env.LAB_DB_PORT),directory=process.env.LAB_QUALIFICATION_DATA_DIR??'';
if(process.env.LAB_MODE!=='local'||process.env.LAB_AUTH_MODE!=='development'||process.env.LAB_DB_NAME!=='ev_charging_lab_test'||!Number.isInteger(port)||port<1024||port>65535||port===55439||!resolve(directory).startsWith(resolve('.local/qualification')+sep)||!directory.endsWith('/workspace/.local/postgres'))throw new Error('Explicit owned execution qualification database required.');
function check(value:unknown):asserts value{if(!value)throw new ControlError(400,'EXECUTION_FIXTURE_INPUT','Invalid owned execution fixture.');}
let bridge:OwnedOcpp201Execution|null=null;
async function main(){
 let phase='Input',receipts:any[]=[],checks:any[]=[],retention:any=null,terminal:any=null,currentTerminal:any=null;
 try{
  const path=resolve(process.argv[2]);check(path.startsWith(resolve('.local/dev045-execution')+sep));const bytes=readFileSync(path);check(bytes.length<=262144);
  const input=JSON.parse(bytes.toString('utf8'));check(Array.isArray(input.args)&&input.args.length===4&&input.args.every((v:any)=>typeof v==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(v))&&Array.isArray(input.steps)&&input.steps.length<=32);
  check(['none','revoke','cancel','expire','seed-delete','station-rebind','source-change','duplicate-open','hold','delete-core-payload-before-check','delete-check-payload-before-replay','assertion-guard','assertion-source-change','cleanup-expired'].includes(input.fault??'none'));
  check(input.retention===undefined||['expired','unexpired','running','leftover','rollback'].includes(input.retention));
  check(input.finishMutation===undefined||['rebind','seed-delete','frame-delete','check-delete','expire','row-change'].includes(input.finishMutation));
  await withDatabase(async client=>{check((await client.query('SHOW data_directory')).rows[0].data_directory===directory);});
  const args=input.args as [string,string,string,string];
  const validation=new Ocpp201Validation('.local/ocpp201-runtime/artifacts');
  const manifestBytes=readFileSync('.local/ocpp201-runtime/artifacts/build-manifest.json'),manifest=JSON.parse(manifestBytes.toString('utf8')),schemas:any={};
  for(const action of OCPP201_INTERNAL_ACTIONS)for(const direction of ['Request','Response']){const name=action+direction+'.json',row=manifest.schemaInventory.find((v:any)=>v.name===name);check(row);schemas[name]={schemaId:row.id,schemaPath:'schemas/'+name,schemaSha256:row.sha256};}
  if(input.prepare===true){
   phase='Prepare';await withDatabase(async client=>{
    const run=(await client.query('SELECT snapshot,station_id,suite_revision_id FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3))).rows[0];check(run?.snapshot?.executionFixture==='native-owned-execution@1');
    const station=(await client.query('SELECT id,identity,model_revision_id,target_revision_id FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[args[0],args[1],run.station_id])).rows[0];check(station);
    const model=model201Resource((await client.query('SELECT * FROM evlab.models WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[args[0],args[1],station.model_revision_id])).rows[0]);
    const suite=suite201Resource((await client.query('SELECT * FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[args[0],args[1],run.suite_revision_id])).rows[0]);
    const target=target201Resource((await client.query('SELECT * FROM evlab.targets WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3',[args[0],args[1],station.target_revision_id])).rows[0]);check(model.runtimeCompatible&&suite.runtimeCompatible);
    const snapshot={...run.snapshot,protocol:OCPP201_INTERNAL_PROTOCOL,baseline:OCPP201_INTERNAL_BASELINE,profile:OCPP201_INTERNAL_PROFILE,transportRevision:'local-ocpp201-transport@1',assertionPolicy:'local-ocpp201-assertions@1',assertionManifest:{format:'local-ocpp201-assertion-manifest@1',policy:'local-ocpp201-assertions@1',checks:suite.definition.assertions},model,target,suite,fixture:suite.definition.fixture,station:{id:station.id,identity:station.identity},seed:17,validator:{buildId:manifest.buildId,manifestSha256:createHash('sha256').update(manifestBytes).digest('hex'),schemas}};
    await client.query('UPDATE evlab.runs SET snapshot=$4::jsonb WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[...args.slice(0,3),JSON.stringify(snapshot)]);
   });
  }
  const guard=async(client:any)=>{
   const row=(await client.query(`SELECT r.snapshot,m.active,m.role,m.revision FROM evlab.runs r JOIN evlab.members m ON m.workspace_id=r.workspace_id AND m.identity='engineer' WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 FOR SHARE OF m`,args.slice(0,3))).rows[0];
   if(!row||row.snapshot.executionFixture!=='native-owned-execution@1'||!row.active||!['Operator','Administrator'].includes(row.role)||row.revision!==row.snapshot.membershipRevision)throw new ControlError(403,'EXECUTION_AUTHORITY_REVOKED','Owned execution fixture authority unavailable.');
  };
  phase='Open';bridge=await OwnedOcpp201Execution.open({args,validation,guard});
  if(input.fault==='duplicate-open'){phase='DuplicateOpen';await OwnedOcpp201Execution.open({args,validation,guard});}
  for(const index of input.steps){
   if(index===input.faultBefore){phase='Fault';await withDatabase(async client=>{
    if(input.fault==='revoke')await client.query("UPDATE evlab.members SET active=false WHERE workspace_id=$1 AND identity='engineer'",[args[0]]);
    else if(input.fault==='cancel')await client.query('UPDATE evlab.runs SET cancel_requested=true WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3));
    else if(input.fault==='expire')await client.query('UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3));
    else if(input.fault==='seed-delete')await client.query('DELETE FROM evlab.ocpp201_run_secrets WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args.slice(0,3));
    else if(input.fault==='source-change')await client.query("UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{seed}','18'::jsonb) WHERE workspace_id=$1 AND environment_id=$2 AND id=$3",args.slice(0,3));
    else if(input.fault==='station-rebind')await client.query('UPDATE evlab.stations SET identity=$4 WHERE workspace_id=$1 AND environment_id=$2 AND id=(SELECT station_id FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3)',[...args.slice(0,3),'CHANGED-STATION']);
   });}
   phase='Step';receipts.push(await bridge.step(index));
   if(input.evaluate===true){
    phase='Evaluate';
    const planned=await withDatabase(async client=>(await client.query('SELECT snapshot#>\'{suite,definition,assertions}\' AS assertions FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3))).rows[0].assertions);
    for(const assertion of planned.filter((value:any)=>value.afterStep===index)){
     if(input.fault==='assertion-source-change')await withDatabase(client=>client.query("UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{seed}','18'::jsonb) WHERE workspace_id=$1 AND environment_id=$2 AND id=$3",args.slice(0,3)));
     if(input.fault==='delete-core-payload-before-check')await withDatabase(client=>client.query('DELETE FROM evlab.ocpp201_event_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args.slice(0,3)));
     let calls=0;const assertionGuard=async(client:any)=>{await guard(client);calls++;if(input.fault==='assertion-guard'&&calls>=2)throw new ControlError(403,'ASSERTION_FIXTURE_GUARD_REVOKED','Owned assertion fixture guard unavailable.');};
     checks.push(await persistAssertion201(args,assertion.id,assertionGuard));
     if(input.fault==='delete-check-payload-before-replay')await withDatabase(client=>client.query('DELETE FROM evlab.ocpp201_check_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND check_id=$4',[...args.slice(0,3),assertion.id]));
     if(input.replayChecks===true||input.fault==='delete-check-payload-before-replay')await persistAssertion201(args,assertion.id,assertionGuard);
    }
   }
   if(input.fault==='hold'&&index===input.faultBefore){console.log(JSON.stringify({checkpointReady:true,stepIndex:index}));await new Promise<void>(resolve=>setTimeout(resolve,10000));}
  }
  if(input.finish===true){phase='CleanupIntent';await beginCleanup(args,input.finishState==='Failed'?'Failed':'Passed',input.finishState==='Failed'?'ASSERTION_MISMATCH':null);}
  phase='Close';await bridge.close(input.fault==='cleanup-expired'?0:undefined);bridge=null;
  if(input.finish===true){
   phase='Terminal';terminal=await finishRun201(args,{state:input.finishState==='Failed'?'Failed':'Passed',reason:input.finishState==='Failed'?'ASSERTION_MISMATCH':null,cleanup:'Complete',cleanupReason:null,cleanupFinishedAt:new Date().toISOString()},guard);
   if(input.finishMutation)await withDatabase(async client=>{
    if(input.finishMutation==='rebind')await client.query("UPDATE evlab.stations SET identity='RECONFIGURED-STATION',archived_at=clock_timestamp(),revision=revision+1 WHERE workspace_id=$1 AND environment_id=$2 AND id=(SELECT station_id FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3)",args.slice(0,3));
    if(input.finishMutation==='seed-delete')await client.query('DELETE FROM evlab.ocpp201_run_secrets WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args.slice(0,3));
    if(input.finishMutation==='frame-delete')await client.query('DELETE FROM evlab.frames WHERE sequence=(SELECT min(sequence) FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3)',args.slice(0,3));
    if(input.finishMutation==='check-delete')await client.query('DELETE FROM evlab.ocpp201_check_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3',args.slice(0,3));
    if(input.finishMutation==='expire')await client.query('UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3));
    if(input.finishMutation==='row-change')await client.query("UPDATE evlab.runs SET state='Failed',gate='Blocked',cleanup='Uncertain' WHERE workspace_id=$1 AND environment_id=$2 AND id=$3",args.slice(0,3));
   });
   currentTerminal=await withDatabase(async client=>{
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    try{
     await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[args[0]]);await guard(client);
     await client.query('SELECT id FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 FOR SHARE',args.slice(0,3));
     const loaded=await terminalInput201(client,{workspaceId:args[0],environmentId:args[1]},args[2]);await guard(client);await client.query('COMMIT');return evaluateOcpp201Terminal(loaded.input);
    }catch(error){await client.query('ROLLBACK');throw error;}
   });
  }
  if(input.retention){
   phase='Retention';
   const scope={workspaceId:args[0],environmentId:args[1],principal:'admin',role:'Administrator' as const};
   const counts=()=>withDatabase(async client=>(await client.query(`SELECT
    (SELECT count(*)::integer FROM evlab.ocpp201_run_secrets WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS secrets,
    (SELECT count(*)::integer FROM evlab.ocpp201_event_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS events,
    (SELECT count(*)::integer FROM evlab.ocpp201_attempt_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS attempts,
    (SELECT count(*)::integer FROM evlab.ocpp201_step_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS steps,
    (SELECT count(*)::integer FROM evlab.ocpp201_check_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS checks,
    (SELECT count(*)::integer FROM evlab.ocpp201_check_sources WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS sources,
    (SELECT count(*)::integer FROM evlab.ocpp201_event_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS event_metadata,
    (SELECT count(*)::integer FROM evlab.ocpp201_step_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS step_metadata,
    (SELECT count(*)::integer FROM evlab.ocpp201_check_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS check_metadata,
    (SELECT count(*)::integer FROM evlab.ocpp201_terminal_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS terminal_payloads,
    (SELECT count(*)::integer FROM evlab.ocpp201_terminal_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS terminal_metadata,
    (SELECT count(*)::integer FROM evlab.ocpp201_terminal_sources WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS terminal_sources,
    (SELECT count(*)::integer FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3) AS frames`,args.slice(0,3))).rows[0]);
   const before=await counts();
   await withDatabase(async client=>{
    if(input.retention==='running')await client.query('UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3));
    else if(input.finish===true)await client.query(`UPDATE evlab.runs SET finished_at=clock_timestamp()-($4::integer*INTERVAL '1 day') WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,[...args.slice(0,3),input.retention==='unexpired'?0:8]);
    else await client.query(`UPDATE evlab.runs SET state='InfrastructureError',cleanup='Complete',gate='Blocked',reason='OWNED_RETENTION_FIXTURE',execution_phase='Finished',finished_at=clock_timestamp()-($4::integer*INTERVAL '1 day'),lease_until=NULL WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,[...args.slice(0,3),input.retention==='unexpired'?0:8]);
   });
   let retainedEvent:any=null;
   if(input.retention==='leftover')retainedEvent=await withDatabase(async client=>(await client.query('SELECT core_id,payload FROM evlab.ocpp201_event_payloads WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY core_id LIMIT 1',args.slice(0,3))).rows[0]);
   if(input.retention==='rollback')await withDatabase(async client=>{
    await client.query(`CREATE OR REPLACE FUNCTION evlab.owned_retention_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD.workspace_id='${args[0]}' THEN RAISE EXCEPTION 'Owned injected retention failure'; END IF; RETURN OLD; END $$`);
    await client.query('CREATE TRIGGER owned_retention_fail BEFORE DELETE ON evlab.ocpp201_run_secrets FOR EACH ROW EXECUTE FUNCTION evlab.owned_retention_fail()');
   });
   let failed=false,result:any=null;
   try{result=await withDatabase(client=>sweepRetention(client,scope,'owned-native-retention',true));}catch(error){if(input.retention!=='rollback')throw error;failed=true;}
   finally{if(input.retention==='rollback')await withDatabase(async client=>{await client.query('DROP TRIGGER owned_retention_fail ON evlab.ocpp201_run_secrets');await client.query('DROP FUNCTION evlab.owned_retention_fail()');});}
   const after=await counts();let repeated:any=null,leftoverEligible:number|null=null;
   if(input.retention==='leftover'){
    await withDatabase(async client=>{
     await client.query('INSERT INTO evlab.ocpp201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES($1,$2,$3,$4)',[...args.slice(0,3),'8'.repeat(64)]);
     if(retainedEvent)await client.query('INSERT INTO evlab.ocpp201_event_payloads(workspace_id,environment_id,run_id,core_id,payload) VALUES($1,$2,$3,$4,$5::jsonb)',[...args.slice(0,3),retainedEvent.core_id,JSON.stringify(retainedEvent.payload)]);
    });
    leftoverEligible=await withDatabase(async client=>(await retentionStatus(client,scope,true)).eligible.eligibleRuns);
    await withDatabase(client=>sweepRetention(client,scope,'owned-native-retention-repeat',true));repeated=await counts();
   }
   const currentResultAfterSweep=input.finish===true?await withDatabase(async client=>{await guard(client);return evaluateOcpp201Terminal((await terminalInput201(client,{workspaceId:args[0],environmentId:args[1]},args[2])).input);}):null;
   retention={mode:input.retention,before,after,repeated,leftoverEligible,failed,runsExpired:result?.runsExpired??null,currentResultAfterSweep,actualSweep:true,automaticSchedulerQualified:false};
  }
  console.log(JSON.stringify({ok:true,phase,receipts,checks,retention,terminal,currentTerminal,isolatedNativePgSocket:true,mainPlatformEnabled:false}));
 }catch(error){
  let cleanupFirstFailed=false,cleanupRepeatFailed=false;
  if(bridge){try{await bridge.close();}catch{cleanupFirstFailed=true;}try{await bridge.close();}catch{cleanupRepeatFailed=true;}}bridge=null;
  console.log(JSON.stringify({ok:false,phase,code:error instanceof ControlError||error instanceof Ocpp201ValidationFault||error instanceof Ocpp201TransportFault||error instanceof Ocpp201ProfileFault?error.code:'EXECUTION_FIXTURE_FAILED',receipts,checks,cleanupFirstFailed,cleanupRepeatFailed,isolatedNativePgSocket:true,mainPlatformEnabled:false}));process.exitCode=2;
 }
}
main();
