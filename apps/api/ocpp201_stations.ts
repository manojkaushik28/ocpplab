/** Inactive original station resources; no route or protocol capability is enabled. */
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError,idempotencyKey} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_ACTIONS,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL} from '../../packages/contracts/ocpp201_runtime';
import {write,idempotent,audit} from './run_store';
import {verifyScope,type Scope} from './store';
import {fingerprintJournal201} from './ocpp201_journal';
import {canonical201,fingerprint201,loadModel201,loadSuite201,loadTarget201,type Resource201Gate} from './ocpp201_resources';

export type Station201Create={identity:string;modelRevisionId:string;targetRevisionId:string};
export type Station201Rebind={modelRevisionId:string;targetRevisionId:string};
export type Station201Resource={format:'local-ocpp201-station-resource@1';id:string;identity:string;revision:number;modelRevisionId:string;targetRevisionId:string;createdAt:string;archivedAt:string|null;source:'Simulated';protocol:typeof OCPP201_INTERNAL_PROTOCOL;baselineId:typeof OCPP201_INTERNAL_BASELINE;profile:typeof OCPP201_INTERNAL_PROFILE;physicalCapability:'Unverified';connection:Connection201};
const protocol=OCPP201_INTERNAL_PROTOCOL,baselineId=OCPP201_INTERNAL_BASELINE,profile=OCPP201_INTERNAL_PROFILE;
function invalid(field:string):never{throw new ControlError(400,'VALIDATION_FAILED','Use the closed original OCPP 2.0.1 station input.',{[field]:'Use a bounded, explicitly selected value.'});}
function object(value:unknown):value is Record<string,unknown>{return value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);}
function closed(value:unknown,keys:readonly string[]):value is Record<string,unknown>{return object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.prototype.hasOwnProperty.call(value,key));}
function revisionId(value:unknown,field:string):string{if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:@-]{0,127}$/.test(value))invalid(field);return value;}
function stationId(value:unknown):string{if(typeof value!=='string'||!/^[A-Za-z0-9-]{1,64}$/.test(value))invalid('id');return value;}
export function stationCreate201Input(value:unknown):Station201Create{
 if(!closed(value,['identity','modelRevisionId','targetRevisionId']))invalid('station');
 if(typeof value.identity!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(value.identity))invalid('identity');
 return {identity:value.identity,modelRevisionId:revisionId(value.modelRevisionId,'modelRevisionId'),targetRevisionId:revisionId(value.targetRevisionId,'targetRevisionId')};
}
export function stationRebind201Input(value:unknown):Station201Rebind{
 if(!closed(value,['modelRevisionId','targetRevisionId']))invalid('station');
 return {modelRevisionId:revisionId(value.modelRevisionId,'modelRevisionId'),targetRevisionId:revisionId(value.targetRevisionId,'targetRevisionId')};
}
export function stationExpectedRevision201(value:unknown):number{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<1||value>2147483646)invalid('revision');return value;}
function timestamp(value:unknown,nullable=false):string|null{
 if(value===null||value===undefined){if(nullable)return null;throw new ControlError(403,'STATION_SOURCE_UNAVAILABLE','Original station metadata is unavailable.');}
 try{const date=new Date(value as string);if(Number.isFinite(date.getTime()))return date.toISOString();}catch{}
 throw new ControlError(403,'STATION_SOURCE_UNAVAILABLE','Original station metadata is unavailable.');
}
export function station201Resource(row:any):Station201Resource{
 if(!row||row.model_protocol!==protocol||row.source!=='Simulated'||typeof row.id!=='string'||!/^[A-Za-z0-9-]{1,64}$/.test(row.id)||typeof row.identity!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(row.identity)||!Number.isSafeInteger(row.revision)||row.revision<1||row.revision>2147483647)throw new ControlError(403,'STATION_SOURCE_UNAVAILABLE','Original station metadata is unavailable.');
 const model=revisionId(row.model_revision_id,'modelRevisionId'),target=revisionId(row.target_revision_id,'targetRevisionId'),created=timestamp(row.created_at) as string,archived=timestamp(row.archived_at,true);
 const untouched=pristine201(row);
 return {format:'local-ocpp201-station-resource@1',id:row.id,identity:row.identity,revision:row.revision,modelRevisionId:model,targetRevisionId:target,createdAt:created,archivedAt:archived,source:'Simulated',protocol,baselineId,profile,physicalCapability:'Unverified',connection:{source:'Simulated',state:untouched?'NeverConnected':'Unknown',observedAt:connectionTimestamp201(row.observed_at),qualification:'Unverified'}};
}

