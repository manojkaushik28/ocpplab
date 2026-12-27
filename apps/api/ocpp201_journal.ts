/** Original fenced append-only journal; private wire identities are never payload fields. */
import type {Client} from 'pg';
import {createHash} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_ACTIONS,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL} from '../../packages/contracts/ocpp201_runtime';
import type {Ocpp201EventAttempt,Ocpp201EventCore,Ocpp201EventJournal,Ocpp201MeterSample} from '../../packages/contracts/ocpp201_runtime';
import {withDatabase} from './store';
import {fencedTransaction} from './run_fence';
import {encodeRegister201} from './transaction_events201';

type ObjectValue=Record<string,any>;
type Source={aliases:Set<string>;identityIndex:Map<string,number>;unit:'Wh'|'kWh';initialEnergyWh:number;validator:ObjectValue};
export type Ocpp201JournalOptions={args:readonly [string,string,string,string];guard:(client:Client)=>Promise<void>};
function fail(code:string,status=409):never{throw new ControlError(status,code,'The original OCPP 2.0.1 journal is unavailable or conflicts with its committed source.');}
function object(value:unknown):value is ObjectValue{return value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);}
function closed(value:unknown,keys:readonly string[],optional:readonly string[]=[]):value is ObjectValue{return object(value)&&keys.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>keys.includes(key)||optional.includes(key));}
const alias=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(value);
const coreId=(value:unknown):value is string=>typeof value==='string'&&/^event-[1-9][0-9]{0,5}$/.test(value);
const txAlias=(value:unknown):value is string=>typeof value==='string'&&/^tx-[1-9][0-9]{0,5}$/.test(value);
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const iso=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(Date.parse(value)).toISOString()===value;
const wh=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=1000000000;
const sequence=(value:unknown):value is string=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value)&&(value.length<19||value<='9223372036854775807');
export function canonicalJournal201(value:any):string{
 if(Array.isArray(value))return '['+value.map(canonicalJournal201).join(',')+']';
 if(object(value))return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonicalJournal201(value[key])).join(',')+'}';
 return JSON.stringify(value);
}
export function fingerprintJournal201(value:unknown):string{return createHash('sha256').update(canonicalJournal201(value)).digest('hex');}

