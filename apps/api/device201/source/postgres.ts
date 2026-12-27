import {contextCopy} from '../types';
import {preparedAdmission,preparedRunGuard} from '../prepared_select';
/** Original proposal adapter: no default connection or implicit normal database. */
import type {Client} from 'pg';
import {lockRunFence} from '../../run_fence';
import {SourceFault,type RunGuardRead,type RunCreatorReservation,type Context,type Repository,type Transaction,type StoredRow,type SafeFrame,type WireIdentity,type AdmissionRows,type Action,type Command,type CurrentGuard,type ExecutionMetadata,type RuntimePhase,type RuntimeState} from './types';
import {canonical,hash,admissionSealRows,firstExecutionSealRows,sealRows,nextRuntime} from './policy';
export type BeforeCommitCheck=Readonly<{assertCurrent:()=>Promise<void>;checkFresh:()=>void}>;
export type DatabaseFactory=<T>(body:(client:Client)=>Promise<T>)=>Promise<T>;
const keys=(c:Context)=>[c.workspaceId,c.environmentId,c.runId];
function stored(row:any):StoredRow{return {kind:row.kind,id:row.id,epoch:row.epoch,fingerprint:row.fingerprint,payload:row.payload,semantics:row.semantics,byteLength:Number(row.bytes)};}
/** The exact original flat AdmissionRows decoder, shared by both fresh readers. */
export function admissionRow(row:Record<string,any>,c:Context):AdmissionRows{
 return {context:c,runSeed:row.run_seed,identitySeed:row.identity_seed??null,metadataIdentitySeedFingerprint:row.identity_seed_fingerprint,
   fence:row.fence,state:row.state,sharedPhase:row.shared_phase,cleanupStartedAt:row.cleanup_started,cleanupDeadline:row.cleanup_deadline,cancelRequested:row.cancel,
   leaseUntil:row.lease,startedAt:row.started,sourceExpiredAt:row.expired,sourceFaultCode:row.source_fault??null,sourceFaultFence:row.fault_fence??null,now:row.now,
   admissionFingerprint:row.admitted,metadataFingerprint:row.fingerprint,payloadFingerprint:row.payload_fingerprint,snapshotBindings:row.snapshot_bindings,
   metadataBindings:{modelRevisionId:row.model_revision_id,targetRevisionId:row.target_revision_id,extensionRevisionId:row.extension_revision_id,sourceSuiteRevisionId:row.source_suite_revision_id,
    sourceSuiteFingerprint:row.source_suite_fingerprint,identitySeedFingerprint:row.identity_seed_fingerprint,stationRevision:row.station_revision,seed:row.seed},
   execution:row.original_fence===null?null:{fence:row.original_fence,startedAt:row.execution_started,sourceFingerprint:row.execution_fingerprint,recordedAt:row.execution_recorded},
   runtime:row.runtime_fence===null?null:{executionFence:row.runtime_fence,phase:row.phase,revision:row.runtime_revision,recordedAt:row.runtime_recorded,updatedAt:row.runtime_updated},
   modelDefinition:row.model_definition,targetDefinition:row.target_definition,extensionDefinition:row.extension_definition,sourceSuiteDefinition:row.suite_definition,payload:row.payload};
}
/** SAME actual client (including its lifecycle facade), one fresh statement only.
 * This function performs no authority decision and retains no returned source. */