export type Connection201={source:'Simulated';state:'NeverConnected'|'Connecting'|'Connected'|'BootPending'|'BootRejected'|'Ready'|'Disconnected'|'Unknown';observedAt:string|null;qualification:'ObservedInternal'|'Unverified'};
/** Internal proof input, never a request body or public DTO. */
export type Connection201Proof={sourceCurrent:boolean;run:any;checkpoint:any|null;frames:any[]};
function connectionTimestamp201(value:any):string|null{if(value==null)return null;try{const date=new Date(value);return Number.isFinite(date.getTime())?date.toISOString():null;}catch{return null;}}
function pristine201(row:any):boolean{return row.archived_at==null&&row.connection_state==='NeverConnected'&&['observed_at','connection_run_id','connection_epoch','registration_status','last_boot_at','last_heartbeat_at','heartbeat_interval_seconds','connection_fresh_until'].every(key=>row[key]==null);}
const hash201=(value:any):boolean=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const millis201=(value:any):number=>{const iso=connectionTimestamp201(value);return iso===null?NaN:Date.parse(iso);};
function same201(left:any,right:any):boolean{try{return canonical201(left)===canonical201(right);}catch{return false;}}
/** Current connection proof is independent of legacy station_current_connection.
 * A controller snapshot alone never proves boot, status acknowledgment or uptime. */
