/** Inactive private cleanup composition. No route, actor reconstruction, or default database. */
import type {Client} from 'pg';
import {PgDeviceRepository,type DatabaseFactory} from '../source/postgres';
import {SourceFault,PROFILE,BASELINE,RECEIPT,LIMITS,type Transaction,type SafeFrame} from '../source/types';
import {canonical,hash,iso,admissionSealRows,validation,closed,epoch,source as retainedRef,requireSourceRef} from '../source/policy';
import {contextCopy,sameContext,freeze} from '../types';
import {wireCommand} from '../reference';
import {OriginalAuthority,AuthorityFault,compiledCatalog} from '../authority/authority';
import {EstablishedAuthority} from '../authority/established_ports';
import {PgAuthorityTransaction,type CurrentEpochGuard} from '../authority/postgres';
import {captureExecutionBudget,assertExecutionBudget} from '../authority/session_source';
import {requireCompiledWrite} from '../authority/capture';
import {TransactionLifetime} from '../authority/lifetime';
import {retainedSourceScope} from '../authority/source_scope';
import type {CatalogPort,Ticket,Stage} from '../authority/ports';
import type {OwnedRuntimeBinding} from '../owned-runtime';
import type {RuntimeTicket} from '../runtime-ports';
import type {CleanupTransactions,CleanupTransaction,CleanupSubject,BeginDrain} from './cleanup-ports';
import {drainSeal,type DrainSeal} from './drain-policy';

import {originalDrainFrontier} from './drain-frontier';
type Header={now:string;fence:string;state:string;phase:string;cancel:boolean;lease:string;started:string;cleanup_started:string|null;cleanup_deadline:string|null;expired:string|null;station_id:string;protocol:string;profile:string;baseline:string;admitted_fp:string;metadata_fp:string;execution_fence:string;execution_fp:string;execution_started:string;runtime_fence:string;runtime_revision:number;reservation_fence:string;reservation_station:string;reservation_state:string;quality:string;reserved:string|null;released:unknown};
type Cap={id:string;fingerprint:string;body:DrainSeal};
type Hook=Readonly<{assertCurrent:()=>Promise<void>;checkFresh:()=>void}>;
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
const scope=(t:RuntimeTicket)=>[t.context.workspaceId,t.context.environmentId,t.context.runId];
const authorityTicket=(t:RuntimeTicket):Ticket=>({context:contextCopy(t.context),executionFence:t.executionFence,sourceFingerprint:t.sourceFingerprint});
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
function subjectCopy(input:CleanupSubject):CleanupSubject{
 const v=JSON.parse(canonical(input));closed(v,['stage','request','reference','original']);
 if(!['Begin','Observe','Finish'].includes(v.stage)||v.original!==null)fail('CLEANUP_SUBJECT_INVALID');
 if(v.stage==='Begin'){
  if(v.reference!==null||!v.request)fail('CLEANUP_SUBJECT_INVALID');
  closed(v.request,['reason','wireEpoch','expectedRuntimeRevision','effect'],['originalStep']);epoch(v.request.wireEpoch);
  if(!['Terminal','Reboot','Disconnect'].includes(v.request.reason)||!Number.isSafeInteger(v.request.expectedRuntimeRevision)||v.request.expectedRuntimeRevision<1)fail('CLEANUP_SUBJECT_INVALID');
  if(v.request.reason==='Terminal'&&(v.request.effect!==null||v.request.originalStep)||v.request.reason==='Disconnect'&&(!v.request.originalStep||v.request.effect!==null)||v.request.reason==='Reboot'&&(!v.request.effect||v.request.effect.kind!=='Reset'||v.request.originalStep))fail('CLEANUP_SUBJECT_INVALID');
 }else{
  if(v.request!==null||!v.reference)fail('CLEANUP_SUBJECT_INVALID');closed(v.reference,['id','fingerprint']);
  if(!uuid(v.reference.id)||typeof v.reference.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(v.reference.fingerprint))fail('CLEANUP_SUBJECT_INVALID');
 }
 return freeze(v) as CleanupSubject;
}

