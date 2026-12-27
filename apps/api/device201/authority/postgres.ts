import {preparedAuthorityRequest} from '../prepared_select';
/** Proposed actual SQL readers; no default connection, route or migrated schema. */
import type {Client} from 'pg';
import {contextCopy,sameContext,type Context,type CommandAuthorityBinding} from '../types';
import {PgDeviceRepository,type DatabaseFactory} from '../source/postgres';
import {sealRows,hash,canonical} from '../source/policy';
import {SourceFault,type Transaction as SourceTransaction} from '../source/types';
import {device201SessionRequest} from '../../../../packages/contracts/ocpp201_device';
import {loadAssessmentOriginals} from './assessment_source';
import {ControlError} from '../../../../packages/contracts/local';
import {AuthorityFault,OriginalAuthority,record,resourceFingerprint,compiledCatalog} from './authority';
import {EstablishedAuthority} from './established_ports';
import {requireOriginalSessionRequest,captureExecutionBudget,assertExecutionBudget,type ExecutionBudget} from './session_source';
import type {AuthorityRecord,OriginalResource,OriginalClaim,Kind,ResourceRef,Ticket,Stage,AuthorityTransaction,CatalogPort,AuthoritySnapshot} from './ports';

/** No inference from newest capture, runtime cursor phase, or caller boolean. */
export interface CurrentEpochGuard{
 readonly classification:'OwnedRuntime'|'ControlledFixture';
 assertCurrent(client:Client,ticket:Ticket,wireEpoch:number,stage:Stage):Promise<void>;
 /** Optional only for null-wire readers/bootstrap. Active wire paths require it. */
 checkFresh?(ticket:Ticket,wireEpoch:number|null,stage:Stage):void;
}
const scope=(c:Context)=>[c.workspaceId,c.environmentId,c.runId];
function required<T>(value:T|null|undefined,code:string):T{if(value===null||value===undefined)throw new AuthorityFault(code);return value;}
function requireEpochTail(epochs:CurrentEpochGuard,wireEpoch:number|null):void{if(wireEpoch!==null&&typeof epochs.checkFresh!=='function')throw new AuthorityFault('OWNED_RUNTIME_TAIL_REQUIRED');}
function checkEpochTail(epochs:CurrentEpochGuard,ticket:Ticket,wireEpoch:number|null,stage:Stage):void{if(wireEpoch===null)return;requireEpochTail(epochs,wireEpoch);const proof:unknown=epochs.checkFresh!(ticket,wireEpoch,stage);if(proof!==undefined)throw new AuthorityFault('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
/** Independent immutable binding from the source owner; not a body/authority cache. */
function validSourceContext(value:unknown):value is Readonly<Context>{
 if(!value||typeof value!=='object'||Array.isArray(value)||!Object.isFrozen(value))return false;
 const names=Reflect.ownKeys(value),keys=['workspaceId','environmentId','runId','stationId'];
 if(names.length!==4||names.some(k=>typeof k!=='string'||!keys.includes(k)))return false;
 return keys.every(k=>{const d=Object.getOwnPropertyDescriptor(value,k);return !!d&&'value'in d&&typeof d.value==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(d.value);});
}
export class PgAuthorityTransaction implements AuthorityTransaction{
 readonly classification='PostgreSQL' as const;private readonly ticket:Ticket;
 constructor(private client:Client,ticket:Ticket,private original:SourceTransaction,private epochs:CurrentEpochGuard){
  if(original.authority.kind!=='PostgreSQL'||original.authority.client!==client)throw new AuthorityFault('SAME_TRANSACTION_REQUIRED');
  if(typeof original.loadRunGuard!=='function')throw new AuthorityFault('RUN_GUARD_SOURCE_REQUIRED');
  if(!epochs?.assertCurrent)throw new AuthorityFault('CURRENT_EPOCH_GUARD_REQUIRED');this.ticket={...ticket,context:contextCopy(ticket.context)};
 }
 private owned(c:Context){if(!sameContext(c,this.ticket.context))throw new AuthorityFault('AUTHORITY_CONTEXT_MISMATCH');}
 async session(c:Context){
  this.owned(c);const loaded=await this.authorityRow(c,'Session',c.runId);
  if(!loaded)return null;const original=loaded.authority;
  const request={payload:loaded.requestPayload};
  if(!request?.payload)throw new AuthorityFault('ORIGINAL_SESSION_REQUEST_MISSING');
  const parsed=device201SessionRequest(request.payload),snapshot=loaded.runSnapshot as any;
  if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))throw new AuthorityFault('ORIGINAL_RUN_SOURCE_MISSING');
  const assessed=parsed.format==='local-device201-assessed-session-input@1';
  if(!assessed&&Object.hasOwn(snapshot,'deviceAssessment'))throw new AuthorityFault('EXPLORATORY_ASSESSMENT_FORBIDDEN');
  const proof=assessed?await loadAssessmentOriginals(this.client,this.ticket,parsed,snapshot.deviceAssessment,loaded.runCreatedAt):undefined;
  return requireOriginalSessionRequest(await this.original.loadAdmission(),this.ticket,original,request.payload,proof);
 }
 async authority(c:Context,kind:Kind,id:string):Promise<AuthorityRecord|null>{return (await this.authorityRow(c,kind,id))?.authority??null;}
 private async authorityRow(c:Context,kind:Kind,id:string):Promise<{authority:AuthorityRecord;runSnapshot:unknown;runCreatedAt:string;requestPayload:unknown}|null>{
  this.owned(c);const row=(await this.client.query(preparedAuthorityRequest([...scope(c),kind,id]))).rows[0];
  if(!row)return null;if(row.payload===null||row.payload===undefined)throw new AuthorityFault('ORIGINAL_AUTHORITY_PAYLOAD_MISSING');
  return {requestPayload:row.original_request,runSnapshot:row.run_snapshot,runCreatedAt:row.run_created,authority:{snapshot:row.payload,anchor:{kind:row.kind,context:{workspaceId:row.workspace_id,environmentId:row.environment_id,runId:row.run_id,stationId:row.station_id},resourceId:row.resource_id,principal:row.principal,membershipRevision:row.membership_revision,operation:row.operation,sourceFingerprint:row.source_fingerprint,requestFingerprint:row.request_fingerprint,authorityKind:row.authority_kind,referenceFingerprint:row.reference_fingerprint,accountSecurityRevision:row.account_security_revision},fingerprint:row.authority_fingerprint,recordedAt:row.recorded}};
 }
 async resource(c:Context,kind:'Command'|'ManualStep',ref:ResourceRef):Promise<OriginalResource|null>{
  this.owned(c);const loaded=await this.authorityRow(c,kind,ref.id);if(!loaded)return null;const a=record(loaded.authority,kind,this.ticket,ref.id);
  const request={payload:loaded.requestPayload};
  if(!request?.payload)throw new AuthorityFault('ORIGINAL_REQUEST_PAYLOAD_MISSING');let ordinal:number|null=null,storedFingerprint:string|null=null;
  if(kind==='ManualStep'){
   const row=(await this.client.query(`SELECT admission_ordinal,resource_fingerprint,request_fingerprint,source_fingerprint,authority_fingerprint
    FROM evlab.device201_step_metadata WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND id::text=$4 FOR SHARE`,[...scope(c),ref.id])).rows[0];
   if(!row)throw new AuthorityFault('ORIGINAL_STEP_SOURCE_MISSING');if(row.request_fingerprint!==a.snapshot.requestFingerprint||row.source_fingerprint!==a.snapshot.sourceFingerprint||row.authority_fingerprint!==a.fingerprint)throw new AuthorityFault('ORIGINAL_STEP_SOURCE_CORRUPT');ordinal=row.admission_ordinal;storedFingerprint=row.resource_fingerprint;
  }
  const base={kind,context:c,request:request.payload as OriginalResource['request'],requestFingerprint:a.snapshot.requestFingerprint,sourceFingerprint:a.snapshot.sourceFingerprint,authorityFingerprint:a.fingerprint,admissionOrdinal:ordinal},fingerprint=resourceFingerprint({...base,id:ref.id});
  if(storedFingerprint!==null&&storedFingerprint!==fingerprint)throw new AuthorityFault('ORIGINAL_RESOURCE_CORRUPT');return {...base,reference:{id:ref.id,fingerprint}};
 }
 async commandOrigin(ticket:Ticket,binding:CommandAuthorityBinding):Promise<OriginalClaim|null>{
  this.owned(ticket.context);const row=(await this.client.query(`SELECT a.command_id::text AS id,a.control_alias,a.origin_epoch,m.authority_fingerprint,m.request_fingerprint,m.source_fingerprint,ex.execution_fence,
   to_char(a.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded
   FROM evlab.device201_command_aliases a JOIN evlab.device201_authority_metadata m
    ON(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)=(a.workspace_id,a.environment_id,a.run_id,'Command',a.command_id::text)
   JOIN evlab.device201_execution_metadata ex ON(ex.workspace_id,ex.environment_id,ex.run_id)=(a.workspace_id,a.environment_id,a.run_id)
   WHERE(a.workspace_id,a.environment_id,a.run_id)=($1,$2,$3) AND a.control_alias=$4 AND a.origin_epoch=$5
    AND ex.source_fingerprint=m.source_fingerprint AND ex.recorded_at<=a.recorded_at AND m.recorded_at<=a.recorded_at`,[...scope(ticket.context),binding.coreId,binding.epoch])).rows[0];
  if(!row)return null;return {kind:'Command',context:ticket.context,resourceId:row.id,resourceFingerprint:resourceFingerprint({kind:'Command',context:ticket.context,id:row.id,requestFingerprint:row.request_fingerprint,sourceFingerprint:row.source_fingerprint,authorityFingerprint:row.authority_fingerprint,admissionOrdinal:null}),authorityFingerprint:row.authority_fingerprint,executionFence:row.execution_fence,originEpoch:row.origin_epoch,alias:row.control_alias,recordedAt:row.recorded};
 }
 async stepOrigin(ticket:Ticket,ref:ResourceRef):Promise<OriginalClaim|null>{
  this.owned(ticket.context);const row=(await this.client.query(`SELECT c.step_id::text AS id,c.execution_fence,c.origin_epoch,c.resource_fingerprint,c.authority_fingerprint,s.admission_ordinal,
   to_char(c.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded
   FROM evlab.device201_step_claims c JOIN evlab.device201_step_metadata s ON(s.workspace_id,s.environment_id,s.run_id,s.id)=(c.workspace_id,c.environment_id,c.run_id,c.step_id)
   WHERE(c.workspace_id,c.environment_id,c.run_id)=($1,$2,$3) AND c.step_id::text=$4
    AND c.resource_fingerprint=s.resource_fingerprint AND c.authority_fingerprint=s.authority_fingerprint`,[...scope(ticket.context),ref.id])).rows[0];
  if(!row)return null;return {kind:'ManualStep',context:ticket.context,resourceId:row.id,resourceFingerprint:row.resource_fingerprint,authorityFingerprint:row.authority_fingerprint,executionFence:row.execution_fence,originEpoch:row.origin_epoch,alias:'step-'+row.admission_ordinal,recordedAt:row.recorded};
 }
 async assertRun(ticket:Ticket,session:AuthorityRecord,stage:Stage,wireEpoch:number|null):Promise<void>{
  this.owned(ticket.context);requireEpochTail(this.epochs,wireEpoch);const check=async()=>{
   const current=await this.original.loadRunGuard();
   if(!current||!validSourceContext(current.context)||!sameContext(current.context,ticket.context)||current.admission&&!sameContext(current.admission.context,current.context))throw new AuthorityFault('SAME_SOURCE_CONTEXT_REQUIRED');
   if(current.presenceCount!==1)throw new AuthorityFault('ORIGINAL_RUN_SOURCE_MISSING');
   const rows=current.admission;if(!rows)throw new SourceFault('ORIGINAL_ADMISSION_MISSING');
   const seal=sealRows(rows,ticket.context,ticket.executionFence);if(hash(seal)!==ticket.sourceFingerprint)throw new AuthorityFault('ORIGINAL_RUN_SOURCE_MISMATCH');
   const row=current.creator;
   const s=session.snapshot;if(!row||row.created_by!==s.principal||row.authority!==s.authorityRef||row.acr!==s.acr||row.membership_revision!==String(s.membershipRevision)||row.revision!==s.membershipRevision||!row.active||!['Operator','Administrator'].includes(row.role)||row.state!=='Executing'||row.fence!==ticket.executionFence||row.station_id!==ticket.context.stationId||row.quality!=='Observed'||row.online_released_at!==null||row.executing_count>2||row.online_count>10||wireEpoch!==null&&row.online_reserved_at===null)throw new AuthorityFault('CURRENT_RUN_SOURCE_UNAVAILABLE');
  };
  await check();if(wireEpoch!==null){await this.epochs.assertCurrent(this.client,ticket,wireEpoch,stage);await check();checkEpochTail(this.epochs,ticket,wireEpoch,stage);}
 }
 async assertResource(ticket:Ticket,resource:OriginalResource,authority:AuthorityRecord,stage:Stage):Promise<void>{
  this.owned(ticket.context);const rows=await this.original.loadAdmission(),seal=sealRows(rows,ticket.context,ticket.executionFence);if(hash(seal)!==ticket.sourceFingerprint||resource.sourceFingerprint!==ticket.sourceFingerprint||resource.authorityFingerprint!==authority.fingerprint)throw new AuthorityFault('ORIGINAL_RESOURCE_CORRUPT');
  if(resource.kind==='Command'){
   const row=(await this.client.query(`SELECT c.owner_principal,c.operation,c.source_fingerprint,c.command_fingerprint,p.command,p.authority_reference
    FROM evlab.device201_command_metadata c JOIN evlab.device201_command_payloads p USING(workspace_id,environment_id,run_id,id)
    WHERE(c.workspace_id,c.environment_id,c.run_id)=($1,$2,$3) AND c.id::text=$4 FOR SHARE OF c,p`,[...scope(ticket.context),resource.reference.id])).rows[0];
   if(!row||!row.command||row.owner_principal!==authority.snapshot.principal||row.operation!==authority.snapshot.operation||row.source_fingerprint!==ticket.sourceFingerprint||row.authority_reference!==authority.snapshot.authorityRef||row.command_fingerprint!==hash(row.command)||hash((resource.request as any).command)!==row.command_fingerprint)throw new AuthorityFault('ORIGINAL_COMMAND_SOURCE_CORRUPT');
  }else{
   const step=(resource.request as any).step;if(['Authorize','Stop'].includes(step?.kind)&&!seal.identityAliases.includes(step.alias))throw new AuthorityFault('ORIGINAL_FIXTURE_ALIAS_MISSING');
   const row=(await this.client.query(`SELECT step_kind,request_fingerprint,authority_fingerprint,resource_fingerprint FROM evlab.device201_step_metadata
    WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND id::text=$4 FOR SHARE`,[...scope(ticket.context),resource.reference.id])).rows[0];
   if(!row||row.step_kind!==step?.kind||row.request_fingerprint!==hash(resource.request)||row.authority_fingerprint!==authority.fingerprint||row.resource_fingerprint!==resource.reference.fingerprint)throw new AuthorityFault('ORIGINAL_STEP_SOURCE_CORRUPT');
  }
 }
}