export function stationConnection201(row:any,proof:Connection201Proof|null,now:number):Connection201{
 const observedAt=connectionTimestamp201(row?.observed_at),unknown:Connection201={source:'Simulated',state:pristine201(row||{})?'NeverConnected':'Unknown',observedAt,qualification:'Unverified'};
 try{
  if(!proof?.sourceCurrent||!Number.isFinite(now)||row.archived_at!=null||!observedAt||millis201(observedAt)>now||!/^ocpp201:[1-9][0-9]{0,5}$/.test(row.connection_epoch||'')&&!(row.connection_state==='Connecting'&&row.connection_epoch==null))return unknown;
  const run=proof.run,snapshot=run?.snapshot,epoch=typeof row.connection_epoch==='string'?Number(row.connection_epoch.slice(8)):0;
  if(!run||run.id!==row.connection_run_id||run.station_id!==row.id||snapshot?.protocol!==protocol||snapshot.baseline!==baselineId||snapshot.profile!==profile||snapshot.engineRevision!=='local-native-runner201@1'||snapshot.transportRevision!=='local-ocpp201-transport@1'||snapshot.station?.id!==row.id||snapshot.station.identity!==row.identity||snapshot.model?.revisionId!==row.model_revision_id||snapshot.target?.revisionId!==row.target_revision_id||snapshot.station.modelRevisionId!==row.model_revision_id||snapshot.station.targetRevisionId!==row.target_revision_id||run.execution_fingerprint!==fingerprint201(snapshot)||run.reservation_station_id!==row.id||run.reservation_quality!=='Observed')return unknown;
  const reservationFence=run.reservation_fence;
  if(typeof reservationFence!=='string'||!reservationFence||run.fence!=null&&run.fence!==reservationFence)return unknown;
  const reserved=millis201(run.online_reserved_at),connected=millis201(run.online_connected_at),released=millis201(run.online_released_at),observed=millis201(observedAt);
  if(!Number.isFinite(reserved)||reserved>observed)return unknown;
  const live=run.state==='Running'&&run.cancel_requested===false&&run.execution_phase==='Executing'&&typeof run.fence==='string'&&run.fence===reservationFence&&millis201(run.lease_until)>now&&millis201(run.started_at)<=now&&millis201(run.started_at)+300000>now&&run.reservation_state==='Executing'&&run.online_released_at==null;
  if(row.connection_state==='Connecting')return live&&now-observed<=30000?{...unknown,state:'Connecting'}:unknown; // fenced intent, not socket proof
  const checkpoint=proof.checkpoint;
  if(!closed(checkpoint?.payload,['format','stepIndex','stepId','snapshot','frameSequences','coreIds','attemptRecordIds']))return unknown;
  const receipt:any=checkpoint.payload;
  if(!hash201(checkpoint.fingerprint)||fingerprintJournal201(receipt)!==checkpoint.fingerprint||receipt.format!=='local-ocpp201-step-receipt@1'||!Number.isSafeInteger(receipt.stepIndex)||receipt.stepIndex!==checkpoint.step_index||snapshot.suite?.definition?.steps?.[receipt.stepIndex]?.id!==receipt.stepId||receipt.snapshot?.profile!==profile||receipt.snapshot.epoch!==epoch||typeof receipt.snapshot.connected!=='boolean'||!Array.isArray(receipt.frameSequences)||receipt.frameSequences.length>4096||receipt.frameSequences.some((id:any)=>typeof id!=='string'||!/^[1-9][0-9]{0,18}$/.test(id))||new Set(receipt.frameSequences).size!==receipt.frameSequences.length||receipt.frameSequences.length!==checkpoint.frame_count)return unknown;
  if(row.connection_state==='Disconnected'){
   // Only an intentional disconnect checkpoint or resolved, owned cleanup is a
   // close observation. Ended/terminal state and uncertain reconciliation are not.
   const intentional=receipt.snapshot.connected===false&&snapshot.suite.definition.steps[receipt.stepIndex]?.kind==='disconnect';
   const cleanup=!['Queued','Running'].includes(run.state)&&run.cleanup==='Complete'&&run.execution_phase==='Finished'&&Number.isFinite(released)&&connected<=released&&released<=millis201(run.cleanup_finished_at)&&observed<=millis201(run.cleanup_finished_at)&&observed>=connected;
   return Number.isFinite(connected)&&connected>=reserved&&(intentional||cleanup)?{source:'Simulated',state:'Disconnected',observedAt,qualification:'ObservedInternal'}:unknown;
  }
  if(!live||run.expired===true||!Number.isFinite(connected)||connected<reserved||connected>observed||receipt.snapshot.connected!==true||receipt.snapshot.interrupted===true||receipt.snapshot.blocked!==null)return unknown;
  if(!Array.isArray(proof.frames)||proof.frames.length>4096)return unknown;
  const validator=snapshot.validator;
  if(!validator||!hash201(validator.buildId)||!hash201(validator.manifestSha256)||!object(validator.schemas)||Object.keys(validator.schemas).length!==10)return unknown;
  for(const action of OCPP201_INTERNAL_ACTIONS)for(const direction of ['Request','Response']){const name=action+direction+'.json',seal=validator.schemas[name];if(!closed(seal,['schemaId','schemaPath','schemaSha256'])||typeof seal.schemaId!=='string'||!seal.schemaId||seal.schemaPath!=='schemas/'+name||!hash201(seal.schemaSha256))return unknown;}
  const membership=new Set(receipt.frameSequences),seen=new Set<string>(),ordinals=new Set<string>();
  const frames=proof.frames;
  for(const frame of frames){
   const wire=frame.wire,request=wire?.[0]===2,reference=frame.validation_reference,seal=validator.schemas[frame.action+(request?'Request':'Response')+'.json'];
   if(typeof frame.sequence!=='string'||!membership.has(frame.sequence)||seen.has(frame.sequence)||typeof frame.capture_ordinal!=='string'||!/^[1-9][0-9]{0,18}$/.test(frame.capture_ordinal)||!/^ocpp201:[1-9][0-9]{0,5}$/.test(frame.epoch||'')||Number(frame.epoch.slice(8))>epoch||ordinals.has(frame.epoch+':'+frame.capture_ordinal)||frame.capture_role!=='Station'||frame.redaction_revision!=='local-ocpp201-redaction@1'||frame.schema_valid!==true||frame.schema_fault_code!==null||!['BootNotification','StatusNotification','Heartbeat'].includes(frame.action)||!Array.isArray(wire)||wire[0]!==2&&wire[0]!==3||wire.length!==(request?4:3)||typeof wire[1]!=='string'||!/^rpc-[1-9][0-9]{0,3}$/.test(wire[1])||frame.direction!==(request?'out':'in')||frame.capture_stage!==(request?'Written':'Received')||request&&wire[2]!==frame.action||!object(wire[request?3:2])||!closed(reference,['revision','baseline','kind','schemaId','schemaPath','schemaSha256','buildId','manifestSha256'])||reference.revision!=='local-ocpp201-validation@1'||reference.baseline!==baselineId||reference.kind!=='payload-schema'||reference.buildId!==validator.buildId||reference.manifestSha256!==validator.manifestSha256||!seal||reference.schemaId!==seal.schemaId||reference.schemaPath!==seal.schemaPath||reference.schemaSha256!==seal.schemaSha256||!Number.isFinite(millis201(frame.captured_at))||millis201(frame.captured_at)>observed)return unknown;
   seen.add(frame.sequence);ordinals.add(frame.epoch+':'+frame.capture_ordinal);
  }
  const pairs:any[]=[];
  for(const response of frames.filter(frame=>frame.wire[0]===3)){
   const requests=frames.filter(frame=>frame.wire[0]===2&&frame.epoch===response.epoch&&frame.action===response.action&&frame.wire[1]===response.wire[1]);
   const responses=frames.filter(frame=>frame.wire[0]===3&&frame.epoch===response.epoch&&frame.action===response.action&&frame.wire[1]===response.wire[1]);
   if(requests.length!==1||responses.length!==1||BigInt(requests[0].capture_ordinal)>=BigInt(response.capture_ordinal)||BigInt(requests[0].sequence)>=BigInt(response.sequence)||millis201(requests[0].captured_at)>millis201(response.captured_at))return unknown;
   pairs.push({request:requests[0],response});
  }
  const boots=pairs.filter(pair=>pair.response.action==='BootNotification').sort((a,b)=>Number(BigInt(a.response.sequence)-BigInt(b.response.sequence))),boot=boots.at(-1);
  if(!boot)return row.connection_state==='Connected'&&row.registration_status==null&&now-observed<=30000?{source:'Simulated',state:'Connected',observedAt,qualification:'ObservedInternal'}:unknown;
  const payload=boot.response.wire[2],interval=payload.interval;
  if(!closed(payload,['status','interval','currentTime'])||typeof payload.status!=='string'||!['Accepted','Pending','Rejected'].includes(payload.status)||!Number.isSafeInteger(interval)||interval<0||!connectionTimestamp201(payload.currentTime)||row.registration_status!==payload.status||receipt.snapshot.registration!==payload.status||millis201(row.last_boot_at)!==millis201(boot.response.captured_at))return unknown;
  const freshBound=Math.max(60,2*interval+30)*1000;
  if(payload.status!=='Accepted')return row.connection_state===(payload.status==='Pending'?'BootPending':'BootRejected')&&now-millis201(boot.response.captured_at)<freshBound?{source:'Simulated',state:payload.status==='Pending'?'BootPending':'BootRejected',observedAt,qualification:'ObservedInternal'}:unknown;
  if(interval<=0||row.heartbeat_interval_seconds!==interval)return unknown;
  const status=pairs.filter(pair=>pair.response.action==='StatusNotification'&&pair.response.epoch===row.connection_epoch&&BigInt(pair.request.sequence)>BigInt(boot.response.sequence)&&millis201(pair.request.captured_at)>=millis201(boot.response.captured_at)&&closed(pair.request.wire[3],['timestamp','connectorStatus','evseId','connectorId'])&&pair.request.wire[3].evseId===1&&pair.request.wire[3].connectorId===1&&typeof pair.request.wire[3].connectorStatus==='string'&&['Available','Occupied','Reserved','Unavailable','Faulted'].includes(pair.request.wire[3].connectorStatus)&&connectionTimestamp201(pair.request.wire[3].timestamp)&&closed(pair.response.wire[2],[]));
  if(!status.length)return row.connection_state==='Connected'&&now-observed<=30000?{source:'Simulated',state:'Connected',observedAt,qualification:'ObservedInternal'}:unknown;
  const heartbeats=pairs.filter(pair=>pair.response.action==='Heartbeat'&&BigInt(pair.request.sequence)>BigInt(boot.response.sequence)&&millis201(pair.request.captured_at)>=millis201(boot.response.captured_at)&&closed(pair.request.wire[3],[])&&closed(pair.response.wire[2],['currentTime'])&&connectionTimestamp201(pair.response.wire[2].currentTime)).sort((a,b)=>Number(BigInt(a.response.sequence)-BigInt(b.response.sequence))),heartbeat=heartbeats.at(-1);
  if(heartbeat?millis201(row.last_heartbeat_at)!==millis201(heartbeat.response.captured_at):row.last_heartbeat_at!=null)return unknown;
  const sourceStamp=millis201(heartbeat?.response.captured_at??boot.response.captured_at),freshUntil=millis201(row.connection_fresh_until);
  return row.connection_state==='Ready'&&freshUntil>now&&freshUntil<=sourceStamp+freshBound&&sourceStamp<=now?{source:'Simulated',state:'Ready',observedAt,qualification:'ObservedInternal'}:unknown;
 }catch{return unknown;}
}
async function connectionProof201(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,row:any):Promise<Connection201Proof|null>{
 if(pristine201(row)||row.archived_at!=null||typeof row.connection_run_id!=='string')return null;
 const key=[scope.workspaceId,scope.environmentId,row.connection_run_id];
 const run=(await client.query(`SELECT r.*,x.source_fingerprint AS execution_fingerprint,q.station_id AS reservation_station_id,q.fence AS reservation_fence,q.state AS reservation_state,q.quality AS reservation_quality,q.online_reserved_at,q.online_connected_at,q.online_released_at,
  r.evidence_expired_at IS NOT NULL OR r.finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired
  FROM evlab.runs r LEFT JOIN evlab.ocpp201_execution_metadata x ON(x.workspace_id,x.environment_id,x.run_id)=(r.workspace_id,r.environment_id,r.id)
  LEFT JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id)=(r.workspace_id,r.environment_id,r.id)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 FOR SHARE OF r`,key)).rows[0];
 if(!run)return null;
 let sourceCurrent=false;
 try{const snapshot=run.snapshot,model=await loadModel201(client,scope,row.model_revision_id),target=await loadTarget201(client,scope,row.target_revision_id),suite=await loadSuite201(client,scope,run.suite_revision_id);sourceCurrent=same201(snapshot?.model,model)&&same201(snapshot?.target,target)&&same201(snapshot?.suite,suite)&&same201(snapshot?.fixture,suite.definition.fixture);}
 catch(error){if(!(error instanceof ControlError))throw error;}
 const checkpoint=(await client.query(run.expired===true?`SELECT m.step_index,m.fingerprint,m.frame_count,NULL AS payload FROM evlab.ocpp201_step_metadata m
  WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 ORDER BY m.step_index DESC LIMIT 1`:`SELECT m.step_index,m.fingerprint,m.frame_count,p.payload FROM evlab.ocpp201_step_metadata m LEFT JOIN evlab.ocpp201_step_payloads p USING(workspace_id,environment_id,run_id,step_index)
  WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 ORDER BY m.step_index DESC LIMIT 1`,key)).rows[0]??null;
 const frames=run.expired===true?[]:(await client.query(`SELECT f.sequence::text AS sequence,f.epoch,f.capture_ordinal::text AS capture_ordinal,f.direction,f.capture_role,f.capture_stage,f.action,f.wire,f.schema_valid,f.schema_fault_code,f.validation_reference,f.redaction_revision,f.captured_at
  FROM evlab.frames f WHERE f.workspace_id=$1 AND f.environment_id=$2 AND f.run_id=$3 AND f.action IN('BootNotification','StatusNotification','Heartbeat') ORDER BY f.sequence LIMIT 4097`,key)).rows;
 return {sourceCurrent,run,checkpoint,frames};
}
/** Only public read projection is enriched. Mutation receipts/admission retain
 * their original metadata projection; GET is the current observation source. */