export function safeCore201(value:unknown):Ocpp201EventCore{
 if(!closed(value,['format','id','transactionAlias','eventType','seqNo','timestamp','triggerReason','chargingState','identityAlias','stoppedReason','samples'])||value.format!=='local-ocpp201-event-core@1'||!coreId(value.id)||!txAlias(value.transactionAlias)||!['Started','Updated','Ended'].includes(value.eventType)||!Number.isSafeInteger(value.seqNo)||value.seqNo<0||value.seqNo>255||!iso(value.timestamp)||!['EVConnected','Charging','SuspendedEV'].includes(value.chargingState)||value.identityAlias!==null&&!alias(value.identityAlias)||!Array.isArray(value.samples)||value.samples.length>2)fail('JOURNAL_CORE_INVALID',400);
 const samples:Ocpp201MeterSample[]=[];
 for(const sample of value.samples){
  if(!closed(sample,['timestamp','energyWh','context'])||!iso(sample.timestamp)||!wh(sample.energyWh)||!['Transaction.Begin','Sample.Periodic','Transaction.End'].includes(sample.context)||Date.parse(sample.timestamp)>Date.parse(value.timestamp))fail('JOURNAL_CORE_INVALID',400);
  samples.push({timestamp:sample.timestamp,energyWh:sample.energyWh,context:sample.context});
 }
 if(value.eventType==='Started'){
  if(value.seqNo!==0||!['Authorized','CablePluggedIn'].includes(value.triggerReason)||value.chargingState!=='EVConnected'||value.identityAlias===null||value.stoppedReason!==null||samples.length!==1||samples[0].context!=='Transaction.Begin'||samples[0].timestamp!==value.timestamp)fail('JOURNAL_START_INVALID',400);
 }else if(value.eventType==='Updated'){
  if(value.seqNo===0||value.identityAlias!==null||value.stoppedReason!==null||!['ChargingStateChanged','MeterValuePeriodic'].includes(value.triggerReason)||value.triggerReason==='ChargingStateChanged'&&samples.length!==0||value.triggerReason==='MeterValuePeriodic'&&(samples.length!==1||samples[0].context!=='Sample.Periodic'||samples[0].timestamp!==value.timestamp))fail('JOURNAL_UPDATE_INVALID',400);
 }else{
  const pair=value.triggerReason==='StopAuthorized'&&value.stoppedReason==='Local'||value.triggerReason==='EVDeparted'&&value.stoppedReason==='EVDisconnected'||value.triggerReason==='Deauthorized'&&value.stoppedReason==='DeAuthorized';
  if(value.seqNo===0||!pair||value.chargingState!=='EVConnected'||value.identityAlias===null||samples.length!==2||samples[0].context!=='Transaction.Begin'||samples[1].context!=='Transaction.End'||samples[1].timestamp!==value.timestamp||samples[1].energyWh<samples[0].energyWh)fail('JOURNAL_END_INVALID',400);
 }
 return {format:'local-ocpp201-event-core@1',id:value.id,transactionAlias:value.transactionAlias,eventType:value.eventType,seqNo:value.seqNo,timestamp:value.timestamp,triggerReason:value.triggerReason,chargingState:value.chargingState,identityAlias:value.identityAlias,stoppedReason:value.stoppedReason,samples};
}
export function safeAttempt201(value:unknown):Ocpp201EventAttempt{
 if(!closed(value,['coreId','attemptAlias','ordinal','epoch','offline','wallTimestamp','logicalTimestamp','outcome','responsePermission'],['sourceFrameSequence'])||!coreId(value.coreId)||typeof value.attemptAlias!=='string'||!/^attempt-[1-9][0-9]{0,5}$/.test(value.attemptAlias)||!Number.isSafeInteger(value.ordinal)||value.ordinal<1||value.ordinal>3||!Number.isSafeInteger(value.epoch)||value.epoch<1||value.epoch>1000000||typeof value.offline!=='boolean'||!iso(value.wallTimestamp)||!iso(value.logicalTimestamp)||!['Prepared','Written','Acknowledged','RpcRejected','TimedOut','Unconfirmed'].includes(value.outcome)||!['Accepted','Rejected','Unknown'].includes(value.responsePermission)||value.sourceFrameSequence!==undefined&&value.sourceFrameSequence!==null&&!sequence(value.sourceFrameSequence)||value.outcome!=='Acknowledged'&&value.responsePermission!=='Unknown'||['Prepared','TimedOut','Unconfirmed'].includes(value.outcome)&&value.sourceFrameSequence!==undefined&&value.sourceFrameSequence!==null)fail('JOURNAL_ATTEMPT_INVALID',400);
 return {coreId:value.coreId,attemptAlias:value.attemptAlias,ordinal:value.ordinal,epoch:value.epoch,offline:value.offline,wallTimestamp:value.wallTimestamp,logicalTimestamp:value.logicalTimestamp,outcome:value.outcome,responsePermission:value.responsePermission,sourceFrameSequence:value.sourceFrameSequence??null};
}
function recordId(attempt:Ocpp201EventAttempt):string{return attempt.coreId+':'+String(attempt.ordinal)+':'+attempt.outcome;}
function fromStoredCore(row:any):Ocpp201EventCore{
 if(row.payload===null||row.payload===undefined)fail('JOURNAL_PAYLOAD_MISSING');
 let core:Ocpp201EventCore;try{core=safeCore201(row.payload);}catch{fail('JOURNAL_CORE_INTEGRITY');}
 if(core.id!==row.core_id||core.transactionAlias!==row.transaction_alias||core.seqNo!==row.seq_no||core.eventType!==row.event_type||fingerprintJournal201(core)!==row.fingerprint)fail('JOURNAL_CORE_INTEGRITY');return core;
}
function fromStoredAttempt(row:any):Ocpp201EventAttempt{
 if(row.payload===null||row.payload===undefined)fail('JOURNAL_PAYLOAD_MISSING');
 let attempt:Ocpp201EventAttempt;try{attempt=safeAttempt201(row.payload);}catch{fail('JOURNAL_ATTEMPT_INTEGRITY');}
 if(attempt.coreId!==row.core_id||attempt.attemptAlias!==row.attempt_alias||attempt.ordinal!==row.ordinal||attempt.outcome!==row.outcome||recordId(attempt)!==row.record_id||fingerprintJournal201(attempt)!==row.fingerprint||(attempt.sourceFrameSequence??null)!==(row.source_frame_sequence??null))fail('JOURNAL_ATTEMPT_INTEGRITY');return attempt;
}

