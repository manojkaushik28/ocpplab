/** Fenced201 worker observations. No legacy state/adapter or protocol revalidation. */
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE,OCPP201_INTERNAL_ACTIONS as ACTIONS} from '../../packages/contracts/ocpp201_runtime';
import {withDatabase} from './store';
import {fencedTransaction,lockRunFence} from './run_fence';
import {canonical201,fingerprint201,loadModel201,loadSuite201,loadTarget201} from './ocpp201_resources';
import {fingerprintAssertion201} from './ocpp201_assertions';
type Args201=readonly [string,string,string,string];
type Guard201=(client:Client)=>Promise<void>;
export type Observation201Projection={state:'Connected'|'BootPending'|'BootRejected'|'Ready'|'Disconnected'|'Unknown';epoch:string;registration:'Accepted'|'Pending'|'Rejected'|null;lastBootAt:string|null;lastHeartbeatAt:string|null;heartbeatIntervalSeconds:number|null;freshUntil:string|null};
export type Observation201Proof={scope:{workspaceId:string;environmentId:string;runId:string};snapshot:any;checkpoint:any;frames:any[];frameInventory:string[];observedAt:string};
function fail(code='OCPP201_OBSERVATION_UNPROVEN'):never{throw new ControlError(409,code,'The original owned connection observation is unavailable or no longer current.');}
const object=(v:any)=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const closed=(v:any,keys:string[])=>object(v)&&Object.keys(v).length===keys.length&&keys.every(key=>Object.hasOwn(v,key));
const hash=(v:any)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const sequence=(v:any)=>typeof v==='string'&&/^[1-9][0-9]{0,18}$/.test(v)&&(v.length<19||v<='9223372036854775807');
const less=(a:string,b:string)=>a.length<b.length||a.length===b.length&&a<b;
function time(value:any):number{try{const result=value==null?NaN:new Date(value).getTime();return Number.isFinite(result)?result:NaN;}catch{return NaN;}}
const iso=(v:any)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(time(v))&&new Date(time(v)).toISOString()===v;
const same=(a:any,b:any)=>canonical201(a)===canonical201(b);
const wireTime=(v:any)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(v)&&Number.isFinite(time(v));
function checkArgs(args:Args201,stationId:string,guard?:Guard201):void{if(!Array.isArray(args)||args.length!==4||args.some(v=>typeof v!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(v))||typeof stationId!=='string'||!/^[A-Za-z0-9-]{1,64}$/.test(stationId)||guard!==undefined&&typeof guard!=='function')fail('OCPP201_OBSERVATION_INPUT');}
/** Original retained records only. This is not validation of masked wire bodies. */
export function deriveObservation201(input:Observation201Proof):Observation201Projection{
 const {scope,snapshot,checkpoint,frames,frameInventory,observedAt}=input;
 if(!closed(scope,['workspaceId','environmentId','runId'])||Object.values(scope).some(v=>typeof v!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(v))||!iso(observedAt)||snapshot?.protocol!==PROTOCOL||snapshot.baseline!==BASELINE||snapshot.profile!==PROFILE)fail();
 const receipt=checkpoint?.payload,state=receipt?.snapshot;
 if(!receipt||!closed(receipt,['format','stepIndex','stepId','snapshot','frameSequences','coreIds','attemptRecordIds'])||receipt.format!=='local-ocpp201-step-receipt@1'||!Number.isSafeInteger(receipt.stepIndex)||receipt.stepIndex<0||receipt.stepIndex>31||receipt.stepIndex!==checkpoint.step_index||receipt.stepId!==checkpoint.step_id||snapshot.suite?.definition?.steps?.[receipt.stepIndex]?.id!==receipt.stepId||!hash(checkpoint.fingerprint)||fingerprintAssertion201(receipt)!==checkpoint.fingerprint||state?.profile!==PROFILE||!Number.isSafeInteger(state.epoch)||state.epoch<1||state.epoch>999999||typeof state.connected!=='boolean'||!['Unknown','Accepted','Pending','Rejected'].includes(state.registration)||typeof state.interrupted!=='boolean'||state.blocked!==null&&typeof state.blocked!=='string')fail();
 for(const [name,max,countName] of [['frameSequences',4096,'frame_count'],['coreIds',256,'core_count'],['attemptRecordIds',2304,'attempt_count']] as const){const rows=receipt[name];if(!Array.isArray(rows)||rows.length>max||rows.length!==checkpoint[countName]||new Set(rows).size!==rows.length||rows.some((v:any)=>typeof v!=='string'))fail();}
 if(!Array.isArray(frameInventory)||frameInventory.length>4096||frameInventory.some(v=>!sequence(v))||new Set(frameInventory).size!==frameInventory.length||frameInventory.length!==receipt.frameSequences.length||frameInventory.some((v,index)=>v!==receipt.frameSequences[index]))fail('OCPP201_OBSERVATION_CAPTURE_RANGE');
 if(!Array.isArray(frames)||frames.length>4096||Buffer.byteLength(JSON.stringify(frames),'utf8')>16777216)fail('OCPP201_OBSERVATION_LIMIT');
 const validator=snapshot.validator;
 if(!closed(validator,['buildId','manifestSha256','schemas'])||!hash(validator.buildId)||!hash(validator.manifestSha256)||!object(validator.schemas)||Object.keys(validator.schemas).length!==10)fail();
 for(const action of ACTIONS)for(const direction of ['Request','Response']){const name=action+direction+'.json',entry=validator.schemas[name];if(!closed(entry,['schemaId','schemaPath','schemaSha256'])||entry.schemaId!=='urn:OCPP:Cp:2:2020:3:'+action+direction||entry.schemaPath!=='schemas/'+name||!hash(entry.schemaSha256))fail();}
 const seen=new Set<string>(),rpc=new Set<string>(),ordinals=new Set<string>();let previous:string|null=null;
 for(const frame of frames){
  const wire=frame.wire,request=wire?.[0]===2,reference=frame.validation_reference,entry=validator.schemas[frame.action+(request?'Request':'Response')+'.json'];
  if(frame.workspace_id!==scope.workspaceId||frame.environment_id!==scope.environmentId||frame.run_id!==scope.runId||!sequence(frame.sequence)||!receipt.frameSequences.includes(frame.sequence)||seen.has(frame.sequence)||previous!==null&&!less(previous,frame.sequence)||!/^ocpp201:[1-9][0-9]{0,5}$/.test(frame.epoch)||Number(frame.epoch.slice(8))>state.epoch||!sequence(frame.capture_ordinal)||ordinals.has(frame.epoch+':'+frame.capture_ordinal)||frame.capture_role!=='Station'||frame.redaction_revision!=='local-ocpp201-redaction@1'||frame.schema_valid!==true||frame.schema_fault_code!==null||!['BootNotification','StatusNotification','Heartbeat'].includes(frame.action)||!Array.isArray(wire)||wire[0]!==2&&wire[0]!==3||wire.length!==(request?4:3)||typeof wire[1]!=='string'||!/^rpc-[1-9][0-9]{0,5}$/.test(wire[1])||frame.direction!==(request?'out':'in')||frame.capture_stage!==(request?'Written':'Received')||request&&wire[2]!==frame.action||!object(wire[request?3:2])||!iso(frame.captured_at)||time(frame.captured_at)>time(observedAt)||!closed(reference,['revision','baseline','kind','schemaId','schemaPath','schemaSha256','buildId','manifestSha256'])||reference.revision!=='local-ocpp201-validation@1'||reference.baseline!==BASELINE||reference.kind!=='payload-schema'||reference.buildId!==validator.buildId||reference.manifestSha256!==validator.manifestSha256||!entry||reference.schemaId!==entry.schemaId||reference.schemaPath!==entry.schemaPath||reference.schemaSha256!==entry.schemaSha256)fail();
  if(request){if(rpc.has(wire[1]))fail();rpc.add(wire[1]);}seen.add(frame.sequence);ordinals.add(frame.epoch+':'+frame.capture_ordinal);previous=frame.sequence;
 }
 const pairs:any[]=[];
 for(const request of frames.filter(frame=>frame.wire[0]===2)){
  const replies=frames.filter(frame=>frame.wire[0]===3&&frame.epoch===request.epoch&&frame.action===request.action&&frame.wire[1]===request.wire[1]);
  if(replies.length!==1||!less(request.sequence,replies[0].sequence)||!less(request.capture_ordinal,replies[0].capture_ordinal)||time(request.captured_at)>time(replies[0].captured_at))fail();pairs.push({request,response:replies[0]});
 }
 if(pairs.length*2!==frames.length)fail();
 const result:Observation201Projection={state:state.connected?'Connected':'Disconnected',epoch:'ocpp201:'+state.epoch,registration:null,lastBootAt:null,lastHeartbeatAt:null,heartbeatIntervalSeconds:null,freshUntil:null};
 const byResponse=(a:any,b:any)=>less(a.response.sequence,b.response.sequence)?-1:less(b.response.sequence,a.response.sequence)?1:0;
 const boot=pairs.filter(pair=>pair.response.action==='BootNotification').sort(byResponse).at(-1);
 if(boot){const payload=boot.response.wire[2],interval=payload.interval;if(!closed(payload,['status','interval','currentTime'])||!['Accepted','Pending','Rejected'].includes(payload.status)||!Number.isSafeInteger(interval)||interval<0||interval>86400||!wireTime(payload.currentTime)||state.registration!==payload.status)fail();result.registration=payload.status;result.lastBootAt=boot.response.captured_at;result.heartbeatIntervalSeconds=interval>0?interval:null;
  const heartbeats=pairs.filter(pair=>pair.response.action==='Heartbeat'&&less(boot.response.sequence,pair.request.sequence));
  for(const heartbeat of heartbeats)if(!closed(heartbeat.request.wire[3],[])||!closed(heartbeat.response.wire[2],['currentTime'])||!wireTime(heartbeat.response.wire[2].currentTime)||time(heartbeat.request.captured_at)<time(boot.response.captured_at))fail();
  const heartbeat=heartbeats.sort(byResponse).at(-1);result.lastHeartbeatAt=heartbeat?.response.captured_at??null;
  const stamp=heartbeat?.response.captured_at??boot.response.captured_at;result.freshUntil=new Date(time(stamp)+Math.max(60,2*interval+30)*1000).toISOString();
  if(state.connected){if(payload.status==='Pending')result.state='BootPending';else if(payload.status==='Rejected')result.state='BootRejected';else if(interval>0){const statuses=pairs.filter(pair=>pair.response.action==='StatusNotification'&&pair.request.epoch===result.epoch&&less(boot.response.sequence,pair.request.sequence));for(const status of statuses)if(!closed(status.request.wire[3],['timestamp','connectorStatus','evseId','connectorId'])||status.request.wire[3].evseId!==1||status.request.wire[3].connectorId!==1||!['Available','Occupied','Reserved','Unavailable','Faulted'].includes(status.request.wire[3].connectorStatus)||!wireTime(status.request.wire[3].timestamp)||!closed(status.response.wire[2],[])||time(status.request.captured_at)<time(boot.response.captured_at))fail();if(statuses.length)result.state='Ready';}}
 }else if(state.registration!=='Unknown')fail();
 if(state.interrupted||state.blocked!==null)result.state='Unknown';
 if(result.state==='Disconnected'||result.state==='Unknown')result.freshUntil=null;
 return result;
}
async function source201(client:Client,args:Args201,stationId:string,cleanup=false):Promise<any>{
 const row=(await client.query(`SELECT r.snapshot,r.station_id,r.suite_revision_id,r.state,r.cancel_requested,r.execution_phase,r.lease_until,
  r.started_at IS NOT NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp() AS within_execution,
  r.cleanup_started_at IS NOT NULL AND r.cleanup_started_at<=clock_timestamp() AND r.cleanup_deadline>clock_timestamp() AS within_cleanup,
  r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired,
  s.identity,s.model_revision_id,s.target_revision_id,s.archived_at,s.revision,s.connection_run_id,s.connection_epoch,
  x.source_fingerprint,q.station_id AS reservation_station_id,q.fence AS reservation_fence,q.state AS reservation_state,q.quality,
  q.online_reserved_at,q.online_connected_at,q.online_released_at,
  to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS observed_at
  FROM evlab.runs r JOIN evlab.stations s ON(s.workspace_id,s.environment_id,s.id)=(r.workspace_id,r.environment_id,r.station_id)
  JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id)=(r.workspace_id,r.environment_id,r.id)
  JOIN evlab.ocpp201_execution_metadata x ON(x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND r.fence=$4 FOR UPDATE OF s`,args.slice())).rows[0];
 const snapshot=row?.snapshot;
 if(!row||row.station_id!==stationId||row.archived_at!==null||row.state!=='Running'||row.expired===true||snapshot?.protocol!==PROTOCOL||snapshot.baseline!==BASELINE||snapshot.profile!==PROFILE||snapshot.engineRevision!=='local-native-runner201@1'||snapshot.transportRevision!=='local-ocpp201-transport@1'||snapshot.station?.id!==stationId||snapshot.station.identity!==row.identity||snapshot.station.modelRevisionId!==row.model_revision_id||snapshot.station.targetRevisionId!==row.target_revision_id||snapshot.model?.revisionId!==row.model_revision_id||snapshot.target?.revisionId!==row.target_revision_id||snapshot.suite?.revisionId!==row.suite_revision_id||!hash(row.source_fingerprint)||row.source_fingerprint!==fingerprint201(snapshot)||row.reservation_station_id!==stationId||row.reservation_fence!==args[3]||!iso(row.observed_at))fail('OCPP201_OBSERVATION_SOURCE');
 if(cleanup){if(row.execution_phase!=='Cleanup'||row.within_cleanup!==true)fail('OCPP201_OBSERVATION_CLEANUP');}
 else{
  if(row.execution_phase!=='Executing'||row.cancel_requested!==false||row.within_execution!==true||row.reservation_state!=='Executing'||row.quality!=='Observed'||!Number.isFinite(time(row.online_reserved_at))||row.online_released_at!==null)fail('OCPP201_OBSERVATION_SOURCE');
  const scope={workspaceId:args[0],environmentId:args[1]};
  const model=await loadModel201(client,scope,row.model_revision_id),target=await loadTarget201(client,scope,row.target_revision_id),suite=await loadSuite201(client,scope,row.suite_revision_id);
  if(!same(snapshot.model,model)||!same(snapshot.target,target)||!same(snapshot.suite,suite)||!same(snapshot.fixture,suite.definition.fixture))fail('OCPP201_OBSERVATION_SOURCE');
 }
 return row;
}
async function update201(client:Client,args:Args201,stationId:string,row:any,projection:Observation201Projection|{state:'Connecting';epoch:null;registration:null;lastBootAt:null;lastHeartbeatAt:null;heartbeatIntervalSeconds:null;freshUntil:null}):Promise<void>{
 const result=await client.query(`UPDATE evlab.stations SET connection_state=$5,connection_run_id=$3,connection_epoch=$6,registration_status=$7,
  last_boot_at=$8::timestamptz,last_heartbeat_at=$9::timestamptz,heartbeat_interval_seconds=$10,connection_fresh_until=$11::timestamptz,observed_at=$12::timestamptz
  WHERE workspace_id=$1 AND environment_id=$2 AND id=$4 AND revision=$13 AND identity=$14 AND model_revision_id=$15 AND target_revision_id=$16 AND archived_at IS NULL`,
  [...args.slice(0,3),stationId,projection.state,projection.epoch,projection.registration,projection.lastBootAt,projection.lastHeartbeatAt,projection.heartbeatIntervalSeconds,projection.freshUntil,row.observed_at,row.revision,row.identity,row.model_revision_id,row.target_revision_id]);
 if(result.rowCount!==1)fail('OCPP201_OBSERVATION_SOURCE');
}
export async function beginConnection201(args:Args201,stationId:string,guard:Guard201):Promise<void>{
 checkArgs(args,stationId,guard);if(typeof guard!=='function')fail('OCPP201_OBSERVATION_GUARD');
 await withDatabase(client=>fencedTransaction(client,args.slice(),async()=>{
  await guard(client);const row=await source201(client,args,stationId);
  const prior=(await client.query('SELECT 1 FROM evlab.ocpp201_step_metadata WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 LIMIT 1',args.slice(0,3))).rows;
  if(prior.length)fail('OCPP201_OBSERVATION_ALREADY_STARTED');
  await update201(client,args,stationId,row,{state:'Connecting',epoch:null,registration:null,lastBootAt:null,lastHeartbeatAt:null,heartbeatIntervalSeconds:null,freshUntil:null});
  await guard(client);const after=await source201(client,args,stationId);if(after.source_fingerprint!==row.source_fingerprint)fail('OCPP201_OBSERVATION_SOURCE');
 }));
}
export async function projectConnection201(args:Args201,stationId:string,guard:Guard201):Promise<void>{
 checkArgs(args,stationId,guard);if(typeof guard!=='function')fail('OCPP201_OBSERVATION_GUARD');
 await withDatabase(client=>fencedTransaction(client,args.slice(),async()=>{
  await guard(client);const row=await source201(client,args,stationId);
  if(row.connection_run_id!==args[2]||!Number.isFinite(time(row.online_connected_at))||time(row.online_connected_at)<time(row.online_reserved_at)||time(row.online_connected_at)>time(row.observed_at))fail('OCPP201_OBSERVATION_SOCKET_UNPROVEN');
  const checkpoint=(await client.query(`SELECT m.step_index,m.step_id,m.fingerprint,m.frame_count,m.core_count,m.attempt_count,p.payload FROM evlab.ocpp201_step_metadata m
   LEFT JOIN evlab.ocpp201_step_payloads p USING(workspace_id,environment_id,run_id,step_index) WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 ORDER BY m.step_index DESC LIMIT 1`,args.slice(0,3))).rows[0];
  const inventory=(await client.query('SELECT f.sequence::text AS sequence FROM evlab.frames f WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.run_id=$3 ORDER BY f.sequence LIMIT 4097',args.slice(0,3))).rows.map(frame=>frame.sequence);
  const bytes=(await client.query(`SELECT coalesce(sum(octet_length(wire::text)),0)::text AS bytes FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND action IN('BootNotification','StatusNotification','Heartbeat')`,args.slice(0,3))).rows[0]?.bytes;
  if(!/^\d{1,9}$/.test(bytes||'')||Number(bytes)>16777216)fail('OCPP201_OBSERVATION_LIMIT');
  const frames=(await client.query(`SELECT f.workspace_id,f.environment_id,f.run_id,f.sequence::text AS sequence,f.epoch,f.capture_ordinal::text AS capture_ordinal,f.direction,f.capture_role,f.capture_stage,f.action,f.wire,f.schema_valid,f.schema_fault_code,f.validation_reference,f.redaction_revision,
   to_char(f.captured_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS captured_at FROM evlab.frames f
   WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.run_id=$3 AND f.action IN('BootNotification','StatusNotification','Heartbeat') ORDER BY f.sequence LIMIT 4097`,args.slice(0,3))).rows;
  const projection=deriveObservation201({scope:{workspaceId:args[0],environmentId:args[1],runId:args[2]},snapshot:row.snapshot,checkpoint,frames,frameInventory:inventory,observedAt:row.observed_at});
  await update201(client,args,stationId,row,projection);await guard(client);const after=await source201(client,args,stationId);if(after.source_fingerprint!==row.source_fingerprint)fail('OCPP201_OBSERVATION_SOURCE');
 }));
}
/** Pure closure classification; scope/fence/source binding belongs to the caller. */
export function closureObservation201(row:{quality:unknown;online_reserved_at:unknown;online_connected_at:unknown;online_released_at:unknown;observed_at:unknown},closedSocket:boolean):'Disconnected'|'Unknown'{
 const reserved=time(row.online_reserved_at),connected=time(row.online_connected_at),released=time(row.online_released_at),at=time(row.observed_at);
 return closedSocket===true&&row.quality==='Observed'&&Number.isFinite(reserved)&&reserved<=connected&&connected<=released&&released<=at?'Disconnected':'Unknown';
}
/** Cleanup may only withdraw readiness. No ordinary operation grant or private
 * child payloads are read; the actual socket owner supplies its closure outcome. */
export async function closeConnection201(args:Args201,stationId:string,closedSocket:boolean):Promise<void>{
 checkArgs(args,stationId);if(typeof closedSocket!=='boolean')fail('OCPP201_OBSERVATION_INPUT');
 await withDatabase(client=>fencedTransaction(client,args.slice(),async()=>{
  const row=await source201(client,args,stationId,true);
  if(row.connection_run_id!==args[2])return; // Another run's observation is never overwritten.
  const state=closureObservation201(row,closedSocket);
  await client.query(`UPDATE evlab.stations SET connection_state=$5,connection_fresh_until=NULL,observed_at=$6::timestamptz
   WHERE workspace_id=$1 AND environment_id=$2 AND id=$4 AND connection_run_id=$3 AND revision=$7 AND model_revision_id=$8 AND target_revision_id=$9 AND archived_at IS NULL`,
   [...args.slice(0,3),stationId,state,row.observed_at,row.revision,row.model_revision_id,row.target_revision_id]);
  await source201(client,args,stationId,true);await lockRunFence(client,args.slice(),true);
 },true));
}