async function enrichConnections201(client:Client,current:Scope,value:any):Promise<()=>Promise<void>>{
 const items:Station201Resource[]=value.format==='local-ocpp201-station-list@1'?value.items:[value],observations:{item:Station201Resource;row:any;proof:Connection201Proof|null}[]=[];
 for(const item of items){
  const row=(await client.query(`SELECT st.* FROM evlab.stations st WHERE st.workspace_id=$1 AND st.environment_id=$2 AND st.id=$3`,[current.workspaceId,current.environmentId,item.id])).rows[0];
  if(!row||row.revision!==item.revision||row.model_revision_id!==item.modelRevisionId||row.target_revision_id!==item.targetRevisionId){item.connection={source:'Simulated',state:'Unknown',observedAt:null,qualification:'Unverified'};continue;}
  observations.push({item,row,proof:await connectionProof201(client,current,row)});
 }
 return async()=>{
  // A different run can own a later station observation while this reader waits
  // on its original run. Never publish that earlier owner's green/closed state.
  const currentRows=(await client.query(`SELECT st.*,clock_timestamp() AS connection_evaluated_at FROM evlab.stations st
   WHERE st.workspace_id=$1 AND st.environment_id=$2 AND st.id=ANY($3::text[])`,[current.workspaceId,current.environmentId,observations.map(entry=>entry.item.id)])).rows;
  const provenance=(row:any)=>[row.id,row.identity,row.source,row.revision,row.model_revision_id,row.target_revision_id,connectionTimestamp201(row.archived_at),row.connection_run_id,row.connection_epoch,row.connection_state,row.registration_status,row.heartbeat_interval_seconds,...['observed_at','last_boot_at','last_heartbeat_at','connection_fresh_until'].map(key=>connectionTimestamp201(row[key]))];
  for(const {item,row,proof} of observations){
   const fresh=currentRows.find(candidate=>candidate.id===item.id);
   item.connection=fresh&&same201(provenance(row),provenance(fresh))?stationConnection201(row,proof,millis201(fresh.connection_evaluated_at)):{source:'Simulated',state:'Unknown',observedAt:connectionTimestamp201(fresh?.observed_at),qualification:'Unverified'};
  }
 };
}

