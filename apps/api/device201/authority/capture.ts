/** Proposed atomic server capture; caller supplies its existing transaction. */
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {verifyScope,type Scope} from '../../store';
import {checkAuthority,currentHumanAuthorityProof} from '../../auth';
import {device201SessionInput,device201SessionRequest,sessionDefinition,sessionOperation,device201CommandInput,device201StepInput} from '../../../../packages/contracts/ocpp201_device';
import {hash,canonical,iso} from '../source/policy';
import {contextCopy,sameContext} from '../types';
import {loadAssessmentOriginals} from './assessment_source';
import type {SourceSeal} from '../source/types';
import {AuthorityFault,OriginalAuthority,compiledCatalog,anchorOf,record,referenceFingerprint,snapshot} from './authority';
import {EstablishedAuthority} from './established_ports';
import type {AuthoritySnapshot,AuthorityRecord,Kind,Operation,RequestBody,Ticket,CatalogPort} from './ports';
function deny(code:string):never{throw new AuthorityFault(code);}
export function requireCompiledWrite(operation:Operation,catalog:CatalogPort=compiledCatalog):void{
 if(catalog.classification==='CompiledCatalog'&&catalog!==compiledCatalog)deny('CATALOG_AUTHORITY_INVALID');const op=catalog.find(operation);if(!op||op.id!==operation||op.method!=='POST'||op.capability!=='write'||!op.path.startsWith('ocpp201-device/'))deny('DEVICE_OPERATION_NOT_RELEASED');
}
/** All values in scope are supplied by the server, never a request body. */
export type CaptureSubject=Readonly<{kind:Kind;context:Ticket['context'];resourceId:string;operation:Operation;sourceFingerprint:string;requestFingerprint:string}>;
export type AdmissionTail=Readonly<{checkFresh:()=>void}>;
export async function captureIdentityTail(client:Client,server:Scope,input:CaptureSubject,catalog:CatalogPort=compiledCatalog):Promise<Readonly<{snapshot:AuthoritySnapshot;checkFresh:()=>void}>>{
 requireCompiledWrite(input.operation,catalog);const context=contextCopy(input.context);
 if(context.workspaceId!==server.workspaceId||context.environmentId!==server.environmentId)deny('AUTHORITY_CONTEXT_MISMATCH');
 const current=await verifyScope(client,server.principal,server.workspaceId,server.environmentId,server.acr,server.authority);
 if(!['Administrator','Operator'].includes(current.role)||!Number.isSafeInteger(current.membershipRevision)||!current.authority)deny('ORIGINAL_MEMBERSHIP_REVOKED');
 const machine=current.authority.startsWith('credential:');let securityRevision:number|null=null;
 if(!machine){
  await checkAuthority(current.authority,current.principal,current.role==='Administrator',current);
  const proof=currentHumanAuthorityProof(current.authority,current.principal);
  if(!proof||proof.principal!==current.principal||proof.acr!==(current.acr??'')||proof.referenceFingerprint!==referenceFingerprint(current.authority)||proof.expiresAt<=Date.now())deny('ORIGINAL_HUMAN_AUTHORITY_REVOKED');securityRevision=proof.securityRevision;
 }
 const value=snapshot({format:'local-device201-original-authority@1',kind:input.kind,context,resourceId:input.resourceId,principal:current.principal,membershipRevision:current.membershipRevision,acr:current.acr??'',authorityRef:current.authority,authorityKind:machine?'DeveloperCredential':'HumanSession',referenceFingerprint:referenceFingerprint(current.authority),accountSecurityRevision:securityRevision,operation:input.operation,capability:'write',sourceFingerprint:input.sourceFingerprint,requestFingerprint:input.requestFingerprint});
 // This performs the SAME-client users policy share lock after account check,
 // or exact credential generation/write-operation+owner checks, then rereads.
 const guard=new OriginalAuthority(new EstablishedAuthority(client),catalog);await guard.assertAdmissionIdentity(value);guard.checkFreshTail();return {snapshot:value,checkFresh:()=>guard.checkFreshTail()};
}
export async function captureCurrentIdentity(client:Client,server:Scope,input:CaptureSubject,catalog:CatalogPort=compiledCatalog):Promise<AuthoritySnapshot>{return (await captureIdentityTail(client,server,input,catalog)).snapshot;}
export async function assertCapturedCurrent(client:Client,value:AuthoritySnapshot,catalog:CatalogPort=compiledCatalog):Promise<void>{await new OriginalAuthority(new EstablishedAuthority(client),catalog).assertAdmissionIdentity(value);}

