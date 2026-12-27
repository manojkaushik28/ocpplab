/** Test-only daemon window over explicitly synthetic SQL rows. Never a protocol/actor proof. */
import assert from 'node:assert/strict';import {readFileSync,lstatSync} from 'node:fs';import {Pool} from 'pg';
import {startRunner} from '../../../apps/api/runner';
import {sharedRunnerRunSql,selectedRunExecutor} from '../../../apps/api/run_dispatch';
import {OCPP201_INTERNAL_PROTOCOL,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE} from '../../../packages/contracts/ocpp201_runtime';
async function main(){
 if(process.argv.length!==3)throw Error('OWNED_SHARED_RUNNER_REQUIRED');
 const file=process.argv[2];if(!file.startsWith(process.cwd()+'/.local/shared-runner-owned-')||lstatSync(file).isSymbolicLink()||(lstatSync(file).mode&0o077)!==0)throw Error('OWNED_SHARED_RUNNER_REQUIRED');
 const config=JSON.parse(readFileSync(file,'utf8'));if(config.host!=='127.0.0.1'||config.database!=='ev_charging_lab_test'||config.user!=='lab'||!Number.isInteger(config.port)||[55439,8787,8792,18881,8025].includes(config.port)||process.env.LAB_DB_PORT!==String(config.port)||process.env.LAB_DB_NAME!==config.database||process.env.LAB_DB_USER!==config.user)throw Error('OWNED_SHARED_DATABASE_REQUIRED');
 const pool=new Pool({...config,max:3,statement_timeout:3000});
 const actualDirectory=(await pool.query('SHOW data_directory')).rows[0].data_directory;if(actualDirectory!==config.dataDirectory)throw Error('OWNED_SHARED_DATABASE_REQUIRED');
let serial=0;
async function birth(snapshot:any,state='Queued',old=false,workspace?:string){
 const id='isolation-'+(++serial),w=workspace??id;
 await pool.query(`INSERT INTO evlab.workspaces(id,name) VALUES($1,'Controlled SQL isolation fixture') ON CONFLICT DO NOTHING`,[w]);
 await pool.query(`INSERT INTO evlab.projects(workspace_id,id,name) VALUES($1,'engineering','Engineering') ON CONFLICT DO NOTHING`,[w]);
 await pool.query(`INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES($1,'local','engineering','Local') ON CONFLICT DO NOTHING`,[w]);
 await pool.query(`INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind) SELECT $1,'local',revision_id,name,protocol,configuration,model_id,kind FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1' ON CONFLICT DO NOTHING`,[w]);
 await pool.query(`INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES($1,'local','internal-reference@1','Internal','internal') ON CONFLICT DO NOTHING`,[w]);
 await pool.query(`INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id) SELECT $1,'local',revision_id,name,definition,'engineer',series_id FROM evlab.suites WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1' ON CONFLICT DO NOTHING`,[w]);
 await pool.query(`INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES($1,'local',$2,$2,'generic-ac@1','internal-reference@1')`,[w,id]);
 await pool.query(`INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,execution_phase,fence,started_at,lease_until,created_at) VALUES($1,'local',$2,$2,'local-charge@1','engineer',$3::jsonb,$4,CASE WHEN $4='Running' THEN 'Executing' ELSE NULL END,CASE WHEN $4='Running' THEN $2||'-fence' ELSE NULL END,CASE WHEN $4='Running' THEN clock_timestamp()-INTERVAL '3 minutes' ELSE NULL END,CASE WHEN $4='Running' THEN clock_timestamp()-INTERVAL '1 second' ELSE NULL END,clock_timestamp()-CASE WHEN $5 THEN INTERVAL '121 seconds' ELSE INTERVAL '0' END)`,[w,id,JSON.stringify(snapshot),state,old]);
 return {w,id};
}
async function facts(x:{w:string;id:string}){return (await pool.query(`SELECT to_jsonb(r) AS run,to_jsonb(q) AS reservation FROM evlab.runs r JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id)=(r.workspace_id,r.environment_id,r.id) WHERE(r.workspace_id,r.environment_id,r.id)=($1,'local',$2)`,[x.w,x.id])).rows[0];}

 const cases:string[]=[];const pass=(name:string)=>cases.push(name);
 for(const bad of ['', 'r;DELETE','r.x','r)', 'x'.repeat(65),'r\n','r\r\n','x'.repeat(64)+'\n'])assert.throws(()=>sharedRunnerRunSql(bad));pass('ClosedAlias');
 const markers=[{profile:'local-ocpp201-device-controls@1'},{engineRevision:'local-native-device201@1'},{transportRevision:'local-device201-transport@1'},{persistenceRevision:'local-pg-device201@1'},{device:null},{deviceAssessment:null}],protectedRows:{name:string;key:{w:string;id:string};before:unknown}[]=[];
 for(let i=0;i<markers.length;i++){const key=await birth(markers[i],'Queued',true);protectedRows.push({name:'IndependentMarker'+i,key,before:await facts(key)});}
 const full={protocol:'OCPP 2.0.1',...Object.assign({},...markers)},original=await birth(full,'Running');protectedRows.push({name:'ExpiredDeviceOriginalUnchanged',key:original,before:await facts(original)});
 const quarantine=await birth(full);await pool.query(`UPDATE evlab.runs SET state='InfrastructureError',cleanup='Uncertain',gate='Blocked',execution_phase='Finished',finished_at=clock_timestamp() WHERE(workspace_id,id)=($1,$2)`,[quarantine.w,quarantine.id]);await pool.query(`UPDATE evlab.run_reservations SET online_reserved_at=clock_timestamp()-INTERVAL '2 minutes',reconcile_after=clock_timestamp()-INTERVAL '1 second',quality='Uncertain' WHERE(workspace_id,run_id)=($1,$2)`,[quarantine.w,quarantine.id]);protectedRows.push({name:'DeviceQuarantineNotTimerReleased',key:quarantine,before:await facts(quarantine)});
 const expired=await birth({baseline:'legacy'},'Queued',true),lost=await birth({baseline:'legacy'},'Running'),legacyQuarantine=await birth({baseline:'legacy'});
 await pool.query(`UPDATE evlab.runs SET state='InfrastructureError',cleanup='Uncertain',gate='Blocked',finished_at=clock_timestamp() WHERE(workspace_id,id)=($1,$2)`,[legacyQuarantine.w,legacyQuarantine.id]);await pool.query(`UPDATE evlab.run_reservations SET online_reserved_at=clock_timestamp()-INTERVAL '2 minutes',reconcile_after=clock_timestamp()-INTERVAL '1 second' WHERE(workspace_id,run_id)=($1,$2)`,[legacyQuarantine.w,legacyQuarantine.id]);
 const unavailable=await birth({protocol:'Unselected'}),five=await birth({protocol:OCPP201_INTERNAL_PROTOCOL,baseline:OCPP201_INTERNAL_BASELINE,profile:OCPP201_INTERNAL_PROFILE,engineRevision:'local-native-runner201@1',transportRevision:'local-ocpp201-transport@1'});
 const one=await birth(full,'Running'),two=await birth(full,'Running',false,one.w),waiting=await birth({baseline:'legacy'},'Queued',false,one.w);
 for(const [name,key]of [['CapacityOriginal1',one],['CapacityOriginal2',two],['CapacityQueuedLegacy',waiting]] as const)protectedRows.push({name,key,before:await facts(key)});
 const deliveries:string[]=[];let callbackFailure=false;const worker='controlled-shared-device-exclusion';
 startRunner(null as any,worker,async job=>{try{assert.equal(job.id,five.id);assert.equal(job.workspace_id,five.w);assert.equal(selectedRunExecutor(job.snapshot),'OCPP201');const f=await facts(five);assert.equal(f.run.state,'Running');assert.equal(f.run.fence,job.fence);assert.equal(f.reservation.fence,job.fence);deliveries.push('FiveProfile');await pool.query(`UPDATE evlab.runs SET state='Cancelled',cleanup='Uncertain',gate='Blocked',execution_phase='Finished',finished_at=clock_timestamp() WHERE(workspace_id,id)=($1,$2) AND fence=$3`,[five.w,five.id,job.fence]);}catch{callbackFailure=true;}});
 const until=async(fn:()=>Promise<boolean>,ms:number)=>{const end=Date.now()+ms;while(!await fn()){if(Date.now()>=end)throw Error('OWNED_SHARED_OBSERVATION_TIMEOUT');await new Promise(r=>setTimeout(r,25));}};
 let initial:string|null=null;await until(async()=>{initial=(await pool.query('SELECT observed_at::text AS at FROM evlab.worker_observations WHERE id=$1',[worker])).rows[0]?.at??null;return initial!==null;},5000);
 await until(async()=>{const at=(await pool.query('SELECT observed_at::text AS at FROM evlab.worker_observations WHERE id=$1',[worker])).rows[0]?.at;return typeof at==='string'&&at!==initial;},8000);
 assert.equal(callbackFailure,false);assert.deepEqual(deliveries,['FiveProfile']);pass('ActualFiveProfileDispatchSink');
 for(const x of protectedRows){assert.deepEqual(await facts(x.key),x.before);pass(x.name);}
 const e=await facts(expired);assert.equal(e.run.state,'TimedOut');assert.equal(e.run.cleanup,'Complete');assert.equal(e.reservation.state,'Released');pass('LegacyQueueExpiryPreserved');
 const l=await facts(lost);assert.equal(l.run.state,'InfrastructureError');assert.equal(l.run.cleanup,'Uncertain');assert.equal(l.run.fence,null);assert.equal(l.run.termination_reason,'WORKER_LEASE_EXPIRED');pass('LegacyRecoveryPreserved');
 assert.notEqual((await facts(legacyQuarantine)).reservation.online_released_at,null);pass('LegacyReconciliationPreserved');
 const u=await facts(unavailable);assert.equal(u.run.state,'InfrastructureError');assert.equal(u.run.reason,'PROTOCOL_EXECUTOR_UNAVAILABLE');assert.equal(u.run.cleanup,'Complete');assert.equal(u.run.gate,'Blocked');pass('ActualUnavailableExecutor');
 pass('ActualRepeatedWorkerObservation');await pool.end();console.log(JSON.stringify({format:'shared-worker-native-window@1',status:'Passed',cases,caseCount:cases.length,sourceClass:'SyntheticSQLRows',dispatchSink:'ControlledFiveProfileNoActor',deviceActions:0,normalActivated:false}));process.exit(0);
}
void main().catch(error=>{console.log(JSON.stringify({format:'shared-worker-native-window@1',status:'Failed',code:error instanceof Error&&error.message==='OWNED_SHARED_RUNNER_REQUIRED'?'OWNED_SHARED_RUNNER_REQUIRED':'SHARED_WORKER_WINDOW_UNAVAILABLE',deviceActions:0,normalActivated:false}));process.exit(2);});