function requireGate(gate:Resource201Gate):void{if(typeof gate!=='function')throw new ControlError(403,'RESOURCE_GUARD_REQUIRED','A current version-qualified operation/source check is required.');}

/** Transaction-neutral lookup. Admission owns its outer transaction and gate. */
export async function loadStation201(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,id:string,includeArchived=false):Promise<Station201Resource>{
 stationId(id);if(typeof includeArchived!=='boolean')invalid('includeArchived');
 const row=(await client.query(`SELECT st.*,m.protocol AS model_protocol FROM evlab.stations st
  JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(st.workspace_id,st.environment_id,st.model_revision_id)
  WHERE st.workspace_id=$1 AND st.environment_id=$2 AND st.id=$3 AND m.protocol=$4 AND($5::boolean OR st.archived_at IS NULL)`,[scope.workspaceId,scope.environmentId,id,protocol,includeArchived])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','OCPP 2.0.1 station not found.');const result=station201Resource(row);
 if(!includeArchived&&result.archivedAt!==null)throw new ControlError(404,'NOT_FOUND','OCPP 2.0.1 station not found.');return result;
}
async function bindings(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,input:Station201Rebind):Promise<void>{await loadModel201(client,scope,input.modelRevisionId);await loadTarget201(client,scope,input.targetRevisionId);}
async function currentReceipt(client:Client,current:Scope,receipt:Station201Resource):Promise<void>{
 const live=await loadStation201(client,current,receipt.id,true);await bindings(client,current,live);
 if(live.identity!==receipt.identity||live.revision!==receipt.revision||live.modelRevisionId!==receipt.modelRevisionId||live.targetRevisionId!==receipt.targetRevisionId||live.archivedAt!==receipt.archivedAt)throw new ControlError(409,'STATION_REVISION_CONFLICT','The original receipt is retained; inspect the current station before making another request.',{stationId:receipt.id});
}
async function readStations<T>(client:Client,scope:Scope,gate:Resource201Gate,operation:string,action:(current:Scope)=>Promise<T>):Promise<T>{
 requireGate(gate);await client.query('BEGIN');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  let current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await gate(client,current,operation);
  const result=await action(current);await gate(client,current,operation);const finish=await enrichConnections201(client,current,result);
  current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);await gate(client,current,operation);await finish();await client.query('COMMIT');return result;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
export async function stations201(client:Client,scope:Scope,gate:Resource201Gate,id?:string):Promise<any>{
 if(id!==undefined)stationId(id);
 return readStations(client,scope,gate,id?'stations201.get':'stations201.list',async current=>{
  if(id){const station=await loadStation201(client,current,id,true);await bindings(client,current,station);return station;}
  const args=[current.workspaceId,current.environmentId,protocol];
  const count=Number((await client.query(`SELECT count(*) AS count FROM evlab.stations st JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(st.workspace_id,st.environment_id,st.model_revision_id) WHERE st.workspace_id=$1 AND st.environment_id=$2 AND m.protocol=$3 AND st.archived_at IS NULL`,args)).rows[0].count);
  const rows=(await client.query(`SELECT st.*,m.protocol AS model_protocol FROM evlab.stations st JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(st.workspace_id,st.environment_id,st.model_revision_id)
   WHERE st.workspace_id=$1 AND st.environment_id=$2 AND m.protocol=$3 AND st.archived_at IS NULL ORDER BY st.created_at DESC,st.id DESC LIMIT 200`,args)).rows;
  const items=rows.map(station201Resource),models=new Set<string>(),targets=new Set<string>();
  for(const item of items){if(!models.has(item.modelRevisionId)){await loadModel201(client,current,item.modelRevisionId);models.add(item.modelRevisionId);}if(!targets.has(item.targetRevisionId)){await loadTarget201(client,current,item.targetRevisionId);targets.add(item.targetRevisionId);}}
  return {format:'local-ocpp201-station-list@1',protocol,baselineId,profile,source:'Simulated',items,matchedCount:count,returnedCount:rows.length,truncated:rows.length<count,denominator:'Active OCPP 2.0.1 stations in the selected environment'};
 });
}
export async function createStation201(client:Client,scope:Scope,input:unknown,key:string,requestId:string,gate:Resource201Gate):Promise<Station201Resource>{
 requireGate(gate);const body=stationCreate201Input(input);idempotencyKey(key);
 return write(client,scope,async current=>{
  const operation='stations201.create';await gate(client,current,operation);await bindings(client,current,body);
  const result=await idempotent(client,current,operation,key,canonical201(body),async()=>{
   const id=randomUUID();
   try{await client.query('INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES($1,$2,$3,$4,$5,$6)',[current.workspaceId,current.environmentId,id,body.identity,body.modelRevisionId,body.targetRevisionId]);}
   catch(error){if((error as {code?:string}).code==='23505')throw new ControlError(409,'STATION_IDENTITY_CONFLICT','A station already uses this identity in the selected environment.');throw error;}
   await gate(client,current,operation);await audit(client,current,'station201.created',id,requestId);return loadStation201(client,current,id);
  });await gate(client,current,operation);await currentReceipt(client,current,result);await gate(client,current,operation);return result;
 });
}
async function mutableStation(client:Client,current:Scope,id:string,expected:number):Promise<Station201Resource>{
 const row=(await client.query(`SELECT st.*,m.protocol AS model_protocol FROM evlab.stations st JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(st.workspace_id,st.environment_id,st.model_revision_id)
  WHERE st.workspace_id=$1 AND st.environment_id=$2 AND st.id=$3 AND m.protocol=$4 FOR UPDATE OF st`,[current.workspaceId,current.environmentId,id,protocol])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','OCPP 2.0.1 station not found.');const previous=station201Resource(row);
 if(previous.revision!==expected)throw new ControlError(409,'STATION_REVISION_CONFLICT','Review the current station revision before changing it.');
 if(previous.archivedAt!==null)throw new ControlError(409,'STATION_ARCHIVED','The original station is archived.');
 if((await client.query(`SELECT 1 FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND station_id=$3 AND state IN ('Queued','Running')
  UNION ALL SELECT 1 FROM evlab.run_reservations WHERE workspace_id=$1 AND environment_id=$2 AND station_id=$3 AND online_reserved_at IS NOT NULL AND online_released_at IS NULL LIMIT 1`,[current.workspaceId,current.environmentId,id])).rows.length)throw new ControlError(409,'STATION_BUSY','Finish admitted work and resolve owned online reservations before changing this station.');
 return previous;
}
export async function rebindStation201(client:Client,scope:Scope,id:string,expectedRevision:number,input:unknown,key:string,requestId:string,gate:Resource201Gate):Promise<Station201Resource>{
 requireGate(gate);stationId(id);const expected=stationExpectedRevision201(expectedRevision),body=stationRebind201Input(input);idempotencyKey(key);
 return write(client,scope,async current=>{
  const operation='stations201.rebind';await gate(client,current,operation);await bindings(client,current,body);
  const result=await idempotent(client,current,operation,key,canonical201({id,expectedRevision:expected,...body}),async()=>{
   await mutableStation(client,current,id,expected);
   await client.query(`UPDATE evlab.stations SET model_revision_id=$4,target_revision_id=$5,revision=revision+1,connection_state='Unknown',observed_at=NULL,
    connection_run_id=NULL,connection_epoch=NULL,registration_status=NULL,last_boot_at=NULL,last_heartbeat_at=NULL,heartbeat_interval_seconds=NULL,connection_fresh_until=NULL WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,[current.workspaceId,current.environmentId,id,body.modelRevisionId,body.targetRevisionId]);
   await gate(client,current,operation);await audit(client,current,'station201.rebound',id,requestId);return loadStation201(client,current,id);
  });await gate(client,current,operation);await currentReceipt(client,current,result);await gate(client,current,operation);return result;
 });
}
export async function archiveStation201(client:Client,scope:Scope,id:string,expectedRevision:number,key:string,requestId:string,gate:Resource201Gate):Promise<Station201Resource>{
 requireGate(gate);stationId(id);const expected=stationExpectedRevision201(expectedRevision);idempotencyKey(key);
 return write(client,scope,async current=>{
  const operation='stations201.archive';await gate(client,current,operation);
  const result=await idempotent(client,current,operation,key,canonical201({id,expectedRevision:expected}),async()=>{
   const previous=await mutableStation(client,current,id,expected);await bindings(client,current,previous);
   await client.query(`UPDATE evlab.stations SET archived_at=clock_timestamp(),revision=revision+1,connection_state='Unknown',observed_at=NULL,
    connection_run_id=NULL,connection_epoch=NULL,registration_status=NULL,last_boot_at=NULL,last_heartbeat_at=NULL,heartbeat_interval_seconds=NULL,connection_fresh_until=NULL WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,[current.workspaceId,current.environmentId,id]);
   await gate(client,current,operation);await audit(client,current,'station201.archived',id,requestId);return loadStation201(client,current,id,true);
  });await gate(client,current,operation);await currentReceipt(client,current,result);await gate(client,current,operation);return result;
 });
}