export async function readRunGuardForSource(client:Client,c:Context):Promise<RunGuardRead>{
 const rows=(await client.query(preparedRunGuard([...keys(c),c.stationId]))).rows;
 if(rows.length!==1)throw new SourceFault('RUN_GUARD_READ_INVALID');const row=rows[0];
 if(!Number.isSafeInteger(row.source_presence_count)||row.source_presence_count<0||row.source_presence_count>1||![true,null,false].includes(row.admission_present)||![true,null,false].includes(row.guard_creator_present))throw new SourceFault('RUN_GUARD_READ_INVALID');
 const creator:RunCreatorReservation|null=row.guard_creator_present===true?{
  created_by:row.guard_created_by,
  authority:row.guard_authority,
  acr:row.guard_acr,
  membership_revision:row.guard_membership_revision,
  revision:row.guard_revision,
  role:row.guard_role,
  active:row.guard_active,
  state:row.guard_state,
  fence:row.guard_fence,
  station_id:row.guard_station_id,
  quality:row.guard_quality,
  online_reserved_at:row.guard_online_reserved_at,
  online_released_at:row.guard_online_released_at,
  executing_count:row.guard_executing_count,
  online_count:row.guard_online_count
 }:null;
 return {context:c,presenceCount:row.source_presence_count,admission:row.admission_present===true?admissionRow(row,c):null,creator};
}
class PgTransaction implements Transaction{
 readonly classification='RetainedPort' as const;
 readonly authority:{kind:'PostgreSQL';client:Client};constructor(private client:Client,private context:Context){this.context=contextCopy(context);this.authority={kind:'PostgreSQL',client};}
 async loadRunGuard():Promise<RunGuardRead>{return readRunGuardForSource(this.client,this.context);}
 async loadAdmission():Promise<AdmissionRows>{
  const c=this.context,row=(await this.client.query(preparedAdmission([...keys(c),c.stationId]))).rows[0];
  if(!row)throw new SourceFault('ORIGINAL_ADMISSION_MISSING');return admissionRow(row,c);
 }
 async get(kind:string,id:string){const row=(await this.client.query(`SELECT m.kind,m.id,m.epoch,m.fingerprint,m.semantics,m.byte_length AS bytes,p.payload FROM evlab.device201_entry_metadata m LEFT JOIN evlab.device201_entry_payloads p USING(workspace_id,environment_id,run_id,kind,id) WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND m.kind=$4 AND m.id=$5`,[...keys(this.context),kind,id])).rows[0];return row?stored(row):null;}
 async list(kind?:string){const rows=(await this.client.query(`SELECT m.kind,m.id,m.epoch,m.fingerprint,m.semantics,m.byte_length AS bytes,p.payload FROM evlab.device201_entry_metadata m LEFT JOIN evlab.device201_entry_payloads p USING(workspace_id,environment_id,run_id,kind,id) WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND ($4::text IS NULL OR m.kind=$4) ORDER BY m.sequence LIMIT 8193`,[...keys(this.context),kind??null])).rows;return rows.map(stored);}
 async insert(row:StoredRow){await this.client.query(`INSERT INTO evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id,epoch,fingerprint,semantics,byte_length) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[...keys(this.context),row.kind,row.id,row.epoch,row.fingerprint,row.semantics,row.byteLength]);await this.client.query(`INSERT INTO evlab.device201_entry_payloads(workspace_id,environment_id,run_id,kind,id,payload) VALUES($1,$2,$3,$4,$5,$6::jsonb)`,[...keys(this.context),row.kind,row.id,canonical(row.payload)]);}
 async appendFrame(frame:SafeFrame){const n=Number((await this.client.query(`SELECT count(*) AS n FROM evlab.device201_entry_metadata WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND kind='DeviceFrame'`,keys(this.context))).rows[0].n)+1,row:StoredRow={kind:'DeviceFrame',id:'frame-'+n,epoch:frame.epoch,fingerprint:hash(frame),payload:frame,semantics:'Observation',byteLength:Buffer.byteLength(canonical(frame))};await this.insert(row);const stored=await this.get(row.kind,row.id);if(!stored)throw new SourceFault('FRAME_SOURCE_MISSING');return stored;}
 async wireIdentity(rawId:string,epoch:number):Promise<WireIdentity|null>{const row=(await this.client.query(`SELECT m.rpc_alias,m.action,m.epoch,m.sender,m.request_fingerprint,m.control_alias,p.raw_rpc_id FROM evlab.device201_wire_metadata m LEFT JOIN evlab.device201_wire_private p USING(workspace_id,environment_id,run_id,wire_hash) WHERE(m.workspace_id,m.environment_id,m.run_id)=($1,$2,$3) AND m.wire_hash=$4`,[...keys(this.context),hash(rawId)])).rows[0];if(!row)return null;if(row.epoch!==epoch)throw new SourceFault('WIRE_ID_REUSED');if(row.raw_rpc_id!==rawId)throw new SourceFault('PRIVATE_RPC_PAYLOAD_MISSING');return {rpcAlias:row.rpc_alias,action:row.action,epoch:row.epoch,sender:row.sender,requestFingerprint:row.request_fingerprint,controlAlias:row.control_alias};}
 async putWireIdentity(rawId:string,row:WireIdentity){await this.client.query(`INSERT INTO evlab.device201_wire_metadata(workspace_id,environment_id,run_id,wire_hash,rpc_alias,action,epoch,sender,request_fingerprint,control_alias) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[...keys(this.context),hash(rawId),row.rpcAlias,row.action,row.epoch,row.sender,row.requestFingerprint,row.controlAlias]);await this.client.query(`INSERT INTO evlab.device201_wire_private(workspace_id,environment_id,run_id,wire_hash,raw_rpc_id) VALUES($1,$2,$3,$4,$5)`,[...keys(this.context),hash(rawId),rawId]);}
 async privateRpc(rawId:string,epoch:number){const w=await this.wireIdentity(rawId,epoch);if(!w?.controlAlias)return null;return {rpcAlias:w.rpcAlias,controlAlias:w.controlAlias,action:w.action as Action,epoch:w.epoch};}
 async putPrivateRpc(rawId:string,row:{rpcAlias:string;controlAlias:string;action:Action;epoch:number}){const w=await this.wireIdentity(rawId,row.epoch);if(!w||w.rpcAlias!==row.rpcAlias||w.controlAlias!==row.controlAlias||w.action!==row.action)throw new SourceFault('PRIVATE_CONTROL_MAPPING_MISMATCH');}
 async command(alias:string){const row=(await this.client.query(`SELECT c.id,c.operation,a.origin_epoch,p.command,p.authority_reference,c.command_fingerprint,c.owner_principal,c.source_fingerprint FROM evlab.device201_command_aliases a JOIN evlab.device201_command_metadata c ON(c.workspace_id,c.environment_id,c.run_id,c.id)=(a.workspace_id,a.environment_id,a.run_id,a.command_id) LEFT JOIN evlab.device201_command_payloads p ON(p.workspace_id,p.environment_id,p.run_id,p.id)=(c.workspace_id,c.environment_id,c.run_id,c.id) WHERE(a.workspace_id,a.environment_id,a.run_id)=($1,$2,$3) AND a.control_alias=$4`,[...keys(this.context),alias])).rows[0];if(!row)return null;if(!row.command)throw new SourceFault('ORIGINAL_COMMAND_PAYLOAD_MISSING');return {id:row.id,command:row.command as Command,action:({reset:'Reset',availability:'ChangeAvailability',getVariables:'GetVariables',setVariables:'SetVariables'} as any)[row.operation.split('.').at(-1)],fingerprint:row.command_fingerprint,ownerPrincipal:row.owner_principal,sourceFingerprint:row.source_fingerprint,epoch:row.origin_epoch,operation:row.operation,authorityReference:row.authority_reference};}
}
export class PgDeviceRepository implements Repository{
 readonly classification='RetainedPort' as const;
 constructor(private database:DatabaseFactory){if(typeof database!=='function')throw new SourceFault('DATABASE_FACTORY_REQUIRED');}
 async atomic<T>(context:Context,fence:string,body:(tx:Transaction)=>Promise<T>,beforeCommit?:BeforeCommitCheck):Promise<T>{return this.owned(context,fence,false,body,beforeCommit);}
 // Bound repeated planning of the explicit source/authority joins. This changes
 // only this transaction's planner search; every query, lock and guard remains.
 // COMMIT/ROLLBACK restores the pooled client's prior setting automatically.
 private async owned<T>(context:Context,fence:string,cleanup:boolean,body:(tx:Transaction)=>Promise<T>,beforeCommit?:BeforeCommitCheck):Promise<T>{return this.database(async client=>{let committing=false;await client.query('BEGIN');try{await client.query('SET LOCAL join_collapse_limit=1');await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[context.workspaceId]);await lockRunFence(client,[...keys(context),fence],cleanup);const result=await body(new PgTransaction(client,context));await lockRunFence(client,[...keys(context),fence],cleanup);if(beforeCommit){await beforeCommit.assertCurrent();const tail:unknown=beforeCommit.checkFresh();if(tail!==undefined)throw new SourceFault('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}committing=true;await client.query('COMMIT');return result;}catch(error){if(!committing)try{await client.query('ROLLBACK');}catch{}if(error instanceof SourceFault&&!committing)throw error;throw new SourceFault(committing?'COMMIT_UNCONFIRMED':'STORAGE_UNAVAILABLE',committing);}});}
 /** Mandatory server-subject guard. Cleanup permits observations, never implicit execution authority. */
 async cleanupScoped<T>(context:Context,fence:string,guard:Readonly<{assertCurrent:(tx:Transaction,stage:'Before'|'AfterAwait'|'BeforeCommit')=>Promise<void>;checkFresh:()=>void}>,body:(tx:Transaction)=>Promise<T>,beforeCommit?:BeforeCommitCheck):Promise<T>{
  if(typeof guard?.assertCurrent!=='function'||typeof guard.checkFresh!=='function'||typeof body!=='function')throw new SourceFault('MANDATORY_CLEANUP_GUARD_REQUIRED');
  let actual:Transaction|null=null;
  const assertGuard=async(tx:Transaction,stage:'Before'|'AfterAwait'|'BeforeCommit')=>{const value:unknown=await guard.assertCurrent(tx,stage);if(value!==undefined)throw new SourceFault('AUTHORITY_GUARD_RETURN_INVALID');};
  return this.owned(context,fence,true,async tx=>{actual=tx;await assertGuard(tx,'Before');const value=await body(tx);await assertGuard(tx,'AfterAwait');return value;},{
   assertCurrent:async()=>{if(!actual)throw new SourceFault('SAME_CLEANUP_TRANSACTION_REQUIRED');await assertGuard(actual,'BeforeCommit');if(beforeCommit){const value:unknown=await beforeCommit.assertCurrent();if(value!==undefined)throw new SourceFault('AUTHORITY_GUARD_RETURN_INVALID');}},
   checkFresh:()=>{const first:unknown=guard.checkFresh();if(first!==undefined)throw new SourceFault('AUTHORITY_TAIL_NOT_SYNCHRONOUS');if(beforeCommit){const tail:unknown=beforeCommit.checkFresh();if(tail!==undefined)throw new SourceFault('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}}
  });
 }
 async beginFirstExecution(context:Context,fence:string,guard:CurrentGuard):Promise<ExecutionMetadata>{
  return this.atomic(context,fence,async tx=>{const client=tx.authority.kind==='PostgreSQL'?tx.authority.client:null;if(!client)throw new SourceFault('DATABASE_FACTORY_REQUIRED');let rows=await tx.loadAdmission();const seal=firstExecutionSealRows(rows,context,fence),subject={kind:'FirstExecution',id:'execution',controlAlias:null,epoch:null};await guard(tx,seal,'Before',subject);rows=await tx.loadAdmission();firstExecutionSealRows(rows,context,fence);
   await client.query(`INSERT INTO evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence,started_at,source_fingerprint) SELECT workspace_id,environment_id,id,$4,started_at,$5 FROM evlab.runs WHERE(workspace_id,environment_id,id)=($1,$2,$3)`,[...keys(context),fence,hash(seal)]);
   await client.query(`INSERT INTO evlab.device201_runtime_state(workspace_id,environment_id,run_id,execution_fence,phase,revision) VALUES($1,$2,$3,$4,'Connecting',1)`,[...keys(context),fence]);await guard(tx,seal,'BeforeCommit',subject);const final=await tx.loadAdmission();sealRows(final,context,fence);return {...final.execution!};});
 }
 async transitionRuntime(context:Context,fence:string,expectedRevision:number,phase:RuntimePhase,guard:CurrentGuard):Promise<RuntimeState>{
  const cleanup=phase==='Cleaning'||phase==='Terminal';return this.owned(context,fence,cleanup,async tx=>{const client=tx.authority.kind==='PostgreSQL'?tx.authority.client:null;if(!client)throw new SourceFault('DATABASE_FACTORY_REQUIRED');let rows=await tx.loadAdmission();const seal=admissionSealRows(rows,context),subject={kind:'RuntimeTransition',id:'runtime',controlAlias:null,epoch:null};await guard(tx,seal,'Before',subject);rows=await tx.loadAdmission();const next=nextRuntime(rows,fence,expectedRevision,phase);if(next.revision!==rows.runtime!.revision){const changed=await client.query(`UPDATE evlab.device201_runtime_state SET phase=$5,revision=revision+1 WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND execution_fence=$4 AND revision=$6`,[...keys(context),fence,phase,expectedRevision]);if(changed.rowCount!==1)throw new SourceFault('RUNTIME_REVISION_CONFLICT');}await guard(tx,seal,'BeforeCommit',subject);const final=await tx.loadAdmission();nextRuntime(final,fence,next.revision,phase);return {...final.runtime!};});
 }
 async markSourceFailed(context:Context,fence:string,code:string){const safe=/^[A-Z_]{1,64}$/.test(code)?code:'SOURCE_UNAVAILABLE';await this.database(async client=>{await client.query('BEGIN');try{await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[context.workspaceId]);await lockRunFence(client,[...keys(context),fence],true);const inserted=await client.query(`INSERT INTO evlab.device201_source_faults(workspace_id,environment_id,run_id,execution_fence,code) SELECT $1,$2,$3,$4,$5 FROM evlab.device201_execution_metadata ex WHERE(ex.workspace_id,ex.environment_id,ex.run_id)=($1,$2,$3) AND ex.execution_fence=$4 ON CONFLICT(workspace_id,environment_id,run_id) DO NOTHING RETURNING execution_fence`,[...keys(context),fence,safe]);if(inserted.rowCount!==1){const prior=(await client.query('SELECT execution_fence FROM evlab.device201_source_faults WHERE(workspace_id,environment_id,run_id)=($1,$2,$3)',keys(context))).rows[0];if(!prior||prior.execution_fence!==fence)throw new SourceFault('SOURCE_LATCH_UNCONFIRMED');}await client.query('COMMIT');}catch{try{await client.query('ROLLBACK');}catch{}throw new SourceFault('SOURCE_LATCH_UNCONFIRMED');}});}
}
