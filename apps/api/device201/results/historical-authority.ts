/** Exact original same-scope authority/resource SELECTs; no current grant or actor assertion. */
import type {Client} from 'pg';import {preparedAuthorityRequest} from '../prepared_select';import {contextCopy,sameContext,type Context,type CommandAuthorityBinding} from '../types';
import type {Transaction as SourceTransaction} from '../source/types';
import {AuthorityFault,record,resourceFingerprint} from '../authority/authority';
import {device201SessionRequest} from '../../../../packages/contracts/ocpp201_device';
import {loadAssessmentOriginals} from '../authority/assessment_source';
import {requireOriginalSessionRequest} from '../authority/session_source';
import type {Ticket,Kind,AuthorityRecord,ResourceRef,OriginalResource,OriginalClaim} from '../authority/ports';
const scope=(c:Context)=>[c.workspaceId,c.environmentId,c.runId];
export class PgHistoricalAuthority{
 readonly classification='PostgreSQL' as const;private readonly ticket:Ticket;private client:Client;
 constructor(raw:Client,ticket:Ticket,private original:SourceTransaction,check:()=>void){if(original.authority.kind!=='PostgreSQL'||original.authority.client!==raw)throw new AuthorityFault('SAME_TRANSACTION_REQUIRED');this.ticket={context:contextCopy(ticket.context),executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint};this.client={query:async(text:any,values?:any[])=>{if(check()!==undefined)throw new AuthorityFault('RESULT_TAIL_NOT_SYNCHRONOUS');const value=await raw.query(text,values);if(check()!==undefined)throw new AuthorityFault('RESULT_TAIL_NOT_SYNCHRONOUS');return value;}} as Client;}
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
}