export class DurableOcpp201Journal implements Ocpp201EventJournal {
 private readonly args:string[];
 private readonly guard:(client:Client)=>Promise<void>;
 constructor(options:Ocpp201JournalOptions){
  if(!options||!Array.isArray(options.args)||options.args.length!==4||options.args.some(v=>typeof v!=='string'||v.length<1||v.length>128||!/^[A-Za-z0-9_.-]+$/.test(v))||typeof options.guard!=='function')fail('JOURNAL_AUTHORITY_REQUIRED',400);
  this.args=options.args.slice();this.guard=options.guard;
 }
 private async source(client:Client):Promise<Source>{
  const row=(await client.query(`SELECT snapshot,evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days' AS expired,
   started_at IS NOT NULL AND started_at+INTERVAL '5 minutes'>clock_timestamp() AS current,
   EXISTS(SELECT 1 FROM evlab.ocpp201_run_secrets k WHERE (k.workspace_id,k.environment_id,k.run_id)=(r.workspace_id,r.environment_id,r.id)) AS private_source,
   EXISTS(SELECT 1 FROM evlab.suites s JOIN evlab.models m ON m.workspace_id=s.workspace_id AND m.environment_id=s.environment_id
    AND m.revision_id=r.snapshot#>>'{model,revisionId}' JOIN evlab.targets t ON t.workspace_id=s.workspace_id AND t.environment_id=s.environment_id AND t.revision_id=r.snapshot#>>'{target,revisionId}'
    WHERE s.workspace_id=r.workspace_id AND s.environment_id=r.environment_id AND s.revision_id=r.suite_revision_id AND s.definition=r.snapshot#>'{suite,definition}'
    AND s.definition->>'format'='local-ocpp201-suite@1' AND s.definition->>'baselineId'='ocpp201-ed4-errata-2026-11-app15'
    AND m.protocol='OCPP 2.0.1' AND m.schema_revision='local-ocpp201-model@1' AND t.kind='internal' AND t.definition->>'protocol'='ocpp2.0.1' AND t.definition->>'baselineId'='ocpp201-ed4-errata-2026-11-app15') AS bound_source
   FROM evlab.runs r WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,this.args.slice(0,3))).rows[0];
  if(!row)fail('JOURNAL_RUN_MISSING',404);if(row.expired===true)fail('EVIDENCE_EXPIRED',410);if(row.current!==true)fail('RUN_TIMEOUT');
  const snapshot=row.snapshot,fixture=snapshot?.fixture,validator=snapshot?.validator;
  if(row.bound_source!==true||!object(snapshot)||snapshot.protocol!==OCPP201_INTERNAL_PROTOCOL||snapshot.baseline!==OCPP201_INTERNAL_BASELINE||snapshot.profile!==OCPP201_INTERNAL_PROFILE||!object(fixture)||!Array.isArray(fixture.identities)||fixture.identities.length>64||!['Wh','kWh'].includes(fixture.meterUnit)||!wh(fixture.initialEnergyWh)||canonicalJournal201(fixture)!==canonicalJournal201(snapshot.suite?.definition?.fixture)||!object(validator)||!hash(validator.buildId)||!hash(validator.manifestSha256)||!object(validator.schemas)||Object.keys(validator.schemas).length!==10)fail('JOURNAL_SOURCE_CONTEXT');
  const aliases=new Set<string>(),identityIndex=new Map<string,number>();for(const entry of fixture.identities){if(!object(entry)||!alias(entry.alias)||aliases.has(entry.alias))fail('JOURNAL_SOURCE_CONTEXT');aliases.add(entry.alias);identityIndex.set(entry.alias,aliases.size);}
  for(const action of OCPP201_INTERNAL_ACTIONS)for(const direction of ['Request','Response']){
   const name=action+direction+'.json',schema=validator.schemas[name];
   if(!closed(schema,['schemaId','schemaPath','schemaSha256'])||typeof schema.schemaId!=='string'||schema.schemaId.length<1||schema.schemaId.length>200||schema.schemaPath!=='schemas/'+name||!hash(schema.schemaSha256))fail('JOURNAL_SOURCE_CONTEXT');
  }
  if(row.private_source!==true)fail('JOURNAL_PRIVATE_SOURCE_MISSING');return {aliases,identityIndex,unit:fixture.meterUnit,initialEnergyWh:fixture.initialEnergyWh,validator};
 }
 private async write(action:(client:Client,source:Source)=>Promise<void>):Promise<void>{
  try{await withDatabase(client=>fencedTransaction(client,this.args,async()=>{
   await this.guard(client);const source=await this.source(client);await action(client,source);await this.guard(client);await this.source(client);
  }));}catch(error){if(error instanceof ControlError)throw error;fail('JOURNAL_STORAGE_UNCONFIRMED',503);}
 }
 private async cores(client:Client):Promise<Ocpp201EventCore[]>{
  const rows=(await client.query(`SELECT m.core_id,m.transaction_alias,m.seq_no,m.event_type,m.fingerprint,p.payload
   FROM evlab.ocpp201_event_metadata m LEFT JOIN evlab.ocpp201_event_payloads p USING(workspace_id,environment_id,run_id,core_id)
   WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 ORDER BY m.core_id`,this.args.slice(0,3))).rows;
  if(rows.length>256)fail('JOURNAL_CORE_LIMIT');return rows.map(fromStoredCore);
 }
 private async attempts(client:Client,core?:string):Promise<Ocpp201EventAttempt[]>{
  const rows=(await client.query(`SELECT m.core_id,m.record_id,m.attempt_alias,m.ordinal,m.outcome,m.fingerprint,p.payload,p.source_frame_sequence::text
   FROM evlab.ocpp201_attempt_metadata m LEFT JOIN evlab.ocpp201_attempt_payloads p USING(workspace_id,environment_id,run_id,record_id)
   WHERE m.workspace_id=$1 AND m.environment_id=$2 AND m.run_id=$3 AND($4::text IS NULL OR m.core_id=$4) ORDER BY m.ordinal,m.record_id`,[...this.args.slice(0,3),core??null])).rows;
  if(rows.length>2304)fail('JOURNAL_ATTEMPT_LIMIT');return rows.map(fromStoredAttempt);
 }
 async appendCore(input:Ocpp201EventCore):Promise<void>{
  const core=safeCore201(input),fingerprint=fingerprintJournal201(core);
  await this.write(async(client,source)=>{
   if(core.identityAlias!==null&&!source.aliases.has(core.identityAlias))fail('JOURNAL_IDENTITY_UNBOUND');
   const cores=await this.cores(client),existing=cores.find(c=>c.id===core.id);
   if(existing){if(fingerprintJournal201(existing)!==fingerprint)fail('JOURNAL_CORE_CONFLICT');return;}
   if(cores.length>=256)fail('JOURNAL_CORE_LIMIT');
   const tx=cores.filter(c=>c.transactionAlias===core.transactionAlias).sort((a,b)=>a.seqNo-b.seqNo),started=tx.find(c=>c.eventType==='Started');
   if(core.eventType==='Started'){
    if(tx.length)fail('JOURNAL_SECOND_STARTED');
    const prior=cores.filter(c=>c.eventType==='Started');
    if(prior.some(c=>!cores.some(end=>end.transactionAlias===c.transactionAlias&&end.eventType==='Ended')))fail('JOURNAL_ACTIVE_TRANSACTION');
    if(prior.length){const attempts=await this.attempts(client);if(cores.some(c=>!attempts.some(a=>a.coreId===c.id&&a.outcome==='Acknowledged')))fail('JOURNAL_PRIOR_DELIVERY_UNCONFIRMED');}
    const highest=cores.reduce((maximum,c)=>Math.max(maximum,...c.samples.map(s=>s.energyWh)),source.initialEnergyWh);if(core.samples[0].energyWh!==highest)fail('JOURNAL_REGISTER_SOURCE_CONFLICT');
   }else{
    if(!started||tx.length===0||tx.some(c=>c.eventType==='Ended')||core.seqNo!==tx.length)fail('JOURNAL_SEQUENCE_CONFLICT');
    if(Date.parse(core.timestamp)<Date.parse(tx[tx.length-1].timestamp))fail('JOURNAL_TIME_REGRESSION');
    if(core.eventType==='Ended'&&(core.identityAlias!==started.identityAlias||canonicalJournal201(core.samples[0])!==canonicalJournal201(started.samples[0])))fail('JOURNAL_END_SOURCE_CONFLICT');
    const highest=tx.reduce((maximum,c)=>Math.max(maximum,...c.samples.map(s=>s.energyWh)),0);
    if(core.samples.some(s=>s.context!=='Transaction.Begin'&&s.energyWh<highest))fail('JOURNAL_REGISTER_DECREASE');
    const previous=tx[tx.length-1];
    if(core.eventType==='Updated'||core.stoppedReason==='DeAuthorized'){
     const acknowledgments=await this.attempts(client,started.id),permission=acknowledgments.find(a=>a.outcome==='Acknowledged')?.responsePermission;
     if(core.eventType==='Updated'&&permission!=='Accepted'||core.stoppedReason==='DeAuthorized'&&permission!=='Rejected')fail('JOURNAL_TRANSACTION_PERMISSION_UNPROVEN');
    }
    if(core.eventType==='Updated'&&core.triggerReason==='MeterValuePeriodic'&&(core.chargingState!==previous.chargingState||core.samples[0].energyWh>highest&&core.chargingState!=='Charging'))fail('JOURNAL_CHARGING_STATE_CONFLICT');
    if(core.eventType==='Updated'&&core.triggerReason==='ChargingStateChanged'&&core.chargingState===previous.chargingState)fail('JOURNAL_CHARGING_STATE_CONFLICT');
   }
   await client.query(`INSERT INTO evlab.ocpp201_event_metadata(workspace_id,environment_id,run_id,core_id,transaction_alias,seq_no,event_type,fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[...this.args.slice(0,3),core.id,core.transactionAlias,core.seqNo,core.eventType,fingerprint]);
   await client.query(`INSERT INTO evlab.ocpp201_event_payloads(workspace_id,environment_id,run_id,core_id,payload) VALUES($1,$2,$3,$4,$5::jsonb)`,[...this.args.slice(0,3),core.id,JSON.stringify(core)]);
  });
 }
 async appendAttempt(input:Ocpp201EventAttempt):Promise<void>{
  const attempt=safeAttempt201(input),fingerprint=fingerprintJournal201(attempt),id=recordId(attempt);
  await this.write(async(client,source)=>{
   const cores=await this.cores(client),core=cores.find(c=>c.id===attempt.coreId);if(!core)fail('JOURNAL_CORE_MISSING');
   if(Date.parse(attempt.logicalTimestamp)<Date.parse(core.timestamp))fail('JOURNAL_ATTEMPT_TIME_REGRESSION');
   const all=await this.attempts(client),same=all.find(a=>recordId(a)===id);
   if(same){if(fingerprintJournal201(same)!==fingerprint)fail('JOURNAL_ATTEMPT_CONFLICT');if(attempt.sourceFrameSequence)await this.frame(client,source,core,attempt,all);return;}
   const history=all.filter(a=>a.coreId===attempt.coreId),ordinal=history.filter(a=>a.ordinal===attempt.ordinal);
   if(history.some(a=>Date.parse(a.logicalTimestamp)>Date.parse(attempt.logicalTimestamp)))fail('JOURNAL_ATTEMPT_TIME_REGRESSION');
   if(all.some(a=>a.attemptAlias===attempt.attemptAlias&&(a.coreId!==attempt.coreId||a.ordinal!==attempt.ordinal)))fail('JOURNAL_ATTEMPT_ALIAS_CONFLICT');
   if(history.some(a=>a.outcome==='Acknowledged'))fail('JOURNAL_ALREADY_ACKNOWLEDGED');
   if(attempt.outcome==='Prepared'){
    const highest=history.reduce((n,a)=>Math.max(n,a.ordinal),0);if(ordinal.length||attempt.ordinal!==highest+1)fail('JOURNAL_ATTEMPT_SEQUENCE');
    if(highest>0&&!history.some(a=>a.ordinal===highest&&['RpcRejected','TimedOut','Unconfirmed'].includes(a.outcome)))fail('JOURNAL_PRIOR_ATTEMPT_PENDING');
    if(history.some(a=>a.offline)&&!attempt.offline)fail('JOURNAL_OFFLINE_REGRESSION');
    if(history.some(a=>a.epoch>attempt.epoch))fail('JOURNAL_EPOCH_REGRESSION');
   }else{
    const prepared=ordinal.find(a=>a.outcome==='Prepared');if(!prepared||prepared.attemptAlias!==attempt.attemptAlias||prepared.epoch!==attempt.epoch||prepared.offline!==attempt.offline||ordinal.some(a=>['Acknowledged','RpcRejected','TimedOut','Unconfirmed'].includes(a.outcome)))fail('JOURNAL_ATTEMPT_TRANSITION');
    if(attempt.outcome==='Written'&&ordinal.some(a=>a.outcome==='Written')||['Acknowledged','RpcRejected','TimedOut'].includes(attempt.outcome)&&!ordinal.some(a=>a.outcome==='Written'))fail('JOURNAL_WRITE_PROOF_REQUIRED');
   }
   if(attempt.sourceFrameSequence!==null&&attempt.sourceFrameSequence!==undefined)await this.frame(client,source,core,attempt,all);
   await client.query(`INSERT INTO evlab.ocpp201_attempt_metadata(workspace_id,environment_id,run_id,core_id,record_id,attempt_alias,ordinal,outcome,fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[...this.args.slice(0,3),attempt.coreId,id,attempt.attemptAlias,attempt.ordinal,attempt.outcome,fingerprint]);
   await client.query(`INSERT INTO evlab.ocpp201_attempt_payloads(workspace_id,environment_id,run_id,record_id,payload,source_frame_sequence) VALUES($1,$2,$3,$4,$5::jsonb,$6::bigint)`,[...this.args.slice(0,3),id,JSON.stringify(attempt),attempt.sourceFrameSequence??null]);
  });
 }
 private async frame(client:Client,source:Source,core:Ocpp201EventCore,attempt:Ocpp201EventAttempt,history:Ocpp201EventAttempt[]):Promise<void>{
  const row=(await client.query(`SELECT direction,action,wire,schema_valid,schema_fault_code,validation_reference,epoch,capture_role,capture_stage,redaction_revision,
   to_char(captured_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS captured FROM evlab.frames
   WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND sequence=$4::bigint`,[...this.args.slice(0,3),attempt.sourceFrameSequence])).rows[0];
  const written=attempt.outcome==='Written',ack=attempt.outcome==='Acknowledged',rpc=attempt.outcome==='RpcRejected',type=written?2:ack?3:4;
  if(!row||!written&&!ack&&!rpc||row.action!=='TransactionEvent'||row.epoch!=='ocpp201:'+String(attempt.epoch)||row.capture_role!=='Station'||row.capture_stage!==(written?'Written':'Received')||row.direction!==(written?'out':'in')||row.redaction_revision!=='local-ocpp201-redaction@1'||!Array.isArray(row.wire)||row.wire[0]!==type||row.schema_valid!==true||row.schema_fault_code!==null||typeof row.wire[1]!=='string'||!/^rpc-[1-9][0-9]{0,5}$/.test(row.wire[1]))fail('JOURNAL_FRAME_SOURCE_INVALID');
  const reference=row.validation_reference,schema=source.validator.schemas['TransactionEvent'+(written?'Request':'Response')+'.json'];
  if(!closed(reference,['revision','baseline','kind','schemaId','schemaPath','schemaSha256','buildId','manifestSha256'])||reference.revision!=='local-ocpp201-validation@1'||reference.baseline!==OCPP201_INTERNAL_BASELINE||reference.buildId!==source.validator.buildId||reference.manifestSha256!==source.validator.manifestSha256)fail('JOURNAL_FRAME_PROVENANCE_INVALID');
  if(rpc){if(reference.kind!=='rpc-error-envelope'||reference.schemaId!==null||reference.schemaPath!==null||reference.schemaSha256!==null||!['NotImplemented','NotSupported','InternalError','ProtocolError','SecurityError','FormatViolation','PropertyConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation','RpcFrameworkError','GenericError'].includes(row.wire[2])||typeof row.wire[3]!=='string'||row.wire[3].length>512||!object(row.wire[4]))fail('JOURNAL_FRAME_PROVENANCE_INVALID');}
  else if(reference.kind!=='payload-schema'||reference.schemaId!==schema.schemaId||reference.schemaPath!==schema.schemaPath||reference.schemaSha256!==schema.schemaSha256)fail('JOURNAL_FRAME_PROVENANCE_INVALID');
  if(written){
   if(attempt.wallTimestamp!==row.captured)fail('JOURNAL_WRITE_TIME_MISMATCH');
   const transactionInfo:ObjectValue={transactionId:core.transactionAlias,chargingState:core.chargingState};if(core.stoppedReason!==null)transactionInfo.stoppedReason=core.stoppedReason;
   const expected:ObjectValue={eventType:core.eventType,timestamp:core.timestamp,triggerReason:core.triggerReason,seqNo:core.seqNo,transactionInfo};
   if(attempt.offline)expected.offline=true;if(core.eventType==='Started')expected.evse={id:1,connectorId:1};
   if(core.identityAlias!==null)expected.idToken={idToken:'identity-'+String(source.identityIndex.get(core.identityAlias)),type:'Local'};
   if(core.samples.length)expected.meterValue=core.samples.map(sample=>({timestamp:sample.timestamp,sampledValue:[{value:encodeRegister201(sample.energyWh,source.unit),context:sample.context,measurand:'Energy.Active.Import.Register',unitOfMeasure:{unit:source.unit,multiplier:0}}]}));
   const actual={...row.wire[3]};if(actual.offline===false)delete actual.offline;
   if(row.wire.length!==4||row.wire[2]!=='TransactionEvent'||!object(row.wire[3])||canonicalJournal201(actual)!==canonicalJournal201(expected))fail('JOURNAL_FRAME_CORE_MISMATCH');
  }else{
   const writtenAttempt=history.find(a=>a.coreId===core.id&&a.ordinal===attempt.ordinal&&a.outcome==='Written');
   if(!writtenAttempt?.sourceFrameSequence)fail('JOURNAL_CORRELATION_UNPROVEN');
   await this.frame(client,source,core,writtenAttempt,history);
   const request=(await client.query(`SELECT wire->>1 AS correlation FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND sequence=$4::bigint`,[...this.args.slice(0,3),writtenAttempt.sourceFrameSequence])).rows[0];
   if(request?.correlation!==row.wire[1]||row.wire.length!==(ack?3:5))fail('JOURNAL_FRAME_CORRELATION_MISMATCH');
   if(ack&&attempt.responsePermission!=='Unknown'){
    const status=row.wire[2]?.idTokenInfo?.status;
    if(core.identityAlias===null||attempt.responsePermission==='Accepted'&&status!=='Accepted'||attempt.responsePermission==='Rejected'&&!['Blocked','Invalid','Expired','Unknown','NotAtThisLocation'].includes(status))fail('JOURNAL_RESPONSE_PERMISSION_MISMATCH');
   }
  }
 }
}