export class PgCleanupTransactions implements CleanupTransactions{
 readonly classification='RetainedPort' as const;
 private readonly repository:PgDeviceRepository;
 constructor(database:DatabaseFactory,private readonly owned:OwnedRuntimeBinding,private readonly catalog:CatalogPort=compiledCatalog){
  if(typeof database!=='function'||owned?.classification!=='OwnedRuntime'||typeof owned.assertOriginal!=='function'||typeof owned.snapshot!=='function')fail('MANDATORY_OWNED_CLEANUP_PORT');
  this.repository=new PgDeviceRepository(database);
 }
 async scoped<T>(ticket:RuntimeTicket,input:CleanupSubject,body:(tx:CleanupTransaction)=>Promise<T>):Promise<T>{
  if(ticket.classification!=='RetainedPort'||typeof body!=='function')fail('RETAINED_CLEANUP_TICKET_REQUIRED');
  noReturn(this.owned.assertOriginal(ticket));const subject=subjectCopy(input),normal=subject.request!==null&&subject.request.reason!=='Terminal';
  // A prospective catalog is a controlled-test input only. The compiled catalog currently denies these operations.
  if(normal)requireCompiledWrite(subject.request!.reason==='Reboot'?'deviceControls201.reset':'deviceRuns201.step',this.catalog);
  const life=new TransactionLifetime(),t=authorityTicket(ticket),hooks:Hook[]=[],tails:(()=>void)[]=[];
  let original:Transaction|null=null,locked:ReturnType<typeof retainedSourceScope>|null=null,source:Transaction|null=null,client:Client|null=null;
  let header:Header|null=null,cap:Cap|null=null,proposal:DrainSeal|null=null,birthId:string|null=null,bodyEnded=false,checking=false;
  let strong=false,needsStrong=false,bornHere=false,metadataWritten=false,payloadWritten=false,frameWrites=0,finishWritten=false;
  let rejected:AuthorityFault|null=null;
  const reject=(error:unknown):never=>{if(error instanceof AuthorityFault){rejected=error;throw new SourceFault('CLEANUP_AUTHORITY_REJECTED');}throw error;};
  const raw=()=>{if(!original||original.authority.kind!=='PostgreSQL')fail('SAME_TRANSACTION_REQUIRED');return original.authority.client;};
  const owned=()=>{
   noReturn(this.owned.assertOriginal(ticket));const s=this.owned.snapshot(ticket);
   if(!s||!sameContext(s.context,ticket.context)||s.executionFence!==ticket.executionFence||s.sourceFingerprint!==ticket.sourceFingerprint)fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');return s;
  };
  const disposalBirth=()=>{
   const s=owned(),request=subject.request,d=s.disposal;
   if(!request||!d||!s.transport||d.closeStarted||d.reason!==request.reason||d.wireEpoch!==request.wireEpoch||s.transport.wireEpoch!==d.wireEpoch||d.runtimeRevision!==request.expectedRuntimeRevision||!same(d.effect,request.effect)||!same(d.originalStep,request.originalStep??null))fail('OWNED_DISPOSAL_BIRTH_UNAVAILABLE');return d;
  };
  const readHeader=async()=>{
   const row=(await raw().query(`SELECT r.fence,r.state,r.execution_phase AS phase,r.cancel_requested AS cancel,r.station_id,
    to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS now,
    to_char(r.lease_until AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS lease,to_char(r.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS started,
    to_char(r.cleanup_started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS cleanup_started,to_char(r.cleanup_deadline AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS cleanup_deadline,
    to_char(r.evidence_expired_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS expired,
    r.snapshot->>'protocol' AS protocol,r.snapshot->>'profile' AS profile,r.snapshot->>'baseline' AS baseline,r.snapshot#>>'{device,sourceFingerprint}' AS admitted_fp,
    d.source_fingerprint AS metadata_fp,ex.execution_fence,ex.source_fingerprint AS execution_fp,to_char(ex.started_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS execution_started,s.execution_fence AS runtime_fence,s.revision AS runtime_revision,
    q.fence AS reservation_fence,q.station_id AS reservation_station,q.state AS reservation_state,q.quality,
    to_char(q.online_reserved_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS reserved,q.online_released_at AS released
    FROM evlab.runs r JOIN evlab.device201_run_metadata d ON(d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id)
    JOIN evlab.device201_execution_metadata ex ON(ex.workspace_id,ex.environment_id,ex.run_id)=(r.workspace_id,r.environment_id,r.id)
    JOIN evlab.device201_runtime_state s ON(s.workspace_id,s.environment_id,s.run_id)=(r.workspace_id,r.environment_id,r.id)
    JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id)=(r.workspace_id,r.environment_id,r.id)
    WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) AND r.station_id=$4 FOR SHARE OF r,d,ex,s,q`,[...scope(ticket),ticket.context.stationId])).rows[0] as Header|undefined;
   if(!row||row.fence!==ticket.executionFence||row.state!=='Running'||!['Executing','Cleanup'].includes(row.phase)||row.station_id!==ticket.context.stationId||row.protocol!=='OCPP 2.0.1'||row.profile!==PROFILE||row.baseline!==BASELINE||[row.admitted_fp,row.metadata_fp,row.execution_fp].some(x=>x!==ticket.sourceFingerprint)||[row.execution_fence,row.runtime_fence,row.reservation_fence].some(x=>x!==ticket.executionFence)||row.reservation_station!==ticket.context.stationId||row.execution_started!==row.started||![row.now,row.lease,row.started].every(iso)||Date.parse(row.started)>Date.parse(row.now)||Date.parse(row.lease)<=Date.parse(row.now)||!Number.isSafeInteger(row.runtime_revision)||row.runtime_revision<1)fail('ORIGINAL_CLEANUP_RUN_UNAVAILABLE');
   if(row.phase==='Cleanup'&&(!iso(row.cleanup_started)||!iso(row.cleanup_deadline)||Date.parse(row.cleanup_deadline)-Date.parse(row.cleanup_started)!==30000||Date.parse(row.cleanup_started)>Date.parse(row.now)||Date.parse(row.cleanup_deadline)<=Date.parse(row.now)))fail('ORIGINAL_CLEANUP_DEADLINE_UNAVAILABLE');
   header=row;return row;
  };
  const readCap=async()=>{
   const rows=(await raw().query(`SELECT m.*,to_char(m.deadline AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS deadline,to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded_at FROM evlab.device201_drain_metadata m WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND($4::uuid IS NULL OR m.id=$4::uuid) AND($5::integer IS NULL OR m.wire_epoch=$5) FOR SHARE OF m`,[...scope(ticket),subject.reference?.id??null,subject.request?.wireEpoch??null])).rows;
   if(rows.length>1)fail('ORIGINAL_DRAIN_CONFLICT');if(!rows.length){if(subject.reference||bornHere)fail('ORIGINAL_DRAIN_MISSING');cap=null;return;}
   const m=rows[0],p=(await raw().query(`SELECT payload FROM evlab.device201_drain_payloads WHERE(workspace_id,environment_id,run_id,id)=($1,$2,$3,$4) FOR SHARE`,[...scope(ticket),m.id])).rows;
   if(p.length!==1||p[0].payload===null||p[0].payload===undefined)fail('ORIGINAL_DRAIN_PAYLOAD_MISSING');const seal=drainSeal(p[0].payload);
   if(!uuid(m.id)||!sameContext(seal.context,ticket.context)||seal.executionFence!==ticket.executionFence||seal.sourceFingerprint!==ticket.sourceFingerprint||m.execution_fence!==ticket.executionFence||m.source_fingerprint!==ticket.sourceFingerprint||m.fingerprint!==hash(seal)||m.wire_epoch!==seal.wireEpoch||m.runtime_revision!==seal.runtimeRevision||m.reason!==seal.origin.kind||m.frontier!==seal.frontier||m.frontier_fingerprint!==seal.frontierFingerprint||m.deadline!==seal.deadline||m.recorded_at!==seal.createdAt||subject.reference&&(m.id!==subject.reference.id||m.fingerprint!==subject.reference.fingerprint))fail('ORIGINAL_DRAIN_CORRUPT');
   if(bornHere&&(m.id!==birthId||!proposal||!same(seal,proposal)))fail('ORIGINAL_DRAIN_CHANGED');
   cap={id:m.id,fingerprint:m.fingerprint,body:seal};
  };
  const checkCapHeader=()=>{
   if(!header)return fail('ORIGINAL_CLEANUP_RUN_UNAVAILABLE');const seal=cap?.body??proposal;if(!seal)return;
   if(seal.startedAt!==header.started||!iso(header.reserved)||seal.onlineReservation.id!=='online'||seal.onlineReservation.fingerprint!==hash({fence:ticket.executionFence,reservedAt:header.reserved,quality:'Observed'}))fail('ORIGINAL_DRAIN_RESERVATION_MISMATCH');
   if(Date.parse(seal.createdAt)>Date.parse(header.now)||Date.parse(seal.deadline)<=Date.parse(header.now))fail('DRAIN_EXPIRED');
   if(seal.origin.kind==='Terminal'&&(header.phase!=='Cleanup'||seal.origin.cleanupStartedAt!==header.cleanup_started||seal.deadline!==header.cleanup_deadline))fail('ORIGINAL_CLEANUP_DEADLINE_UNAVAILABLE');
  };
  const fullSource=async()=>{
   const present=(await raw().query(`SELECT 1 FROM evlab.device201_run_payloads p JOIN evlab.device201_run_secrets k USING(workspace_id,environment_id,run_id) JOIN evlab.device201_run_metadata d USING(workspace_id,environment_id,run_id) JOIN evlab.models m ON(m.workspace_id,m.environment_id,m.revision_id)=(d.workspace_id,d.environment_id,d.model_revision_id) JOIN evlab.targets z ON(z.workspace_id,z.environment_id,z.revision_id)=(d.workspace_id,d.environment_id,d.target_revision_id) JOIN evlab.suites u ON(u.workspace_id,u.environment_id,u.revision_id)=(d.workspace_id,d.environment_id,d.source_suite_revision_id) JOIN evlab.device201_extension_payloads x ON(x.workspace_id,x.environment_id,x.revision_id)=(d.workspace_id,d.environment_id,d.extension_revision_id) JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(d.workspace_id,d.environment_id,d.run_id) JOIN evlab.stations st ON(st.workspace_id,st.environment_id,st.id)=(r.workspace_id,r.environment_id,r.station_id) WHERE(p.workspace_id,p.environment_id,p.run_id)=($1,$2,$3) FOR SHARE OF p,k,d,m,z,u,x,st`,scope(ticket))).rows;
   if(present.length!==1)fail('ORIGINAL_CLEANUP_SOURCE_UNAVAILABLE');const rows=await original!.loadAdmission(),seal=admissionSealRows(rows,ticket.context);
   if(hash(seal)!==ticket.sourceFingerprint||rows.execution?.fence!==ticket.executionFence||rows.execution.sourceFingerprint!==ticket.sourceFingerprint||header!.expired!==null||header!.reservation_state!=='Executing'||header!.quality!=='Observed'||!iso(header!.reserved)||header!.released!==null)fail('ORIGINAL_CLEANUP_SOURCE_UNAVAILABLE');strong=true;return rows;
  };
  const inspect=async(requireOriginal:boolean,originalSeal:DrainSeal|null)=>{
   if(typeof requireOriginal!=='boolean')life.violate('CLEANUP_SOURCE_MODE_INVALID');strong=false;await readHeader();await readCap();
   if(originalSeal!==null){const parsed=drainSeal(originalSeal);if(!sameContext(parsed.context,ticket.context)||parsed.executionFence!==ticket.executionFence||parsed.sourceFingerprint!==ticket.sourceFingerprint)fail('ORIGINAL_DRAIN_MISMATCH');
    if(cap){if(!same(parsed,cap.body))fail('ORIGINAL_DRAIN_MISMATCH');}
    else{if(subject.stage!=='Begin'||!requireOriginal)fail('ORIGINAL_DRAIN_MISSING');if(proposal&&!same(proposal,parsed))fail('ORIGINAL_DRAIN_CHANGED');proposal=parsed;}}
   if(subject.stage==='Begin'&&!cap||bornHere){disposalBirth();if(header!.runtime_revision!==subject.request!.expectedRuntimeRevision)fail('DRAIN_RUNTIME_REVISION_MISMATCH');if(subject.request!.reason==='Terminal'&&header!.phase!=='Cleanup')fail('ORIGINAL_CLEANUP_DEADLINE_UNAVAILABLE');}
   checkCapHeader();if(requireOriginal){await fullSource();const commitment=cap?.body??proposal;if(commitment)await originalDrainFrontier(locked!.client,ticket,commitment.wireEpoch,commitment,()=>{fresh();});}
  };
  const currentOrigin=async(request:BeginDrain)=>{
   if(!same(request,subject.request)||!normal||!source||!client)life.violate('ORIGINAL_CLEANUP_ORIGIN_REQUIRED');await fullSource();
   if(header!.phase!=='Executing'||header!.cancel)fail('CURRENT_RUN_SOURCE_UNAVAILABLE');
   const expectedEpoch=request.wireEpoch;
   const checkEpoch=()=>{if(owned().transport?.wireEpoch!==expectedEpoch)fail('OWNED_DISPOSAL_EPOCH_CHANGED');if(!cap||bornHere)disposalBirth();};checkEpoch();
   const epochTail=(originalTicket:Ticket,wire:number|null,_stage:Stage)=>{if(!sameContext(originalTicket.context,t.context)||originalTicket.executionFence!==t.executionFence||originalTicket.sourceFingerprint!==t.sourceFingerprint||wire!==expectedEpoch)fail('OWNED_DISPOSAL_EPOCH_CHANGED');checkEpoch();};
   const epochs:CurrentEpochGuard&{checkFresh:(ticket:Ticket,wire:number|null,stage:Stage)=>void}={classification:'OwnedRuntime',assertCurrent:async(_client,originalTicket,wire,stage)=>{epochTail(originalTicket,wire,stage);},checkFresh:epochTail};
   // EstablishedAuthority has fixed environment/member/user-policy SQL, not only run-key SQL.
   // This PRIVATE facade shares the exact actual client/lifetime; it is never returned to body().
   const c=locked!.client,authoritySource:Transaction=Object.freeze({...source!,authority:Object.freeze({kind:'PostgreSQL',client:c})}),reader=new PgAuthorityTransaction(c,t,authoritySource,epochs),g=new OriginalAuthority(new EstablishedAuthority(c),this.catalog);
   if(request.reason==='Reboot'){
    const effect=request.effect;if(!effect||effect.kind!=='Reset')fail('ORIGINAL_RESET_REQUIRED');const rows=(await c.query(`SELECT m.*,p.payload FROM evlab.device201_effect_metadata m JOIN evlab.device201_effect_payloads p USING(workspace_id,environment_id,run_id,id) WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND m.id=$4::uuid AND m.record_kind='Reservation' FOR SHARE OF m,p`,[...scope(ticket),effect.id])).rows;
    const row=rows[0],p=row?.payload;if(rows.length!==1||!p||row.fingerprint!==effect.fingerprint||hash(p)!==row.fingerprint||row.execution_fence!==ticket.executionFence||row.source_fingerprint!==ticket.sourceFingerprint||row.control_alias!==effect.origin.controlId||row.origin_epoch!==effect.origin.originEpoch||p.kind!=='Reset'||p.origin?.coreId!==row.control_alias||p.origin?.epoch!==row.origin_epoch||!sameContext(p.context,ticket.context)||p.executionFence!==ticket.executionFence||p.sourceFingerprint!==ticket.sourceFingerprint)fail('ORIGINAL_RESET_EFFECT_MISMATCH');
    closed(p,['format','context','executionFence','sourceFingerprint','origin','kind','received','replyWritten']);if(p.format!=='local-device201-effect@1')fail('ORIGINAL_RESET_EFFECT_MISMATCH');
    const entry=async(ref:any)=>{requireSourceRef(ref,'RetainedPort');const row=await source!.get(ref.kind,ref.id);if(!row||retainedRef(row,'RetainedPort').fingerprint!==ref.fingerprint)fail('ORIGINAL_RESET_SOURCE_UNAVAILABLE');return row;};
    const frame=async(ref:any)=>{if(ref?.kind!=='DeviceFrame')fail('ORIGINAL_RESET_FRAME_REQUIRED');const row=await entry(ref),f=row.payload as SafeFrame;
     closed(f,['format','context','profile','baseline','receiptSha256','role','direction','stage','epoch','action','wallTimestamp','logicalTimestamp','type','rpcAlias','projection','omissions','payload','validation']);
     validation(f.validation,admissionSealRows(await original!.loadAdmission(),ticket.context),'Reset',f.type);
     if(row.semantics!=='Observation'||row.epoch!==f.epoch||f.format!=='local-device201-safe-frame@1'||!sameContext(f.context,ticket.context)||f.profile!==PROFILE||f.baseline!==BASELINE||f.receiptSha256!==RECEIPT||f.action!=='Reset'||f.epoch!==effect.origin.originEpoch||f.projection!=='Supported'||f.validation.valid!==true||f.role!=='Station'||!iso(f.wallTimestamp))fail('ORIGINAL_RESET_FRAME_REQUIRED');return f;};
    const received=await frame(p.received),reply=await frame(p.replyWritten);
    if(received.direction!=='Inbound'||received.stage!=='Received'||received.type!==2||reply.direction!=='Outbound'||reply.stage!=='Written'||reply.type!==3||received.rpcAlias!==reply.rpcAlias||!['Accepted','Scheduled'].includes(String(reply.payload.status))||Date.parse(reply.wallTimestamp)<Date.parse(received.wallTimestamp)||!/^frame-[1-9][0-9]{0,3}$/.test(p.received.id)||!/^frame-[1-9][0-9]{0,3}$/.test(p.replyWritten.id)||Number(p.replyWritten.id.slice(6))<=Number(p.received.id.slice(6)))fail('ORIGINAL_RESET_REPLY_REQUIRED');
    const binding=await source!.get('PrivateBinding',received.rpcAlias),core=await source!.get('ControlCore',row.control_alias),plan=await source!.get('ReplyPlan',received.rpcAlias),command=await source!.command(row.control_alias);
    if(!binding||!core||!plan||!command)fail('ORIGINAL_RESET_SOURCE_UNAVAILABLE');retainedRef(binding,'RetainedPort');retainedRef(core,'RetainedPort');retainedRef(plan,'RetainedPort');const b=binding.payload as any,coreBody=core.payload as any;
    if(b.controlAlias!==row.control_alias||b.epoch!==row.origin_epoch||b.rpcAlias!==received.rpcAlias||b.action!=='Reset'||b.requestFingerprint!==hash(received.payload)||b.coreFingerprint!==core.fingerprint||coreBody.epoch!==row.origin_epoch||coreBody.command?.kind!=='Reset'||command.command.kind!=='Reset'||command.action!=='Reset'||command.epoch!==row.origin_epoch||command.sourceFingerprint!==ticket.sourceFingerprint||command.fingerprint!==hash(coreBody.command)||hash(wireCommand(coreBody.command).payload)!==hash(received.payload)||hash((plan.payload as any).payload)!==hash(reply.payload))fail('ORIGINAL_RESET_BINDING_MISMATCH');
    await g.assertCommand(reader,t,{coreId:row.control_alias,epoch:row.origin_epoch},'BeforeCommit',expectedEpoch);
   }else{
    if(!request.originalStep)fail('ORIGINAL_DISCONNECT_STEP_REQUIRED');const resource=await reader.resource(ticket.context,'ManualStep',request.originalStep);
    if((resource?.request as any)?.step?.kind!=='Disconnect')fail('ORIGINAL_DISCONNECT_STEP_REQUIRED');await g.assertStep(reader,t,request.originalStep,'BeforeCommit',expectedEpoch);
   }
   const budget=captureExecutionBudget(await original!.loadAdmission(),t,'Active');
   const tail=()=>{try{life.assert();noReturn(g.checkFreshTail());assertExecutionBudget(budget,t,Date.now());checkEpoch();}catch(error){reject(error);}};tail();if(tails.length>=64)life.violate('CLEANUP_AUTHORITY_CHECK_LIMIT');tails.push(tail);
  };
  const fresh=()=>{
   life.assert();if(!header)fail('ORIGINAL_CLEANUP_RUN_UNAVAILABLE');const now=Date.now();
   if(!Number.isFinite(now)||now<Date.parse(header.started)||now>=Date.parse(header.lease)||header.phase==='Cleanup'&&now>=Date.parse(header.cleanup_deadline!))fail('ORIGINAL_CLEANUP_DEADLINE_UNAVAILABLE');
   const seal=cap?.body??proposal;if(seal&&(now<Date.parse(seal.createdAt)||now>=Date.parse(seal.deadline)))fail('DRAIN_EXPIRED');owned();
   if(subject.stage==='Begin'&&!cap||bornHere)disposalBirth();for(const tail of tails)noReturn(tail());
  };
  const needSource=()=>{life.assert();if(!strong)life.violate('CLEANUP_ORIGINAL_SOURCE_REQUIRED');};
  const checkSqlScope=(values:unknown[]|undefined)=>{if(!values||!same(values.slice(0,3),scope(ticket)))life.violate('CLEANUP_SQL_SCOPE_INVALID');};
  const writeQuery=(sql:string,values:unknown[]|undefined)=>{
   life.assert(true);checkSqlScope(values);const v=values!;
   if(/^\s*INSERT\s+INTO\s+evlab\.device201_drain_metadata\(/i.test(sql)){
    if(subject.stage!=='Begin'||metadataWritten||cap||!strong||!proposal||v.length!==14||!uuid(v[3]))life.violate('CLEANUP_WRITE_SCOPE_INVALID');
    const p=proposal!;if(!same(v.slice(4),[ticket.executionFence,p.wireEpoch,p.origin.kind,p.runtimeRevision,ticket.sourceFingerprint,hash(p),p.frontier,p.frontierFingerprint,p.deadline,p.createdAt]))life.violate('CLEANUP_CAP_WRITE_MISMATCH');
    disposalBirth();birthId=v[3] as string;metadataWritten=true;bornHere=true;needsStrong=true;
   }else if(/^\s*INSERT\s+INTO\s+evlab\.device201_drain_payloads\(/i.test(sql)){
    if(subject.stage!=='Begin'||!metadataWritten||payloadWritten||!strong||!proposal||v.length!==5||v[3]!==birthId||v[4]!==canonical(proposal))life.violate('CLEANUP_CAP_WRITE_MISMATCH');payloadWritten=true;needsStrong=true;
   }else if(/^\s*INSERT\s+INTO\s+evlab\.device201_drain_finishes\(/i.test(sql)){
    if(subject.stage!=='Finish'||finishWritten||!cap||v.length!==8||v[3]!==cap.id||typeof v[5]!=='boolean'||typeof v[6]!=='boolean'||v[7]!==null&&(typeof v[7]!=='string'||!/^[A-Z_]{1,64}$/.test(v[7])))life.violate('CLEANUP_WRITE_SCOPE_INVALID');
    const finish={format:'local-device201-drain-finish@1',drain:{id:cap!.id,fingerprint:cap!.fingerprint},socketClosed:v[5],capturesDrained:v[6],reason:v[7]};if(v[4]!==hash(finish))life.violate('CLEANUP_FINISH_WRITE_MISMATCH');
    if(v[7]===null){if(!strong||v[5]!==true||v[6]!==true)life.violate('CLEANUP_ORIGINAL_SOURCE_REQUIRED');needsStrong=true;}finishWritten=true;
   }else life.violate('CLEANUP_WRITE_SCOPE_INVALID');
  };
  const initialize=(tx:Transaction)=>{
   if(original&&original!==tx)fail('SAME_TRANSACTION_REQUIRED');if(original)return;original=tx;locked=retainedSourceScope(tx,t,life);const base=locked.source;
   client=Object.freeze({query:(...args:unknown[])=>{
    life.assert();const [sql,values]=args;if(typeof sql!=='string'||args.length>2||values!==undefined&&!Array.isArray(values))life.violate('EXECUTION_SQL_SHAPE_INVALID');
    const text=sql as string,v=values===undefined?undefined:freeze(JSON.parse(canonical(values))) as unknown[];
    if(/^\s*SELECT\b/i.test(text)){
     if(/;|--|\/\*|\b(INSERT|UPDATE|DELETE|ALTER|DROP|CREATE|TRUNCATE|CALL|COPY|EXECUTE|MERGE)\b/i.test(text))life.violate('CLEANUP_FIXED_SQL_ONLY');
     // Clock is the only parameterless private query used by SqlCleanupPort.
     const clock=/^SELECT to_char\(date_trunc\('milliseconds',clock_timestamp\(\)\)/.test(text);
     if(!clock)checkSqlScope(v);
     if(!strong&&!clock&&!/\bFROM\s+evlab\.device201_drain_(metadata|payloads|finishes)\b/i.test(text))life.violate('CLEANUP_ORIGINAL_SOURCE_REQUIRED');
    }else writeQuery(text,v);
    return locked!.client.query(text,v);
   }}) as unknown as Client;
   source=Object.freeze<Transaction>({...base,authority:Object.freeze({kind:'PostgreSQL',client}),
    loadAdmission:()=>{needSource();return base.loadAdmission();},loadRunGuard:()=>{needSource();return base.loadRunGuard();},get:(...a)=>{needSource();return base.get(...a);},list:(...a)=>{needSource();return base.list(...a);},wireIdentity:(...a)=>{needSource();return base.wireIdentity(...a);},privateRpc:(...a)=>{needSource();return base.privateRpc(...a);},command:(...a)=>{needSource();return base.command(...a);},
    insert:async()=>{life.assert(true);life.violate('CLEANUP_WRITE_SCOPE_INVALID');},putWireIdentity:async()=>{life.assert(true);life.violate('CLEANUP_WRITE_SCOPE_INVALID');},putPrivateRpc:async()=>{life.assert(true);life.violate('CLEANUP_WRITE_SCOPE_INVALID');},
    appendFrame:frame=>{life.assert(true);needSource();frame=freeze(JSON.parse(canonical(frame))) as SafeFrame;return life.run(true,async()=>{
     if(subject.stage!=='Observe'||!cap||frameWrites>=1)life.violate('CLEANUP_WRITE_SCOPE_INVALID');closed(frame,['format','context','profile','baseline','receiptSha256','role','direction','stage','epoch','action','wallTimestamp','logicalTimestamp','type','rpcAlias','projection','omissions','payload','validation']);const originalFrontier=await originalDrainFrontier(locked!.client,ticket,cap!.body.wireEpoch,cap!.body,()=>{fresh();});const member=originalFrontier.wires.find(w=>w.rpcAlias===frame.rpcAlias);
     if(!member||frame.format!=='local-device201-safe-frame@1'||frame.receiptSha256!==RECEIPT||![frame.wallTimestamp,frame.logicalTimestamp].every(iso)||!['Supported','Unproven'].includes(frame.projection)||!['Inbound','Outbound'].includes(frame.direction)||frame.epoch!==cap!.body.wireEpoch||frame.action!==member.action||!sameContext(frame.context,ticket.context)||frame.profile!==PROFILE||frame.baseline!==BASELINE||!['Station','CSMS'].includes(frame.role)||frame.stage!==(frame.direction==='Outbound'?'Written':'Received')||![2,3,4].includes(frame.type))life.violate('CLEANUP_FRAME_SCOPE_INVALID');
     const sender=frame.type===2?member!.sender:member!.sender==='Station'?'CSMS':'Station',observedSender=frame.direction==='Outbound'?frame.role:frame.role==='Station'?'CSMS':'Station';if(sender!==observedSender)life.violate('CLEANUP_FRAME_SCOPE_INVALID');
     validation(frame.validation,admissionSealRows(await original!.loadAdmission(),ticket.context),frame.action,frame.type);const entries=await base.list();const bytes=Buffer.byteLength(canonical(frame));if(entries.length>=LIMITS.entries||entries.filter(x=>x.kind==='DeviceFrame').length>=LIMITS.captures||bytes>LIMITS.entryBytes||entries.reduce((n,x)=>n+x.byteLength,0)+bytes>LIMITS.totalBytes)life.violate('CLEANUP_CAPTURE_LIMIT');needsStrong=true;frameWrites++;return base.appendFrame(frame);
    });}
   });
  };
  const guard={assertCurrent:async(tx:Transaction,_stage:'Before'|'AfterAwait'|'BeforeCommit')=>{try{
   initialize(tx);await inspect(needsStrong,null);if(normal){await currentOrigin(subject.request!);for(const tail of tails)noReturn(tail());}fresh();
  }catch(error){reject(error);}},checkFresh:()=>{try{fresh();}catch(error){reject(error);}}};
  try{return await this.repository.cleanupScoped(ticket.context,ticket.executionFence,guard,async tx=>{
   if(tx!==original||!source||!client)fail('SAME_TRANSACTION_REQUIRED');
   const s:CleanupTransaction=Object.freeze({client,source,
    recheck:(requireOriginal:boolean,seal:DrainSeal|null)=>life.run(false,async()=>{await inspect(requireOriginal,seal);fresh();}),
    assertOrigin:(request:BeginDrain)=>life.run(false,async()=>{try{await currentOrigin(request);fresh();}catch(error){reject(error);}}),
    beforeCommit:(hook:Hook)=>{life.assert(true);if(checking||hooks.length>=16||typeof hook?.assertCurrent!=='function'||typeof hook.checkFresh!=='function')life.violate('CLEANUP_COMMIT_CHECK_INVALID');hooks.push(Object.freeze({assertCurrent:hook.assertCurrent,checkFresh:hook.checkFresh}));}
   });
   let result:T;try{result=await body(s);}catch(error){bodyEnded=true;life.phase='Checking';await life.drain();throw error;}
   bodyEnded=true;checking=true;life.phase='Checking';await life.requireSettled();if(metadataWritten&&!payloadWritten)fail('CLEANUP_CAP_WRITE_INCOMPLETE');return result;
  },{assertCurrent:async()=>{try{
   if(!bodyEnded||!locked)fail('SAME_TRANSACTION_REQUIRED');
   for(const hook of hooks){noReturn(await hook.assertCurrent());await life.requireSettled();}
   await locked.recheck();await inspect(needsStrong,null);if(normal)await currentOrigin(subject.request!);
   // All identity tails follow the last source/authority await, never the other way around.
   fresh();
  }catch(error){reject(error);}},checkFresh:()=>{try{fresh();for(const hook of hooks)noReturn(hook.checkFresh());}catch(error){reject(error);}}});}
  catch(error){if(rejected&&error instanceof SourceFault&&error.code==='CLEANUP_AUTHORITY_REJECTED')throw rejected;throw error;}
  finally{life.phase='Closed';}
 }
}