/** Private inserts only; the proposal's birth-transaction triggers forbid replay
 * reconstruction. The surrounding admission owns rollback/final check/commit. */
export async function insertOriginalAuthority(client:Client,value:AuthoritySnapshot,request:RequestBody,catalog:CatalogPort=compiledCatalog):Promise<AuthorityRecord>{
 const s=snapshot(value);if(hash(request)!==s.requestFingerprint)deny('ORIGINAL_REQUEST_CORRUPT');
 const key=[s.context.workspaceId,s.context.environmentId,s.context.runId,s.kind,s.resourceId],fingerprint=hash(s);
 const row=(await client.query(`INSERT INTO evlab.device201_authority_metadata(workspace_id,environment_id,run_id,kind,resource_id,principal,membership_revision,authority_kind,reference_fingerprint,account_security_revision,operation,source_fingerprint,request_fingerprint,authority_fingerprint)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
  RETURNING to_char(recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded`,[...key,s.principal,s.membershipRevision,s.authorityKind,s.referenceFingerprint,s.accountSecurityRevision,s.operation,s.sourceFingerprint,s.requestFingerprint,fingerprint])).rows[0];
 await client.query(`INSERT INTO evlab.device201_authority_payloads(workspace_id,environment_id,run_id,kind,resource_id,payload) VALUES($1,$2,$3,$4,$5,$6::jsonb)`,[...key,canonical(s)]);
 await client.query(`INSERT INTO evlab.device201_resource_request_payloads(workspace_id,environment_id,run_id,kind,resource_id,payload) VALUES($1,$2,$3,$4,$5,$6::jsonb)`,[...key,canonical(request)]);
 await assertCapturedCurrent(client,s,catalog);return {snapshot:s,anchor:anchorOf(s),fingerprint,recordedAt:row.recorded};
}
type SessionStored={context:Ticket['context'];fingerprint:string;seal:SourceSeal;header:any};
async function storedSession(client:Client,scope:Scope,id:string):Promise<SessionStored>{
 const row=(await client.query(`SELECT r.id,r.station_id,r.created_by,r.snapshot,r.created_at,r.state,r.cancel_requested,r.evidence_expired_at,d.source_fingerprint,p.fingerprint,p.payload
  FROM evlab.runs r JOIN evlab.device201_run_metadata d ON(d.workspace_id,d.environment_id,d.run_id)=(r.workspace_id,r.environment_id,r.id)
  JOIN evlab.device201_run_payloads p ON(p.workspace_id,p.environment_id,p.run_id)=(d.workspace_id,d.environment_id,d.run_id)
  WHERE(r.workspace_id,r.environment_id,r.id)=($1,$2,$3) FOR SHARE OF r,d,p`,[scope.workspaceId,scope.environmentId,id])).rows[0];
 if(!row||!row.payload||row.source_fingerprint!==row.fingerprint||hash(row.payload)!==row.fingerprint)deny('ORIGINAL_RUN_SOURCE_MISSING');
 const seal=row.payload as SourceSeal,context=contextCopy({workspaceId:scope.workspaceId,environmentId:scope.environmentId,runId:row.id,stationId:row.station_id});
 if(!sameContext(seal.context,context)||seal.profile!=='local-ocpp201-device-controls@1'||row.snapshot?.device?.sourceFingerprint!==row.source_fingerprint)deny('ORIGINAL_RUN_SOURCE_MISMATCH');
 return {context,fingerprint:row.fingerprint,seal,header:row};
}
function matchesSessionRequest(raw:ReturnType<typeof device201SessionRequest>,stored:SessionStored){const request=sessionDefinition(raw),s=stored.seal;if(request.stationId!==stored.context.stationId||request.sourceSuiteRevisionId!==s.sourceSuiteRevisionId||request.extensionRevisionId!==s.extensionRevisionId||request.seed!==s.seed)deny('ORIGINAL_REQUEST_CORRUPT');}
export interface SessionAuthorityHook{
 capture(client:Client,scope:Scope,request:ReturnType<typeof device201SessionRequest>,source:SourceSeal):Promise<void>;
 requireOriginal(client:Client,scope:Scope,request:ReturnType<typeof device201SessionRequest>,runId:string,freshlyCreated:boolean):Promise<AdmissionTail>;
}
/** Mandatory overlay hook; no default/fallback and no public route. */
export class EstablishedSessionAuthority implements SessionAuthorityHook{
 constructor(private catalog:CatalogPort=compiledCatalog){}
 private async assessment(client:Client,request:ReturnType<typeof device201SessionRequest>,stored:SessionStored){
  if(request.format==='local-device201-assessed-session-input@1')await loadAssessmentOriginals(client,{context:stored.context,sourceFingerprint:stored.fingerprint,executionFence:'queued-original'},request,stored.header.snapshot.deviceAssessment,new Date(stored.header.created_at).toISOString());
  else if(Object.hasOwn(stored.header.snapshot,'deviceAssessment'))deny('EXPLORATORY_ASSESSMENT_FORBIDDEN');
 }
 async capture(client:Client,scope:Scope,raw:ReturnType<typeof device201SessionRequest>,source:SourceSeal){
  const request=device201SessionRequest(raw),operation=sessionOperation(request);requireCompiledWrite(operation,this.catalog);const stored=await storedSession(client,scope,source.context.runId);matchesSessionRequest(request,stored);await this.assessment(client,request,stored);
  if(stored.header.state!=='Queued'||stored.fingerprint!==hash(source))deny('ORIGINAL_RUN_SOURCE_MISMATCH');
  const s=await captureCurrentIdentity(client,scope,{kind:'Session',context:stored.context,resourceId:stored.context.runId,operation,sourceFingerprint:stored.fingerprint,requestFingerprint:hash(request)},this.catalog);
  if(stored.header.created_by!==s.principal||stored.header.snapshot.authority!==s.authorityRef||stored.header.snapshot.admittedAcr!==s.acr||stored.header.snapshot.membershipRevision!==s.membershipRevision)deny('ORIGINAL_SESSION_AUTHORITY_MISMATCH');
  await insertOriginalAuthority(client,s,request,this.catalog);
 }
 async requireOriginal(client:Client,scope:Scope,raw:ReturnType<typeof device201SessionRequest>,id:string,freshlyCreated:boolean):Promise<AdmissionTail>{
  const request=device201SessionRequest(raw),operation=sessionOperation(request);requireCompiledWrite(operation,this.catalog);
  const read=async()=>{const stored=await storedSession(client,scope,id);matchesSessionRequest(request,stored);await this.assessment(client,request,stored);
   if(freshlyCreated&&(stored.header.state!=='Queued'||stored.header.cancel_requested||stored.header.evidence_expired_at!==null))deny('ORIGINAL_RUN_SOURCE_MISMATCH');
   const row=(await client.query(`SELECT m.*,p.payload AS authority_payload,q.payload AS request_payload,
    to_char(m.recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS recorded
    FROM evlab.device201_authority_metadata m JOIN evlab.device201_authority_payloads p USING(workspace_id,environment_id,run_id,kind,resource_id)
    JOIN evlab.device201_resource_request_payloads q USING(workspace_id,environment_id,run_id,kind,resource_id)
    WHERE(m.workspace_id,m.environment_id,m.run_id,m.kind,m.resource_id)=($1,$2,$3,'Session',$3) FOR SHARE OF m,p,q`,[scope.workspaceId,scope.environmentId,id])).rows[0];
   if(!row?.authority_payload||!row.request_payload)deny('ORIGINAL_AUTHORITY_PAYLOAD_MISSING');
   const a=record({snapshot:row.authority_payload,anchor:{kind:row.kind,context:stored.context,resourceId:row.resource_id,principal:row.principal,membershipRevision:row.membership_revision,operation:row.operation,sourceFingerprint:row.source_fingerprint,requestFingerprint:row.request_fingerprint,authorityKind:row.authority_kind,referenceFingerprint:row.reference_fingerprint,accountSecurityRevision:row.account_security_revision},fingerprint:row.authority_fingerprint,recordedAt:row.recorded},'Session',{context:stored.context,executionFence:'queued-original',sourceFingerprint:stored.fingerprint},id);
   if(a.snapshot.operation!==operation||hash(row.request_payload)!==hash(request)||hash(request)!==a.snapshot.requestFingerprint||a.snapshot.principal!==stored.header.created_by||a.snapshot.authorityRef!==stored.header.snapshot.authority||a.snapshot.acr!==stored.header.snapshot.admittedAcr||a.snapshot.membershipRevision!==stored.header.snapshot.membershipRevision)deny('ORIGINAL_SESSION_AUTHORITY_MISMATCH');return stored;
  };
  const original=await read(),caller=await captureIdentityTail(client,scope,{kind:'Session',context:original.context,resourceId:id,operation,sourceFingerprint:original.fingerprint,requestFingerprint:hash(request)},this.catalog);
  // Recheck retained originals AFTER account/owner waits, with payload share
  // locks until commit. A replay never replaces the original private snapshot.
  await read();caller.checkFresh();return {checkFresh:caller.checkFresh};
 }
}