/** Active execution only. Queue capture needs the separate admission plan. */
export class PgAuthorityRepository{
 private source:PgDeviceRepository;
 constructor(database:DatabaseFactory,private epochs:CurrentEpochGuard,private catalog:CatalogPort=compiledCatalog){if(!epochs?.assertCurrent||epochs.classification!=='OwnedRuntime')throw new AuthorityFault('OWNED_RUNTIME_EPOCH_REQUIRED');this.source=new PgDeviceRepository(database);}
 async active<T>(ticket:Ticket,kind:'Session'|'Command'|'ManualStep',origin:CommandAuthorityBinding|ResourceRef|null,stage:Stage,wireEpoch:number|null,body:(client:Client,source:SourceTransaction,authority:PgAuthorityTransaction)=>Promise<T>,admissionIdentity?:()=>AuthoritySnapshot|null,finalOrigin?:Readonly<{kind:'Command'|'ManualStep';origin:CommandAuthorityBinding|ResourceRef}>):Promise<T>{
  let rejected:AuthorityFault|null=null,guard:OriginalAuthority|null=null,tx:PgAuthorityTransaction|null=null,sourceScope:SourceTransaction|null=null,budget:ExecutionBudget|null=null;
  const reject=(error:unknown):never=>{if(error instanceof AuthorityFault||error instanceof ControlError){rejected=new AuthorityFault(/^[A-Z_]{1,64}$/.test(error.code)?error.code:'CURRENT_AUTHORITY_UNAVAILABLE');throw new SourceFault('AUTHORITY_GUARD_REJECTED');}throw error;};
  const check=async(at:Stage)=>{const g=required(guard,'AUTHORITY_TAIL_UNAVAILABLE'),t=required(tx,'SAME_TRANSACTION_REQUIRED');if(finalOrigin&&at==='BeforeCommit'){if(wireEpoch===null)throw new AuthorityFault('ORIGINAL_ORIGIN_MISSING');if(finalOrigin.kind==='Command'&&'coreId'in finalOrigin.origin)await g.assertCommand(t,ticket,finalOrigin.origin,at,wireEpoch);else if(finalOrigin.kind==='ManualStep'&&'id'in finalOrigin.origin)await g.assertStep(t,ticket,finalOrigin.origin,at,wireEpoch);else throw new AuthorityFault('ORIGINAL_ORIGIN_MISSING');return;}if(admissionIdentity&&at==='BeforeCommit'){const caller=required(admissionIdentity(),'ORIGINAL_AUTHORITY_MISSING');await g.assertAdmissionWithinSession(t,ticket,caller,wireEpoch);return;}
   if(kind==='Session')await g.assertSession(t,ticket,at,wireEpoch);else if(kind==='Command'){if(!origin||!('coreId'in origin)||wireEpoch===null)throw new AuthorityFault('ORIGINAL_ORIGIN_MISSING');await g.assertCommand(t,ticket,origin,at,wireEpoch);}else{if(!origin||!('id'in origin)||wireEpoch===null)throw new AuthorityFault('ORIGINAL_ORIGIN_MISSING');await g.assertStep(t,ticket,origin,at,wireEpoch);}};
  // The overlay invokes these CHECK-ONLY hooks after its final run-fence await,
  // then performs the synchronous registry/clock check directly before COMMIT.
  const beforeCommit={assertCurrent:async()=>{budget=null;try{await check('BeforeCommit');
   // All original identity/resource checks precede this last actual source await.
   // The final synchronous tail repeats BOTH identity freshness and the common claim clock.
   budget=captureExecutionBudget(await required(sourceScope,'SAME_TRANSACTION_REQUIRED').loadAdmission(),ticket,'Active');
   required(guard,'AUTHORITY_TAIL_UNAVAILABLE').checkFreshTail();assertExecutionBudget(budget,ticket,Date.now());checkEpochTail(this.epochs,ticket,wireEpoch,'BeforeCommit');
  }catch(error){reject(error);}},checkFresh:()=>{try{required(guard,'AUTHORITY_TAIL_UNAVAILABLE').checkFreshTail();assertExecutionBudget(required(budget,'AUTHORITY_TAIL_UNAVAILABLE'),ticket,Date.now());checkEpochTail(this.epochs,ticket,wireEpoch,'BeforeCommit');}catch(error){reject(error);}}};
  try{return await this.source.atomic(ticket.context,ticket.executionFence,async source=>{try{
   if(source.authority.kind!=='PostgreSQL')throw new AuthorityFault('SAME_TRANSACTION_REQUIRED');const client=source.authority.client;sourceScope=source;tx=new PgAuthorityTransaction(client,ticket,source,this.epochs);guard=new OriginalAuthority(new EstablishedAuthority(client),this.catalog);
   await check(stage);return await body(client,source,tx);
  }catch(error){return reject(error);}},beforeCommit);}catch(error){if(error instanceof SourceFault&&error.uncertain){try{await this.source.markSourceFailed(ticket.context,ticket.executionFence,'AUTHORITY_COMMIT_UNCONFIRMED');}catch{}throw error;}if(rejected&&error instanceof SourceFault&&error.code==='AUTHORITY_GUARD_REJECTED')throw rejected;throw error;}
 }
}
